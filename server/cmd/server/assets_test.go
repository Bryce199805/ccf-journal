package main

import (
	"compress/gzip"
	"io"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestHashedAssetCaching(t *testing.T) {
	dir := t.TempDir()
	const source = "console.log('hello')"
	for _, name := range []string{"index-abcD12_-.js", "plain.js"} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(source), 0600); err != nil {
			t.Fatal(err)
		}
	}
	router := gin.New()
	registerAssets(router, dir)
	for _, tc := range []struct {
		name, encoding string
		cached, zipped bool
	}{
		{"index-abcD12_-.js", "br, gzip", true, true},
		{"index-abcD12_-.js", "gzip;q=0", true, false},
		{"index-abcD12_-.js", "", true, false},
		{"plain.js", "gzip", false, false},
	} {
		req := httptest.NewRequest("GET", "/assets/"+tc.name, nil)
		req.Header.Set("Accept-Encoding", tc.encoding)
		res := httptest.NewRecorder()
		router.ServeHTTP(res, req)
		if res.Code != 200 || strings.Contains(res.Header().Get("Cache-Control"), "immutable") != tc.cached ||
			(res.Header().Get("Content-Encoding") == "gzip") != tc.zipped ||
			(res.Header().Get("Vary") == "Accept-Encoding") != tc.cached {
			t.Fatalf("%+v: %d %v", tc, res.Code, res.Header())
		}
		var body io.Reader = res.Body
		if tc.zipped {
			reader, err := gzip.NewReader(res.Body)
			if err != nil {
				t.Fatal(err)
			}
			defer reader.Close()
			body = reader
		}
		if got, err := io.ReadAll(body); err != nil || string(got) != source {
			t.Fatalf("wrong content: %q %v", got, err)
		}
	}
}
