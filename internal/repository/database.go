package repository

import (
	"fmt"

	"webos/pkg/config"

	"gorm.io/driver/mysql"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
	_ "modernc.org/sqlite"

	"webos/internal/domain"
)

func InitDB(cfg *config.Config) (*gorm.DB, error) {
	var dialector gorm.Dialector

	switch cfg.Database.Type {
	case "sqlite":
		// 使用纯 Go 的 SQLite 驱动（不需要 CGO）
		// modernc.org/sqlite 注册为 "sqlite" 驱动名
		dialector = sqlite.Dialector{
			DriverName: "sqlite", // 使用 modernc.org/sqlite 驱动
			DSN:        cfg.Database.DSN,
		}
	case "mysql":
		dialector = mysql.Open(cfg.Database.DSN)
	default:
		return nil, fmt.Errorf("unsupported database type: %s", cfg.Database.Type)
	}

	db, err := gorm.Open(dialector, &gorm.Config{
		Logger: logger.Default.LogMode(logger.Info),
	})
	if err != nil {
		return nil, fmt.Errorf("failed to connect database: %w", err)
	}

	// 自动迁移
	if err := db.AutoMigrate(&domain.User{}, &domain.App{}, &domain.Setting{}, &domain.UserSetting{}); err != nil {
		return nil, fmt.Errorf("failed to migrate database: %w", err)
	}

	return db, nil
}
