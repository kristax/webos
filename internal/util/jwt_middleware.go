package util

import (
	"strings"

	"webos/internal/errors"
	"webos/internal/service"
	"webos/pkg/config"

	"github.com/labstack/echo/v4"
)

func JWTMiddleware(authService *service.AuthService, cfg *config.Config) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			authHeader := c.Request().Header.Get("Authorization")
			if authHeader == "" {
				return c.JSON(errors.ErrUnauthorized.Code, errors.ErrUnauthorized)
			}

			parts := strings.Split(authHeader, " ")
			if len(parts) != 2 || parts[0] != "Bearer" {
				return c.JSON(errors.ErrUnauthorized.Code, errors.ErrUnauthorized)
			}

			token := parts[1]
			userID, username, err := authService.ValidateToken(token)
			if err != nil {
				return c.JSON(errors.ErrUnauthorized.Code, errors.ErrUnauthorized)
			}

			c.Set("user_id", userID)
			c.Set("username", username)

			return next(c)
		}
	}
}
