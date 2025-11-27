package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"webos/internal/api"
	"webos/internal/repository"
	"webos/internal/service"
	"webos/pkg/config"

	"github.com/go-kid/ioc"
	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
)

func main() {
	// 加载配置
	cfg, err := config.Load("config/config.yaml")
	if err != nil {
		log.Fatalf("Failed to load config: %v", err)
	}

	// 初始化数据库
	db, err := repository.InitDB(cfg)
	if err != nil {
		log.Fatalf("Failed to init database: %v", err)
	}

	// 注册到IOC容器（可选，用于依赖注入）
	ioc.Register(cfg, db)

	// 创建Repository
	userRepo := repository.NewUserRepository(db)
	appRepo := repository.NewAppRepository(db)
	settingRepo := repository.NewSettingRepository(db)
	userSettingRepo := repository.NewUserSettingRepository(db)
	ioc.Register(userRepo, appRepo, settingRepo, userSettingRepo)

	// 创建Service
	authService := service.NewAuthService(userRepo, cfg)
	appService := service.NewAppService(appRepo)
	settingService := service.NewSettingService(settingRepo, userSettingRepo)
	ioc.Register(authService, appService, settingService)

	// 初始化默认用户
	if err := authService.InitDefaultUser(); err != nil {
		log.Printf("Warning: Failed to init default user: %v", err)
	}

	// 初始化默认设置
	if err := settingService.InitDefaultSettings(); err != nil {
		log.Printf("Warning: Failed to init default settings: %v", err)
	}

	// 创建Echo实例
	e := echo.New()
	e.Use(middleware.Logger())
	e.Use(middleware.Recover())
	e.Use(middleware.CORS())

	// 静态文件服务
	e.Static("/static", "web/static")
	e.File("/", "web/index.html")

	// 注册路由
	api.RegisterRoutes(e, authService, appService, settingService, cfg)

	// 启动服务器
	addr := fmt.Sprintf("%s:%d", cfg.Server.Host, cfg.Server.Port)

	go func() {
		if err := e.Start(addr); err != nil {
			log.Fatalf("Failed to start server: %v", err)
		}
	}()

	log.Printf("Server started on %s", addr)

	// 优雅关闭
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, os.Interrupt, syscall.SIGTERM)
	<-quit

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := e.Shutdown(ctx); err != nil {
		log.Fatalf("Server shutdown error: %v", err)
	}

	log.Println("Server stopped")
}
