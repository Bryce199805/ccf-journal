package middleware

import (
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"net/http"
	"os"
	"regexp"
	"strings"

	"github.com/gin-gonic/gin"
)

var (
	defaultTrustedProxies = []string{
		"127.0.0.0/8",
		"::1/128",
		"10.0.0.0/8",
		"172.16.0.0/12",
		"192.168.0.0/16",
	}
	inlineScriptTagRe = regexp.MustCompile(`(?is)<script([^>]*)>(.*?)</script>`)
	scriptSrcAttrRe   = regexp.MustCompile(`(?i)\bsrc\s*=`)
)

// ConfigureTrustedProxies restricts which peers may supply X-Forwarded-For / X-Real-IP.
// Defaults to loopback and RFC1918 private networks (covering local/Docker reverse proxies)
// so public clients cannot spoof their IP to bypass rate limits.
func ConfigureTrustedProxies(r *gin.Engine) error {
	raw, configured := os.LookupEnv("TRUSTED_PROXIES")
	if !configured || strings.TrimSpace(raw) == "" {
		return r.SetTrustedProxies(defaultTrustedProxies)
	}
	trimmed := strings.TrimSpace(raw)
	if strings.EqualFold(trimmed, "none") {
		return r.SetTrustedProxies(nil)
	}
	var proxies []string
	for _, item := range strings.Split(trimmed, ",") {
		if p := strings.TrimSpace(item); p != "" {
			proxies = append(proxies, p)
		}
	}
	return r.SetTrustedProxies(proxies)
}

// ExtractInlineScriptHashes hashes inline <script> blocks in index.html so CSP
// can authorize the anti-FOUC bootstrap script without enabling 'unsafe-inline'.
func ExtractInlineScriptHashes(indexHTMLPath string) []string {
	data, err := os.ReadFile(indexHTMLPath)
	if err != nil {
		return nil
	}
	matches := inlineScriptTagRe.FindAllSubmatch(data, -1)
	if len(matches) == 0 {
		return nil
	}
	seen := make(map[string]struct{}, len(matches))
	hashes := make([]string, 0, len(matches))
	for _, m := range matches {
		attrs := m[1]
		body := m[2]
		if scriptSrcAttrRe.Match(attrs) || len(strings.TrimSpace(string(body))) == 0 {
			continue
		}
		sum := sha256.Sum256(body)
		token := "'sha256-" + base64.StdEncoding.EncodeToString(sum[:]) + "'"
		if _, exists := seen[token]; !exists {
			seen[token] = struct{}{}
			hashes = append(hashes, token)
		}
	}
	return hashes
}

// SecurityHeadersMiddleware attaches defensive HTTP security headers and a strict CSP.
func SecurityHeadersMiddleware(scriptHashes ...string) gin.HandlerFunc {
	scriptSrc := "'self'"
	if len(scriptHashes) > 0 {
		scriptSrc += " " + strings.Join(scriptHashes, " ")
	}
	csp := "default-src 'self'; " +
		"script-src " + scriptSrc + "; " +
		"style-src 'self' 'unsafe-inline'; " +
		"img-src 'self' data:; " +
		"font-src 'self' data:; " +
		"connect-src 'self'; " +
		"object-src 'none'; " +
		"base-uri 'self'; " +
		"frame-ancestors 'none'; " +
		"form-action 'self'"

	return func(c *gin.Context) {
		h := c.Writer.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		h.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
		h.Set("Cross-Origin-Opener-Policy", "same-origin")
		h.Set("Content-Security-Policy", csp)
		if c.Request.TLS != nil || strings.EqualFold(c.GetHeader("X-Forwarded-Proto"), "https") {
			h.Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
		}
		c.Next()
	}
}

// BodyLimitMiddleware caps incoming request bodies to prevent memory/disk exhaustion.
func BodyLimitMiddleware(maxBytes int64) gin.HandlerFunc {
	return func(c *gin.Context) {
		if c.Request.ContentLength > maxBytes {
			c.AbortWithStatusJSON(http.StatusRequestEntityTooLarge, gin.H{"error": "request body too large"})
			return
		}
		if c.Request.Body != nil {
			c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxBytes)
		}
		c.Next()
	}
}

// IsMaxBytesError reports whether err was triggered by http.MaxBytesReader.
func IsMaxBytesError(err error) bool {
	var maxErr *http.MaxBytesError
	return errors.As(err, &maxErr)
}
