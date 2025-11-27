package api

import (
	"net/http"
	"strings"

	"webos/internal/domain"
	"webos/internal/errors"
	"webos/internal/service"
	"webos/pkg/dto"

	"github.com/labstack/echo/v4"
)

type SettingHandler struct {
	settingService *service.SettingService
}

func NewSettingHandler(settingService *service.SettingService) *SettingHandler {
	return &SettingHandler{
		settingService: settingService,
	}
}

func (h *SettingHandler) List(c echo.Context) error {
	// 从JWT中间件获取用户ID
	userID, ok := c.Get("user_id").(uint)
	if !ok {
		return c.JSON(errors.ErrUnauthorized.Code, errors.ErrUnauthorized)
	}

	// 获取合并后的设置（系统设置 + 用户设置）
	settingsMap, err := h.settingService.GetMergedSettings(userID)
	if err != nil {
		return c.JSON(errors.ErrInternalServer.Code, errors.ErrInternalServer)
	}

	return c.JSON(http.StatusOK, dto.SettingsResponse{Settings: settingsMap})
}

func (h *SettingHandler) Get(c echo.Context) error {
	// 从JWT中间件获取用户ID
	userID, ok := c.Get("user_id").(uint)
	if !ok {
		return c.JSON(errors.ErrUnauthorized.Code, errors.ErrUnauthorized)
	}

	key := c.Param("key")
	if key == "" {
		return c.JSON(errors.ErrBadRequest.Code, errors.NewBadRequest("Setting key is required"))
	}

	// 获取合并后的设置
	settingsMap, err := h.settingService.GetMergedSettings(userID)
	if err != nil {
		return c.JSON(errors.ErrInternalServer.Code, errors.ErrInternalServer)
	}

	value, exists := settingsMap[key]
	if !exists {
		return c.JSON(errors.ErrNotFound.Code, errors.ErrNotFound)
	}

	return c.JSON(http.StatusOK, dto.SettingResponse{
		Setting: &domain.Setting{
			Key:   key,
			Value: value,
		},
	})
}

func (h *SettingHandler) Set(c echo.Context) error {
	// 从JWT中间件获取用户ID
	userID, ok := c.Get("user_id").(uint)
	if !ok {
		return c.JSON(errors.ErrUnauthorized.Code, errors.ErrUnauthorized)
	}

	var req dto.SettingRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(errors.ErrBadRequest.Code, errors.NewBadRequest("Invalid request"))
	}

	key := c.Param("key")
	if key == "" {
		key = req.Key
	}
	if key == "" {
		return c.JSON(errors.ErrBadRequest.Code, errors.NewBadRequest("Setting key is required"))
	}

	// 保存到用户设置表
	if err := h.settingService.SetUserSetting(userID, key, req.Value, req.Description); err != nil {
		return c.JSON(errors.ErrInternalServer.Code, errors.ErrInternalServer)
	}

	// 返回合并后的设置值
	settingsMap, err := h.settingService.GetMergedSettings(userID)
	if err != nil {
		return c.JSON(errors.ErrInternalServer.Code, errors.ErrInternalServer)
	}

	value, exists := settingsMap[key]
	if !exists {
		return c.JSON(errors.ErrNotFound.Code, errors.ErrNotFound)
	}

	return c.JSON(http.StatusOK, dto.SettingResponse{
		Setting: &domain.Setting{
			Key:         key,
			Value:       value,
			Description: req.Description,
		},
	})
}

func (h *SettingHandler) Delete(c echo.Context) error {
	// 从JWT中间件获取用户ID
	userID, ok := c.Get("user_id").(uint)
	if !ok {
		return c.JSON(errors.ErrUnauthorized.Code, errors.ErrUnauthorized)
	}

	key := c.Param("key")
	if key == "" {
		return c.JSON(errors.ErrBadRequest.Code, errors.NewBadRequest("Setting key is required"))
	}

	// URL解码
	key = strings.ReplaceAll(key, "%2E", ".")

	// 删除用户设置（如果存在）
	if err := h.settingService.DeleteUserSetting(userID, key); err != nil {
		return c.JSON(errors.ErrInternalServer.Code, errors.ErrInternalServer)
	}

	return c.JSON(http.StatusOK, map[string]string{"message": "Setting deleted successfully"})
}

func (h *SettingHandler) BatchSet(c echo.Context) error {
	// 从JWT中间件获取用户ID
	userID, ok := c.Get("user_id").(uint)
	if !ok {
		return c.JSON(errors.ErrUnauthorized.Code, errors.ErrUnauthorized)
	}

	var req dto.BatchSettingRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(errors.ErrBadRequest.Code, errors.NewBadRequest("Invalid request"))
	}

	if len(req.Settings) == 0 {
		return c.JSON(errors.ErrBadRequest.Code, errors.NewBadRequest("Settings list cannot be empty"))
	}

	// 转换为 map 格式
	settingsMap := make([]map[string]string, len(req.Settings))
	for i, setting := range req.Settings {
		settingsMap[i] = map[string]string{
			"key":         setting.Key,
			"value":       setting.Value,
			"description": setting.Description,
		}
	}

	// 批量保存到用户设置表
	if err := h.settingService.BatchSetUserSettings(userID, settingsMap); err != nil {
		return c.JSON(errors.ErrInternalServer.Code, errors.ErrInternalServer)
	}

	// 返回合并后的设置值
	settingsMapResult, err := h.settingService.GetMergedSettings(userID)
	if err != nil {
		return c.JSON(errors.ErrInternalServer.Code, errors.ErrInternalServer)
	}

	return c.JSON(http.StatusOK, dto.SettingsResponse{Settings: settingsMapResult})
}

