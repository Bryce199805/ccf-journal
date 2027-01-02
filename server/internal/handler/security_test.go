package handler

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	dbpkg "ccf-directory/db"
	"ccf-directory/internal/middleware"

	"github.com/gin-gonic/gin"
	_ "github.com/mattn/go-sqlite3"
	"golang.org/x/crypto/bcrypt"
)

func setupSecurityTestRouter(t *testing.T) (*gin.Engine, *sql.DB) {
	t.Helper()
	gin.SetMode(gin.TestMode)
	t.Setenv("JWT_SECRET_FILE", filepath.Join(t.TempDir(), "jwt_secret"))

	db, err := sql.Open("sqlite3", ":memory:?_foreign_keys=on")
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })

	schema, err := os.ReadFile(filepath.Join("..", "..", "db", "schema.sql"))
	if err != nil {
		t.Fatal(err)
	}
	if err := dbpkg.Migrate(db, string(schema)); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO entries(type,ccf_domain,ccf_level,ccf_abbr,ccf_full) VALUES ('journal','人工智能','A','TPAMI','IEEE TPAMI')`); err != nil {
		t.Fatal(err)
	}

	r := gin.New()
	api := r.Group("/api")
	api.Use(middleware.BodyLimitMiddleware(64 << 10))
	api.Use(middleware.AuthMiddleware())
	New(db).RegisterRoutes(api)
	return r, db
}

func doJSON(r *gin.Engine, method, path string, body any, token string) *httptest.ResponseRecorder {
	var reader *bytes.Reader
	switch v := body.(type) {
	case nil:
		reader = bytes.NewReader(nil)
	case string:
		reader = bytes.NewReader([]byte(v))
	default:
		b, _ := json.Marshal(v)
		reader = bytes.NewReader(b)
	}
	req := httptest.NewRequest(method, path, reader)
	req.RemoteAddr = "127.0.0.1:45678"
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	res := httptest.NewRecorder()
	r.ServeHTTP(res, req)
	return res
}

func TestAuthValidationAndLogoutRevocation(t *testing.T) {
	r, db := setupSecurityTestRouter(t)

	// Invalid username characters rejected
	if res := doJSON(r, http.MethodPost, "/api/auth/register", map[string]string{
		"username": "bad user!", "password": "strongpassword",
	}, ""); res.Code != http.StatusBadRequest {
		t.Fatalf("bad username: got %d, want 400", res.Code)
	}

	// Short (<8) password rejected on registration
	if res := doJSON(r, http.MethodPost, "/api/auth/register", map[string]string{
		"username": "alice_01", "password": "short6",
	}, ""); res.Code != http.StatusBadRequest {
		t.Fatalf("short password: got %d, want 400", res.Code)
	}

	// Valid registration succeeds and returns JWT
	regRes := doJSON(r, http.MethodPost, "/api/auth/register", map[string]string{
		"username": "alice_01", "password": "strongpassword",
	}, "")
	if regRes.Code != http.StatusOK {
		t.Fatalf("register: got %d (%s), want 200", regRes.Code, regRes.Body.String())
	}
	var authResp struct {
		Token string `json:"token"`
	}
	if err := json.Unmarshal(regRes.Body.Bytes(), &authResp); err != nil || authResp.Token == "" {
		t.Fatalf("missing token in response: %v", regRes.Body.String())
	}

	// Authenticated /me works before logout
	if res := doJSON(r, http.MethodGet, "/api/auth/me", nil, authResp.Token); res.Code != http.StatusOK {
		t.Fatalf("/me before logout: got %d, want 200", res.Code)
	}

	// Logout revokes token immediately
	if res := doJSON(r, http.MethodPost, "/api/auth/logout", nil, authResp.Token); res.Code != http.StatusOK {
		t.Fatalf("/logout: got %d, want 200", res.Code)
	}
	if res := doJSON(r, http.MethodGet, "/api/auth/me", nil, authResp.Token); res.Code != http.StatusUnauthorized {
		t.Fatalf("/me after logout: got %d, want 401", res.Code)
	}

	// Legacy 6-char password user can still log in, invalid device_id is rejected
	legacyHash, err := bcrypt.GenerateFromPassword([]byte("old123"), bcrypt.DefaultCost)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO users(username, password_hash) VALUES ('legacy_u', ?)`, string(legacyHash)); err != nil {
		t.Fatal(err)
	}
	if res := doJSON(r, http.MethodPost, "/api/auth/login?device_id=user:1", map[string]string{
		"username": "legacy_u", "password": "old123",
	}, ""); res.Code != http.StatusBadRequest {
		t.Fatalf("login with invalid device_id: got %d, want 400", res.Code)
	}
	if res := doJSON(r, http.MethodPost, "/api/auth/login", map[string]string{
		"username": "legacy_u", "password": "old123",
	}, ""); res.Code != http.StatusOK {
		t.Fatalf("legacy 6-char password login: got %d, want 200", res.Code)
	}
	if res := doJSON(r, http.MethodPost, "/api/auth/login", map[string]string{
		"username": "nonexistent_user", "password": "wrongpassword",
	}, ""); res.Code != http.StatusUnauthorized {
		t.Fatalf("unknown user login: got %d, want 401", res.Code)
	}
}

func TestPayloadAndInputBounds(t *testing.T) {
	r, _ := setupSecurityTestRouter(t)
	validDev := "550e8400-e29b-41d4-a716-446655440000"

	// Oversized JSON body (> 64 KiB) rejected with 413
	huge := `{"device_id":"` + validDev + `","entry_id":1,"content":"` + strings.Repeat("x", 70000) + `"}`
	if res := doJSON(r, http.MethodPut, "/api/notes", huge, ""); res.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("oversized body: got %d, want 413", res.Code)
	}

	// Note > 4000 runes (under 64 KiB) rejected with 400
	if res := doJSON(r, http.MethodPut, "/api/notes", map[string]any{
		"device_id": validDev, "entry_id": 1, "content": strings.Repeat("a", 4001),
	}, ""); res.Code != http.StatusBadRequest {
		t.Fatalf("overlong note: got %d, want 400", res.Code)
	}

	// Invalid guest device_id rejected with 400
	for _, bad := range []string{"user:1", "bad/id", "bad device", strings.Repeat("a", 65)} {
		if res := doJSON(r, http.MethodPost, "/api/favorites", map[string]any{
			"device_id": bad, "entry_id": 1, "tags": []string{},
		}, ""); res.Code != http.StatusBadRequest {
			t.Fatalf("bad device_id %q: got %d, want 400", bad, res.Code)
		}
	}

	// Excess tags or oversized tag rejected with 400
	manyTags := make([]string, 21)
	for i := range manyTags {
		manyTags[i] = "t"
	}
	if res := doJSON(r, http.MethodPost, "/api/favorites", map[string]any{
		"device_id": validDev, "entry_id": 1, "tags": manyTags,
	}, ""); res.Code != http.StatusBadRequest {
		t.Fatalf("too many tags: got %d, want 400", res.Code)
	}
	if res := doJSON(r, http.MethodPost, "/api/favorites", map[string]any{
		"device_id": validDev, "entry_id": 1, "tags": []string{strings.Repeat("标", 21)},
	}, ""); res.Code != http.StatusBadRequest {
		t.Fatalf("overlong tag: got %d, want 400", res.Code)
	}

	// Valid guest favorite & note accepted with 200
	if res := doJSON(r, http.MethodPost, "/api/favorites", map[string]any{
		"device_id": validDev, "entry_id": 1, "tags": []string{"AI"},
	}, ""); res.Code != http.StatusOK {
		t.Fatalf("valid guest favorite: got %d (%s), want 200", res.Code, res.Body.String())
	}
	if res := doJSON(r, http.MethodPut, "/api/notes", map[string]any{
		"device_id": validDev, "entry_id": 1, "content": "Concise review note",
	}, ""); res.Code != http.StatusOK {
		t.Fatalf("valid guest note: got %d (%s), want 200", res.Code, res.Body.String())
	}
}
