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