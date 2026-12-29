package middleware

import (
	"math"
	"net/http"
	"strconv"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

const maxTrackedIPs = 20000

type ipBucket struct {
	tokens   float64
	lastSeen time.Time
}

// RateLimiter enforces a thread-safe per-IP token bucket with bounded memory.
type RateLimiter struct {
	mu          sync.Mutex
	capacity    float64
	refillRate  float64 // tokens per second
	window      time.Duration
	buckets     map[string]*ipBucket
	lastCleanup time.Time
	now         func() time.Time
}

func NewRateLimiter(requestsPerWindow int, window time.Duration) *RateLimiter {
	if requestsPerWindow <= 0 {
		requestsPerWindow = 1
	}
	if window <= 0 {
		window = time.Minute
	}
	return &RateLimiter{
		capacity:    float64(requestsPerWindow),
		refillRate:  float64(requestsPerWindow) / window.Seconds(),
		window:      window,
		buckets:     make(map[string]*ipBucket),
		lastCleanup: time.Now(),
		now:         time.Now,
	}
}

func (rl *RateLimiter) allow(ip string) (bool, int) {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	now := rl.now()
	if now.Sub(rl.lastCleanup) >= rl.window {
		rl.evictExpiredLocked(now)
		rl.lastCleanup = now
	}

	b, exists := rl.buckets[ip]
	if !exists {
		if len(rl.buckets) >= maxTrackedIPs {
			rl.evictExpiredLocked(now)
			if len(rl.buckets) >= maxTrackedIPs {
				rl.evictOldestLocked()
			}
		}
		rl.buckets[ip] = &ipBucket{
			tokens:   rl.capacity - 1,
			lastSeen: now,
		}
		return true, 0
	}

	elapsed := now.Sub(b.lastSeen).Seconds()
	if elapsed > 0 {
		b.tokens = math.Min(rl.capacity, b.tokens+elapsed*rl.refillRate)
		b.lastSeen = now
	}

	if b.tokens >= 1 {
		b.tokens -= 1
		return true, 0
	}

	waitSec := int(math.Ceil((1 - b.tokens) / rl.refillRate))
	if waitSec < 1 {
		waitSec = 1
	}
	return false, waitSec
}

func (rl *RateLimiter) evictExpiredLocked(now time.Time) {
	ttl := 2 * rl.window
	for ip, b := range rl.buckets {
		if now.Sub(b.lastSeen) > ttl {
			delete(rl.buckets, ip)
		}
	}
}

func (rl *RateLimiter) evictOldestLocked() {
	var oldestIP string
	var oldestTime time.Time
	first := true
	for ip, b := range rl.buckets {
		if first || b.lastSeen.Before(oldestTime) {
			oldestIP = ip
			oldestTime = b.lastSeen
			first = false
		}
	}
	if !first {
		delete(rl.buckets, oldestIP)
	}
}

func (rl *RateLimiter) Middleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		ok, retryAfter := rl.allow(c.ClientIP())
		if !ok {
			c.Header("Retry-After", strconv.Itoa(retryAfter))
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"error": "too many requests, please try again later",
			})
			return
		}
		c.Next()
	}
}
