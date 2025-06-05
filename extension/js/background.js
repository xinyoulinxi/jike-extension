// jike plus - Background Service Worker
// 使用Chrome官方Side Panel API

console.log('jike plus Background script loaded - 使用官方Side Panel API');

// 插件安装时的初始化
chrome.runtime.onInstalled.addListener(() => {
  console.log('jike plus 插件已安装，初始化Side Panel');
  
  // 不设置自动打开行为，让用户通过popup手动控制
  // chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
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

// 处理插件图标点击事件 - 现在显示popup而不是直接打开sidepanel
// chrome.action.onClicked 在有default_popup时不会触发，所以这里注释掉
// chrome.action.onClicked.addListener(async (tab) => {
//   // 这个事件在有popup时不会触发
// });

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

console.log('Background script 初始化完成 - 点击图标显示popup，通过popup控制sidepanel'); 