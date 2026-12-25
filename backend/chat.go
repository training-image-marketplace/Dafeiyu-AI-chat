package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"strings"
)

type ChatMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type chatRequest struct {
	Messages []ChatMessage `json:"messages"`

	// 前端设置面板可覆盖的运行时配置；留空则使用服务端环境变量默认值。
	APIKey     string `json:"api_key"`
	Model      string `json:"model"`
	ArkBaseURL string `json:"ark_base_url"`
}

func setCORS(w http.ResponseWriter, r *http.Request, cfg *Config) {
	origin := r.Header.Get("Origin")
	if origin != "" {
		for _, allowed := range strings.Split(cfg.CORSOrigin, ",") {
			if strings.TrimSpace(allowed) == origin {
				w.Header().Set("Access-Control-Allow-Origin", origin)
				w.Header().Set("Vary", "Origin")
				break
			}
		}
	}
	w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
}

func writeSSE(w http.ResponseWriter, flusher http.Flusher, payload interface{}) {
	b, err := json.Marshal(payload)
	if err != nil {
		return
	}
	fmt.Fprintf(w, "data: %s\n\n", b)
	flusher.Flush()
}

func finishSSE(w http.ResponseWriter, flusher http.Flusher) {
	fmt.Fprintf(w, "data: [DONE]\n\n")
	flusher.Flush()
}

func handleChat(cfg *Config, w http.ResponseWriter, r *http.Request) {
	setCORS(w, r, cfg)
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req chatRequest
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req); err != nil {
		http.Error(w, "invalid request body", http.StatusBadRequest)
		return
	}
	if len(req.Messages) == 0 {
		http.Error(w, "messages is empty", http.StatusBadRequest)
		return
	}

	messages := make([]ChatMessage, 0, len(req.Messages)+1)
	messages = append(messages, ChatMessage{Role: "system", Content: systemPrompt})
	for _, m := range req.Messages {
		if m.Role != "user" && m.Role != "assistant" {
			continue
		}
		messages = append(messages, m)
	}

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")
	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming not supported", http.StatusInternalServerError)
		return
	}
	// 先 flush 响应头，让客户端立即拿到 SSE 流，而不是等第一段内容。
	flusher.Flush()

	// 运行时配置：优先采用页面设置，未填则回退到服务端环境变量默认值。
	apiKey := cfg.ArkAPIKey
	if req.APIKey != "" {
		apiKey = req.APIKey
	}
	model := cfg.LLMEndpointID
	if req.Model != "" {
		model = req.Model
	}
	arkBaseURL := cfg.ArkBaseURL
	if req.ArkBaseURL != "" {
		arkBaseURL = req.ArkBaseURL
	}

	if apiKey == "" {
		writeSSE(w, flusher, map[string]string{"error": "server ARK_API_KEY is not set"})
		finishSSE(w, flusher)
		return
	}

	body, err := json.Marshal(map[string]interface{}{
		"model":    model,
		"messages": messages,
		"stream":   true,
	})
	if err != nil {
		writeSSE(w, flusher, map[string]string{"error": err.Error()})
		finishSSE(w, flusher)
		return
	}

	upstreamURL := strings.TrimRight(arkBaseURL, "/") + "/chat/completions"
	upReq, err := http.NewRequestWithContext(r.Context(), http.MethodPost, upstreamURL, bytes.NewReader(body))
	if err != nil {
		writeSSE(w, flusher, map[string]string{"error": err.Error()})
		finishSSE(w, flusher)
		return
	}
	upReq.Header.Set("Authorization", "Bearer "+apiKey)
	upReq.Header.Set("Content-Type", "application/json")

	resp, err := http.DefaultClient.Do(upReq)
	if err != nil {
		log.Printf("upstream request failed: %v", err)
		writeSSE(w, flusher, map[string]string{"error": "upstream request failed: " + err.Error()})
		finishSSE(w, flusher)
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		respBody, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
		log.Printf("upstream status %d: %s", resp.StatusCode, strings.TrimSpace(string(respBody)))
		writeSSE(w, flusher, map[string]string{
			"error": fmt.Sprintf("upstream HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(respBody))),
		})
		finishSSE(w, flusher)
		return
	}

	reader := bufio.NewReaderSize(resp.Body, 64*1024)
	for {
		line, readErr := reader.ReadString('\n')
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "data:") {
			data := strings.TrimSpace(strings.TrimPrefix(line, "data:"))
			if data == "[DONE]" {
				break
			}
			var chunk struct {
				Choices []struct {
					Delta struct {
						Content string `json:"content"`
					} `json:"delta"`
				} `json:"choices"`
			}
			if jerr := json.Unmarshal([]byte(data), &chunk); jerr == nil && len(chunk.Choices) > 0 && chunk.Choices[0].Delta.Content != "" {
				writeSSE(w, flusher, map[string]string{"delta": chunk.Choices[0].Delta.Content})
			}
		}
		if readErr != nil {
			break
		}
	}
	finishSSE(w, flusher)
}
