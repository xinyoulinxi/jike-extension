// 即刻用户预览插件 - Background Service Worker

console.log('Background script loaded');

// 处理插件图标点击事件
chrome.action.onClicked.addListener(async (tab) => {
  console.log('插件图标被点击，标签页ID:', tab.id, '当前URL:', tab.url);
  await toggleSidebarInTab(tab.id, tab.url);
});

// 监听来自popup的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('收到消息:', request);
  
  if (request.action === 'toggleSidebar') {
    chrome.tabs.query({active: true, currentWindow: true}, async (tabs) => {
      if (tabs[0]) {
        console.log('从popup切换侧边栏，标签页ID:', tabs[0].id, '当前URL:', tabs[0].url);
        await toggleSidebarInTab(tabs[0].id, tabs[0].url);
      }
    });
  }
  
  sendResponse({success: true});
});

// 在指定标签页中切换侧边栏
async function toggleSidebarInTab(tabId, tabUrl) {
  try {
    console.log('开始在标签页中切换侧边栏:', tabId, '页面URL:', tabUrl);
    
    // 检查是否是特殊页面（chrome://、file://等）
    if (tabUrl && (tabUrl.startsWith('chrome://') || tabUrl.startsWith('chrome-extension://') || tabUrl.startsWith('moz-extension://') || tabUrl.startsWith('edge://') || tabUrl.startsWith('about:'))) {
      console.log('检测到特殊页面，无法注入脚本，直接打开新标签页');
      await chrome.tabs.create({
        url: 'https://web.okjike.com'
      });
      return;
    }
    
    // 注入侧边栏切换脚本
    await chrome.scripting.executeScript({
      target: { tabId: tabId },
      function: createOrToggleSidebar
    });
    
    console.log('侧边栏切换脚本执行完成');
  } catch (error) {
    console.error('执行脚本失败:', error);
    console.error('错误详情:', {
      message: error.message,
      stack: error.stack,
      tabId: tabId,
      tabUrl: tabUrl
    });
    
    // 如果失败，尝试创建新标签页打开即刻
    try {
      console.log('脚本注入失败，尝试打开新标签页');
      await chrome.tabs.create({
        url: 'https://web.okjike.com'
      });
      console.log('已在新标签页打开即刻');
    } catch (createError) {
      console.error('创建新标签页也失败:', createError);
    }
  }
}

// 创建或切换侧边栏的函数（将被注入到页面中）
function createOrToggleSidebar() {
  console.log('执行侧边栏切换函数...', '当前页面:', window.location.href);
  
  const sidebarId = 'jike-extension-sidebar';
  let sidebar = document.getElementById(sidebarId);
  
  if (sidebar) {
    // 如果侧边栏存在，切换显示/隐藏
    console.log('侧边栏已存在，切换显示状态');
    if (sidebar.style.display === 'none') {
      sidebar.style.display = 'flex';
      document.body.style.marginRight = '420px';
      document.body.style.transition = 'margin-right 0.3s ease';
      console.log('显示侧边栏');
    } else {
      sidebar.style.display = 'none';
      document.body.style.marginRight = '0';
      console.log('隐藏侧边栏');
    }
  } else {
    // 创建新的侧边栏
    console.log('创建新侧边栏');
    createSidebar();
  }
  
  function createSidebar() {
    console.log('开始创建侧边栏元素...');
    
    try {
      // 创建侧边栏容器
      const sidebar = document.createElement('div');
      sidebar.id = sidebarId;
      
      // 设置样式
      sidebar.style.cssText = `
        position: fixed !important;
        top: 0 !important;
        right: 0 !important;
        width: 420px !important;
        height: 100vh !important;
        background: #ffffff !important;
        border-left: 1px solid #e1e8ed !important;
        box-shadow: -4px 0 20px rgba(0, 0, 0, 0.1) !important;
        z-index: 2147483647 !important;
        display: flex !important;
        flex-direction: column !important;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
      `;
      
      // 创建头部
      const header = document.createElement('div');
      header.style.cssText = `
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        padding: 12px 16px !important;
        background: #f8f9fa !important;
        border-bottom: 1px solid #e1e8ed !important;
        flex-shrink: 0 !important;
      `;
      
      const title = document.createElement('div');
      title.style.cssText = `
        display: flex !important;
        align-items: center !important;
        gap: 8px !important;
        font-size: 16px !important;
        font-weight: 600 !important;
        color: #14171a !important;
      `;
      title.innerHTML = '<span style="font-size: 20px;">📱</span><span>即刻</span>';
      
      const controls = document.createElement('div');
      controls.style.cssText = 'display: flex !important; gap: 8px !important;';
      
      // 刷新按钮
      const refreshBtn = document.createElement('button');
      refreshBtn.innerHTML = '🔄';
      refreshBtn.title = '刷新';
      refreshBtn.style.cssText = `
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        width: 32px !important;
        height: 32px !important;
        border: none !important;
        background: transparent !important;
        border-radius: 6px !important;
        cursor: pointer !important;
        color: #657786 !important;
        font-size: 14px !important;
      `;
      refreshBtn.addEventListener('click', () => {
        const iframe = sidebar.querySelector('iframe');
        if (iframe) {
          iframe.src = iframe.src;
        }
      });
      refreshBtn.addEventListener('mouseenter', () => {
        refreshBtn.style.background = '#e1e8ed';
      });
      refreshBtn.addEventListener('mouseleave', () => {
        refreshBtn.style.background = 'transparent';
      });
      
      // 关闭按钮
      const closeBtn = document.createElement('button');
      closeBtn.innerHTML = '✕';
      closeBtn.title = '关闭';
      closeBtn.style.cssText = `
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        width: 32px !important;
        height: 32px !important;
        border: none !important;
        background: transparent !important;
        border-radius: 6px !important;
        cursor: pointer !important;
        color: #657786 !important;
        font-size: 14px !important;
      `;
      closeBtn.addEventListener('click', () => {
        sidebar.style.display = 'none';
        document.body.style.marginRight = '0';
      });
      closeBtn.addEventListener('mouseenter', () => {
        closeBtn.style.background = '#e1e8ed';
      });
      closeBtn.addEventListener('mouseleave', () => {
        closeBtn.style.background = 'transparent';
      });
      
      controls.appendChild(refreshBtn);
      controls.appendChild(closeBtn);
      header.appendChild(title);
      header.appendChild(controls);
      
      // 创建内容区域
      const content = document.createElement('div');
      content.style.cssText = `
        flex: 1 !important;
        position: relative !important;
        overflow: hidden !important;
      `;
      
      // 创建iframe
      const iframe = document.createElement('iframe');
      iframe.src = 'https://web.okjike.com';
      iframe.style.cssText = `
        width: 100% !important;
        height: 100% !important;
        border: none !important;
        background: #ffffff !important;
      `;
      iframe.setAttribute('frameborder', '0');
      iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture');
      iframe.setAttribute('sandbox', 'allow-same-origin allow-scripts allow-popups allow-forms allow-top-navigation');
      
      // iframe加载事件
      iframe.addEventListener('load', () => {
        console.log('即刻页面加载完成');
      });
      
      iframe.addEventListener('error', (e) => {
        console.error('iframe加载失败:', e);
      });
      
      content.appendChild(iframe);
      sidebar.appendChild(header);
      sidebar.appendChild(content);
      
      // 添加到页面
      document.body.appendChild(sidebar);
      
      // 调整页面布局
      document.body.style.marginRight = '420px';
      document.body.style.transition = 'margin-right 0.3s ease';
      
      console.log('侧边栏创建完成并添加到页面');
    } catch (error) {
      console.error('创建侧边栏时出错:', error);
    }
  }
} 