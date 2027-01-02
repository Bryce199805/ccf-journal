package handler

import (
	"database/sql"
	"net/http"
	"strings"

	"ccf-directory/internal/middleware"
	"ccf-directory/internal/model"
	"ccf-directory/internal/repository"

	"github.com/gin-gonic/gin"
)

type Handler struct {
	CatalogStale bool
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

func bindListQuery(c *gin.Context) *model.ListQuery {
	q := &model.ListQuery{
		Page:    1,
		PerPage: 20,
		Sort:    "",
		Order:   "",
	}

	if err := c.ShouldBindQuery(q); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return nil
	}

	if q.AbbrOnly && strings.TrimSpace(q.Q) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "abbr_only requires a search term"})
		return nil
	}
	q.CASSubject = strings.TrimSpace(q.CASSubject)
	if q.CASSubjectZone != "" {
		zones := q.CASSubjectZones()
		if q.CASSubject == "" || len(zones) == 0 || len(zones) > 4 || strings.Join(zones, ",") != q.CASSubjectZone {
			c.JSON(http.StatusBadRequest, gin.H{"error": "expected a CAS subject and one or more subject zones"})
			return nil
		}
		for _, zone := range zones {
			if zone != "1区" && zone != "2区" && zone != "3区" && zone != "4区" {
				c.JSON(http.StatusBadRequest, gin.H{"error": "invalid CAS subject zone"})
				return nil
			}
		}
	}
	if q.IFReview == "missing" && (q.MinIF != nil || q.MaxIF != nil) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "missing IF cannot be combined with an IF range"})
		return nil
	}
	if (q.MinIF != nil && q.MaxIF != nil && *q.MinIF > *q.MaxIF) ||
		(q.MinArticles != nil && q.MaxArticles != nil && *q.MinArticles > *q.MaxArticles) ||
		(q.MinSelf != nil && q.MaxSelf != nil && *q.MinSelf > *q.MaxSelf) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid filter range"})
		return nil
	}

	// Inject user_id from JWT if available
	q.UserID = middleware.GetUserID(c)

	return q
}

// ListEntries returns paginated list of entries with filters
func (h *Handler) ListEntries(c *gin.Context) {
	q := bindListQuery(c)
	if q == nil {
		return
	}
	items, total, err := h.entryRepo.List(q)
	if err == repository.ErrOwnerRequired {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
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

// GetEntry accepts stable journal serials and legacy numeric links.
func (h *Handler) GetEntry(c *gin.Context) {
	entry, err := h.entryRepo.GetByRef(c.Param("id"))
	if err != nil {
		switch err {
		case repository.ErrInvalidEntryRef:
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		case repository.ErrAmbiguousEntryRef:
			c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
		case sql.ErrNoRows:
			c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
		default:
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		}
		return
	}

	// Check if favorite
	isFav := false
	deviceID := c.Query("device_id")
	userID := middleware.GetUserID(c)
	if deviceID != "" || userID != nil {
		isFav, _ = h.favoriteRepo.IsFavorite(deviceID, userID, entry.ID)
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
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	stats.CatalogStale = h.CatalogStale
	c.JSON(http.StatusOK, stats)
}

// AddFavorite adds an entry to favorites
func (h *Handler) AddFavorite(c *gin.Context) {
	var req model.FavoriteRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID := middleware.GetUserID(c)
	if userID == nil && req.DeviceID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "device_id or auth required"})
		return
	}
	tags := req.Tags
	if tags == nil {
		tags = []string{}
	}

	if err := h.favoriteRepo.Add(req.DeviceID, userID, req.EntryID, tags); err != nil {
		if err == repository.ErrStaleTag {
			c.JSON(http.StatusConflict, gin.H{"error": "标签已变更，请刷新后重试"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "added"})
}

// RemoveFavorite removes an entry from favorites
func (h *Handler) RemoveFavorite(c *gin.Context) {
	var req model.FavoriteRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID := middleware.GetUserID(c)
	if userID == nil && req.DeviceID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "device_id or auth required"})
		return
	}
	if err := h.favoriteRepo.Remove(req.DeviceID, userID, req.EntryID, req.Tags); err != nil {
		if err == repository.ErrStaleTag {
			c.JSON(http.StatusConflict, gin.H{"error": "收藏标签已变更，请重新确认"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "removed"})
}

// ListFavorites returns list of favorite entry IDs for a device
func (h *Handler) ListFavorites(c *gin.Context) {
	deviceID := c.Query("device_id")
	userID := middleware.GetUserID(c)

	if deviceID == "" && userID == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "device_id or auth required"})
		return
	}

	ids, err := h.favoriteRepo.ListEntryIDs(deviceID, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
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
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID := middleware.GetUserID(c)
	if userID == nil && req.DeviceID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "device_id or auth required"})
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
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "updated"})
}

func (h *Handler) UpdateSubmission(c *gin.Context) {
	var req struct {
		EntryID  int     `json:"entry_id" binding:"required,min=1"`
		DeviceID string  `json:"device_id"`
		Status   *string `json:"status" binding:"required"`
	}
	userID := middleware.GetUserID(c)
	if err := c.ShouldBindJSON(&req); err != nil || (userID == nil && req.DeviceID == "") {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid submission request"})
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
		c.JSON(http.StatusInternalServerError, gin.H{"error": "update failed"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "updated"})
}

// RegisterRoutes registers all API routes
func (h *Handler) RegisterRoutes(api *gin.RouterGroup) {
	api.GET("/entries", h.ListEntries)
	api.GET("/entries/export", h.ExportResults)
	api.GET("/entries/:id", h.GetEntry)
	api.GET("/stats", h.GetStats)
	api.POST("/favorites", h.AddFavorite)
	api.DELETE("/favorites", h.RemoveFavorite)
	api.GET("/favorites", h.ListFavorites)
	api.GET("/favorites/export", h.ExportFavorites)
	api.PUT("/favorites/tags", h.UpdateFavoriteTags)
	api.PUT("/favorites/status", h.UpdateSubmission)

	api.GET("/notes", h.ListNotes)
	api.PUT("/notes", h.UpsertNote)
	api.DELETE("/notes", h.DeleteNote)

	api.GET("/tags", h.ListTags)
	api.POST("/tags", h.CreateTag)
	api.PUT("/tags/:id", h.UpdateTag)
	api.DELETE("/tags/:id", h.DeleteTag)

	api.POST("/auth/register", h.authHandler.Register)
	api.POST("/auth/login", h.authHandler.Login)
	api.POST("/auth/logout", h.authHandler.Logout)
	api.GET("/auth/me", h.authHandler.Me)
}
