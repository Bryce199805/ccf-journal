package handler

import (
	"net/http"

	"ccf-directory/internal/middleware"
	"ccf-directory/internal/model"
	"ccf-directory/internal/repository"

	"github.com/gin-gonic/gin"
)

func (h *Handler) UpsertNote(c *gin.Context) {
	var req model.NoteRequest
	if !bindJSON(c, &req) {
		return
	}

	userID := middleware.GetUserID(c)
	if !validateGuestDevice(c, userID, req.DeviceID, true) {
		return
	}
	if err := model.ValidateNoteText(req.Content, req.Base); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.noteRepo.Save(req.DeviceID, userID, req.EntryID, req.Content, req.Base); err != nil {
		if err == repository.ErrStaleNote {
			c.JSON(http.StatusConflict, gin.H{"error": "备注已在其他页面更改"})
			return
		}
		internalError(c, "save note", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "saved"})
}

func (h *Handler) DeleteNote(c *gin.Context) {
	var req model.NoteRequest
	if !bindJSON(c, &req) {
		return
	}

	userID := middleware.GetUserID(c)
	if !validateGuestDevice(c, userID, req.DeviceID, true) {
		return
	}
	if err := model.ValidateNoteText("", req.Base); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.noteRepo.Save(req.DeviceID, userID, req.EntryID, "", req.Base); err != nil {
		if err == repository.ErrStaleNote {
			c.JSON(http.StatusConflict, gin.H{"error": "备注已在其他页面更改"})
			return
		}
		internalError(c, "delete note", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "deleted"})
}

func (h *Handler) ListNotes(c *gin.Context) {
	deviceID := c.Query("device_id")
	userID := middleware.GetUserID(c)

	if userID != nil {
		items, err := h.noteRepo.ListByUserID(*userID)
		if err != nil {
			internalError(c, "list user notes", err)
			return
		}
		if items == nil {
			items = []model.NoteItem{}
		}
		c.JSON(http.StatusOK, gin.H{"notes": items})
		return
	}

	if !validateGuestDevice(c, userID, deviceID, true) {
		return
	}

	items, err := h.noteRepo.ListByDeviceID(deviceID)
	if err != nil {
		internalError(c, "list device notes", err)
		return
	}

	if items == nil {
		items = []model.NoteItem{}
	}
	c.JSON(http.StatusOK, gin.H{"notes": items})
}
