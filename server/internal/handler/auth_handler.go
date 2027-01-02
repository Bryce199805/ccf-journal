package handler

import (
	"database/sql"
	"log"
	"net/http"

	"ccf-directory/internal/middleware"
	"ccf-directory/internal/model"
	"ccf-directory/internal/repository"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
)

type AuthHandler struct {
	userRepo  *repository.UserRepo
	dummyHash []byte
}

func NewAuthHandler(userRepo *repository.UserRepo) *AuthHandler {
	dummyHash, _ := bcrypt.GenerateFromPassword([]byte("ccf-timing-guard-placeholder"), bcrypt.DefaultCost)
	return &AuthHandler{userRepo: userRepo, dummyHash: dummyHash}
}

func (h *AuthHandler) Register(c *gin.Context) {
	var req model.RegisterRequest
	if !bindJSON(c, &req) {
		return
	}
	if !model.ValidUsername(req.Username) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid username format"})
		return
	}
	deviceID := c.Query("device_id")
	if deviceID != "" && !model.ValidDeviceID(deviceID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid device_id"})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		internalError(c, "hash password", err)
		return
	}

	user, err := h.userRepo.Create(req.Username, string(hash), deviceID)
	if err == repository.ErrUsernameTaken {
		c.JSON(http.StatusConflict, gin.H{"error": "username already exists"})
		return
	}

	if err != nil {
		log.Printf("Failed to create account: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "registration failed"})
		return
	}

	token, err := middleware.GenerateToken(user.ID, user.Username)
	if err != nil {
		internalError(c, "generate register token", err)
		return
	}

	c.JSON(http.StatusOK, model.AuthResponse{Token: token, User: *user})
}

func (h *AuthHandler) Login(c *gin.Context) {
	var req model.LoginRequest
	if !bindJSON(c, &req) {
		return
	}
	deviceID := c.Query("device_id")
	if deviceID != "" && !model.ValidDeviceID(deviceID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid device_id"})
		return
	}

	user, err := h.userRepo.GetByUsername(req.Username)
	if err == sql.ErrNoRows {
		// Run a dummy bcrypt check so unknown usernames do not leak via response timing.
		_ = bcrypt.CompareHashAndPassword(h.dummyHash, []byte(req.Password))
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid credentials"})
		return
	}
	if err != nil {
		internalError(c, "login lookup", err)
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)); err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid credentials"})
		return
	}

	if deviceID != "" {
		if err := h.userRepo.MergeDeviceData(deviceID, user.ID); err != nil {
			log.Printf("Failed to merge device data: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "device data merge failed"})
			return
		}
	}

	token, err := middleware.GenerateToken(user.ID, user.Username)
	if err != nil {
		internalError(c, "generate login token", err)
		return
	}

	c.JSON(http.StatusOK, model.AuthResponse{Token: token, User: *user})
}

func (h *AuthHandler) Me(c *gin.Context) {
	userID := middleware.GetUserID(c)
	if userID == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "not authenticated"})
		return
	}

	user, err := h.userRepo.GetByID(*userID)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}
	if err != nil {
		internalError(c, "get current user", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"user": user})
}

func (h *AuthHandler) Logout(c *gin.Context) {
	middleware.RevokeContextToken(c)
	c.JSON(http.StatusOK, gin.H{"message": "logged out"})
}
