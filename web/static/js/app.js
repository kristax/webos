// API配置
const API_BASE = '/api';

// 存储token
let authToken = localStorage.getItem('auth_token');

// API请求封装
async function apiRequest(endpoint, options = {}) {
    const headers = {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
    };

    if (authToken) {
        headers['Authorization'] = `Bearer ${authToken}`;
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers,
    });

    if (response.status === 401) {
        // Token无效，返回登录页
        localStorage.removeItem('auth_token');
        authToken = null;
        showLoginPage();
        throw new Error('Unauthorized');
    }

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Request failed');
    }

    return response.json();
}

// 登录
async function login(username, password) {
    const response = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
    });
    authToken = response.token;
    localStorage.setItem('auth_token', authToken);
}

// 应用管理
async function getApps() {
    const response = await apiRequest('/apps');
    return response.apps;
}

async function createApp(app) {
    const response = await apiRequest('/apps', {
        method: 'POST',
        body: JSON.stringify(app),
    });
    return response;
}

async function updateApp(id, app) {
    const response = await apiRequest(`/apps/${id}`, {
        method: 'PUT',
        body: JSON.stringify(app),
    });
    return response;
}

async function deleteApp(id) {
    await apiRequest(`/apps/${id}`, {
        method: 'DELETE',
    });
}

// 设置管理
async function getSettings() {
    const response = await apiRequest('/settings');
    return response.settings;
}

async function setSetting(key, value, description = '') {
    const response = await apiRequest('/settings', {
        method: 'POST',
        body: JSON.stringify({ key, value, description }),
    });
    return response;
}

// 批量设置
async function batchSetSettings(settingsToSave) {
    const response = await apiRequest('/settings/batch', {
        method: 'POST',
        body: JSON.stringify({ settings: settingsToSave }),
    });

    // 保存成功后，更新内存中的 settings 对象
    if (response && response.settings) {
        // 后端返回所有合并后的设置，直接更新
        Object.assign(settings, response.settings);
    } else if (settingsToSave && settingsToSave.length > 0) {
        // 如果响应中没有返回所有设置，至少更新我们保存的这些设置
        settingsToSave.forEach(setting => {
            settings[setting.key] = setting.value;
        });
    }

    return response;
}

// 保存窗口状态（使用防抖）
async function saveWindowState(appKey, windowEl, isFullscreen, skipSize = false) {
    const rect = windowEl.getBoundingClientRect();
    const state = {
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        width: skipSize ? undefined : Math.round(rect.width),
        height: skipSize ? undefined : Math.round(rect.height),
        status: isFullscreen ? 'fullscreen' : 'windowed'
    };

    // 使用防抖，避免频繁保存
    const timerKey = `window_${appKey}`;
    if (windowStateSaveTimers[timerKey]) {
        clearTimeout(windowStateSaveTimers[timerKey]);
    }

    windowStateSaveTimers[timerKey] = setTimeout(async () => {
        try {
            // 批量保存窗口状态
            const settingsToSave = [];

            if (!skipSize) {
                // 保存完整状态（位置、尺寸、状态）
                settingsToSave.push(
                    { key: `user.app.${appKey}.window.x`, value: state.x.toString(), description: '窗口X坐标' },
                    { key: `user.app.${appKey}.window.y`, value: state.y.toString(), description: '窗口Y坐标' },
                    { key: `user.app.${appKey}.window.width`, value: state.width.toString(), description: '窗口宽度' },
                    { key: `user.app.${appKey}.window.height`, value: state.height.toString(), description: '窗口高度' },
                    { key: `user.app.${appKey}.window.status`, value: state.status, description: '窗口状态' }
                );
            } else {
                // 只保存状态
                settingsToSave.push(
                    { key: `user.app.${appKey}.window.status`, value: state.status, description: '窗口状态' }
                );
            }

            await batchSetSettings(settingsToSave);
            // settings 对象已在 batchSetSettings 中更新
            console.log(`Window state saved for ${appKey}:`, state);
        } catch (error) {
            console.error(`Failed to save window state for ${appKey}:`, error);
        }
    }, 300); // 300ms 防抖
}

// 恢复窗口状态
async function restoreWindowState(appKey, windowEl) {
    try {
        // 确保 settings 已加载
        if (!settings || Object.keys(settings).length === 0) {
            console.warn('Settings not loaded yet, using defaults');
            return false;
        }

        const x = settings[`user.app.${appKey}.window.x`];
        const y = settings[`user.app.${appKey}.window.y`];
        const width = settings[`user.app.${appKey}.window.width`];
        const height = settings[`user.app.${appKey}.window.height`];
        const status = settings[`user.app.${appKey}.window.status`];

        console.log(`Restoring window state for ${appKey}:`, { x, y, width, height, status });

        let restored = false;

        if (x && y) {
            windowEl.style.left = `${x}px`;
            windowEl.style.top = `${y}px`;
            restored = true;
            console.log(`Restored position: ${x}, ${y}`);
        }
        if (width && height) {
            windowEl.style.width = `${width}px`;
            windowEl.style.height = `${height}px`;
            restored = true;
            console.log(`Restored size: ${width}x${height}`);
        }
        if (status === 'fullscreen') {
            windowEl.classList.add('fullscreen');
            console.log('Restored fullscreen state');
            return true; // 返回是否全屏
        }

        if (!restored) {
            console.log('No saved window state found, using defaults');
        }

        return false;
    } catch (error) {
        console.error(`Failed to restore window state for ${appKey}:`, error);
        return false;
    }
}

// 页面状态
let apps = [];
let windows = new Map();
let zIndex = 100;
let settings = {}; // 系统设置
const windowStateSaveTimers = {}; // 窗口状态保存防抖定时器

// 初始化
async function init() {
    // 检查token
    if (!authToken) {
        showLoginPage();
        return;
    }

    try {
        // 验证token
        await apiRequest('/auth/me');
        // 加载系统设置
        await loadSettings();
        showDesktop();
        await loadApps();
        // 页面加载完成后，再次修复所有dock图标
        setTimeout(() => {
            fixAllDockIcons();
        }, 500);
    } catch (error) {
        showLoginPage();
    }
}

// 加载系统设置
async function loadSettings() {
    try {
        settings = await getSettings();
        applySettings();
    } catch (error) {
        console.error('Failed to load settings:', error);
        // 使用默认值
        settings = {
            'system.desktop.backdrop': '',
            'system.desktop.status-bar.height': '30',
            'system.desktop.dock.height': '56',
            'system.window.min-width': '400',
            'system.window.min-height': '300',
            'system.desktop.icon.size': '100',
            'system.dock.icon.size': '40',
        };
        applySettings();
    }
}

// 应用系统设置
function applySettings() {
    // 应用壁纸
    const backdrop = settings['system.desktop.backdrop'] || '';
    console.log('Applying settings, backdrop:', backdrop);
    const bg = document.getElementById('desktop-background');
    console.log('Desktop background element:', bg);
    if (bg) {
        if (backdrop) {
            // 设置壁纸时，需要覆盖CSS的background属性
            console.log('Setting wallpaper:', backdrop);
            bg.style.setProperty('background', `url(${backdrop})`, 'important');
            bg.style.setProperty('background-size', 'cover', 'important');
            bg.style.setProperty('background-position', 'center', 'important');
            bg.style.setProperty('background-repeat', 'no-repeat', 'important');
        } else {
            // 清除壁纸，恢复默认渐变背景
            console.log('Clearing wallpaper, using default gradient');
            bg.style.setProperty('background', 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', 'important');
            bg.style.setProperty('background-size', 'cover', 'important');
            bg.style.setProperty('background-position', 'center', 'important');
        }
    } else {
        console.error('Desktop background element not found!');
    }

    // 应用状态栏高度
    const statusBarHeight = parseInt(settings['system.desktop.status-bar.height'] || '30');
    document.documentElement.style.setProperty('--status-bar-height', `${statusBarHeight}px`);

    // 应用工具坞高度（图标大小 + padding）
    const dockIconSize = parseInt(settings['system.dock.icon.size'] || '40');
    const dockPadding = 8;
    const dockHeight = dockIconSize + dockPadding * 2;
    document.documentElement.style.setProperty('--dock-height', `${dockHeight}px`);
    document.documentElement.style.setProperty('--dock-icon-size', `${dockIconSize}px`);

    // 应用桌面图标大小
    const desktopIconSize = parseInt(settings['system.desktop.icon.size'] || '100');
    document.documentElement.style.setProperty('--desktop-icon-size', `${desktopIconSize}px`);

    // 应用窗口最小尺寸
    const minWidth = parseInt(settings['system.window.min-width'] || '400');
    const minHeight = parseInt(settings['system.window.min-height'] || '300');
    document.documentElement.style.setProperty('--window-min-width', `${minWidth}px`);
    document.documentElement.style.setProperty('--window-min-height', `${minHeight}px`);
}

// 显示登录页
function showLoginPage() {
    const loginPage = document.getElementById('login-page');
    const desktopPage = document.getElementById('desktop-page');
    if (loginPage) loginPage.classList.remove('hidden');
    if (desktopPage) desktopPage.classList.add('hidden');
}

// 显示桌面
function showDesktop() {
    const loginPage = document.getElementById('login-page');
    const desktopPage = document.getElementById('desktop-page');
    if (loginPage) loginPage.classList.add('hidden');
    if (desktopPage) desktopPage.classList.remove('hidden');
    updateTime();
    // 确保桌面显示后再次应用设置
    setTimeout(() => {
        applySettings();
        // 初始化工具坞设置图标
        initDockSettings();
    }, 100);
    setInterval(updateTime, 1000);
}

// 更新时间
function updateTime() {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    const dateStr = now.toLocaleDateString('zh-CN', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        weekday: 'long'
    });

    const timeEl = document.getElementById('time-display');
    const dateEl = document.getElementById('date-display');
    if (timeEl) timeEl.textContent = timeStr;
    if (dateEl) dateEl.textContent = dateStr;
}

// 修复所有dock图标（确保URL图标正确显示为图片）
function fixAllDockIcons() {
    const dock = document.getElementById('dock-items');
    if (!dock) return;

    dock.querySelectorAll('.dock-item[data-running]').forEach(item => {
        const runningId = parseInt(item.getAttribute('data-running') || '0');
        const win = windows.get(runningId);
        const iconEl = item.querySelector('.dock-icon');

        if (iconEl) {
            // 如果有窗口对象，使用窗口的图标
            if (win && win.app) {
                ensureDockIconCorrect(iconEl, win.app.icon);
            } else {
                // 如果没有窗口对象，检查当前图标内容是否是URL文本，如果是则修复
                const currentText = iconEl.textContent.trim();
                const isCurrentTextUrl = currentText && (currentText.startsWith('http://') || currentText.startsWith('https://'));

                if (isCurrentTextUrl && !iconEl.querySelector('img')) {
                    // 当前内容是URL文本但没有img，创建img
                    iconEl.innerHTML = '';
                    const img = document.createElement('img');
                    img.src = currentText;
                    img.style.width = '100%';
                    img.style.height = '100%';
                    img.style.objectFit = 'contain';
                    img.onerror = function () {
                        iconEl.innerHTML = '';
                        iconEl.textContent = '📱';
                    };
                    iconEl.appendChild(img);
                }
            }
        }
    });
}

// 加载应用
async function loadApps() {
    try {
        apps = await getApps();
        renderDesktopIcons();
        updateDock();
        // 延迟修复，确保DOM已更新
        setTimeout(() => {
            fixAllDockIcons();
        }, 100);
        initDockSettings();
    } catch (error) {
        console.error('Failed to load apps:', error);
    }
}

// 初始化工具坞设置图标点击事件
function initDockSettings() {
    const settingsDockItem = document.querySelector('.dock-item[data-app="settings"]');
    if (settingsDockItem) {
        // 移除旧的事件监听器（如果存在）
        const newItem = settingsDockItem.cloneNode(true);
        settingsDockItem.parentNode?.replaceChild(newItem, settingsDockItem);

        // 添加点击事件 - 切换最小化状态
        newItem.addEventListener('click', () => {
            const SETTINGS_APP_ID = -999;
            const win = windows.get(SETTINGS_APP_ID);

            if (win) {
                // 如果设置窗口已打开，检查是否已经在最前面
                if (win.isMinimized) {
                    // 如果窗口已最小化，恢复窗口
                    win.element.classList.remove('minimized');
                    win.isMinimized = false;
                    bringToFront(win);
                } else {
                    // 如果窗口已打开，检查是否已经在最前面
                    const currentZIndex = parseInt(win.element.style.zIndex || '0');
                    const maxZIndex = Math.max(...Array.from(windows.values()).map(w =>
                        parseInt(w.element.style.zIndex || '0')
                    ));

                    // 如果已经在最前面，切换到最小化状态
                    if (currentZIndex >= maxZIndex && currentZIndex > 0) {
                        minimizeWindow(SETTINGS_APP_ID);
                    } else {
                        // 如果不在最前面，将其置前
                        bringToFront(win);
                    }
                }
                updateDock();
            } else {
                // 如果窗口不存在，打开设置应用
                openSettingsApp();
            }
        });
    }
}

// 打开设置应用
function openSettingsApp() {
    // 使用固定的设置应用ID
    const SETTINGS_APP_ID = -999;

    // 如果设置窗口已经打开，直接显示
    if (windows.has(SETTINGS_APP_ID)) {
        const win = windows.get(SETTINGS_APP_ID);
        if (win.isMinimized) {
            win.element.classList.remove('minimized');
            win.isMinimized = false;
        }
        bringToFront(win);
        return;
    }

    // 查找是否已有设置应用
    let settingsApp = apps.find(app =>
        app.name.toLowerCase().includes('设置') ||
        app.name.toLowerCase().includes('settings') ||
        app.key === 'settings'
    );

    // 如果没有找到，创建一个临时的设置应用对象
    if (!settingsApp) {
        settingsApp = {
            id: SETTINGS_APP_ID,
            key: 'settings',
            name: '设置',
            icon: '⚙️',
            category: 'builtin',
            x: 0,
            y: 0
        };
    } else {
        // 如果找到了，使用它的ID，但确保窗口管理使用固定ID
        settingsApp = { ...settingsApp, id: SETTINGS_APP_ID };
    }

    // 打开设置应用
    openApp(settingsApp);
}

// 渲染桌面图标
function renderDesktopIcons() {
    const container = document.getElementById('desktop-icons');
    if (!container) return;

    container.innerHTML = '';

    apps.forEach((app, index) => {
        const icon = document.createElement('div');
        icon.className = 'desktop-icon';
        // 使用grid自动排列，不设置绝对定位
        // 如果app的x/y都是默认值(100,100)或(0,0)，使用grid自动排列
        const isDefaultPosition = (app.x === 0 && app.y === 0) || (app.x === 100 && app.y === 100);
        if (!isDefaultPosition && app.x > 0 && app.y > 0) {
            // 如果用户手动设置了位置，使用绝对定位
            icon.style.position = 'absolute';
            icon.style.left = `${app.x}px`;
            icon.style.top = `${app.y}px`;
        }
        icon.dataset.appId = app.id.toString();

        const iconImage = document.createElement('div');
        iconImage.className = 'desktop-icon-image';
        if (app.icon && app.icon.startsWith('http')) {
            const img = document.createElement('img');
            img.src = app.icon;
            img.style.width = '100%';
            img.style.height = '100%';
            iconImage.appendChild(img);
        } else {
            iconImage.textContent = app.icon || '📱';
        }

        const label = document.createElement('div');
        label.className = 'desktop-icon-label';
        label.textContent = app.name;

        icon.appendChild(iconImage);
        icon.appendChild(label);

        // 左键单击打开应用
        icon.addEventListener('click', () => openApp(app));
        // 右键打开菜单
        icon.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation(); // 阻止事件冒泡到桌面背景
            showAppContextMenu(e.clientX, e.clientY, app);
        });

        container.appendChild(icon);
    });
}

// 打开应用
async function openApp(app) {
    if (windows.has(app.id)) {
        const win = windows.get(app.id);
        if (win.isMinimized) {
            win.element.classList.remove('minimized');
            win.isMinimized = false;
        }
        bringToFront(win);
        updateDock(); // 更新dock状态
        return;
    }

    // 在打开应用前，如果 settings 为空或没有窗口状态数据，才重新加载设置
    // 这样可以避免不必要的网络请求
    const appWindowKey = `user.app.${app.key}.window.x`;
    if (!settings || Object.keys(settings).length === 0 || !settings[appWindowKey]) {
        try {
            const latestSettings = await getSettings();
            // 更新 settings 对象
            Object.assign(settings, latestSettings);
        } catch (error) {
            console.error('Failed to load settings before opening app:', error);
        }
    }

    const windowEl = document.createElement('div');
    windowEl.className = 'window';

    // 恢复窗口状态
    const wasFullscreen = await restoreWindowState(app.key, windowEl);

    // 如果没有保存的状态，使用默认值
    if (!windowEl.style.left || windowEl.style.left === '') {
        windowEl.style.left = '100px';
    }
    if (!windowEl.style.top || windowEl.style.top === '') {
        windowEl.style.top = '100px';
    }
    if (!windowEl.style.width || windowEl.style.width === '') {
        windowEl.style.width = '600px';
    }
    if (!windowEl.style.height || windowEl.style.height === '') {
        windowEl.style.height = '400px';
    }

    windowEl.style.zIndex = (zIndex++).toString();

    const header = document.createElement('div');
    header.className = 'window-header';

    const title = document.createElement('div');
    title.className = 'window-title';
    title.textContent = app.name;

    const controls = document.createElement('div');
    controls.className = 'window-controls';

    const minimize = document.createElement('div');
    minimize.className = 'window-control minimize';
    minimize.addEventListener('click', () => minimizeWindow(app.id));

    const maximize = document.createElement('div');
    maximize.className = 'window-control maximize';
    maximize.addEventListener('click', () => toggleFullscreen(app.id));

    const close = document.createElement('div');
    close.className = 'window-control close';
    close.addEventListener('click', () => closeWindow(app.id));

    controls.appendChild(minimize);
    controls.appendChild(maximize);
    controls.appendChild(close);

    header.appendChild(title);
    header.appendChild(controls);

    const content = document.createElement('div');
    content.className = 'window-content';

    // 根据应用类型加载内容
    if (app.category === 'builtin') {
        loadBuiltinApp(content, app);
    } else if (app.category === 'iframe') {
        content.classList.add('iframe-content'); // 添加特殊class，移除内边距
        const iframe = document.createElement('iframe');
        iframe.src = app.url || '';
        iframe.style.width = '100%';
        iframe.style.height = '100%';
        iframe.style.border = 'none';
        content.appendChild(iframe);
    } else if (app.category === 'code') {
        const sandbox = document.createElement('div');
        sandbox.innerHTML = app.code || '';
        content.appendChild(sandbox);
    }

    windowEl.appendChild(header);
    windowEl.appendChild(content);

    // 添加调整尺寸手柄
    const resizeHandles = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
    resizeHandles.forEach(direction => {
        const handle = document.createElement('div');
        handle.className = `window-resize-handle ${direction}`;
        windowEl.appendChild(handle);
    });

    const win = {
        id: app.id,
        app: app,
        element: windowEl,
        isDragging: false,
        isResizing: false,
        resizeDirection: null,
        isFullscreen: wasFullscreen,
        isMinimized: false,
        dragOffset: { x: 0, y: 0 },
        resizeStart: { x: 0, y: 0, width: 0, height: 0, left: 0, top: 0 },
        beforeFullscreenState: null, // 保存全屏前的状态
    };

    // 窗口拖拽
    header.addEventListener('mousedown', (e) => {
        // 只响应左键按下
        if (e.button !== 0) return;

        win.isDragging = true;
        const rect = windowEl.getBoundingClientRect();
        win.dragOffset = {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
        };
        bringToFront(win);
        e.preventDefault(); // 防止文本选择等默认行为
    });

    // 点击窗口任意位置使其置前
    windowEl.addEventListener('mousedown', (e) => {
        // 如果窗口正在拖拽或调整大小，不处理
        if (win.isDragging || win.isResizing) {
            return;
        }

        const target = e.target;

        // 排除以下情况：
        // 1. 标题栏区域（拖拽功能）
        // 2. 窗口控制按钮（最小化、最大化、关闭）
        // 3. 调整大小手柄
        // 4. 可交互元素（input、button、a、select、textarea等）
        const isHeader = target.closest('.window-header');
        const isControl = target.closest('.window-control');
        const isResizeHandle = target.closest('.window-resize-handle');
        const isInteractive = target.tagName === 'INPUT' ||
            target.tagName === 'BUTTON' ||
            target.tagName === 'A' ||
            target.tagName === 'SELECT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable ||
            target.closest('input, button, a, select, textarea, [contenteditable]');

        // 如果点击的不是这些特殊区域，则将窗口置前
        if (!isHeader && !isControl && !isResizeHandle && !isInteractive) {
            bringToFront(win);
        }
    });

    // 调整尺寸事件处理
    resizeHandles.forEach(direction => {
        const handle = windowEl.querySelector(`.window-resize-handle.${direction}`);
        if (handle) {
            handle.addEventListener('mousedown', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (win.isFullscreen) return;

                win.isResizing = true;
                win.resizeDirection = direction;
                const rect = windowEl.getBoundingClientRect();
                win.resizeStart = {
                    x: e.clientX,
                    y: e.clientY,
                    width: rect.width,
                    height: rect.height,
                    left: rect.left,
                    top: rect.top,
                };
                bringToFront(win);
            });
        }
    });

    document.addEventListener('mousemove', (e) => {
        // 检查鼠标左键是否仍然按下，如果未按下则停止拖拽/调整大小
        const isLeftButtonPressed = (e.buttons & 1) === 1;

        if (win.isDragging && !win.isFullscreen) {
            // 如果鼠标左键未按下，停止拖拽
            if (!isLeftButtonPressed) {
                win.isDragging = false;
                saveWindowState(app.key, windowEl, win.isFullscreen, false);
                return;
            }
            // 即使光标离开header，只要左键还按下，窗口继续跟随光标
            // dragOffset 在 mousedown 时已计算好，表示鼠标相对于窗口左上角的偏移
            const newLeft = e.clientX - win.dragOffset.x;
            const newTop = e.clientY - win.dragOffset.y;
            windowEl.style.left = `${newLeft}px`;
            windowEl.style.top = `${newTop}px`;
            // 保存窗口位置（使用防抖）
            saveWindowState(app.key, windowEl, win.isFullscreen, false);
        } else if (win.isResizing && !win.isFullscreen) {
            // 如果鼠标左键未按下，停止调整大小
            if (!isLeftButtonPressed) {
                win.isResizing = false;
                win.resizeDirection = null;
                saveWindowState(app.key, windowEl, win.isFullscreen, false);
                return;
            }
            const deltaX = e.clientX - win.resizeStart.x;
            const deltaY = e.clientY - win.resizeStart.y;
            const dir = win.resizeDirection;

            let newWidth = win.resizeStart.width;
            let newHeight = win.resizeStart.height;
            let newLeft = win.resizeStart.left;
            let newTop = win.resizeStart.top;

            // 处理各个方向的调整
            const minWidth = parseInt(settings['system.window.min-width'] || '400');
            const minHeight = parseInt(settings['system.window.min-height'] || '300');

            if (dir.includes('e')) {
                newWidth = Math.max(minWidth, win.resizeStart.width + deltaX);
            }
            if (dir.includes('w')) {
                newWidth = Math.max(minWidth, win.resizeStart.width - deltaX);
                newLeft = win.resizeStart.left + deltaX;
            }
            if (dir.includes('s')) {
                newHeight = Math.max(minHeight, win.resizeStart.height + deltaY);
            }
            if (dir.includes('n')) {
                newHeight = Math.max(minHeight, win.resizeStart.height - deltaY);
                newTop = win.resizeStart.top + deltaY;
            }

            windowEl.style.width = `${newWidth}px`;
            windowEl.style.height = `${newHeight}px`;
            if (dir.includes('w')) windowEl.style.left = `${newLeft}px`;
            if (dir.includes('n')) windowEl.style.top = `${newTop}px`;
            // 保存窗口尺寸和位置（使用防抖）
            saveWindowState(app.key, windowEl, win.isFullscreen, false);
        }
    });

    // 使用命名函数以便后续移除监听器
    const handleMouseUp = () => {
        if (win.isDragging || win.isResizing) {
            // 拖拽或调整大小结束时保存状态（使用防抖）
            saveWindowState(app.key, windowEl, win.isFullscreen, false);
        }
        win.isDragging = false;
        win.isResizing = false;
        win.resizeDirection = null;
    };

    document.addEventListener('mouseup', handleMouseUp);

    // 当鼠标离开文档时也停止拖拽/调整大小
    document.addEventListener('mouseleave', (e) => {
        if (win.isDragging || win.isResizing) {
            win.isDragging = false;
            win.isResizing = false;
            win.resizeDirection = null;
            saveWindowState(app.key, windowEl, win.isFullscreen, false);
        }
    });

    const windowsContainer = document.getElementById('windows-container');
    if (windowsContainer) windowsContainer.appendChild(windowEl);
    windows.set(app.id, win);
    updateDock();
}

// 渲染设置面板
function renderSettingsPanel(container) {
    // 按key分组设置
    const groupedSettings = {};

    Object.keys(settings).forEach(key => {
        // 过滤掉 user.app 相关的设置
        if (key.startsWith('user.app.')) {
            return;
        }

        const parts = key.split('.');
        if (parts.length >= 2) {
            const group = parts[0] + '.' + parts[1]; // 例如: system.desktop, system.window
            if (!groupedSettings[group]) {
                groupedSettings[group] = [];
            }
            groupedSettings[group].push({ key, value: settings[key] });
        } else {
            // 没有分组的设置
            if (!groupedSettings['other']) {
                groupedSettings['other'] = [];
            }
            groupedSettings['other'].push({ key, value: settings[key] });
        }
    });

    // 定义分组名称映射
    const groupNames = {
        'system.desktop': '桌面设置',
        'system.window': '窗口设置',
        'system.dock': '工具坞设置',
        'other': '其他设置'
    };

    // 生成HTML - 左右分栏布局
    let html = '<div class="settings-panel">';
    html += '<div class="settings-sidebar">';
    html += '<div class="settings-menu">';

    // 左侧菜单
    const sortedGroups = Object.keys(groupedSettings).sort();
    sortedGroups.forEach((group, index) => {
        const groupName = groupNames[group] || group;
        const isActive = index === 0 ? 'active' : '';
        html += `<div class="settings-menu-item ${isActive}" data-group="${group}">${groupName}</div>`;
    });

    html += '</div>'; // settings-menu
    html += '</div>'; // settings-sidebar

    html += '<div class="settings-content">';

    // 右侧内容区域
    sortedGroups.forEach((group, index) => {
        const isActive = index === 0 ? 'active' : '';
        html += `<div class="settings-group-panel ${isActive}" data-group="${group}">`;
        html += `<h2 class="settings-group-title">${groupNames[group] || group}</h2>`;
        html += `<div class="settings-items">`;

        groupedSettings[group].forEach(({ key, value }) => {
            const settingKey = key;
            const label = getSettingLabel(key);
            const inputType = getSettingInputType(key);

            html += `<div class="settings-item">`;
            html += `<label class="settings-label" for="setting-${settingKey}">${label}</label>`;

            if (inputType === 'number') {
                html += `<input type="number" id="setting-${settingKey}" class="settings-input" value="${value}" data-key="${settingKey}">`;
            } else if (inputType === 'url') {
                html += `<input type="url" id="setting-${settingKey}" class="settings-input" value="${value}" data-key="${settingKey}" placeholder="输入URL">`;
            } else {
                html += `<input type="text" id="setting-${settingKey}" class="settings-input" value="${value}" data-key="${settingKey}">`;
            }

            html += `</div>`;
        });

        html += `</div></div>`; // settings-items, settings-group-panel
    });

    html += '</div>'; // settings-content
    html += '</div>'; // settings-panel

    container.innerHTML = html;

    // 绑定菜单点击事件
    container.querySelectorAll('.settings-menu-item').forEach(menuItem => {
        menuItem.addEventListener('click', () => {
            const group = menuItem.dataset.group;

            // 更新菜单激活状态
            container.querySelectorAll('.settings-menu-item').forEach(item => {
                item.classList.remove('active');
            });
            menuItem.classList.add('active');

            // 更新内容面板显示
            container.querySelectorAll('.settings-group-panel').forEach(panel => {
                panel.classList.remove('active');
            });
            const targetPanel = container.querySelector(`.settings-group-panel[data-group="${group}"]`);
            if (targetPanel) {
                targetPanel.classList.add('active');
            }
        });
    });

    // 绑定自动保存事件（使用防抖）
    const debounceTimers = {};
    container.querySelectorAll('.settings-input').forEach(input => {
        const inputEl = input;
        const key = inputEl.dataset.key || '';

        inputEl.addEventListener('input', () => {
            // 清除之前的定时器
            if (debounceTimers[key]) {
                clearTimeout(debounceTimers[key]);
            }

            // 设置新的定时器（500ms后保存）
            debounceTimers[key] = setTimeout(async () => {
                const newValue = inputEl.value;
                try {
                    await setSetting(key, newValue, '');
                    settings[key] = newValue;
                    applySettings(); // 立即应用设置
                    console.log(`Setting ${key} saved:`, newValue);
                } catch (error) {
                    console.error(`Failed to save setting ${key}:`, error);
                    // 恢复原值
                    inputEl.value = settings[key] || '';
                }
            }, 500);
        });
    });
}

// 获取设置标签
function getSettingLabel(key) {
    const labels = {
        'system.desktop.backdrop': '桌面壁纸',
        'system.desktop.status-bar.height': '状态栏高度',
        'system.desktop.dock.height': '工具坞高度',
        'system.desktop.icon.size': '桌面图标大小',
        'system.window.min-width': '窗口最小宽度',
        'system.window.min-height': '窗口最小高度',
        'system.dock.icon.size': '工具坞图标大小',
    };
    return labels[key] || key;
}

// 获取设置输入类型
function getSettingInputType(key) {
    if (key.includes('height') || key.includes('width') || key.includes('size')) {
        return 'number';
    }
    if (key.includes('backdrop') || key.includes('url')) {
        return 'url';
    }
    return 'text';
}

// 加载内置应用
function loadBuiltinApp(container, app) {
    const appName = app.name.toLowerCase();

    if (appName.includes('时钟') || appName.includes('clock')) {
        container.innerHTML = '<div class="clock-app"><div id="clock-display"></div></div>';
        const clockEl = container.querySelector('#clock-display');
        if (clockEl) {
            setInterval(() => {
                clockEl.textContent = new Date().toLocaleTimeString('zh-CN');
            }, 1000);
            clockEl.textContent = new Date().toLocaleTimeString('zh-CN');
        }
    } else if (appName.includes('日历') || appName.includes('calendar')) {
        const now = new Date();
        container.innerHTML = `
            <div style="text-align: center; padding: 20px;">
                <h2 style="margin-bottom: 20px;">${now.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long' })}</h2>
                <div style="font-size: 48px; font-weight: 300;">${now.getDate()}</div>
                <div style="margin-top: 10px; color: #666;">${now.toLocaleDateString('zh-CN', { weekday: 'long' })}</div>
            </div>
        `;
    } else if (appName.includes('计算器') || appName.includes('calculator')) {
        let display = '0';
        container.innerHTML = `
            <div class="calculator-app">
                <div class="calc-display" id="calc-display">${display}</div>
                <button class="calc-button" onclick="calcClear()">C</button>
                <button class="calc-button" onclick="calcOperation('/')">/</button>
                <button class="calc-button" onclick="calcOperation('*')">×</button>
                <button class="calc-button operator" onclick="calcOperation('-')">-</button>
                <button class="calc-button" onclick="calcInput('7')">7</button>
                <button class="calc-button" onclick="calcInput('8')">8</button>
                <button class="calc-button" onclick="calcInput('9')">9</button>
                <button class="calc-button operator" onclick="calcOperation('+')">+</button>
                <button class="calc-button" onclick="calcInput('4')">4</button>
                <button class="calc-button" onclick="calcInput('5')">5</button>
                <button class="calc-button" onclick="calcInput('6')">6</button>
                <button class="calc-button" onclick="calcEquals()" style="grid-row: span 2;">=</button>
                <button class="calc-button" onclick="calcInput('1')">1</button>
                <button class="calc-button" onclick="calcInput('2')">2</button>
                <button class="calc-button" onclick="calcInput('3')">3</button>
                <button class="calc-button" onclick="calcInput('0')" style="grid-column: span 2;">0</button>
                <button class="calc-button" onclick="calcInput('.')">.</button>
            </div>
        `;
        window.calcDisplay = display;
        window.calcValue = 0;
        window.calcOp = null;
    } else if (appName.includes('设置') || appName.includes('settings')) {
        renderSettingsPanel(container);
    }
}

// 计算器函数
window.calcInput = function (num) {
    let display = window.calcDisplay || '0';
    if (display === '0') {
        display = num;
    } else {
        display += num;
    }
    window.calcDisplay = display;
    const el = document.getElementById('calc-display');
    if (el) el.textContent = display;
};

window.calcOperation = function (op) {
    window.calcValue = parseFloat(window.calcDisplay || '0');
    window.calcOp = op;
    window.calcDisplay = '0';
};

window.calcEquals = function () {
    const value = parseFloat(window.calcDisplay || '0');
    const prev = window.calcValue || 0;
    const op = window.calcOp;
    let result = value;

    if (op === '+') result = prev + value;
    else if (op === '-') result = prev - value;
    else if (op === '*') result = prev * value;
    else if (op === '/') result = prev / value;

    window.calcDisplay = result.toString();
    const el = document.getElementById('calc-display');
    if (el) el.textContent = window.calcDisplay;
    window.calcOp = null;
};

window.calcClear = function () {
    window.calcDisplay = '0';
    window.calcValue = 0;
    window.calcOp = null;
    const el = document.getElementById('calc-display');
    if (el) el.textContent = '0';
};

window.changeWallpaper = async function () {
    const urlEl = document.getElementById('wallpaper-url');
    const url = urlEl ? urlEl.value : '';
    console.log('Changing wallpaper to:', url);
    const bg = document.getElementById('desktop-background');
    if (bg) {
        if (url) {
            // 设置壁纸时，需要覆盖CSS的background属性
            bg.style.setProperty('background', `url(${url})`, 'important');
            bg.style.setProperty('background-size', 'cover', 'important');
            bg.style.setProperty('background-position', 'center', 'important');
            bg.style.setProperty('background-repeat', 'no-repeat', 'important');
        } else {
            // 清除壁纸，恢复默认渐变背景
            bg.style.setProperty('background', 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', 'important');
            bg.style.setProperty('background-size', 'cover', 'important');
            bg.style.setProperty('background-position', 'center', 'important');
        }
    }
    // 保存到数据库
    try {
        await setSetting('system.desktop.backdrop', url, '桌面壁纸URL');
        settings['system.desktop.backdrop'] = url;
        console.log('Wallpaper saved successfully');
    } catch (error) {
        console.error('Failed to save wallpaper setting:', error);
    }
};

// 窗口管理
function bringToFront(win) {
    // 即使窗口处于全屏状态，也要能够置前
    // 全屏窗口的z-index是2000，我们需要设置更高的值
    const newZIndex = zIndex++;

    // 如果窗口是全屏状态，确保z-index足够高以覆盖其他全屏窗口
    // 使用setProperty并设置important标志，以覆盖CSS中的!important
    if (win.isFullscreen) {
        // 全屏窗口的z-index应该至少是2000，我们设置一个更高的值
        win.element.style.setProperty('z-index', Math.max(2000, newZIndex).toString(), 'important');
    } else {
        win.element.style.zIndex = newZIndex.toString();
    }
}

function minimizeWindow(id) {
    const win = windows.get(id);
    if (win) {
        win.isMinimized = true;
        win.element.classList.add('minimized');
        updateDock();
    }
}

function toggleFullscreen(id) {
    const win = windows.get(id);
    if (!win) return;

    if (win.isFullscreen) {
        // 退出全屏，恢复全屏前的状态
        win.element.classList.remove('fullscreen');
        win.isFullscreen = false;

        if (win.beforeFullscreenState) {
            win.element.style.left = `${win.beforeFullscreenState.x}px`;
            win.element.style.top = `${win.beforeFullscreenState.y}px`;
            win.element.style.width = `${win.beforeFullscreenState.width}px`;
            win.element.style.height = `${win.beforeFullscreenState.height}px`;
            win.beforeFullscreenState = null;
        }

        // 保存窗口状态（包括位置和尺寸）
        saveWindowState(win.app.key, win.element, win.isFullscreen, false);
    } else {
        // 进入全屏，保存当前状态
        const rect = win.element.getBoundingClientRect();
        win.beforeFullscreenState = {
            x: Math.round(rect.left),
            y: Math.round(rect.top),
            width: Math.round(rect.width),
            height: Math.round(rect.height)
        };

        win.element.classList.add('fullscreen');
        win.isFullscreen = true;

        // 只保存状态，不保存尺寸（因为全屏时尺寸是固定的）
        saveWindowState(win.app.key, win.element, win.isFullscreen, true);
    }
}

function closeWindow(id) {
    const win = windows.get(id);
    if (win) {
        // 关闭前立即保存窗口状态（不使用防抖，确保保存）
        const timerKey = `window_${win.app.key}`;
        if (windowStateSaveTimers[timerKey]) {
            clearTimeout(windowStateSaveTimers[timerKey]);
            delete windowStateSaveTimers[timerKey];
        }

        // 保存实际的窗口状态
        let state;
        if (win.isFullscreen && win.beforeFullscreenState) {
            // 如果窗口处于全屏状态，保存全屏前的状态和全屏状态
            state = {
                x: win.beforeFullscreenState.x,
                y: win.beforeFullscreenState.y,
                width: win.beforeFullscreenState.width,
                height: win.beforeFullscreenState.height,
                status: 'fullscreen' // 保存为全屏状态
            };
        } else {
            // 如果窗口处于窗口化状态，保存当前状态
            const rect = win.element.getBoundingClientRect();
            state = {
                x: Math.round(rect.left),
                y: Math.round(rect.top),
                width: Math.round(rect.width),
                height: Math.round(rect.height),
                status: 'windowed'
            };
        }

        // 同步保存（不使用 setTimeout，使用批量接口）
        (async () => {
            try {
                const settingsToSave = [
                    { key: `user.app.${win.app.key}.window.x`, value: state.x.toString(), description: '窗口X坐标' },
                    { key: `user.app.${win.app.key}.window.y`, value: state.y.toString(), description: '窗口Y坐标' },
                    { key: `user.app.${win.app.key}.window.width`, value: state.width.toString(), description: '窗口宽度' },
                    { key: `user.app.${win.app.key}.window.height`, value: state.height.toString(), description: '窗口高度' },
                    { key: `user.app.${win.app.key}.window.status`, value: state.status, description: '窗口状态' }
                ];
                await batchSetSettings(settingsToSave);
            } catch (error) {
                console.error(`Failed to save window state on close:`, error);
            }
        })();

        win.element.remove();
        windows.delete(id);
        updateDock();
    }
}

// 确保dock图标正确渲染（处理URL图标）
function ensureDockIconCorrect(iconEl, iconValue) {
    if (!iconEl) return;

    const hasImg = iconEl.querySelector('img') !== null;
    const currentText = iconEl.textContent.trim();

    // 检查当前内容是否是URL文本
    const isCurrentTextUrl = currentText && (currentText.startsWith('http://') || currentText.startsWith('https://'));

    // 确定应该使用的图标值（优先使用iconValue，如果不存在则使用currentText）
    const targetIcon = iconValue || (isCurrentTextUrl ? currentText : null);
    const isUrl = targetIcon && (targetIcon.startsWith('http://') || targetIcon.startsWith('https://'));

    // 如果当前显示的是URL文本，但没有img元素，需要创建img
    if (isCurrentTextUrl && !hasImg) {
        iconEl.innerHTML = '';
        const img = document.createElement('img');
        img.src = currentText; // 使用当前文本作为URL
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.objectFit = 'contain';
        img.onerror = function () {
            // 如果图片加载失败，显示默认图标
            iconEl.innerHTML = '';
            iconEl.textContent = '📱';
        };
        iconEl.appendChild(img);
    }
    // 如果图标应该是URL，但当前显示为文本（无论是URL文本还是其他文本），都需要创建img
    else if (isUrl && (!hasImg || isCurrentTextUrl || currentText === targetIcon)) {
        iconEl.innerHTML = '';
        const img = document.createElement('img');
        img.src = targetIcon;
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.objectFit = 'contain';
        img.onerror = function () {
            // 如果图片加载失败，显示默认图标
            iconEl.innerHTML = '';
            iconEl.textContent = '📱';
        };
        iconEl.appendChild(img);
    } else if (!isUrl && hasImg) {
        // 如果不再是URL，移除img，使用文本
        iconEl.innerHTML = '';
        iconEl.textContent = targetIcon || '📱';
    } else if (!isUrl && currentText !== (targetIcon || '📱')) {
        // 如果是文本图标，确保文本内容正确
        iconEl.textContent = targetIcon || '📱';
    } else if (isUrl && hasImg) {
        // 如果已经是URL图片，检查src是否需要更新
        const img = iconEl.querySelector('img');
        if (img && img.src !== targetIcon) {
            img.src = targetIcon;
        }
    }
}

// 更新工具坞
function updateDock() {
    const dock = document.getElementById('dock-items');
    if (!dock) return;

    // 首先修复所有已存在的dock图标（确保URL图标正确显示）
    dock.querySelectorAll('.dock-item[data-running]').forEach(item => {
        const runningId = parseInt(item.getAttribute('data-running') || '0');
        const win = windows.get(runningId);
        if (win) {
            const iconEl = item.querySelector('.dock-icon');
            if (iconEl) {
                ensureDockIconCorrect(iconEl, win.app.icon);
            }
        }
    });

    // 清除运行中的应用（保留固定应用，如设置）
    const runningApps = Array.from(dock.querySelectorAll('.dock-item[data-running]'));
    runningApps.forEach(el => {
        if (!el.hasAttribute('data-app')) {
            el.remove();
        }
    });

    // 添加所有运行中的应用（不仅仅是最小化的）
    // 设置应用的固定ID
    const SETTINGS_APP_ID = -999;

    windows.forEach((win, id) => {
        // 跳过设置应用，因为它已经有固定的dock图标
        if (id === SETTINGS_APP_ID) {
            return;
        }

        const existing = dock.querySelector(`[data-running="${id}"]`);
        if (!existing) {
            const item = document.createElement('div');
            item.className = 'dock-item';
            item.dataset.running = id.toString();
            item.title = win.app.name;

            const icon = document.createElement('div');
            icon.className = 'dock-icon';
            // 检查是否是URL图标
            if (win.app.icon && (win.app.icon.startsWith('http://') || win.app.icon.startsWith('https://'))) {
                const img = document.createElement('img');
                img.src = win.app.icon;
                img.style.width = '100%';
                img.style.height = '100%';
                img.style.objectFit = 'contain';
                icon.appendChild(img);
            } else {
                icon.textContent = win.app.icon || '📱';
            }

            item.appendChild(icon);
            item.addEventListener('click', () => {
                const currentWin = windows.get(id);
                if (!currentWin) return;

                if (currentWin.isMinimized) {
                    // 如果窗口已最小化，恢复窗口
                    currentWin.element.classList.remove('minimized');
                    currentWin.isMinimized = false;
                    bringToFront(currentWin);
                } else {
                    // 如果窗口已打开，检查是否已经在最前面
                    const currentZIndex = parseInt(currentWin.element.style.zIndex || '0');
                    const maxZIndex = Math.max(...Array.from(windows.values()).map(w =>
                        parseInt(w.element.style.zIndex || '0')
                    ));

                    // 如果已经在最前面，切换到最小化状态
                    if (currentZIndex >= maxZIndex && currentZIndex > 0) {
                        minimizeWindow(id);
                    } else {
                        // 如果不在最前面，将其置前
                        bringToFront(currentWin);
                    }
                }
                updateDock();
            });

            dock.appendChild(item);
        } else {
            // 更新现有图标的状态（可以添加激活状态的视觉反馈）
            if (win.isMinimized) {
                existing.classList.add('minimized');
            } else {
                existing.classList.remove('minimized');
            }

            // 更新title属性（用于悬浮提示）
            existing.title = win.app.name;

            // 更新图标内容（如果是URL，确保显示为图片）
            const iconEl = existing.querySelector('.dock-icon');
            ensureDockIconCorrect(iconEl, win.app.icon);

            // 更新已存在图标的点击事件，确保使用最新的窗口状态
            const newItem = existing.cloneNode(true);
            existing.parentNode.replaceChild(newItem, existing);
            newItem.addEventListener('click', () => {
                const currentWin = windows.get(id);
                if (!currentWin) return;

                if (currentWin.isMinimized) {
                    // 如果窗口已最小化，恢复窗口
                    currentWin.element.classList.remove('minimized');
                    currentWin.isMinimized = false;
                    bringToFront(currentWin);
                } else {
                    // 如果窗口已打开，检查是否已经在最前面
                    const currentZIndex = parseInt(currentWin.element.style.zIndex || '0');
                    const maxZIndex = Math.max(...Array.from(windows.values()).map(w =>
                        parseInt(w.element.style.zIndex || '0')
                    ));

                    // 如果已经在最前面，切换到最小化状态
                    if (currentZIndex >= maxZIndex && currentZIndex > 0) {
                        minimizeWindow(id);
                    } else {
                        // 如果不在最前面，将其置前
                        bringToFront(currentWin);
                    }
                }
                updateDock();
            });
        }
    });

    // 移除已关闭应用的dock图标
    const allRunningItems = Array.from(dock.querySelectorAll('.dock-item[data-running]'));
    allRunningItems.forEach(el => {
        const runningId = parseInt(el.getAttribute('data-running') || '0');
        if (!windows.has(runningId)) {
            el.remove();
        }
    });

    // 最后再次修复所有dock图标，确保URL图标正确显示为图片
    fixAllDockIcons();
}

// 桌面右键菜单
function showContextMenu(x, y) {
    const menu = document.getElementById('context-menu');
    if (!menu) return;

    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;
    menu.classList.remove('hidden');

    // 清除旧的事件监听
    const items = menu.querySelectorAll('.menu-item');
    items.forEach(item => {
        const newItem = item.cloneNode(true);
        item.parentNode.replaceChild(newItem, item);
    });

    // 添加新的事件监听
    const newAppBtn = menu.querySelector('[data-action="new-app"]');
    if (newAppBtn) {
        newAppBtn.addEventListener('click', () => {
            menu.classList.add('hidden');
            showNewAppModal();
        });
    }

    const organizeBtn = menu.querySelector('[data-action="organize"]');
    if (organizeBtn) {
        organizeBtn.addEventListener('click', () => {
            menu.classList.add('hidden');
            // 整理图标逻辑
        });
    }

    const wallpaperBtn = menu.querySelector('[data-action="wallpaper"]');
    if (wallpaperBtn) {
        wallpaperBtn.addEventListener('click', () => {
            menu.classList.add('hidden');
            // 更换壁纸逻辑
        });
    }
}

// 应用右键菜单
let currentAppMenu = null;

function showAppContextMenu(x, y, app) {
    const menu = document.getElementById('app-context-menu');
    if (!menu) return;

    currentAppMenu = app;
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;
    menu.classList.remove('hidden');

    // 清除旧的事件监听
    const items = menu.querySelectorAll('.menu-item');
    items.forEach(item => {
        const newItem = item.cloneNode(true);
        item.parentNode.replaceChild(newItem, item);
    });

    // 添加新的事件监听
    const renameBtn = menu.querySelector('[data-action="rename-app"]');
    if (renameBtn) {
        renameBtn.addEventListener('click', () => {
            menu.classList.add('hidden');
            showRenameAppModal(app);
        });
    }

    const deleteBtn = menu.querySelector('[data-action="delete-app"]');
    if (deleteBtn) {
        deleteBtn.addEventListener('click', () => {
            menu.classList.add('hidden');
            deleteAppConfirm(app);
        });
    }
}

// 隐藏右键菜单
document.addEventListener('click', (e) => {
    const menu = document.getElementById('context-menu');
    const appMenu = document.getElementById('app-context-menu');
    if (menu && !menu.contains(e.target)) menu.classList.add('hidden');
    if (appMenu && !appMenu.contains(e.target)) appMenu.classList.add('hidden');
});

// 新建应用模态框
function showNewAppModal() {
    const modal = document.getElementById('new-app-modal');
    if (modal) {
        modal.classList.remove('hidden');
        // 初始化图标选择器
        setTimeout(() => {
            initIconSelector();
        }, 100);
    }
}

function hideNewAppModal() {
    const modal = document.getElementById('new-app-modal');
    if (modal) modal.classList.add('hidden');
}

// 重命名应用
function showRenameAppModal(app) {
    const modal = document.getElementById('rename-app-modal');
    const nameInput = document.getElementById('rename-app-name');
    if (modal && nameInput) {
        nameInput.value = app.name;
        nameInput.dataset.appId = app.id.toString();
        modal.classList.remove('hidden');
    }
}

function hideRenameAppModal() {
    const modal = document.getElementById('rename-app-modal');
    if (modal) modal.classList.add('hidden');
}

// 删除应用确认
async function deleteAppConfirm(app) {
    if (confirm(`确定要删除应用 "${app.name}" 吗？`)) {
        try {
            await deleteApp(app.id);
            // 从列表中移除
            apps = apps.filter(a => a.id !== app.id);
            // 如果应用窗口已打开，关闭它
            if (windows.has(app.id)) {
                closeWindow(app.id);
            }
            // 重新渲染图标
            renderDesktopIcons();
        } catch (error) {
            console.error('Failed to delete app:', error);
            alert('删除应用失败');
        }
    }
}

// 应用类型切换
const categorySelect = document.getElementById('app-category');
if (categorySelect) {
    categorySelect.addEventListener('change', (e) => {
        const category = e.target.value;
        const builtinGroup = document.getElementById('builtin-select-group');
        const iframeGroup = document.getElementById('iframe-url-group');
        const iframeIconGroup = document.getElementById('iframe-icon-group');
        const codeGroup = document.getElementById('code-editor-group');
        const appIconGroup = document.getElementById('app-icon-group');

        if (builtinGroup) builtinGroup.classList.toggle('hidden', category !== 'builtin');
        if (iframeGroup) iframeGroup.classList.toggle('hidden', category !== 'iframe');
        if (iframeIconGroup) iframeIconGroup.classList.toggle('hidden', category !== 'iframe');
        if (codeGroup) codeGroup.classList.toggle('hidden', category !== 'code');
        // 对于iframe类型，隐藏默认的图标输入框；对于其他类型，显示默认的图标输入框
        if (appIconGroup) appIconGroup.classList.toggle('hidden', category === 'iframe');

        // 如果是iframe类型，初始化图标选择器
        if (category === 'iframe') {
            setTimeout(() => {
                initIconSelector();
            }, 100);
        }
    });
}

// 图标选择器事件
function initIconSelector() {
    const iconSelector = document.getElementById('icon-selector');
    const customIconInput = document.getElementById('app-icon-custom');

    if (iconSelector) {
        // 清除旧的事件监听器
        const newSelector = iconSelector.cloneNode(true);
        iconSelector.parentNode.replaceChild(newSelector, iconSelector);

        // 添加图标选择事件
        newSelector.querySelectorAll('.icon-option').forEach(option => {
            option.addEventListener('click', () => {
                // 移除其他选中状态
                newSelector.querySelectorAll('.icon-option').forEach(opt => {
                    opt.classList.remove('selected');
                });
                // 添加选中状态
                option.classList.add('selected');
                // 更新自定义输入框
                if (customIconInput) {
                    customIconInput.value = option.dataset.icon;
                }
            });
        });
    }
}

// 获取网站favicon
async function getFavicon(url) {
    if (!url) return null;

    try {
        // 确保URL是完整的
        let fullUrl = url;
        if (!url.startsWith('http://') && !url.startsWith('https://')) {
            fullUrl = 'https://' + url;
        }

        const urlObj = new URL(fullUrl);
        const hostname = urlObj.hostname;

        // 直接使用Google的favicon服务，这是最可靠的方法
        // 它会自动尝试获取网站的favicon，如果失败则返回默认图标
        return `https://www.google.com/s2/favicons?domain=${hostname}&sz=64`;
    } catch (error) {
        console.error('Failed to get favicon:', error);
        // 如果URL解析失败，返回默认图标
        return '🌐';
    }
}

// 获取网页信息（标题和favicon）
async function getWebPageInfo(url) {
    if (!url) return null;

    try {
        const response = await apiRequest('/apps/webpage-info', {
            method: 'POST',
            body: JSON.stringify({ url: url }),
        });
        return response;
    } catch (error) {
        console.error('Failed to get webpage info:', error);
        return null;
    }
}

// 监听iframe URL输入，自动获取favicon和标题
const iframeUrlInput = document.getElementById('iframe-url');
if (iframeUrlInput) {
    let webpageInfoFetchTimer;
    iframeUrlInput.addEventListener('input', async (e) => {
        const url = e.target.value.trim();

        // 使用防抖，避免频繁请求
        if (webpageInfoFetchTimer) {
            clearTimeout(webpageInfoFetchTimer);
        }

        webpageInfoFetchTimer = setTimeout(async () => {
            if (url && url.length > 4) {
                // 检查应用名称是否为空
                const appNameInput = document.getElementById('app-name');
                const isNameEmpty = !appNameInput || !appNameInput.value.trim();

                // 检查是否已经选择了图标
                const iconSelector = document.getElementById('icon-selector');
                const selectedIcon = iconSelector?.querySelector('.icon-option.selected');
                const customIconInput = document.getElementById('app-icon-custom');
                const isIconEmpty = !selectedIcon && (!customIconInput || !customIconInput.value.trim());

                // 如果名称或图标为空，尝试获取网页信息
                if (isNameEmpty || isIconEmpty) {
                    const pageInfo = await getWebPageInfo(url);
                    if (pageInfo) {
                        // 如果应用名称为空，填充标题
                        if (isNameEmpty && pageInfo.title) {
                            if (appNameInput) {
                                appNameInput.value = pageInfo.title;
                                console.log('自动获取网页标题:', pageInfo.title);
                            }
                        }

                        // 如果图标为空，填充favicon
                        if (isIconEmpty && pageInfo.favicon) {
                            if (customIconInput) {
                                customIconInput.value = pageInfo.favicon;
                                console.log('自动获取网站图标:', pageInfo.favicon);
                            }
                        }
                    } else {
                        // 如果获取失败，至少尝试获取favicon
                        if (isIconEmpty) {
                            const favicon = await getFavicon(url);
                            if (favicon && customIconInput) {
                                customIconInput.value = favicon;
                                console.log('自动获取网站图标:', favicon);
                            }
                        }
                    }
                }
            }
        }, 1000); // 1秒防抖
    });
}

// 提交新建应用
const newAppForm = document.getElementById('new-app-form');
if (newAppForm) {
    newAppForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        let name = document.getElementById('app-name').value;
        const category = document.getElementById('app-category').value;
        let icon = '📱';
        let code = '';
        let url = '';

        if (category === 'builtin') {
            const builtinApp = document.getElementById('builtin-app').value;
            name = builtinApp === 'clock' ? '时钟' :
                builtinApp === 'calendar' ? '日历' :
                    builtinApp === 'calculator' ? '计算器' : '设置';
            // 内置应用使用默认图标输入框
            icon = document.getElementById('app-icon').value || '📱';
        } else if (category === 'iframe') {
            url = document.getElementById('iframe-url').value;
            // iframe应用使用自定义图标输入框
            const customIconInput = document.getElementById('app-icon-custom');
            icon = customIconInput ? customIconInput.value.trim() : '';

            // 如果没有选择图标，尝试获取favicon
            if (!icon) {
                icon = await getFavicon(url) || '🌐';
            }
        } else if (category === 'code') {
            code = document.getElementById('app-code').value;
            // 代码应用使用默认图标输入框
            icon = document.getElementById('app-icon').value || '📱';
        }

        try {
            // 生成唯一key
            const key = `app_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

            // 不设置x/y坐标，让grid自动排列
            const app = await createApp({
                key: key,
                name: name,
                icon: icon,
                category: category,
                code: code,
                url: url,
                x: 0,
                y: 0,
            });
            apps.push(app);
            renderDesktopIcons();
            hideNewAppModal();
            newAppForm.reset();
            // 重置图标选择器
            initIconSelector();
        } catch (error) {
            console.error('Failed to create app:', error);
            alert('创建应用失败');
        }
    });
}

// 登录表单
const loginForm = document.getElementById('login-form');
if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value;
        const errorEl = document.getElementById('login-error');

        try {
            await login(username, password);
            showDesktop();
            await loadApps();
        } catch (error) {
            if (errorEl) {
                errorEl.textContent = '登录失败，请检查用户名和密码';
            }
        }
    });
}

// 关闭模态框
const closeModal = document.getElementById('close-modal');
if (closeModal) {
    closeModal.addEventListener('click', hideNewAppModal);
}

const closeRenameModal = document.getElementById('close-rename-modal');
if (closeRenameModal) {
    closeRenameModal.addEventListener('click', hideRenameAppModal);
}

// 重命名应用表单
const renameAppForm = document.getElementById('rename-app-form');
if (renameAppForm) {
    renameAppForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const nameInput = document.getElementById('rename-app-name');
        const appId = parseInt(nameInput.dataset.appId);
        const newName = nameInput.value.trim();

        if (!newName) {
            alert('应用名称不能为空');
            return;
        }

        try {
            const app = apps.find(a => a.id === appId);
            if (!app) {
                alert('应用不存在');
                return;
            }

            // 更新应用名称，同时保留其他字段
            const updatedApp = await updateApp(appId, {
                key: app.key,
                name: newName,
                icon: app.icon,
                category: app.category,
                code: app.code,
                url: app.url,
                x: app.x,
                y: app.y,
            });
            // 更新本地应用数据
            Object.assign(app, updatedApp);

            // 更新窗口标题（如果窗口已打开）
            if (windows.has(appId)) {
                const win = windows.get(appId);
                const titleEl = win.element.querySelector('.window-title');
                if (titleEl) titleEl.textContent = newName;
            }

            // 重新渲染图标
            renderDesktopIcons();
            hideRenameAppModal();
        } catch (error) {
            console.error('Failed to rename app:', error);
            alert('重命名失败');
        }
    });
}

// 桌面右键菜单
const desktopBackground = document.getElementById('desktop-background');
if (desktopBackground) {
    desktopBackground.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        showContextMenu(e.clientX, e.clientY);
    });
}

// 初始化
init();
