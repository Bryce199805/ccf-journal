package main

import (
	"bytes"
	"compress/gzip"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
)

func acceptsGzip(header string) bool {
	for _, encoding := range strings.Split(header, ",") {
		name, param, weighted := strings.Cut(encoding, ";")
		if !strings.EqualFold(strings.TrimSpace(name), "gzip") {
			continue
		}
		if !weighted {
			return true
		}
		key, value, ok := strings.Cut(param, "=")
		q, err := strconv.ParseFloat(strings.TrimSpace(value), 64)
		return ok && strings.EqualFold(strings.TrimSpace(key), "q") && err == nil && q > 0 && q <= 1
	}
	return false
}

// Compress Vite's content-hashed bundles once per process. Other files keep
// normal file-server caching, including index.html after a deployment.
func registerAssets(r *gin.Engine, dir string) {
	hashed := regexp.MustCompile(`-[A-Za-z0-9_-]{8}\.(js|css)$`)
	compressed := make(map[string][]byte)
	files, _ := os.ReadDir(dir)
	for _, f := range files {
		if !f.Type().IsRegular() || !hashed.MatchString(f.Name()) {
			continue
		}
		data, err := os.ReadFile(filepath.Join(dir, f.Name()))
		if err != nil {
			continue
		}
		var buf bytes.Buffer
		writer := gzip.NewWriter(&buf)
		if _, err := writer.Write(data); err != nil {
			continue
		}
		if err := writer.Close(); err == nil {
			compressed["/"+f.Name()] = buf.Bytes()
		}
	}
	assets := r.Group("/assets")
	assets.Use(func(c *gin.Context) {
		name := c.Param("filepath")
		data, ok := compressed[name]
		if !ok {
			return
		}
		c.Header("Cache-Control", "public, max-age=31536000, immutable")
		c.Writer.Header().Add("Vary", "Accept-Encoding")
		if acceptsGzip(c.GetHeader("Accept-Encoding")) && c.GetHeader("Range") == "" {
			c.Header("Content-Encoding", "gzip")
			if filepath.Ext(name) == ".js" {
				c.Data(http.StatusOK, "text/javascript; charset=utf-8", data)
			} else {
				c.Data(http.StatusOK, "text/css; charset=utf-8", data)
			}
			c.Abort()
		}
	})
	assets.Static("/", dir)
}
