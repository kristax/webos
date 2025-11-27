package repository

import (
	"webos/internal/domain"

	"gorm.io/gorm"
)

type AppRepository struct {
	db *gorm.DB
}

func NewAppRepository(db *gorm.DB) *AppRepository {
	return &AppRepository{db: db}
}

func (r *AppRepository) Create(app *domain.App) error {
	return r.db.Create(app).Error
}

func (r *AppRepository) GetAll() ([]*domain.App, error) {
	var apps []*domain.App
	if err := r.db.Find(&apps).Error; err != nil {
		return nil, err
	}
	return apps, nil
}

func (r *AppRepository) GetByUserID(userID uint) ([]*domain.App, error) {
	var apps []*domain.App
	if err := r.db.Where("user_id = ?", userID).Find(&apps).Error; err != nil {
		return nil, err
	}
	return apps, nil
}

func (r *AppRepository) GetByID(id uint) (*domain.App, error) {
	var app domain.App
	if err := r.db.First(&app, id).Error; err != nil {
		return nil, err
	}
	return &app, nil
}

func (r *AppRepository) GetByIDAndUserID(id uint, userID uint) (*domain.App, error) {
	var app domain.App
	if err := r.db.Where("id = ? AND user_id = ?", id, userID).First(&app).Error; err != nil {
		return nil, err
	}
	return &app, nil
}

func (r *AppRepository) GetByKey(key string) (*domain.App, error) {
	var app domain.App
	if err := r.db.Where("key = ?", key).First(&app).Error; err != nil {
		return nil, err
	}
	return &app, nil
}

func (r *AppRepository) GetByKeyAndUserID(key string, userID uint) (*domain.App, error) {
	var app domain.App
	if err := r.db.Where("key = ? AND user_id = ?", key, userID).First(&app).Error; err != nil {
		return nil, err
	}
	return &app, nil
}

func (r *AppRepository) Update(app *domain.App) error {
	return r.db.Save(app).Error
}

func (r *AppRepository) Delete(id uint) error {
	return r.db.Delete(&domain.App{}, id).Error
}

func (r *AppRepository) DeleteByIDAndUserID(id uint, userID uint) error {
	return r.db.Where("id = ? AND user_id = ?", id, userID).Delete(&domain.App{}).Error
}

