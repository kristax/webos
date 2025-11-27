package domain

import (
	"time"

	"gorm.io/gorm"
)

type App struct {
	ID        uint           `gorm:"primarykey" json:"id"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`

	UserID   uint   `gorm:"uniqueIndex:idx_apps_user_key" json:"user_id"` // 关联用户ID，与key组成唯一索引（迁移后填充）
	Key      string `gorm:"uniqueIndex:idx_apps_user_key;not null" json:"key"`     // 与user_id组成唯一索引
	Name     string `gorm:"not null" json:"name"`                 // 可修改的名称
	Icon     string `json:"icon"`
	Category string `json:"category"`                             // builtin, iframe, code
	Code     string `gorm:"type:text" json:"code"`                // for code apps
	URL      string `json:"url"`                                  // for iframe apps
	X        int    `json:"x"`                                    // desktop position
	Y        int    `json:"y"`                                    // desktop position
}

