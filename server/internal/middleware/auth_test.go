package middleware

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
)

func TestLoadOrCreateJWTSecretUsesConfiguredValue(t *testing.T) {
	t.Setenv("JWT_SECRET", "configured-secret")
	t.Setenv("JWT_SECRET_FILE", filepath.Join(t.TempDir(), "unused"))

	secret, err := loadOrCreateJWTSecret()
	if err != nil {
		t.Fatalf("load configured secret: %v", err)
	}
	if string(secret) != "configured-secret" {
		t.Fatalf("unexpected secret: %q", secret)
	}
}

func TestLoadOrCreateJWTSecretPersistsGeneratedValue(t *testing.T) {
	t.Setenv("JWT_SECRET", "")
	secretPath := filepath.Join(t.TempDir(), "auth", "jwt_secret")
	t.Setenv("JWT_SECRET_FILE", secretPath)

	generated, err := loadOrCreateJWTSecret()
	if err != nil {
		t.Fatalf("generate secret: %v", err)
	}
	if len(generated) != 64 {
		t.Fatalf("generated secret length = %d, want 64", len(generated))
	}

	stored, err := os.ReadFile(secretPath)
	if err != nil {
		t.Fatalf("read stored secret: %v", err)
	}
	if string(stored) != string(generated) {
		t.Fatal("stored secret differs from generated secret")
	}

	reloaded, err := loadOrCreateJWTSecret()
	if err != nil {
		t.Fatalf("reload secret: %v", err)
	}
	if string(reloaded) != string(generated) {
		t.Fatal("restart would not reuse the stored secret")
	}
}

func TestAuthMiddlewareDoesNotDowngradeExpiredWritesToGuest(t *testing.T) {
	t.Setenv("JWT_SECRET_FILE", filepath.Join(t.TempDir(), "key"))
	token, err := GenerateToken(42, "reader")
	if err != nil {
		t.Fatal(err)
	}
	expired, err := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"user_id": 42, "exp": time.Now().Add(-time.Hour).Unix(),
	}).SignedString(GetJWTSecret())
	if err != nil {
		t.Fatal(err)
	}
	router := gin.New()
	router.PUT("/notes", AuthMiddleware(), func(c *gin.Context) {
		if id := GetUserID(c); id != nil && *id == 42 {
			c.Status(http.StatusOK)
		} else {
			c.Status(http.StatusCreated)
		}
	})
	for _, tc := range []struct {
		header string
		want   int
	}{
		{"", 201}, {"Bearer " + token, 200}, {"Bearer " + expired, 401}, {"Bearer invalid", 401},
	} {
		req := httptest.NewRequest("PUT", "/notes?device_id=guest", nil)
		req.Header.Set("Authorization", tc.header)
		res := httptest.NewRecorder()
		router.ServeHTTP(res, req)
		if res.Code != tc.want {
			t.Fatalf("got %d, want %d", res.Code, tc.want)
		}
	}
}
