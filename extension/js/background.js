// jike plus - Background Service Worker
// 使用Chrome官方Side Panel API

console.log('jike plus Background script loaded - 使用官方Side Panel API');

// 插件安装时的初始化
chrome.runtime.onInstalled.addListener(() => {
  console.log('jike plus 插件已安装，初始化Side Panel');
  
  // 设置点击插件图标时打开侧边栏
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
    .then(() => {
      console.log('侧边栏行为设置成功');
    })
    .catch((error) => {
      console.error('设置侧边栏行为失败:', error);
    });
});

// 处理插件图标点击事件（作为备用方案）
chrome.action.onClicked.addListener(async (tab) => {
  console.log('插件图标被点击，标签页ID:', tab.id, '当前URL:', tab.url);
  
  try {
    // 使用官方API打开侧边栏
    await chrome.sidePanel.open({ windowId: tab.windowId });
    console.log('侧边栏已打开');
  } catch (error) {
    console.error('打开侧边栏失败:', error);
    
    // 如果失败，尝试创建新标签页
    try {
      await chrome.tabs.create({
        url: 'https://web.okjike.com'
      });
      console.log('已在新标签页打开即刻');
    } catch (createError) {
      console.error('创建新标签页也失败:', createError);
    }
  }
});

// 监听来自popup的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('收到消息:', request);
  
  if (request.action === 'toggleSidebar') {
    chrome.tabs.query({active: true, currentWindow: true}, async (tabs) => {
      if (tabs[0]) {
        console.log('从popup打开侧边栏，标签页ID:', tabs[0].id);
        try {
          await chrome.sidePanel.open({ windowId: tabs[0].windowId });
          console.log('侧边栏已从popup打开');
        } catch (error) {
          console.error('从popup打开侧边栏失败:', error);
        }
      }
    });
  } else if (request.action === 'getSidePanelStatus') {
    // 获取侧边栏状态
    chrome.sidePanel.getOptions({})
      .then((options) => {
        sendResponse({ success: true, options });
      })
      .catch((error) => {
        sendResponse({ success: false, error: error.message });
      });
    return true; // 保持消息通道开放
  } else if (request.action === 'openSidePanel') {
    // 程序化打开侧边栏
    chrome.tabs.query({active: true, currentWindow: true}, async (tabs) => {
      if (tabs[0]) {
        try {
          await chrome.sidePanel.open({ windowId: tabs[0].windowId });
          sendResponse({ success: true });
        } catch (error) {
          sendResponse({ success: false, error: error.message });
        }
      }
    });
    return true;
  }
  
  sendResponse({success: true});
});

// 监听标签页更新事件（可选：根据页面内容动态启用/禁用侧边栏）
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    const url = new URL(tab.url);
    
    // 可以根据需要在特定网站启用侧边栏
    if (url.hostname === 'web.okjike.com') {
      console.log('检测到即刻网站，侧边栏已启用');
      // 在即刻网站上，侧边栏始终可用
      try {
        await chrome.sidePanel.setOptions({
          tabId,
          enabled: true
        });
      } catch (error) {
        console.log('设置侧边栏选项失败:', error);
      }
    }
  }
});

// 监听标签页激活事件
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    console.log('切换到标签页:', activeInfo.tabId, '页面:', tab.url);
    
    // 侧边栏会自动保持状态，无需手动同步
  } catch (error) {
    console.log('获取标签页信息失败:', error);
  }
});

// 监听窗口焦点变化
chrome.windows.onFocusChanged.addListener((windowId) => {
  if (windowId !== chrome.windows.WINDOW_ID_NONE) {
    console.log('窗口焦点变化:', windowId);
    // 侧边栏状态会自动保持
  }
});

console.log('Background script 初始化完成 - Side Panel API 已配置'); 