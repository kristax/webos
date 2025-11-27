package service

import (
	"webos/internal/domain"
	"webos/internal/repository"

	"gorm.io/gorm"
)

type SettingService struct {
	settingRepo     *repository.SettingRepository
	userSettingRepo *repository.UserSettingRepository
}

func NewSettingService(settingRepo *repository.SettingRepository, userSettingRepo *repository.UserSettingRepository) *SettingService {
	return &SettingService{
		settingRepo:     settingRepo,
		userSettingRepo: userSettingRepo,
	}
}

// GetAll 获取系统默认设置
func (s *SettingService) GetAll() ([]*domain.Setting, error) {
	return s.settingRepo.GetAll()
}

// GetByKey 获取系统默认设置
func (s *SettingService) GetByKey(key string) (*domain.Setting, error) {
	return s.settingRepo.GetByKey(key)
}

// GetMergedSettings 获取合并后的设置（系统设置 + 用户设置，用户设置优先）
func (s *SettingService) GetMergedSettings(userID uint) (map[string]string, error) {
	// 先获取系统默认设置
	systemSettings, err := s.settingRepo.GetAll()
	if err != nil {
		return nil, err
	}

	// 转换为map
	settingsMap := make(map[string]string)
	for _, setting := range systemSettings {
		settingsMap[setting.Key] = setting.Value
	}

	// 获取用户设置
	userSettings, err := s.userSettingRepo.GetByUserID(userID)
	if err != nil {
		// GetByUserID 使用 Find，不会返回 ErrRecordNotFound
		// 如果查询出错，返回错误
		return nil, err
	}

	// 用户设置覆盖系统设置
	for _, userSetting := range userSettings {
		settingsMap[userSetting.Key] = userSetting.Value
	}

	return settingsMap, nil
}

// SetUserSetting 设置用户设置（保存到 user_setting 表）
func (s *SettingService) SetUserSetting(userID uint, key, value, description string) error {
	setting := &domain.UserSetting{
		UserID:      userID,
		Key:         key,
		Value:       value,
		Description: description,
	}
	return s.userSettingRepo.Upsert(setting)
}

// BatchSetUserSettings 批量设置用户设置（保存到 user_setting 表）
func (s *SettingService) BatchSetUserSettings(userID uint, settings []map[string]string) error {
	for _, setting := range settings {
		key := setting["key"]
		value := setting["value"]
		description := setting["description"]

		userSetting := &domain.UserSetting{
			UserID:      userID,
			Key:         key,
			Value:       value,
			Description: description,
		}
		if err := s.userSettingRepo.Upsert(userSetting); err != nil {
			return err
		}
	}
	return nil
}

// DeleteUserSetting 删除用户设置
func (s *SettingService) DeleteUserSetting(userID uint, key string) error {
	return s.userSettingRepo.Delete(userID, key)
}

// Set 设置系统默认设置（保留用于系统初始化）
func (s *SettingService) Set(key, value, description string) error {
	setting := &domain.Setting{
		Key:         key,
		Value:       value,
		Description: description,
	}
	return s.settingRepo.Upsert(setting)
}

// Delete 删除系统默认设置（保留用于系统管理）
func (s *SettingService) Delete(key string) error {
	return s.settingRepo.Delete(key)
}

func (s *SettingService) InitDefaultSettings() error {
	defaultSettings := []*domain.Setting{
		{Key: "system.desktop.backdrop", Value: "", Description: "桌面壁纸URL"},
		{Key: "system.desktop.status-bar.height", Value: "30", Description: "桌面状态栏高度(px)"},
		{Key: "system.desktop.dock.height", Value: "56", Description: "桌面工具坞高度(px)"},
		{Key: "system.window.min-width", Value: "400", Description: "窗口最小宽度(px)"},
		{Key: "system.window.min-height", Value: "300", Description: "窗口最小高度(px)"},
		{Key: "system.desktop.icon.size", Value: "100", Description: "桌面图标大小(px)"},
		{Key: "system.dock.icon.size", Value: "40", Description: "工具坞图标大小(px)"},
	}

	for _, setting := range defaultSettings {
		// 检查设置是否已存在
		_, err := s.settingRepo.GetByKey(setting.Key)
		if err != nil {
			// 如果不存在（ErrRecordNotFound），则创建
			if err == gorm.ErrRecordNotFound {
				if err := s.settingRepo.Create(setting); err != nil {
					return err
				}
			} else {
				// 其他错误直接返回
				return err
			}
		}
		// 如果已存在，跳过，不覆盖用户已修改的设置
	}

	return nil
}
