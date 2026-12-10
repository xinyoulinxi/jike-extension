// jike plus - Background Service Worker
// 使用Chrome官方Side Panel API

console.log('jike plus Background script loaded - 使用官方Side Panel API');

// 诊断API支持情况
function diagnoseSidePanelAPI() {
  console.log('=== Side Panel API 诊断 ===');
  console.log('chrome.sidePanel 可用:', !!chrome.sidePanel);
  console.log('setPanelBehavior 方法:', !!chrome.sidePanel?.setPanelBehavior);
  console.log('getPanelBehavior 方法:', !!chrome.sidePanel?.getPanelBehavior);
  console.log('setOptions 方法:', !!chrome.sidePanel?.setOptions);
  console.log('open 方法:', !!chrome.sidePanel?.open);
  
  // 检查Chrome版本
  const userAgent = navigator.userAgent;
  const chromeVersionMatch = userAgent.match(/Chrome\/(\d+)/);
  if (chromeVersionMatch) {
    const chromeVersion = parseInt(chromeVersionMatch[1]);
    console.log('Chrome 版本:', chromeVersion);
    console.log('支持 Side Panel API:', chromeVersion >= 114);
    console.log('支持 setPanelBehavior:', chromeVersion >= 116);
  }
  
  console.log('=== 诊断完成 ===');
}

// 运行诊断
diagnoseSidePanelAPI();

// Service Worker启动时初始化设置
initializeSettings();

// 插件安装时的初始化
chrome.runtime.onInstalled.addListener(() => {
  console.log('jike plus 插件已安装，初始化Side Panel');
  
  // 初始化设置
  initializeSettings();
  
  // 创建右键上下文菜单
  chrome.contextMenus.create({
    id: 'openSidePanel',
    title: '打开侧边栏',
    contexts: ['action'] // 只在插件图标上显示
  });
  
  chrome.contextMenus.create({
    id: 'openOptions',
    title: '插件设置',
    contexts: ['action']
  });
  
  console.log('右键上下文菜单已创建');
});

// 初始化设置
function initializeSettings() {
  console.log('开始初始化设置...');
  chrome.storage.sync.get({
    directSidePanel: false
  }, function(items) {
    console.log('读取到的设置:', items);
    updateActionBehavior(items.directSidePanel);
  });
}

// 更新图标点击行为
function updateActionBehavior(directSidePanel) {
  console.log('更新图标点击行为:', directSidePanel);
  
  try {
    if (directSidePanel) {
      console.log('启用左键直接打开侧边栏');
      
      // 第一步：移除popup以允许直接点击
      chrome.action.setPopup({ popup: '' });
      console.log('popup已禁用');
      
      // 第二步：设置side panel行为
      chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
      console.log('setPanelBehavior设置为true完成');
      
    } else {
      console.log('禁用左键直接打开侧边栏，使用popup');
      
      // 第一步：恢复popup
      chrome.action.setPopup({ popup: 'html/popup.html' });
      console.log('popup已恢复');
      
      // 第二步：禁用side panel直接点击
      chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
      console.log('setPanelBehavior设置为false完成');
    }
    
    // 强制刷新所有标签页的侧边栏设置
    chrome.tabs.query({}, (tabs) => {
      tabs.forEach(tab => {
        try {
          chrome.sidePanel.setOptions({
            tabId: tab.id,
            enabled: true
          });
        } catch (error) {
          // 忽略错误，可能是某些特殊页面
        }
      });
    });
    
  } catch (error) {
    console.error('设置图标点击行为失败:', error);
  }
}

// 监听设置变化
chrome.storage.onChanged.addListener((changes, namespace) => {
  console.log('Storage变化监听:', { changes, namespace });
  
  if (namespace === 'sync' && changes.directSidePanel) {
    console.log('直接打开侧边栏设置已变更:', {
      oldValue: changes.directSidePanel.oldValue,
      newValue: changes.directSidePanel.newValue
    });
    updateActionBehavior(changes.directSidePanel.newValue);
  }
  
  // 调试：打印所有变化
  for (let [key, {oldValue, newValue}] of Object.entries(changes)) {
    console.log(`设置变化 - ${key}: ${oldValue} -> ${newValue}`);
  }
});

// 检查是否是即刻网站
function isJikeWebsite(url) {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname === 'web.okjike.com';
  } catch (error) {
    return false;
  }
}

// 监听扩展图标点击事件（当popup被禁用时）
chrome.action.onClicked.addListener(async (tab) => {
  console.log('扩展图标被点击，当前标签页:', tab);
  
  // 检查当前设置
  chrome.storage.sync.get(['directSidePanel'], async function(items) {
    if (items.directSidePanel) {
      console.log('直接打开侧边栏模式，尝试打开侧边栏');
      try {
        if (!chrome.sidePanel) {
          console.error('chrome.sidePanel API 不可用');
          return;
        }
        
        await chrome.sidePanel.open({ windowId: tab.windowId });
        console.log('侧边栏已通过直接点击打开');
      } catch (error) {
        console.error('通过直接点击打开侧边栏失败:', error);
      }
    } else {
      console.log('popup模式，但popup被禁用了，这不应该发生');
    }
  });
});

// 处理右键上下文菜单点击
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  console.log('右键菜单被点击:', info.menuItemId, '标签页:', tab);
  
  if (info.menuItemId === 'openSidePanel') {
    console.log('通过右键菜单打开侧边栏');
    try {
      if (!chrome.sidePanel) {
        console.error('chrome.sidePanel API 不可用');
        return;
      }
      
      await chrome.sidePanel.open({ windowId: tab.windowId });
      console.log('侧边栏已通过右键菜单打开');
    } catch (error) {
      console.error('通过右键菜单打开侧边栏失败:', error);
    }
  } else if (info.menuItemId === 'openOptions') {
    console.log('通过右键菜单打开设置页面');
    try {
      chrome.runtime.openOptionsPage();
      console.log('设置页面已通过右键菜单打开');
    } catch (error) {
      console.error('通过右键菜单打开设置页面失败:', error);
    }
  }
});

// 监听来自popup的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Background收到消息:', request, '来自:', sender);
  
  if (request.action === 'toggleSidebar' || request.action === 'openSidePanel') {
    console.log('处理打开侧边栏请求');
    
    chrome.tabs.query({active: true, currentWindow: true}, async (tabs) => {
      console.log('查询到活跃标签页:', tabs);
      
      if (tabs[0]) {
        console.log('从popup打开侧边栏，标签页ID:', tabs[0].id, '窗口ID:', tabs[0].windowId);
        
        try {
          // 检查sidePanel API是否可用
          if (!chrome.sidePanel) {
            console.error('chrome.sidePanel API 不可用');
            sendResponse({ success: false, error: 'sidePanel API 不可用' });
            return;
          }
          
          console.log('调用chrome.sidePanel.open');
          await chrome.sidePanel.open({ windowId: tabs[0].windowId });
          console.log('侧边栏已从popup打开');
          sendResponse({ success: true });
        } catch (error) {
          console.error('从popup打开侧边栏失败:', error);
          sendResponse({ success: false, error: error.message });
        }
      } else {
        console.error('未找到活跃标签页');
        sendResponse({ success: false, error: '未找到活跃标签页' });
      }
    });
    return true; // 保持消息通道开放
  } else if (request.action === 'fetchImageAsDataUrl' && request.url) {
    (async () => {
      try {
        const parsed = new URL(request.url);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          sendResponse({ success: false, error: 'Unsupported protocol' });
          return;
        }
        const resp = await fetch(request.url);
        if (!resp.ok) {
          sendResponse({ success: false, error: `HTTP ${resp.status}` });
          return;
        }
        const contentType = resp.headers.get('content-type') || 'image/jpeg';
        const buffer = await resp.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = '';
        const chunkSize = 0x8000;
        for (let i = 0; i < bytes.length; i += chunkSize) {
          binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
        }
        const base64 = btoa(binary);
        sendResponse({ success: true, dataUrl: `data:${contentType};base64,${base64}` });
      } catch (error) {
        sendResponse({ success: false, error: error.message });
      }
    })();
    return true;
  } else if (request.action === 'getSidePanelStatus') {
    console.log('获取侧边栏状态请求');
    // 获取侧边栏状态
    chrome.sidePanel.getOptions({})
      .then((options) => {
        console.log('侧边栏选项:', options);
        sendResponse({ success: true, options });
      })
      .catch((error) => {
        console.error('获取侧边栏选项失败:', error);
        sendResponse({ success: false, error: error.message });
      });
    return true; // 保持消息通道开放
  }
  
  console.log('未处理的消息:', request);
  sendResponse({success: true});
});

// 监听标签页更新事件，侧边栏在所有域名下都启用
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    console.log('页面加载完成:', tab.url);
      try {
      // 侧边栏在所有域名下都启用
        await chrome.sidePanel.setOptions({
          tabId,
          enabled: true
        });
      
      if (isJikeWebsite(tab.url)) {
        console.log('检测到即刻网站，用户预览功能可用');
      } else {
        console.log('非即刻网站，仅侧边栏功能可用');
      }
      } catch (error) {
        console.log('设置侧边栏选项失败:', error);
    }
  }
});

// 监听标签页激活事件
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    console.log('切换到标签页:', activeInfo.tabId, '页面:', tab.url);
    
    // 侧边栏在所有标签页都启用
    await chrome.sidePanel.setOptions({
      tabId: activeInfo.tabId,
      enabled: true
    });
  } catch (error) {
    console.log('处理标签页激活事件失败:', error);
  }
});

// 监听窗口焦点变化
chrome.windows.onFocusChanged.addListener((windowId) => {
  if (windowId !== chrome.windows.WINDOW_ID_NONE) {
    console.log('窗口焦点变化:', windowId);
    // 侧边栏状态会自动保持
  }
});

console.log('Background script 初始化完成 - 支持设置控制的图标点击行为');

// Jike Plus Background Service Worker

// 监听安装事件，可以在这里进行一些初始化操作
self.addEventListener('install', (event) => {
  console.log('Jike Plus Service Worker a安装成功');
});

// 监听激活事件
self.addEventListener('activate', (event) => {
  console.log('Jike Plus Service Worker 激活成功');
});

// 监听来自内容脚本或弹窗脚本的消息
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'START_DOWNLOAD') {
    console.log('收到下载任务:', event.data.payload);
    // 这里将调用后台下载逻辑
    startBackgroundDownload(event.data.payload);
  }
});

// 后台下载任务的状态
let currentDownloadJob = null;

/**
 * 开始后台下载
 * @param {object} payload - 包含 username 和 settings 的对象
 */
async function startBackgroundDownload(payload) {
  if (currentDownloadJob) {
    console.warn('已有下载任务正在进行中，请等待上一个任务完成。');
    // 可以考虑向UI发送一个通知
    return;
  }

  const { username, settings } = payload;
  currentDownloadJob = {
    username,
    status: 'starting',
    progress: 0,
    message: '准备开始...',
    startTime: Date.now(),
  };

  console.log(`开始下载用户 ${username} 的帖子`);

  try {
    // 动态导入所需的脚本
    // 注意：importScripts 在 Service Worker 中是同步的
    self.importScripts('apiService.js', 'postDownloader.js');
    
    // 实例化服务
    const apiService = new ApiService();
    const postDownloader = new PostDownloader();
    
    // 覆盖下载器的进度回调，以更新后台状态
    postDownloader.progressCallback = (progress, text) => {
      updateDownloadProgress(progress, text);
    };

    // 运行下载流程（需要稍微重构postDownloader的核心逻辑）
    // 这是一个简化的示意，实际需要将startDownload的核心逻辑移植过来
    console.log('下载器和API服务已实例化');
    
    // 模拟下载流程
    await mockDownloadFlow();


    // TODO: 将 postDownloader.js 中的核心下载逻辑移植到这里
    // 1. 获取用户信息
    // 2. 获取所有帖子
    // 3. 下载图片
    // 4. 生成Markdown/HTML
    // 5. 打包ZIP
    // 6. 触发下载
    
    updateDownloadProgress(100, '下载完成！');
    sendDownloadCompleteNotification(username);

  } catch (error) {
    console.error('后台下载失败:', error);
    currentDownloadJob.status = 'error';
    currentDownloadJob.message = error.message;
    sendDownloadErrorNotification(username, error.message);
  } finally {
    // 清理任务
    currentDownloadJob = null;
    clearBadge();
  }
}

/**
 * 更新下载进度，并显示在插件图标上
 * @param {number} progress - 进度 (0-100)
 * @param {string} text - 进度文本
 */
function updateDownloadProgress(progress, text) {
  if (!currentDownloadJob) return;

  currentDownloadJob.progress = progress;
  currentDownloadJob.message = text;
  
  console.log(`下载进度: ${progress}% - ${text}`);
  
  // 更新插件图标上的徽章
  if (progress > 0 && progress < 100) {
    chrome.action.setBadgeText({ text: `${Math.round(progress)}%` });
    chrome.action.setBadgeBackgroundColor({ color: '#007BFF' });
  } else {
    clearBadge();
  }
}

/**
 * 清除插件图标上的徽章
 */
function clearBadge() {
  chrome.action.setBadgeText({ text: '' });
}

/**
 * 发送下载完成通知
 * @param {string} username - 用户名
 */
function sendDownloadCompleteNotification(username) {
  chrome.notifications.create('', {
    type: 'basic',
    iconUrl: '../icons/icon128.png',
    title: 'Jike Plus 下载完成',
    message: `用户 ${username} 的帖子已成功下载！`,
    priority: 2
  });
}

/**
 * 发送下载失败通知
 * @param {string} username - 用户名
 * @param {string} errorMessage - 错误信息
 */
function sendDownloadErrorNotification(username, errorMessage) {
  chrome.notifications.create('', {
    type: 'basic',
    iconUrl: '../icons/icon128.png',
    title: 'Jike Plus 下载失败',
    message: `下载用户 ${username} 的帖子时发生错误: ${errorMessage}`,
    priority: 2
  });
}


// --- 模拟流程 ---
async function mockDownloadFlow() {
  await new Promise(resolve => setTimeout(resolve, 1000));
  updateDownloadProgress(10, '获取用户信息...');
  await new Promise(resolve => setTimeout(resolve, 2000));
  updateDownloadProgress(25, '获取帖子列表 (第1批)...');
  await new Promise(resolve => setTimeout(resolve, 2000));
  updateDownloadProgress(50, '下载图片 50/100...');
  await new Promise(resolve => setTimeout(resolve, 2000));
  updateDownloadProgress(75, '生成Markdown文档...');
  await new Promise(resolve => setTimeout(resolve, 2000));
  updateDownloadProgress(90, '打包ZIP文件...');
} 