package handler

import (
	"database/sql"
	"net/http"
	"strconv"

	"ccf-directory/internal/middleware"
	"ccf-directory/internal/model"
	"ccf-directory/internal/repository"

	"github.com/gin-gonic/gin"
)

func (h *Handler) ListTags(c *gin.Context) {
	deviceID := c.Query("device_id")
	userID := middleware.GetUserID(c)

	if userID != nil {
		tags, err := h.tagRepo.ListByUserID(*userID)
		if err != nil {
			internalError(c, "list user tags", err)
			return
		}
		if tags == nil {
			tags = []model.Tag{}
		}
		c.JSON(http.StatusOK, gin.H{"tags": tags})
		return
	}

	if !validateGuestDevice(c, userID, deviceID, true) {
		return
	}

	tagDefs, err := h.tagRepo.AggregateTagsFromFavorites(deviceID)
	if err != nil {
		internalError(c, "list device tags", err)
		return
	}
	if tagDefs == nil {
		tagDefs = []model.TagDef{}
	}
	c.JSON(http.StatusOK, gin.H{"tags": tagDefs})
}

func (h *Handler) CreateTag(c *gin.Context) {
	userID := middleware.GetUserID(c)
	if userID == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "authentication required"})
		return
	}

	var req model.CreateTagRequest
	if !bindJSON(c, &req) {
		return
	}
	if err := model.ValidateTags([]string{req.Name}); err != nil || !model.ValidTagColor(req.Color) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid tag"})
		return
	}

	tag, err := h.tagRepo.Create(*userID, req.Name, req.Color)
	if err != nil {
		c.JSON(http.StatusConflict, gin.H{"error": "tag already exists"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"tag": tag})
}

func (h *Handler) UpdateTag(c *gin.Context) {
	userID := middleware.GetUserID(c)
	if userID == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "authentication required"})
		return
	}

	tagID, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid tag id"})
		return
	}

	var req model.UpdateTagRequest
	if !bindJSON(c, &req) {
		return
	}
	if err := model.ValidateTags([]string{req.Name}); err != nil || !model.ValidTagColor(req.Color) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid tag"})
		return
	}

	tag, err := h.tagRepo.Update(*userID, tagID, req.Name, req.Color)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "tag not found"})
		return
	}
	if err != nil {
		internalError(c, "update tag", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"tag": tag})
}

func (h *Handler) DeleteTag(c *gin.Context) {
	userID := middleware.GetUserID(c)
	if userID == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "authentication required"})
		return
	}

	tagID, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid tag id"})
		return
	}

	err = h.tagRepo.Delete(*userID, tagID)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "tag not found"})
		return
	}
	if err == repository.ErrTagInUse {
		c.JSON(http.StatusConflict, gin.H{"error": "标签正在使用中，请先移除所有条目上的该标签"})
		return
	}
	if err != nil {
		internalError(c, "delete tag", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "deleted"})
}
