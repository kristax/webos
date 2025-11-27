package dto

import "webos/internal/domain"

type AppRequest struct {
	Key      string `json:"key"`                          // 唯一标识（创建时必需，更新时可选）
	Name     string `json:"name" validate:"required"`     // 可修改的名称
	Icon     string `json:"icon"`
	Category string `json:"category" validate:"required"`  // builtin, iframe, code
	Code     string `json:"code"`                         // for code apps
	URL      string `json:"url"`                          // for iframe apps
	X        int    `json:"x"`
	Y        int    `json:"y"`
}

type AppResponse struct {
	*domain.App
}

type AppListResponse struct {
	Apps []*domain.App `json:"apps"`
}

type WebPageInfoRequest struct {
	URL string `json:"url" validate:"required"`
}

type WebPageInfoResponse struct {
	Title   string `json:"title"`
	Favicon string `json:"favicon"`
}

