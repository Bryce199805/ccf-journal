package middleware

import (
	"bytes"
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
)

func init() {
	gin.SetMode(gin.TestMode)
}

func TestSecurityHeadersAndCSPHash(t *testing.T) {
	hashes := ExtractInlineScriptHashes(filepath.Join("..", "..", "..", "web", "index.html"))
	if len(hashes) == 0 {
		t.Fatal("expected at least one inline script hash from web/index.html")
	}
	for _, h := range hashes {
		if !strings.HasPrefix(h, "'sha256-") || !strings.HasSuffix(h, "'") {
			t.Fatalf("unexpected hash format: %q", h)
		}
	}

	router := gin.New()
	router.Use(SecurityHeadersMiddleware(hashes...))
	router.GET("/", func(c *gin.Context) { c.Status(http.StatusOK) })

	// Plain HTTP request: no HSTS, strict CSP with sha256 hash and no unsafe-inline script-src.
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	res := httptest.NewRecorder()
	router.ServeHTTP(res, req)

	if got := res.Header().Get("X-Content-Type-Options"); got != "nosniff" {
		t.Fatalf("X-Content-Type-Options = %q", got)
	}
	if got := res.Header().Get("X-Frame-Options"); got != "DENY" {
		t.Fatalf("X-Frame-Options = %q", got)
	}
	if got := res.Header().Get("Referrer-Policy"); got != "strict-origin-when-cross-origin" {
		t.Fatalf("Referrer-Policy = %q", got)
	}
	if got := res.Header().Get("Strict-Transport-Security"); got != "" {
		t.Fatalf("unexpected HSTS on plain HTTP: %q", got)
	}
	csp := res.Header().Get("Content-Security-Policy")
	if !strings.Contains(csp, hashes[0]) {
		t.Fatalf("CSP missing inline script hash %s: %q", hashes[0], csp)
	}
	scriptDirective := ""
	for _, part := range strings.Split(csp, ";") {
		p := strings.TrimSpace(part)
		if strings.HasPrefix(p, "script-src ") {
			scriptDirective = p
		}
	}
	if strings.Contains(scriptDirective, "unsafe-inline") {
		t.Fatalf("script-src must not allow unsafe-inline: %q", scriptDirective)
	}

	// Proxied HTTPS request: emits HSTS.
	httpsReq := httptest.NewRequest(http.MethodGet, "/", nil)
	httpsReq.Header.Set("X-Forwarded-Proto", "https")
	httpsRes := httptest.NewRecorder()
	router.ServeHTTP(httpsRes, httpsReq)
	if got := httpsRes.Header().Get("Strict-Transport-Security"); !strings.Contains(got, "max-age=") {
		t.Fatalf("missing HSTS on forwarded HTTPS: %q", got)
	}
}

func TestRateLimiterAndTrustedProxies(t *testing.T) {
	t.Setenv("TRUSTED_PROXIES", "")

	router := gin.New()
	if err := ConfigureTrustedProxies(router); err != nil {
		t.Fatalf("ConfigureTrustedProxies: %v", err)
	}
	limiter := NewRateLimiter(2, time.Minute)
	router.GET("/ping", limiter.Middleware(), func(c *gin.Context) {
		c.String(http.StatusOK, c.ClientIP())
	})

	// Public peer attempting to spoof X-Forwarded-For must stay bound to its real peer IP.
	for i := 0; i < 3; i++ {
		req := httptest.NewRequest(http.MethodGet, "/ping", nil)
		req.RemoteAddr = "203.0.113.10:40000"
		req.Header.Set("X-Forwarded-For", "198.51.100."+string(rune('1'+i)))
		res := httptest.NewRecorder()
		router.ServeHTTP(res, req)
		if i < 2 && res.Code != http.StatusOK {
			t.Fatalf("request %d: got %d, want 200", i, res.Code)
		}
		if i < 2 && res.Body.String() != "203.0.113.10" {
			t.Fatalf("untrusted X-Forwarded-For was honored: got IP %q", res.Body.String())
		}
		if i == 2 {
			if res.Code != http.StatusTooManyRequests {
				t.Fatalf("3rd request from spoofed public IP: got %d, want 429", res.Code)
			}
			if res.Header().Get("Retry-After") == "" {
				t.Fatal("expected Retry-After header on 429")
			}
		}
	}

	// Trusted Docker bridge reverse proxy (172.17.0.3) forwards distinct client IPs.
	for _, clientIP := range []string{"198.51.100.1", "198.51.100.2"} {
		req := httptest.NewRequest(http.MethodGet, "/ping", nil)
		req.RemoteAddr = "172.17.0.3:50000"
		req.Header.Set("X-Forwarded-For", clientIP)
		res := httptest.NewRecorder()
		router.ServeHTTP(res, req)
		if res.Code != http.StatusOK || res.Body.String() != clientIP {
			t.Fatalf("trusted proxy for %s: status=%d body=%q", clientIP, res.Code, res.Body.String())
		}
	}
}

func TestBodyLimitMiddleware(t *testing.T) {
	router := gin.New()
	router.Use(BodyLimitMiddleware(1024))
	router.POST("/echo", func(c *gin.Context) {
		_, err := io.ReadAll(c.Request.Body)
		if err != nil {
			if IsMaxBytesError(err) {
				c.Status(http.StatusRequestEntityTooLarge)
				return
			}
			c.Status(http.StatusBadRequest)
			return
		}
		c.Status(http.StatusOK)
	})

	// Explicit Content-Length > 1024 rejected upfront with 413.
	big := bytes.Repeat([]byte("a"), 2048)
	req := httptest.NewRequest(http.MethodPost, "/echo", bytes.NewReader(big))
	res := httptest.NewRecorder()
	router.ServeHTTP(res, req)
	if res.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("explicit oversized body: got %d, want 413", res.Code)
	}

	// Unknown ContentLength (chunked) caught by MaxBytesReader with 413.
	chunkedReq := httptest.NewRequest(http.MethodPost, "/echo", bytes.NewReader(big))
	chunkedReq.ContentLength = -1
	chunkedRes := httptest.NewRecorder()
	router.ServeHTTP(chunkedRes, chunkedReq)
	if chunkedRes.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("chunked oversized body: got %d, want 413", chunkedRes.Code)
	}
}

func TestRevokeTokenInvalidatesSession(t *testing.T) {
	t.Setenv("JWT_SECRET_FILE", filepath.Join(t.TempDir(), "key"))
	token, err := GenerateToken(77, "tester")
	if err != nil {
		t.Fatal(err)
	}

	router := gin.New()
	router.Use(AuthMiddleware())
	router.POST("/logout", func(c *gin.Context) {
		RevokeContextToken(c)
		c.Status(http.StatusOK)
	})
	router.GET("/me", RequireAuth(), func(c *gin.Context) {
		c.Status(http.StatusOK)
	})

	do := func(method, path string) int {
		req := httptest.NewRequest(method, path, nil)
		req.Header.Set("Authorization", "Bearer "+token)
		res := httptest.NewRecorder()
		router.ServeHTTP(res, req)
		return res.Code
	}

	if code := do(http.MethodGet, "/me"); code != http.StatusOK {
		t.Fatalf("before logout: got %d, want 200", code)
	}
	if code := do(http.MethodPost, "/logout"); code != http.StatusOK {
		t.Fatalf("logout: got %d, want 200", code)
	}
	if code := do(http.MethodGet, "/me"); code != http.StatusUnauthorized {
		t.Fatalf("after logout: got %d, want 401", code)
	}
}
