package domain

import (
	"time"

	"gorm.io/gorm"
)

type UserSetting struct {
	ID        uint           `gorm:"primarykey" json:"id"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`

	UserID      uint   `gorm:"uniqueIndex:idx_user_settings_user_key;not null" json:"user_id"` // 关联用户ID，与key组成联合唯一索引
	Key         string `gorm:"uniqueIndex:idx_user_settings_user_key;not null" json:"key"`     // 与user_id组成联合唯一索引
	Value       string `gorm:"type:text" json:"value"`
	Description string `json:"description"`
}
