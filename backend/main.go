package main

import (
	"fmt"
	"log"
	"net/http"
	"os"
)

func main() {
	cfg := LoadConfig()

	mux := http.NewServeMux()
	mux.HandleFunc("/api/chat", func(w http.ResponseWriter, r *http.Request) {
		handleChat(cfg, w, r)
	})

	if info, err := os.Stat(cfg.StaticDir); err == nil && info.IsDir() {
		mux.Handle("/", http.FileServer(http.Dir(cfg.StaticDir)))
		log.Printf("serving static files from %s", cfg.StaticDir)
	}

	addr := fmt.Sprintf("%s:%d", cfg.ServerHost, cfg.ServerPort)
	useTLS := cfg.TLSCertFile != "" && cfg.TLSKeyFile != ""
	scheme := "http"
	if useTLS {
		scheme = "https"
	}
	log.Printf("dafeiyu-ai-chat backend listening on %s://%s (endpoint=%s)", scheme, addr, cfg.LLMEndpointID)
	var err error
	if useTLS {
		err = http.ListenAndServeTLS(addr, cfg.TLSCertFile, cfg.TLSKeyFile, mux)
	} else {
		err = http.ListenAndServe(addr, mux)
	}
	if err != nil {
		log.Fatalf("server failed: %v", err)
	}
}
