package repository

import (
	"webos/internal/domain"

	"gorm.io/gorm"
)

type SettingRepository struct {
	db *gorm.DB
}

func NewSettingRepository(db *gorm.DB) *SettingRepository {
	return &SettingRepository{db: db}
}

func (r *SettingRepository) Create(setting *domain.Setting) error {
	return r.db.Create(setting).Error
}

func (r *SettingRepository) GetAll() ([]*domain.Setting, error) {
	var settings []*domain.Setting
	if err := r.db.Find(&settings).Error; err != nil {
		return nil, err
	}
	return settings, nil
}

func (r *SettingRepository) GetByKey(key string) (*domain.Setting, error) {
	var setting domain.Setting
	if err := r.db.Where("key = ?", key).First(&setting).Error; err != nil {
		return nil, err
	}
	return &setting, nil
}

func (r *SettingRepository) Update(setting *domain.Setting) error {
	return r.db.Save(setting).Error
}

func (r *SettingRepository) Upsert(setting *domain.Setting) error {
	var existing domain.Setting
	err := r.db.Where("key = ?", setting.Key).First(&existing).Error
	
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			return r.db.Create(setting).Error
		}
		return err
	}
	
	setting.ID = existing.ID
	return r.db.Save(setting).Error
}

func (r *SettingRepository) Delete(key string) error {
	return r.db.Where("key = ?", key).Delete(&domain.Setting{}).Error
}

