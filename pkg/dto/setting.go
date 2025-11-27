package dto

import "webos/internal/domain"

type SettingRequest struct {
	Key         string `json:"key" validate:"required"`
	Value       string `json:"value"`
	Description string `json:"description"`
}

type SettingItem struct {
	Key         string `json:"key" validate:"required"`
	Value       string `json:"value"`
	Description string `json:"description"`
}

type BatchSettingRequest struct {
	Settings []SettingItem `json:"settings" validate:"required"`
}

type SettingResponse struct {
	Setting *domain.Setting `json:"setting"`
}

type SettingsResponse struct {
	Settings map[string]string `json:"settings"`
}

