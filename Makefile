.PHONY: build run clean deps test

# 构建后端（使用纯 Go SQLite 驱动，不需要 CGO）
build:
	@echo "Building backend..."
	@mkdir -p bin
	@CGO_ENABLED=0 go build -o bin/webos cmd/main.go

# 运行后端
run: build
	@echo "Running server..."
	@./bin/webos

# 安装依赖
deps:
	@echo "Installing dependencies..."
	@go mod download
	@go mod tidy

# 清理构建文件
clean:
	@echo "Cleaning..."
	@rm -rf bin/
	@rm -f webos.db

# 测试
test:
	@echo "Running tests..."
	@go test ./...

# 开发模式
dev: deps
	@echo "Starting development server..."
	@go run cmd/main.go

# 完整构建
all: clean deps build
	@echo "Build complete!"

