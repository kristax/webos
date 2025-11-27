# WebOS

一个基于 Go 和 JavaScript 的 Web 操作系统项目。

## 功能特性

- 🖥️ 类 macOS/Windows 的桌面界面
- 🔐 JWT 身份认证
- 📱 应用管理系统（内置应用、iframe 应用、代码应用）
- 🎨 现代化的 UI 设计，支持高斯模糊效果
- 🪟 窗口管理（全屏、最小化、拖拽）
- 🎯 工具坞和状态栏

## 技术栈

### 后端
- Go 1.21+
- Echo Web 框架
- GORM ORM
- SQLite（可迁移到 MySQL）
- JWT 认证
- IOC 容器

### 前端
- HTML5/CSS3
- 原生 JavaScript（无框架依赖）

## 项目结构

```
webos/
├── cmd/
│   └── main.go              # 入口文件
├── config/
│   └── config.yaml          # 配置文件
├── internal/
│   ├── api/                 # API 路由和处理器
│   ├── service/             # 业务逻辑
│   ├── repository/          # 数据访问层
│   ├── domain/              # 领域模型
│   ├── util/                # 工具函数
│   └── errors/              # 错误定义
├── pkg/
│   ├── config/              # 配置管理
│   └── dto/                 # 数据传输对象
├── web/
│   ├── index.html           # 前端入口
│   └── static/
│       ├── css/
│       │   └── style.css    # 样式文件
│       └── js/
│           └── app.js       # JavaScript 源码
├── go.mod
├── Makefile
└── README.md
```

## 快速开始

### 前置要求

- Go 1.21 或更高版本

### 安装和运行

1. **安装依赖**
```bash
make deps
```

2. **运行服务器**
```bash
make run
# 或
make dev
```

4. **访问应用**
打开浏览器访问 `http://localhost:8080`

### 默认账号

- 用户名: `admin`
- 密码: `admin`

## 开发指南

### 后端开发

后端使用标准的 Go 项目结构：

- `cmd/main.go`: 应用入口，初始化 IOC 容器和路由
- `internal/api/`: 定义 API 路由和处理器
- `internal/service/`: 业务逻辑层
- `internal/repository/`: 数据访问层
- `internal/domain/`: 领域模型（对应数据库表）

### 前端开发

前端代码位于 `web/static/js/app.js`，使用原生 JavaScript 编写。

修改前端代码后直接刷新浏览器即可看到效果。

### 数据库迁移

项目默认使用 SQLite，数据库文件为 `webos.db`。

要迁移到 MySQL，修改 `config/config.yaml`：

```yaml
database:
  type: "mysql"
  dsn: "user:password@tcp(localhost:3306)/webos?charset=utf8mb4&parseTime=True&loc=Local"
```

## API 文档

### 认证接口

- `POST /api/auth/login` - 用户登录
- `GET /api/auth/me` - 获取当前用户信息（需要认证）

### 应用接口

所有应用接口都需要 JWT 认证（在 Header 中添加 `Authorization: Bearer <token>`）

- `GET /api/apps` - 获取所有应用
- `GET /api/apps/:id` - 获取指定应用
- `POST /api/apps` - 创建应用
- `PUT /api/apps/:id` - 更新应用
- `DELETE /api/apps/:id` - 删除应用

## 应用类型

### 内置应用

系统内置的应用，包括：
- 时钟
- 日历
- 计算器
- 设置

### iframe 应用

通过 URL 嵌入其他网站的应用。

### 代码应用

包含 HTML/CSS/JS 代码的应用，实时编译执行。

## Makefile 命令

- `make build` - 构建后端
- `make run` - 运行服务器
- `make deps` - 安装依赖
- `make clean` - 清理构建文件
- `make test` - 运行测试
- `make dev` - 开发模式
- `make all` - 完整构建

## 许可证

MIT License

