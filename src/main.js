const { app, BrowserWindow, Menu, Tray, shell, ipcMain, session } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

// 设置用户数据目录，确保缓存和Cookie持久化
app.setPath('userData', path.join(os.homedir(), '.jike-desktop'));

// 简单的配置存储实现（替代electron-store）
class SimpleStore {
  constructor() {
    this.configPath = path.join(app.getPath('userData'), 'config.json');
    this.data = this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.configPath)) {
        return JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
      }
    } catch (error) {
      console.error('加载配置失败:', error);
    }
    return {};
  }

  save() {
    try {
      // 确保目录存在
      const dir = path.dirname(this.configPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.configPath, JSON.stringify(this.data, null, 2));
    } catch (error) {
      console.error('保存配置失败:', error);
    }
  }

  get(key, defaultValue) {
    const keys = key.split('.');
    let value = this.data;
    for (const k of keys) {
      if (value && typeof value === 'object' && k in value) {
        value = value[k];
      } else {
        return defaultValue;
      }
    }
    return value;
  }

  set(key, value) {
    const keys = key.split('.');
    let current = this.data;
    for (let i = 0; i < keys.length - 1; i++) {
      const k = keys[i];
      if (!(k in current) || typeof current[k] !== 'object') {
        current[k] = {};
      }
      current = current[k];
    }
    current[keys[keys.length - 1]] = value;
    this.save();
  }
}

// 创建配置存储
const store = new SimpleStore();

let mainWindow;
let tray;
let isQuitting = false;

// 应用配置
const APP_CONFIG = {
  baseUrl: 'https://web.okjike.com',
  windowConfig: {
    width: 1200,
    height: 800,
    minWidth: 480,
    minHeight: 600
  }
};

function createWindow() {
  // 获取保存的窗口状态
  const windowState = store.get('windowState', {
    width: APP_CONFIG.windowConfig.width,
    height: APP_CONFIG.windowConfig.height,
    isMaximized: false,
    isVertical: true
  });

  // 确保图标路径正确
  const iconPath = path.join(__dirname, '../assets/icon.icns');
  console.log('应用图标路径:', iconPath);
  console.log('图标文件是否存在:', fs.existsSync(iconPath));

  mainWindow = new BrowserWindow({
    width: windowState.width,
    height: windowState.height,
    minWidth: APP_CONFIG.windowConfig.minWidth,
    minHeight: APP_CONFIG.windowConfig.minHeight,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      preload: path.join(__dirname, 'preload.js'),
      // 设置用户代理
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    },
    icon: iconPath,
    titleBarStyle: 'default',
    show: false
  });

  // 恢复窗口状态
  if (windowState.isMaximized) {
    mainWindow.maximize();
  }

  // 设置用户代理（双重保险）
  mainWindow.webContents.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');

  // 加载即刻网页
  console.log('正在加载即刻网页...');
  mainWindow.loadURL(APP_CONFIG.baseUrl);

  // 窗口准备好后显示
  mainWindow.once('ready-to-show', () => {
    console.log('窗口准备就绪，显示窗口');
    mainWindow.show();
    
    // 如果是竖屏模式，调整窗口尺寸
    if (windowState.isVertical) {
      toggleVerticalMode();
    }
  });

  // 监听页面加载事件
  mainWindow.webContents.on('did-finish-load', () => {
    console.log('页面加载完成');
  });

  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    console.error('页面加载失败:', errorCode, errorDescription, validatedURL);
  });

  // 确保网页右键菜单正常工作
  mainWindow.webContents.on('context-menu', (event, params) => {
    // 不阻止默认的右键菜单行为，让网页自己处理
    // 这里什么都不做，保持默认行为
  });

  // 保存窗口状态
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
      return;
    }

    const bounds = mainWindow.getBounds();
    store.set('windowState', {
      width: bounds.width,
      height: bounds.height,
      isMaximized: mainWindow.isMaximized(),
      isVertical: store.get('windowState.isVertical', false)
    });
  });

  // 处理外部链接
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // 开发模式下打开开发者工具（已禁用，可通过托盘菜单手动打开）
  // if (process.argv.includes('--dev')) {
  //   mainWindow.webContents.openDevTools();
  // }
}

function createTray() {
  // 尝试使用不同的图标路径
  const possibleIconPaths = [
    path.join(__dirname, '../assets/tray-icon.png'),
    path.join(__dirname, '../assets/icon.png'),
    path.join(__dirname, '../assets/icon.svg')
  ];
  
  let trayIconPath = null;
  console.log('正在查找托盘图标...');
  
  for (const iconPath of possibleIconPaths) {
    console.log('检查图标路径:', iconPath);
    if (fs.existsSync(iconPath)) {
      trayIconPath = iconPath;
      console.log('找到图标:', iconPath);
      break;
    }
  }

  if (!trayIconPath) {
    console.error('未找到托盘图标文件');
    console.log('当前工作目录:', process.cwd());
    console.log('__dirname:', __dirname);
    return;
  }

  try {
    tray = new Tray(trayIconPath);
    console.log('托盘图标创建成功');
  } catch (error) {
    console.error('创建托盘图标失败:', error);
    console.log('应用将继续运行，但没有托盘图标');
    return;
  }
  
  tray.setToolTip('即刻桌面端');
  
  // 右键菜单
  const contextMenu = Menu.buildFromTemplate([
    {
      label: '查看主页',
      click: () => {
        showWindow();
        mainWindow.loadURL(APP_CONFIG.baseUrl);
      }
    },
    {
      label: '关注页面',
      click: () => {
        showWindow();
        mainWindow.loadURL(`${APP_CONFIG.baseUrl}/following`);
      }
    },
    {
      label: '消息页面',
      click: () => {
        showWindow();
        mainWindow.loadURL(`${APP_CONFIG.baseUrl}/notification`);
      }
    },
    {
      label: '个人主页',
      click: async () => {
        showWindow();
        // 尝试获取用户UID并跳转到个人页面
        const uid = await getUserUID();
        if (uid) {
          mainWindow.loadURL(`${APP_CONFIG.baseUrl}/u/${uid}`);
        } else {
          // 如果无法获取UID，跳转到主页让用户登录
          mainWindow.loadURL(APP_CONFIG.baseUrl);
        }
      }
    },
    {
      label: '探索页面',
      click: () => {
        showWindow();
        mainWindow.loadURL(`${APP_CONFIG.baseUrl}/explore`);
      }
    },
    { type: 'separator' },
    {
      label: '发送新内容',
      click: () => {
        showWindow();
        mainWindow.webContents.executeJavaScript(`
          (function() {
            // 等待页面完全加载
            if (document.readyState !== 'complete') {
              window.addEventListener('load', triggerCreate);
              return;
            }
            
            function triggerCreate() {
              // 尝试多种选择器来找到创建按钮
              const selectors = [
                'button[aria-label="创建动态"]',
                'button[aria-label="创建"]',
                '.jk-circle-btn-primary',
                '[data-testid="create-button"]',
                'button[title="创建动态"]',
                'button[title="创建"]',
                '.create-button',
                '.compose-button'
              ];
              
              let createBtn = null;
              for (const selector of selectors) {
                createBtn = document.querySelector(selector);
                if (createBtn) {
                  console.log('找到创建按钮:', selector);
                  break;
                }
              }
              
              if (createBtn) {
                // 确保按钮可见且可点击
                createBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
                setTimeout(() => {
                  createBtn.click();
                  console.log('已点击创建按钮');
                }, 100);
              } else {
                console.log('未找到创建按钮，尝试键盘快捷键');
                // 尝试使用键盘快捷键
                const event = new KeyboardEvent('keydown', {
                  key: 'n',
                  code: 'KeyN',
                  ctrlKey: true,
                  bubbles: true
                });
                document.dispatchEvent(event);
              }
            }
            
            triggerCreate();
          })();
        `);
      }
    },
    { type: 'separator' },
    {
      label: '切换显示模式',
      submenu: [
        {
          label: '横屏模式',
          type: 'radio',
          checked: !store.get('windowState.isVertical', false),
          click: () => toggleHorizontalMode()
        },
        {
          label: '竖屏模式',
          type: 'radio',
          checked: store.get('windowState.isVertical', false),
          click: () => toggleVerticalMode()
        }
      ]
    },
    { type: 'separator' },
    {
      label: '重新加载',
      click: () => {
        mainWindow.reload();
      }
    },
    {
      label: '开发者工具',
      click: () => {
        mainWindow.webContents.openDevTools();
      }
    },
    { type: 'separator' },
    {
      label: '退出',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);

  // 左键点击显示/隐藏窗口
  tray.on('click', (event, bounds) => {
    console.log('托盘图标被点击');
    if (mainWindow.isVisible()) {
      console.log('隐藏窗口');
      mainWindow.hide();
    } else {
      console.log('显示窗口');
      mainWindow.show();
      mainWindow.focus();
    }
  });

  // 右键点击显示菜单
  tray.on('right-click', () => {
    console.log('托盘图标右键点击');
    tray.popUpContextMenu(contextMenu);
  });
}

function showWindow() {
  if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
  }
}

function toggleHorizontalMode() {
  if (mainWindow) {
    mainWindow.setSize(1200, 800);
    store.set('windowState.isVertical', false);
  }
}

function toggleVerticalMode() {
  if (mainWindow) {
    mainWindow.setSize(240, 800);
    store.set('windowState.isVertical', true);
  }
}

async function getUserUID() {
  try {
    // 尝试从页面中提取用户UID
    const uid = await mainWindow.webContents.executeJavaScript(`
      // 尝试从个人主页链接中提取UID
      const profileLink = document.querySelector('a[aria-label="个人主页"]');
      if (profileLink) {
        const href = profileLink.getAttribute('href');
        const match = href.match(/\\/u\\/([^/?]+)/);
        return match ? match[1] : null;
      }
      
      // 尝试从URL中提取
      if (window.location.pathname.startsWith('/u/')) {
        return window.location.pathname.split('/u/')[1].split('/')[0];
      }
      
      return null;
    `);
    
    return uid;
  } catch (error) {
    console.error('获取用户UID失败:', error);
    return null;
  }
}

// 应用事件处理
app.whenReady().then(() => {
  // 设置全局用户代理
  session.defaultSession.webRequest.onBeforeSendHeaders((details, callback) => {
    details.requestHeaders['User-Agent'] = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    callback({ requestHeaders: details.requestHeaders });
  });

  console.log('应用启动，创建窗口和托盘');
  createWindow();
  createTray();
});

app.on('window-all-closed', () => {
  // 在macOS上，保持应用运行即使所有窗口都关闭了
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  } else {
    mainWindow.show();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
});

// IPC 事件处理
ipcMain.handle('get-user-uid', getUserUID);
ipcMain.handle('toggle-vertical-mode', toggleVerticalMode);
ipcMain.handle('toggle-horizontal-mode', toggleHorizontalMode); 