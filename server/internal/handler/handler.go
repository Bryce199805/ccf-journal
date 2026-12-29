package handler

import (
	"database/sql"
	"log"
	"net/http"
	"strconv"
	"time"

	"ccf-directory/internal/middleware"
	"ccf-directory/internal/model"
	"ccf-directory/internal/repository"

	"github.com/gin-gonic/gin"
)

func bindJSON(c *gin.Context, dst any) bool {
	if err := c.ShouldBindJSON(dst); err != nil {
		if middleware.IsMaxBytesError(err) {
			c.JSON(http.StatusRequestEntityTooLarge, gin.H{"error": "request body too large"})
		} else {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request"})
		}
		return false
	}
	return true
}

func internalError(c *gin.Context, op string, err error) {
	log.Printf("%s: %v", op, err)
	c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
}

func validateGuestDevice(c *gin.Context, userID *int, deviceID string, required bool) bool {
	if userID != nil {
		return true
	}
	if deviceID == "" {
		if required {
			c.JSON(http.StatusBadRequest, gin.H{"error": "device_id or auth required"})
			return false
		}
		return true
	}
	if !model.ValidDeviceID(deviceID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid device_id"})
		return false
	}
	return true
}

type Handler struct {
	entryRepo    *repository.EntryRepo
	favoriteRepo *repository.FavoriteRepo
	noteRepo     *repository.NoteRepo
	tagRepo      *repository.TagRepo
	userRepo     *repository.UserRepo
	authHandler  *AuthHandler
}

func New(db *sql.DB) *Handler {
	favRepo := repository.NewFavoriteRepo(db)
	noteRepo := repository.NewNoteRepo(db)
	tagRepo := repository.NewTagRepo(db)
	userRepo := repository.NewUserRepo(db)

	return &Handler{
		entryRepo:    repository.NewEntryRepo(db),
		favoriteRepo: favRepo,
		noteRepo:     noteRepo,
		tagRepo:      tagRepo,
		userRepo:     userRepo,
		authHandler:  NewAuthHandler(userRepo),
	}
}

// ListEntries returns paginated list of entries with filters
func (h *Handler) ListEntries(c *gin.Context) {
	q := &model.ListQuery{
		Page:    1,
		PerPage: 20,
		Sort:    "",
		Order:   "",
	}

	if err := c.ShouldBindQuery(q); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid query parameters"})
		return
	}

	if (q.MinIF != nil && q.MaxIF != nil && *q.MinIF > *q.MaxIF) ||
		(q.MinArticles != nil && q.MaxArticles != nil && *q.MinArticles > *q.MaxArticles) ||
		(q.MinSelf != nil && q.MaxSelf != nil && *q.MinSelf > *q.MaxSelf) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid filter range"})
		return
	}

	// Inject user_id from JWT if available
	q.UserID = middleware.GetUserID(c)
	if !validateGuestDevice(c, q.UserID, q.DeviceID, q.Favorites) {
		return
	}

	items, total, err := h.entryRepo.List(q)
	if err == repository.ErrFavoriteOwnerRequired {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err != nil {
		internalError(c, "list entries", err)
		return
	}

	totalPages := int(total) / q.PerPage
	if int(total)%q.PerPage > 0 {
		totalPages++
	}

	if items == nil {
		items = []model.EntryListItem{}
	}

	c.JSON(http.StatusOK, model.PaginatedResponse{
		Data:       items,
		Total:      total,
		Page:       q.Page,
		PerPage:    q.PerPage,
		TotalPages: totalPages,
	})
}

// GetEntry returns a single entry by ID
func (h *Handler) GetEntry(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid id"})
		return
	}

	entry, err := h.entryRepo.GetByID(id)
	if err != nil {
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
			return
		}
		internalError(c, "get entry", err)
		return
	}

	// Check if favorite
	isFav := false
	deviceID := c.Query("device_id")
	userID := middleware.GetUserID(c)
	if !validateGuestDevice(c, userID, deviceID, false) {
		return
	}
	if deviceID != "" || userID != nil {
		isFav, _ = h.favoriteRepo.IsFavorite(deviceID, userID, id)
	}

	c.JSON(http.StatusOK, gin.H{
		"entry":       entry,
		"is_favorite": isFav,
	})
}

// GetStats returns database statistics
func (h *Handler) GetStats(c *gin.Context) {
	stats, err := h.entryRepo.GetStats()
	if err != nil {
		internalError(c, "get stats", err)
		return
	}
	c.JSON(http.StatusOK, stats)
}

// AddFavorite adds an entry to favorites
func (h *Handler) AddFavorite(c *gin.Context) {
	var req model.FavoriteRequest
	if !bindJSON(c, &req) {
		return
	}

	userID := middleware.GetUserID(c)
	if !validateGuestDevice(c, userID, req.DeviceID, true) {
		return
	}
	tags := req.Tags
	if tags == nil {
		tags = []string{}
	}
	if err := model.ValidateTags(tags); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.favoriteRepo.Add(req.DeviceID, userID, req.EntryID, tags); err != nil {
		if err == repository.ErrStaleTag {
			c.JSON(http.StatusConflict, gin.H{"error": "标签已变更，请刷新后重试"})
			return
		}
		internalError(c, "add favorite", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "added"})
}

// RemoveFavorite removes an entry from favorites
func (h *Handler) RemoveFavorite(c *gin.Context) {
	var req model.FavoriteRequest
	if !bindJSON(c, &req) {
		return
	}

	userID := middleware.GetUserID(c)
	if !validateGuestDevice(c, userID, req.DeviceID, true) {
		return
	}
	if len(req.Tags) > 0 {
		if err := model.ValidateTags(req.Tags); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
	}
	if err := h.favoriteRepo.Remove(req.DeviceID, userID, req.EntryID, req.Tags); err != nil {
		if err == repository.ErrStaleTag {
			c.JSON(http.StatusConflict, gin.H{"error": "收藏标签已变更，请重新确认"})
			return
		}
		internalError(c, "remove favorite", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "removed"})
}

// ListFavorites returns list of favorite entry IDs for a device
func (h *Handler) ListFavorites(c *gin.Context) {
	deviceID := c.Query("device_id")
	userID := middleware.GetUserID(c)

	if !validateGuestDevice(c, userID, deviceID, true) {
		return
	}

	ids, err := h.favoriteRepo.ListEntryIDs(deviceID, userID)
	if err != nil {
		internalError(c, "list favorites", err)
		return
	}

	if ids == nil {
		ids = []int{}
	}

	c.JSON(http.StatusOK, gin.H{"entry_ids": ids})
}

// UpdateFavoriteTags updates the tags for a favorite entry
func (h *Handler) UpdateFavoriteTags(c *gin.Context) {
	var req model.UpdateFavoriteTagsRequest
	if !bindJSON(c, &req) {
		return
	}

	userID := middleware.GetUserID(c)
	if !validateGuestDevice(c, userID, req.DeviceID, true) {
		return
	}
	if err := model.ValidateTags(req.Tags); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	err := h.favoriteRepo.UpdateTags(req.DeviceID, userID, req.EntryID, req.Tags)
	if err == repository.ErrStaleTag {
		c.JSON(http.StatusConflict, gin.H{"error": "标签已变更，请刷新后重试"})
		return
	}
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "favorite not found"})
		return
	}
	if err != nil {
		internalError(c, "update favorite tags", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "updated"})
}

func (h *Handler) UpdateSubmission(c *gin.Context) {
	var req struct {
		EntryID  int     `json:"entry_id" binding:"required,min=1"`
		DeviceID string  `json:"device_id" binding:"max=64"`
		Status   *string `json:"status" binding:"required"`
	}
	userID := middleware.GetUserID(c)
	if !bindJSON(c, &req) {
		return
	}
	if !validateGuestDevice(c, userID, req.DeviceID, true) {
		return
	}
	switch *req.Status {
	case "", "待投稿", "已投稿", "审稿中", "返修", "录用", "拒稿":
	default:
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid submission status"})
		return
	}
	err := h.favoriteRepo.UpdateSubmission(req.DeviceID, userID, req.EntryID, *req.Status)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "favorite journal or submission not found"})
		return
	}
	if err != nil {
		internalError(c, "update submission", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "updated"})
}

// RegisterRoutes registers all API routes with tiered per-IP rate limiting.
func (h *Handler) RegisterRoutes(api *gin.RouterGroup) {
	authLimit := middleware.NewRateLimiter(10, time.Minute).Middleware()
	writeLimit := middleware.NewRateLimiter(40, time.Minute).Middleware()
	readLimit := middleware.NewRateLimiter(180, time.Minute).Middleware()

	api.GET("/entries", readLimit, h.ListEntries)
	api.GET("/entries/:id", readLimit, h.GetEntry)
	api.GET("/stats", readLimit, h.GetStats)
	api.POST("/favorites", writeLimit, h.AddFavorite)
	api.DELETE("/favorites", writeLimit, h.RemoveFavorite)
	api.GET("/favorites", readLimit, h.ListFavorites)
	api.GET("/favorites/export", writeLimit, h.ExportFavorites)
	api.PUT("/favorites/tags", writeLimit, h.UpdateFavoriteTags)
	api.PUT("/favorites/status", writeLimit, h.UpdateSubmission)

	api.GET("/notes", readLimit, h.ListNotes)
	api.PUT("/notes", writeLimit, h.UpsertNote)
	api.DELETE("/notes", writeLimit, h.DeleteNote)

	api.GET("/tags", readLimit, h.ListTags)
	api.POST("/tags", writeLimit, h.CreateTag)
	api.PUT("/tags/:id", writeLimit, h.UpdateTag)
	api.DELETE("/tags/:id", writeLimit, h.DeleteTag)

	api.POST("/auth/register", authLimit, h.authHandler.Register)
	api.POST("/auth/login", authLimit, h.authHandler.Login)
	api.POST("/auth/logout", readLimit, h.authHandler.Logout)
	api.GET("/auth/me", readLimit, h.authHandler.Me)
}
