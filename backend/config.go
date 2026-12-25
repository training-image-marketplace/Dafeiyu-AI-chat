package main

import (
	"fmt"
	"log"
	"os"
)

type Config struct {
	ArkAPIKey     string
	ArkBaseURL    string
	LLMEndpointID string
	ServerHost    string
	ServerPort    int
	StaticDir     string
	CORSOrigin    string
	TLSCertFile   string
	TLSKeyFile    string
}

func LoadConfig() *Config {
	cfg := &Config{
		ArkAPIKey:     os.Getenv("ARK_API_KEY"),
		ArkBaseURL:    getEnv("ARK_BASE_URL", "https://ark.cn-beijing.volces.com/api/v3"),
		LLMEndpointID: getEnv("LLM_ENDPOINT_ID", "ep-20260615144919-r6gpx"),
		ServerHost:    getEnv("SERVER_HOST", "127.0.0.1"),
		ServerPort:    getEnvInt("SERVER_PORT", 8890),
		StaticDir:     getEnv("STATIC_DIR", "../frontend/dist"),
		CORSOrigin:    getEnv("CORS_ORIGIN", "http://localhost:8080"),
		TLSCertFile:   getEnv("TLS_CERT_FILE", ""),
		TLSKeyFile:    getEnv("TLS_KEY_FILE", ""),
	}
	if cfg.ArkAPIKey == "" {
		log.Println("warning: ARK_API_KEY is not set; /api/chat will return an error")
	}
	if (cfg.TLSCertFile == "") != (cfg.TLSKeyFile == "") {
		log.Println("warning: TLS_CERT_FILE and TLS_KEY_FILE must be set together; falling back to HTTP")
	}
	return cfg
}

func getEnv(key, fallback string) string {
	if value, ok := os.LookupEnv(key); ok {
		return value
	}
	return fallback
}

func getEnvInt(key string, fallback int) int {
	if value, ok := os.LookupEnv(key); ok {
		var result int
		if _, err := fmt.Sscanf(value, "%d", &result); err == nil {
			return result
		}
	}
	return fallback
}
