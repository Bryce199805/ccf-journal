package middleware

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
)

const (
	maxAuthHeaderLen  = 4096
	maxRevokedEntries = 50000
)

var (
	jwtSecretOnce sync.Once
	jwtSecret     []byte
	jwtSecretErr  error

	revokedMu     sync.RWMutex
	revokedTokens = make(map[[32]byte]time.Time)
)

// RevokeToken invalidates rawToken until exp in the bounded in-memory registry.
func RevokeToken(rawToken string, exp time.Time) {
	if rawToken == "" {
		return
	}
	now := time.Now()
	if !exp.After(now) {
		return
	}
	key := sha256.Sum256([]byte(rawToken))
	revokedMu.Lock()
	defer revokedMu.Unlock()
	if len(revokedTokens) >= maxRevokedEntries {
		for k, t := range revokedTokens {
			if !t.After(now) {
				delete(revokedTokens, k)
			}
		}
		if len(revokedTokens) >= maxRevokedEntries {
			var soonestKey [32]byte
			var soonestExp time.Time
			first := true
			for k, t := range revokedTokens {
				if first || t.Before(soonestExp) {
					soonestKey = k
					soonestExp = t
					first = false
				}
			}
			if !first {
				delete(revokedTokens, soonestKey)
			}
		}
	}
	revokedTokens[key] = exp
}

// IsTokenRevoked reports whether rawToken has been revoked and has not yet expired.
func IsTokenRevoked(rawToken string) bool {
	if rawToken == "" {
		return false
	}
	key := sha256.Sum256([]byte(rawToken))
	revokedMu.RLock()
	exp, exists := revokedTokens[key]
	revokedMu.RUnlock()
	return exists && exp.After(time.Now())
}

// RevokeContextToken revokes the authenticated request's bearer token, if any.
func RevokeContextToken(c *gin.Context) {
	rawVal, ok := c.Get("auth_raw_token")
	if !ok {
		return
	}
	rawToken, ok := rawVal.(string)
	if !ok || rawToken == "" {
		return
	}
	exp := time.Now().Add(24 * time.Hour)
	if expVal, ok := c.Get("auth_token_exp"); ok {
		if parsed, ok := expVal.(time.Time); ok {
			exp = parsed
		}
	}
	RevokeToken(rawToken, exp)
}

// InitializeJWTSecret loads an explicitly configured secret, or creates a
// persistent random secret on first startup. Users never need to enter it.
func InitializeJWTSecret() error {
	jwtSecretOnce.Do(func() {
		jwtSecret, jwtSecretErr = loadOrCreateJWTSecret()
	})
	return jwtSecretErr
}

func GetJWTSecret() []byte {
	if err := InitializeJWTSecret(); err != nil {
		panic(fmt.Sprintf("initialize JWT secret: %v", err))
	}
	return jwtSecret
}

func loadOrCreateJWTSecret() ([]byte, error) {
	if configured := os.Getenv("JWT_SECRET"); strings.TrimSpace(configured) != "" {
		return []byte(configured), nil
	}

	secretPath := os.Getenv("JWT_SECRET_FILE")
	if secretPath == "" {
		secretPath = "./data/jwt_secret"
	}
	if stored, err := os.ReadFile(secretPath); err == nil {
		stored = []byte(strings.TrimSpace(string(stored)))
		if len(stored) == 0 {
			return nil, fmt.Errorf("JWT secret file %s is empty", secretPath)
		}
		return stored, nil
	} else if !os.IsNotExist(err) {
		return nil, fmt.Errorf("read JWT secret file: %w", err)
	}

	randomBytes := make([]byte, 32)
	if _, err := rand.Read(randomBytes); err != nil {
		return nil, fmt.Errorf("generate JWT secret: %w", err)
	}
	generated := []byte(hex.EncodeToString(randomBytes))
	if err := os.MkdirAll(filepath.Dir(secretPath), 0700); err != nil {
		return nil, fmt.Errorf("create JWT secret directory: %w", err)
	}
	if err := os.WriteFile(secretPath, generated, 0600); err != nil {
		return nil, fmt.Errorf("write JWT secret file: %w", err)
	}
	return generated, nil
}

func AuthMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		tokenStr := c.GetHeader("Authorization")
		if tokenStr == "" {
			c.Next()
			return
		}
		if len(tokenStr) > maxAuthHeaderLen {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "session expired or invalid"})
			return
		}

		if len(tokenStr) > 7 && tokenStr[:7] == "Bearer " {
			tokenStr = tokenStr[7:]
		}

		token, err := jwt.Parse(tokenStr, func(token *jwt.Token) (interface{}, error) {
			return GetJWTSecret(), nil
		}, jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}))

		if err != nil || !token.Valid || IsTokenRevoked(tokenStr) {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "session expired or invalid"})
			return
		}

		expTime := time.Now().Add(24 * time.Hour)
		if claims, ok := token.Claims.(jwt.MapClaims); ok {
			if userID, ok := claims["user_id"].(float64); ok && userID > 0 && float64(int(userID)) == userID {
				c.Set("user_id", int(userID))
			}
			if username, ok := claims["username"].(string); ok {
				c.Set("username", username)
			}
			if expFloat, ok := claims["exp"].(float64); ok && expFloat > 0 {
				expTime = time.Unix(int64(expFloat), 0)
			}
		}
		if GetUserID(c) == nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "missing account identity"})
			return
		}
		c.Set("auth_raw_token", tokenStr)
		c.Set("auth_token_exp", expTime)
		c.Next()
	}
}

// GetUserID extracts user_id from context (nil if not logged in)
func GetUserID(c *gin.Context) *int {
	if id, exists := c.Get("user_id"); exists {
		uid := id.(int)
		return &uid
	}
	return nil
}

// RequireAuth returns 401 if no valid token
func RequireAuth() gin.HandlerFunc {
	return func(c *gin.Context) {
		if GetUserID(c) == nil {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "authentication required"})
			c.Abort()
			return
		}
		c.Next()
	}
}

// GenerateToken creates a JWT for the given user
func GenerateToken(userID int, username string) (string, error) {
	jtiBytes := make([]byte, 16)
	_, _ = rand.Read(jtiBytes)
	now := time.Now()
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"jti":      hex.EncodeToString(jtiBytes),
		"user_id":  userID,
		"username": username,
		"iat":      now.Unix(),
		"exp":      now.Add(24 * time.Hour).Unix(),
	})
	return token.SignedString(GetJWTSecret())
}
