package main

import (
	"database/sql"
	"fmt"
	"log"
	"os"
	"path/filepath"

	dbpkg "ccf-directory/db"
	"ccf-directory/internal/handler"
	"ccf-directory/internal/middleware"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	_ "github.com/mattn/go-sqlite3"
)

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

	// Open database
	db, err := sql.Open("sqlite3", dbPath+"?_journal_mode=WAL&_foreign_keys=1")
	if err != nil {
		log.Fatalf("Failed to open database: %v", err)
	}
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

	// Setup Gin
	r := gin.Default()
	r.GET("/ready", func(c *gin.Context) {
		var available bool
		if err := db.QueryRow("SELECT EXISTS(SELECT 1 FROM entries WHERE type='journal' AND is_ccf=1)").Scan(&available); err != nil || !available {
			c.Status(503)
			return
		}
		c.Status(200)
	})

	// CORS
	r.Use(cors.New(cors.Config{
		AllowOrigins:  []string{"*"},
		AllowMethods:  []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders:  []string{"Origin", "Content-Type", "Authorization"},
		ExposeHeaders: []string{"Content-Length"},
	}))

	// API routes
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
	log.Printf("Server starting at http://localhost%s", addr)
	log.Printf("Frontend dir: %s", frontendDir)
	log.Printf("Database: %s", dbPath)
	if err := r.Run(addr); err != nil {
		log.Fatalf("Server failed: %v", err)
	}
}
