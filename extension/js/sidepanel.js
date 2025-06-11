console.log('jike plus 侧边栏加载完成');

// 控制浮动工具栏显示/隐藏
function initializeToolbarVisibility() {
  chrome.storage.sync.get(['showActionBar'], (result) => {
    const showActionBar = result.showActionBar !== false; // 默认为true
    const toolbar = document.querySelector('.floating-toolbar');
    
    console.log('读取操作栏设置:', showActionBar);
    
    if (toolbar) {
      if (showActionBar) {
        toolbar.style.display = 'flex';
        console.log('显示浮动工具栏');
      } else {
        toolbar.style.display = 'none';
        console.log('隐藏浮动工具栏');
      }
    }
  });
}

// 监听设置变化
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'sync' && changes.showActionBar) {
    const newValue = changes.showActionBar.newValue;
    const toolbar = document.querySelector('.floating-toolbar');
    
    console.log('操作栏设置已更新:', newValue);
    
    if (toolbar) {
      if (newValue !== false) {
        toolbar.style.display = 'flex';
        console.log('显示浮动工具栏');
      } else {
        toolbar.style.display = 'none';
        console.log('隐藏浮动工具栏');
      }
    }
  }
});

// 工具栏按钮功能
document.addEventListener('DOMContentLoaded', function() {
  // 初始化工具栏显示状态
  initializeToolbarVisibility();
  
  // 初始化下载器
  const postDownloader = new PostDownloader();
  
  const refreshBtn = document.getElementById('refreshBtn');
  const homeBtn = document.getElementById('homeBtn');
  const downloadBtn = document.getElementById('downloadBtn');
  const iframe = document.getElementById('jikeIframe');
  
  console.log('工具栏按钮初始化:', {
    refreshBtn: !!refreshBtn,
    homeBtn: !!homeBtn,
    downloadBtn: !!downloadBtn,
    iframe: !!iframe
  });
  
  // 刷新按钮事件
  if (refreshBtn) {
    refreshBtn.addEventListener('click', function() {
      console.log('点击刷新按钮');
      
      // 添加加载状态
      refreshBtn.style.pointerEvents = 'none';
      refreshBtn.style.opacity = '0.6';
      
      // 刷新iframe
      if (iframe) {
        iframe.src = iframe.src;
        console.log('刷新iframe:', iframe.src);
      }
      
      // 1.5秒后恢复按钮状态
      setTimeout(() => {
        refreshBtn.style.pointerEvents = 'auto';
        refreshBtn.style.opacity = '1';
      }, 1500);
    });
  }
  
  // 返回主页按钮事件
  if (homeBtn) {
    homeBtn.addEventListener('click', function() {
      console.log('点击返回主页按钮');
      
      // 添加加载状态
      homeBtn.style.pointerEvents = 'none';
      homeBtn.style.opacity = '0.6';
      
      // 导航到主页
      if (iframe) {
        iframe.src = 'https://web.okjike.com';
        console.log('导航到主页');
      }
      
      // 1.5秒后恢复按钮状态
      setTimeout(() => {
        homeBtn.style.pointerEvents = 'auto';
        homeBtn.style.opacity = '1';
      }, 1500);
    });
  }
  
  // 下载按钮事件
  if (downloadBtn) {
    downloadBtn.addEventListener('click', function() {
      console.log('点击下载按钮');
      
      try {
        // 尝试从iframe获取当前URL
        let currentUrl = '';
        try {
          currentUrl = iframe.contentWindow.location.href;
        } catch (e) {
          // 跨域限制，使用iframe的src
          currentUrl = iframe.src;
        }
        
        console.log('当前iframe URL:', currentUrl);
        
        // 检查是否在用户主页
        const userMatch = currentUrl.match(/\/u\/([^\/\?]+)/);
        if (userMatch) {
          const username = userMatch[1];
          console.log('检测到用户主页，用户名:', username);
          
          // 添加加载状态
          downloadBtn.style.pointerEvents = 'none';
          downloadBtn.style.opacity = '0.6';
          
          // 显示下载选项
          postDownloader.showDownloadOptions(username, true);
          
          // 2秒后恢复按钮状态
          setTimeout(() => {
            downloadBtn.style.pointerEvents = 'auto';
            downloadBtn.style.opacity = '1';
          }, 2000);
          
        } else {
          alert('请先导航到用户主页 (web.okjike.com/u/用户名)');
        }
        
      } catch (error) {
        console.error('下载功能出错:', error);
        alert('下载功能暂时不可用，请稍后再试');
      }
    });
  }
});

// 尝试隐藏可能的固定按钮相关元素
function hidePinButton() {
  // 移除可能的拖拽区域
  document.body.style.webkitAppRegion = 'no-drag';
  
  // 尝试隐藏可能的按钮元素
  const possibleButtons = document.querySelectorAll('button, [role="button"]');
  possibleButtons.forEach(btn => {
    if (btn.title && (btn.title.includes('pin') || btn.title.includes('固定'))) {
      btn.style.display = 'none';
    }
  });
}

// 页面加载后执行
window.addEventListener('load', hidePinButton);

const iframe = document.getElementById('jikeIframe');

// 监听iframe导航事件
let lastUrl = '';
setInterval(() => {
  try {
    if (iframe && iframe.contentWindow && iframe.contentWindow.location.href !== lastUrl) {
      lastUrl = iframe.contentWindow.location.href;
      console.log('页面导航到:', lastUrl);
    }
  } catch (e) {
    // 跨域限制，忽略错误
  }
}, 1000);

// 页面可见性变化事件
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    console.log('侧边栏变为可见');
    // 再次尝试隐藏固定按钮
    setTimeout(hidePinButton, 100);
  } else {
    console.log('侧边栏变为隐藏');
  }
});

console.log('jike plus 侧边栏脚本初始化完成'); 