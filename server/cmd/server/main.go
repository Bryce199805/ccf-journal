package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	dbpkg "ccf-directory/db"
	"ccf-directory/internal/handler"
	"ccf-directory/internal/middleware"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	_ "github.com/mattn/go-sqlite3"
)

func parseAllowedOrigins(raw string) []string {
	var origins []string
	for _, part := range strings.Split(raw, ",") {
		if origin := strings.TrimSpace(part); origin != "" {
			origins = append(origins, origin)
		}
	}
	return origins
}

func main() {
	dbPath := os.Getenv("DB_PATH")
	if dbPath == "" {
		dbPath = "./data/ccf.db"
	}
	schemaPath := os.Getenv("SCHEMA_PATH")
	if schemaPath == "" {
		schemaPath = "./db/schema.sql"
	}
	if len(os.Args) > 1 && os.Args[1] == "verify-catalog" {
		var digest string
		var err error
		switch {
		case len(os.Args) == 3:
			digest, err = dbpkg.CheckRelease(os.Args[2])
		case len(os.Args) == 4 && os.Args[3] == "--against-current":
			log.Print("Testing catalog import on an in-memory copy")
			digest, err = dbpkg.CheckReleaseAgainst(os.Args[2], dbPath, schemaPath)
		default:
			log.Fatal("usage: ccf-server verify-catalog FILE [--against-current]")
		}
		if err != nil {
			log.Fatalf("Invalid catalog: %v", err)
		}
		fmt.Println(digest)
		return
	}
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	frontendDir := os.Getenv("FRONTEND_DIR")
	if frontendDir == "" {
		frontendDir = "./frontend"
	}

	// Ensure data directory exists
	dataDir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dataDir, 0755); err != nil {
		log.Fatalf("Failed to create data directory: %v", err)
	}
	if err := middleware.InitializeJWTSecret(); err != nil {
		log.Fatalf("Failed to initialize authentication secret: %v", err)
	}

	// Open database with WAL mode, foreign keys, busy timeout, and immediate write locks.
	db, err := sql.Open("sqlite3", dbPath+"?_journal_mode=WAL&_foreign_keys=1&_busy_timeout=5000&_synchronous=NORMAL&_txlock=immediate")
	if err != nil {
		log.Fatalf("Failed to open database: %v", err)
	}
	db.SetMaxOpenConns(16)
	db.SetMaxIdleConns(8)
	defer db.Close()

	// Run schema
	schemaSQL, err := os.ReadFile(schemaPath)
	if err != nil {
		log.Fatalf("Failed to read schema: %v", err)
	}
	if err := dbpkg.Migrate(db, string(schemaSQL)); err != nil {
		log.Fatalf("Failed to initialize schema: %v", err)
	}
	log.Println("Database initialized")

	// Import data if available
	importPath := os.Getenv("IMPORT_PATH")
	if importPath == "" {
		importPath = "./db/import_data.json"
	}
	catalog, syncErr := dbpkg.SyncCatalog(db, importPath, os.Getenv("CATALOG_RELEASE_PATH"))
	if syncErr != nil {
		var available bool
		if queryErr := db.QueryRow("SELECT EXISTS(SELECT 1 FROM entries WHERE type='journal' AND is_ccf=1)").Scan(&available); queryErr != nil || !available {
			log.Fatalf("Cannot initialize catalog: %v", syncErr)
		}
		log.Printf("Catalog update failed; serving previous catalog: %v", syncErr)
	} else if catalog.Active != nil {
		log.Printf("Active catalog %s (%d journals)", catalog.Active.SHA256, catalog.Active.Counts.Journals)
	}

	// Setup Gin with restricted trusted proxies and security headers
	r := gin.New()
	r.Use(gin.Logger(), gin.Recovery())
	if err := middleware.ConfigureTrustedProxies(r); err != nil {
		log.Fatalf("Failed to configure trusted proxies: %v", err)
	}

	scriptHashes := middleware.ExtractInlineScriptHashes(filepath.Join(frontendDir, "index.html"))
	r.Use(middleware.SecurityHeadersMiddleware(scriptHashes...))

	r.GET("/ready", func(c *gin.Context) {
		var available bool
		if err := db.QueryRow("SELECT EXISTS(SELECT 1 FROM entries WHERE type='journal' AND is_ccf=1)").Scan(&available); err != nil || !available {
			c.Status(503)
			return
		}
		c.Status(200)
	})

	// Explicit opt-in CORS (same-origin deployments require no wildcard CORS header)
	if origins := parseAllowedOrigins(os.Getenv("CORS_ALLOWED_ORIGINS")); len(origins) > 0 {
		r.Use(cors.New(cors.Config{
			AllowOrigins:  origins,
			AllowMethods:  []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
			AllowHeaders:  []string{"Origin", "Content-Type", "Authorization"},
			ExposeHeaders: []string{"Content-Length"},
		}))
	}

	// API routes with 64 KiB body limit and JWT authentication
	h := handler.New(db)
	h.CatalogStale = syncErr != nil
	r.GET("/api/catalog/status", func(c *gin.Context) {
		c.Header("Cache-Control", "no-store")
		status := 200
		if syncErr != nil {
			status = 503
		}
		c.JSON(status, catalog)
	})
	api := r.Group("/api")
	api.Use(middleware.BodyLimitMiddleware(64 << 10))
	api.Use(middleware.AuthMiddleware())
	h.RegisterRoutes(api)

	// Serve frontend static files (Vite build output)
	registerAssets(r, filepath.Join(frontendDir, "assets"))
	r.StaticFile("/", filepath.Join(frontendDir, "index.html"))
	r.StaticFile("/favicon.svg", filepath.Join(frontendDir, "favicon.svg"))
	r.StaticFile("/favicon.ico", filepath.Join(frontendDir, "favicon.ico"))
	r.StaticFile("/apple-touch-icon.png", filepath.Join(frontendDir, "apple-touch-icon.png"))

	// SPA fallback for unknown routes
	r.NoRoute(func(c *gin.Context) {
		c.File(filepath.Join(frontendDir, "index.html"))
	})

	addr := fmt.Sprintf(":%s", port)
	srv := &http.Server{
		Addr:              addr,
		Handler:           r,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    1 << 16,
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	go func() {
		log.Printf("Server starting at http://localhost%s", addr)
		log.Printf("Frontend dir: %s", frontendDir)
		log.Printf("Database: %s", dbPath)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("Server failed: %v", err)
		}
	}()

	<-ctx.Done()
	log.Println("Shutting down server...")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Printf("Server shutdown error: %v", err)
	}
}
