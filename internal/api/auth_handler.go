package api

import (
	"net/http"

	"webos/internal/errors"
	"webos/internal/service"
	"webos/pkg/dto"

	"github.com/labstack/echo/v4"
)

type AuthHandler struct {
	authService *service.AuthService
}

func NewAuthHandler(authService *service.AuthService) *AuthHandler {
	return &AuthHandler{
		authService: authService,
	}
}

func (h *AuthHandler) Login(c echo.Context) error {
	var req dto.LoginRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(errors.ErrBadRequest.Code, errors.NewBadRequest("Invalid request"))
	}

	token, err := h.authService.Login(req.Username, req.Password)
	if err != nil {
		return c.JSON(errors.ErrUnauthorized.Code, errors.NewUnauthorized("Invalid credentials"))
	}

	return c.JSON(http.StatusOK, dto.LoginResponse{Token: token})
}

func (h *AuthHandler) Me(c echo.Context) error {
	userID := c.Get("user_id").(uint)
	username := c.Get("username").(string)

	return c.JSON(http.StatusOK, dto.AuthResponse{
		UserID:   userID,
		Username: username,
	})
}

