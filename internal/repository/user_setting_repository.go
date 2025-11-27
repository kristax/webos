package repository

import (
	"webos/internal/domain"

	"gorm.io/gorm"
)

type UserSettingRepository struct {
	db *gorm.DB
}

func NewUserSettingRepository(db *gorm.DB) *UserSettingRepository {
	return &UserSettingRepository{db: db}
}

func (r *UserSettingRepository) Create(setting *domain.UserSetting) error {
	return r.db.Create(setting).Error
}

func (r *UserSettingRepository) GetByUserID(userID uint) ([]*domain.UserSetting, error) {
	var settings []*domain.UserSetting
	if err := r.db.Where("user_id = ?", userID).Find(&settings).Error; err != nil {
		return nil, err
	}
	return settings, nil
}

func (r *UserSettingRepository) GetByUserIDAndKey(userID uint, key string) (*domain.UserSetting, error) {
	var setting domain.UserSetting
	if err := r.db.Where("user_id = ? AND key = ?", userID, key).First(&setting).Error; err != nil {
		return nil, err
	}
	return &setting, nil
}

func (r *UserSettingRepository) Update(setting *domain.UserSetting) error {
	return r.db.Save(setting).Error
}

func (r *UserSettingRepository) Upsert(setting *domain.UserSetting) error {
	var existing domain.UserSetting
	err := r.db.Where("user_id = ? AND key = ?", setting.UserID, setting.Key).First(&existing).Error

	if err != nil {
		if err == gorm.ErrRecordNotFound {
			return r.db.Create(setting).Error
		}
		return err
	}

	setting.ID = existing.ID
	return r.db.Save(setting).Error
}

func (r *UserSettingRepository) Delete(userID uint, key string) error {
	return r.db.Where("user_id = ? AND key = ?", userID, key).Delete(&domain.UserSetting{}).Error
}

