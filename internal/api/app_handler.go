package api

import (
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"webos/internal/domain"
	"webos/internal/errors"
	"webos/internal/service"
	"webos/pkg/dto"

	"github.com/PuerkitoBio/goquery"
	"github.com/labstack/echo/v4"
)

type AppHandler struct {
	appService *service.AppService
}

func NewAppHandler(appService *service.AppService) *AppHandler {
	return &AppHandler{
		appService: appService,
	}
}

func (h *AppHandler) List(c echo.Context) error {
	// 从JWT中间件获取用户ID
	userID, ok := c.Get("user_id").(uint)
	if !ok {
		return c.JSON(errors.ErrUnauthorized.Code, errors.ErrUnauthorized)
	}

	// 只获取当前用户的应用
	apps, err := h.appService.GetByUserID(userID)
	if err != nil {
		return c.JSON(errors.ErrInternalServer.Code, errors.ErrInternalServer)
	}

	return c.JSON(http.StatusOK, dto.AppListResponse{Apps: apps})
}

func (h *AppHandler) Get(c echo.Context) error {
	// 从JWT中间件获取用户ID
	userID, ok := c.Get("user_id").(uint)
	if !ok {
		return c.JSON(errors.ErrUnauthorized.Code, errors.ErrUnauthorized)
	}

	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		return c.JSON(errors.ErrBadRequest.Code, errors.NewBadRequest("Invalid app ID"))
	}

	// 只获取当前用户的应用
	app, err := h.appService.GetByIDAndUserID(uint(id), userID)
	if err != nil {
		return c.JSON(errors.ErrNotFound.Code, errors.ErrNotFound)
	}

	return c.JSON(http.StatusOK, dto.AppResponse{App: app})
}

func (h *AppHandler) Create(c echo.Context) error {
	// 从JWT中间件获取用户ID
	userID, ok := c.Get("user_id").(uint)
	if !ok {
		return c.JSON(errors.ErrUnauthorized.Code, errors.ErrUnauthorized)
	}

	var req dto.AppRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(errors.ErrBadRequest.Code, errors.NewBadRequest("Invalid request"))
	}

	// 如果没有提供key，自动生成一个
	key := req.Key
	if key == "" {
		key = fmt.Sprintf("app_%d_%d", userID, time.Now().UnixNano())
	}

	app := &domain.App{
		UserID:   userID,
		Key:      key,
		Name:     req.Name,
		Icon:     req.Icon,
		Category: req.Category,
		Code:     req.Code,
		URL:      req.URL,
		X:        req.X,
		Y:        req.Y,
	}

	if err := h.appService.Create(app); err != nil {
		return c.JSON(errors.ErrInternalServer.Code, errors.ErrInternalServer)
	}

	return c.JSON(http.StatusOK, dto.AppResponse{App: app})
}

func (h *AppHandler) Update(c echo.Context) error {
	// 从JWT中间件获取用户ID
	userID, ok := c.Get("user_id").(uint)
	if !ok {
		return c.JSON(errors.ErrUnauthorized.Code, errors.ErrUnauthorized)
	}

	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		return c.JSON(errors.ErrBadRequest.Code, errors.NewBadRequest("Invalid app ID"))
	}

	var req dto.AppRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(errors.ErrBadRequest.Code, errors.NewBadRequest("Invalid request"))
	}

	// 只获取当前用户的应用
	app, err := h.appService.GetByIDAndUserID(uint(id), userID)
	if err != nil {
		return c.JSON(errors.ErrNotFound.Code, errors.ErrNotFound)
	}

	// 只更新可修改的字段，key和user_id不可修改
	// 更新所有字段（前端会发送完整数据）
	app.Name = req.Name
	app.Icon = req.Icon
	// Category 是必填字段，如果请求中没有提供，保持原值
	if req.Category != "" {
		app.Category = req.Category
	}
	app.Code = req.Code
	app.URL = req.URL
	app.X = req.X
	app.Y = req.Y

	if err := h.appService.Update(app); err != nil {
		return c.JSON(errors.ErrInternalServer.Code, errors.ErrInternalServer)
	}

	return c.JSON(http.StatusOK, dto.AppResponse{App: app})
}

func (h *AppHandler) Delete(c echo.Context) error {
	// 从JWT中间件获取用户ID
	userID, ok := c.Get("user_id").(uint)
	if !ok {
		return c.JSON(errors.ErrUnauthorized.Code, errors.ErrUnauthorized)
	}

	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		return c.JSON(errors.ErrBadRequest.Code, errors.NewBadRequest("Invalid app ID"))
	}

	// 只删除当前用户的应用
	if err := h.appService.DeleteByIDAndUserID(uint(id), userID); err != nil {
		return c.JSON(errors.ErrInternalServer.Code, errors.ErrInternalServer)
	}

	return c.JSON(http.StatusOK, map[string]string{"message": "App deleted successfully"})
}

// GetWebPageInfo 获取网页信息（标题和favicon）
func (h *AppHandler) GetWebPageInfo(c echo.Context) error {
	var req dto.WebPageInfoRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(errors.ErrBadRequest.Code, errors.NewBadRequest("Invalid request"))
	}

	if req.URL == "" {
		return c.JSON(errors.ErrBadRequest.Code, errors.NewBadRequest("URL is required"))
	}

	// 确保URL是完整的
	urlStr := req.URL
	if !strings.HasPrefix(urlStr, "http://") && !strings.HasPrefix(urlStr, "https://") {
		urlStr = "https://" + urlStr
	}

	// 创建HTTP客户端，设置超时
	client := &http.Client{
		Timeout: 10 * time.Second,
	}

	// 获取网页内容
	resp, err := client.Get(urlStr)
	if err != nil {
		// 如果获取失败，返回默认值
		return c.JSON(http.StatusOK, dto.WebPageInfoResponse{
			Title:   "",
			Favicon: getFaviconURL(urlStr),
		})
	}
	defer resp.Body.Close()

	// 读取HTML内容
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return c.JSON(http.StatusOK, dto.WebPageInfoResponse{
			Title:   "",
			Favicon: getFaviconURL(urlStr),
		})
	}

	// 解析HTML
	doc, err := goquery.NewDocumentFromReader(strings.NewReader(string(body)))
	if err != nil {
		return c.JSON(http.StatusOK, dto.WebPageInfoResponse{
			Title:   "",
			Favicon: getFaviconURL(urlStr),
		})
	}

	// 提取标题
	title := doc.Find("title").Text()
	title = strings.TrimSpace(title)

	// 提取favicon
	favicon := getFaviconURL(urlStr)
	
	// 尝试从HTML中获取favicon链接
	doc.Find("link[rel*='icon']").Each(func(i int, s *goquery.Selection) {
		if href, exists := s.Attr("href"); exists {
			if strings.HasPrefix(href, "http://") || strings.HasPrefix(href, "https://") {
				favicon = href
			} else if strings.HasPrefix(href, "//") {
				favicon = "https:" + href
			} else if strings.HasPrefix(href, "/") {
				// 相对路径，需要拼接域名
				u, err := url.Parse(urlStr)
				if err == nil {
					favicon = fmt.Sprintf("%s://%s%s", u.Scheme, u.Host, href)
				}
			}
		}
	})

	return c.JSON(http.StatusOK, dto.WebPageInfoResponse{
		Title:   title,
		Favicon: favicon,
	})
}

// getFaviconURL 生成favicon URL
func getFaviconURL(urlStr string) string {
	u, err := url.Parse(urlStr)
	if err != nil {
		// 如果解析失败，尝试添加协议
		if !strings.HasPrefix(urlStr, "http://") && !strings.HasPrefix(urlStr, "https://") {
			urlStr = "https://" + urlStr
		}
		u, err = url.Parse(urlStr)
		if err != nil {
			return "🌐"
		}
	}
	
	// 使用Google的favicon服务
	return fmt.Sprintf("https://www.google.com/s2/favicons?domain=%s&sz=64", u.Hostname())
}

