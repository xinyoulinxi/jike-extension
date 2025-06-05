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
      const isLeft = sidebar.dataset.position === 'left';
      if (isLeft) {
        document.body.style.marginLeft = '480px';
        document.body.style.marginRight = '0';
      } else {
        document.body.style.marginRight = '480px';
        document.body.style.marginLeft = '0';
      }
      document.body.style.transition = 'margin 0.3s ease';
      console.log('显示侧边栏');
    } else {
      sidebar.style.display = 'none';
      document.body.style.marginLeft = '0';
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
      // 从本地存储获取位置偏好，默认为右侧
      let sidebarPosition = 'right';
      try {
        sidebarPosition = localStorage.getItem('jike-sidebar-position') || 'right';
      } catch (e) {
        console.log('无法读取侧边栏位置设置');
      }
      
      const isLeft = sidebarPosition === 'left';
      
      // 创建侧边栏容器
      const sidebar = document.createElement('div');
      sidebar.id = sidebarId;
      sidebar.dataset.position = sidebarPosition;
      
      // 设置样式
      sidebar.style.cssText = `
        position: fixed !important;
        top: 0 !important;
        ${isLeft ? 'left: 0' : 'right: 0'} !important;
        width: 480px !important;
        height: 100vh !important;
        background: #ffffff !important;
        border-${isLeft ? 'right' : 'left'}: 1px solid #e1e8ed !important;
        box-shadow: ${isLeft ? '4px 0 20px' : '-4px 0 20px'} rgba(0, 0, 0, 0.1) !important;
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
      title.innerHTML = '<span>即刻</span>';
      
      const controls = document.createElement('div');
      controls.style.cssText = 'display: flex !important; gap: 8px !important;';
      
      // 位置切换按钮
      const positionBtn = document.createElement('button');
      positionBtn.innerHTML = isLeft ? `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 12h18m-9-9l9 9-9 9"></path>
        </svg>
      ` : `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 12H3m9-9l-9 9 9 9"></path>
        </svg>
      `;
      positionBtn.title = isLeft ? '移到右侧' : '移到左侧';
      positionBtn.style.cssText = `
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
        transition: all 0.2s ease !important;
      `;
      positionBtn.addEventListener('click', () => {
        const currentPosition = sidebar.dataset.position;
        const newPosition = currentPosition === 'left' ? 'right' : 'left';
        const newIsLeft = newPosition === 'left';
        
        // 添加切换动画效果
        positionBtn.style.transform = 'rotate(180deg)';
        setTimeout(() => {
          positionBtn.style.transform = 'rotate(0deg)';
        }, 300);
        
        // 保存新位置到本地存储
        try {
          localStorage.setItem('jike-sidebar-position', newPosition);
        } catch (e) {
          console.log('无法保存侧边栏位置设置');
        }
        
        // 更新侧边栏位置数据
        sidebar.dataset.position = newPosition;
        
        // 添加过渡动画
        sidebar.style.transition = 'all 0.3s ease';
        
        // 更新侧边栏样式和位置
        if (newIsLeft) {
          sidebar.style.left = '0';
          sidebar.style.right = 'auto';
          sidebar.style.borderLeft = 'none';
          sidebar.style.borderRight = '1px solid #e1e8ed';
          sidebar.style.boxShadow = '4px 0 20px rgba(0, 0, 0, 0.1)';
        } else {
          sidebar.style.right = '0';
          sidebar.style.left = 'auto';
          sidebar.style.borderRight = 'none';
          sidebar.style.borderLeft = '1px solid #e1e8ed';
          sidebar.style.boxShadow = '-4px 0 20px rgba(0, 0, 0, 0.1)';
        }
        
        // 更新页面布局
        if (newIsLeft) {
          document.body.style.marginLeft = '480px';
          document.body.style.marginRight = '0';
        } else {
          document.body.style.marginRight = '480px';
          document.body.style.marginLeft = '0';
        }
        
        // 更新按钮图标和提示
        positionBtn.innerHTML = newIsLeft ? `
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 12h18m-9-9l9 9-9 9"></path>
          </svg>
        ` : `
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 12H3m9-9l-9 9 9 9"></path>
          </svg>
        `;
        positionBtn.title = newIsLeft ? '移到右侧' : '移到左侧';
        
        console.log(`侧边栏已切换到${newIsLeft ? '左侧' : '右侧'}`);
      });
      positionBtn.addEventListener('mouseenter', () => {
        positionBtn.style.background = '#e1e8ed';
        positionBtn.style.transform = 'scale(1.1)';
        positionBtn.style.color = '#1da1f2';
      });
      positionBtn.addEventListener('mouseleave', () => {
        positionBtn.style.background = 'transparent';
        positionBtn.style.transform = 'scale(1)';
        positionBtn.style.color = '#657786';
      });
      
      // 刷新按钮
      const refreshBtn = document.createElement('button');
      refreshBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="23 4 23 10 17 10"></polyline>
          <polyline points="1 20 1 14 7 14"></polyline>
          <path d="m3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
        </svg>
      `;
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
        transition: all 0.2s ease !important;
      `;
      refreshBtn.addEventListener('click', () => {
        const iframe = sidebar.querySelector('iframe');
        if (iframe) {
          // 添加刷新动画
          refreshBtn.style.transform = 'rotate(360deg)';
          setTimeout(() => {
            refreshBtn.style.transform = 'rotate(0deg)';
          }, 500);
          iframe.src = iframe.src;
        }
      });
      refreshBtn.addEventListener('mouseenter', () => {
        refreshBtn.style.background = '#e1e8ed';
        refreshBtn.style.transform = 'scale(1.1)';
      });
      refreshBtn.addEventListener('mouseleave', () => {
        refreshBtn.style.background = 'transparent';
        refreshBtn.style.transform = 'scale(1)';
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
        document.body.style.marginLeft = '0';
        document.body.style.marginRight = '0';
      });
      closeBtn.addEventListener('mouseenter', () => {
        closeBtn.style.background = '#e1e8ed';
      });
      closeBtn.addEventListener('mouseleave', () => {
        closeBtn.style.background = 'transparent';
      });
      
      controls.appendChild(positionBtn);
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
        
        // 尝试在iframe中启用用户预览功能
        setTimeout(() => {
          try {
            const iframeWindow = iframe.contentWindow;
            if (iframeWindow && iframeWindow.location.href.includes('web.okjike.com')) {
              console.log('检测到即刻网站，尝试启用用户预览功能...');
              
              // 由于iframe的同源策略限制，用户预览功能会通过content.js自动加载
              // 这里我们只是记录日志
              console.log('用户预览功能应该已通过content.js自动加载');
            }
          } catch (error) {
            console.log('无法访问iframe内容（跨域限制）:', error.message);
            console.log('用户预览功能将通过content.js自动加载');
          }
        }, 1000);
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
      if (isLeft) {
        document.body.style.marginLeft = '480px';
        document.body.style.marginRight = '0';
      } else {
        document.body.style.marginRight = '480px';
        document.body.style.marginLeft = '0';
      }
      document.body.style.transition = 'margin 0.3s ease';
      
      console.log(`侧边栏创建完成并添加到页面${isLeft ? '左侧' : '右侧'}`);
    } catch (error) {
      console.error('创建侧边栏时出错:', error);
    }
  }
} 