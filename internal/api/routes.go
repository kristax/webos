package api

import (
	"webos/internal/service"
	"webos/internal/util"
	"webos/pkg/config"

	"github.com/labstack/echo/v4"
)

func RegisterRoutes(e *echo.Echo, authService *service.AuthService, appService *service.AppService, settingService *service.SettingService, cfg *config.Config) {
	// 认证路由
	authGroup := e.Group("/api/auth")
	{
		authHandler := NewAuthHandler(authService)
		authGroup.POST("/login", authHandler.Login)
		authGroup.GET("/me", authHandler.Me, util.JWTMiddleware(authService, cfg))
	}

	// 应用路由
	appGroup := e.Group("/api/apps")
	appGroup.Use(util.JWTMiddleware(authService, cfg))
	{
		appHandler := NewAppHandler(appService)
		appGroup.GET("", appHandler.List)
		appGroup.GET("/:id", appHandler.Get)
		appGroup.POST("", appHandler.Create)
		appGroup.PUT("/:id", appHandler.Update)
		appGroup.DELETE("/:id", appHandler.Delete)
		appGroup.POST("/webpage-info", appHandler.GetWebPageInfo)
	}

	// 设置路由
	settingGroup := e.Group("/api/settings")
	settingGroup.Use(util.JWTMiddleware(authService, cfg))
	{
		settingHandler := NewSettingHandler(settingService)
		settingGroup.GET("", settingHandler.List)
		settingGroup.GET("/:key", settingHandler.Get)
		settingGroup.POST("", settingHandler.Set)
		settingGroup.POST("/batch", settingHandler.BatchSet)
		settingGroup.PUT("/:key", settingHandler.Set)
		settingGroup.DELETE("/:key", settingHandler.Delete)
	}
}

