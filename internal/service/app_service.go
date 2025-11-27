package service

import (
	"webos/internal/domain"
	"webos/internal/repository"
)

type AppService struct {
	appRepo *repository.AppRepository
}

func NewAppService(appRepo *repository.AppRepository) *AppService {
	return &AppService{
		appRepo: appRepo,
	}
}

func (s *AppService) GetAll() ([]*domain.App, error) {
	return s.appRepo.GetAll()
}

func (s *AppService) GetByUserID(userID uint) ([]*domain.App, error) {
	return s.appRepo.GetByUserID(userID)
}

func (s *AppService) GetByID(id uint) (*domain.App, error) {
	return s.appRepo.GetByID(id)
}

func (s *AppService) GetByIDAndUserID(id uint, userID uint) (*domain.App, error) {
	return s.appRepo.GetByIDAndUserID(id, userID)
}

func (s *AppService) GetByKey(key string) (*domain.App, error) {
	return s.appRepo.GetByKey(key)
}

func (s *AppService) GetByKeyAndUserID(key string, userID uint) (*domain.App, error) {
	return s.appRepo.GetByKeyAndUserID(key, userID)
}

func (s *AppService) Create(app *domain.App) error {
	return s.appRepo.Create(app)
}

func (s *AppService) Update(app *domain.App) error {
	return s.appRepo.Update(app)
}

func (s *AppService) Delete(id uint) error {
	return s.appRepo.Delete(id)
}

func (s *AppService) DeleteByIDAndUserID(id uint, userID uint) error {
	return s.appRepo.DeleteByIDAndUserID(id, userID)
}

