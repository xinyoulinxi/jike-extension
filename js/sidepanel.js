console.log('jike plus 侧边栏加载完成');

// 全局变量存储当前URL和功能开关
let currentIframeUrl = 'https://web.okjike.com';
let enablePostDownload = true;

// 检查是否为个人主页或收藏 Tab（排除 /u/<uid>/post/<postId> 详情页）
function isUserProfilePage(url) {
  if (!url) return false;
  try {
    const pathname = new URL(url).pathname;
    if (/^\/u\/[^/]+\/post\//.test(pathname)) return false;
    return /^\/u\/[^/]+(\/(gallery|collection|topic))?\/?$/.test(pathname);
  } catch (e) {
    return /\/u\/[^\/\?]+\/?(\?.*)?$/.test(url);
  }
}

function isCollectionPage(url) {
  if (!url) return false;
  try {
    return /^\/u\/[^/]+\/collection\/?$/.test(new URL(url).pathname);
  } catch (e) {
    return /\/u\/[^\/\?]+\/collection\/?(\?.*)?$/.test(url);
  }
}

// 更新下载按钮显示状态
function updateDownloadButtonVisibility() {
  const downloadBtn = document.getElementById('downloadBtn');
  if (!downloadBtn) return;
  
  const isProfilePage = isUserProfilePage(currentIframeUrl);
  
  if (isProfilePage && enablePostDownload) {
    downloadBtn.style.display = 'flex';
    console.log('显示下载按钮 - 当前在个人主页:', currentIframeUrl);
  } else {
    downloadBtn.style.display = 'none';
    console.log('隐藏下载按钮 - 不在个人主页或下载功能已关闭:', currentIframeUrl);
  }
}

// 控制浮动工具栏显示/隐藏
function initializeToolbarVisibility() {
  chrome.storage.sync.get({
    showActionBar: true,
    enablePostDownload: true
  }, (result) => {
    const showActionBar = result.showActionBar !== false; // 默认为true
    enablePostDownload = result.enablePostDownload !== false;
    const toolbar = document.querySelector('.floating-toolbar');
    
    console.log('读取操作栏设置:', showActionBar);
    
    if (toolbar) {
      if (showActionBar) {
        toolbar.style.display = 'flex';
        console.log('显示浮动工具栏');
        // 初始化下载按钮状态
        setTimeout(updateDownloadButtonVisibility, 100);
      } else {
        toolbar.style.display = 'none';
        console.log('隐藏浮动工具栏');
      }
    }
  });
}

// 监听来自iframe内容脚本的消息
window.addEventListener('message', function(event) {
  // 确保消息来自即刻网站
  if (event.origin !== 'https://web.okjike.com') {
    return;
  }
  
  // 处理URL更新消息
  if (event.data.type === 'URL_CHANGED') {
    currentIframeUrl = event.data.url;
    console.log('接收到iframe URL更新:', currentIframeUrl);
    // URL变化时更新下载按钮状态
    updateDownloadButtonVisibility();
  }
  
  // 处理下载错误消息
  if (event.data.type === 'DOWNLOAD_ERROR') {
    console.error('iframe下载执行失败:', event.data.error);
    alert(`下载失败: ${event.data.error}`);
    
    // 恢复下载按钮状态
    const downloadBtn = document.getElementById('downloadBtn');
    if (downloadBtn) {
      downloadBtn.style.pointerEvents = 'auto';
      downloadBtn.style.opacity = '1';
    }
  }
  
  // 处理下载数据消息
  if (event.data.type === 'DOWNLOAD_DATA') {
    console.log('收到下载数据:', event.data.data);
    const downloadData = event.data.data;
    
    try {
      if (downloadData.type === 'zip') {
        downloadZipFile(downloadData);
      } else if (downloadData.type === 'markdown') {
        downloadTextFile(downloadData.content, downloadData.filename, 'text/markdown;charset=utf-8');
      } else if (downloadData.type === 'html') {
        downloadTextFile(downloadData.content, downloadData.filename, 'text/html;charset=utf-8');
      }
      
      console.log('文件下载触发成功');
      
      // 恢复下载按钮状态
      const downloadBtn = document.getElementById('downloadBtn');
      if (downloadBtn) {
        downloadBtn.style.pointerEvents = 'auto';
        downloadBtn.style.opacity = '1';
      }
      
    } catch (error) {
      console.error('side panel文件下载失败:', error);
      alert(`文件下载失败: ${error.message}`);
      
      // 恢复下载按钮状态
      const downloadBtn = document.getElementById('downloadBtn');
      if (downloadBtn) {
        downloadBtn.style.pointerEvents = 'auto';
        downloadBtn.style.opacity = '1';
      }
    }
  }
  
  // 处理工具栏状态查询消息
  if (event.data.type === 'REQUEST_TOOLBAR_STATUS') {
    const toolbar = document.querySelector('.floating-toolbar');
    const isVisible = toolbar && toolbar.style.display !== 'none' && 
                     window.getComputedStyle(toolbar).display !== 'none';
    
    console.log('响应工具栏状态查询，可见性:', isVisible);
    
    // 发送工具栏状态响应
    event.source.postMessage({
      type: 'TOOLBAR_STATUS_RESPONSE',
      isVisible: isVisible
    }, '*');
  }
});

// 下载ZIP文件的函数
async function downloadZipFile(data) {
  console.log('开始创建ZIP文件');
  
  try {
    // 使用postDownloader.js中的SimpleZip类
    const zip = new SimpleZip();
    
    // 添加markdown文件
    if (data.markdown) {
      const markdownFileName = data.filename.replace('.zip', '.md');
      zip.file(markdownFileName, data.markdown);
    }
    
    // 添加HTML文件
    if (data.htmlContent) {
      const htmlFileName = data.filename.replace('.zip', '.html');
      zip.file(htmlFileName, data.htmlContent);
    }
    
    // 添加图片
    for (const image of data.images) {
      try {
        // 将base64转换回blob
        const response = await fetch(image.data);
        const blob = await response.blob();
        zip.file(image.filename, blob);
      } catch (error) {
        console.error('图片转换失败:', image.filename, error);
      }
    }
    
    // 添加统计信息
    if (data.stats) {
      const statsData = {
        downloadDate: new Date().toISOString(),
        stats: data.stats,
        userInfo: data.userInfo
      };
      zip.file('stats.json', JSON.stringify(statsData, null, 2));
    }
    
    // 生成ZIP文件
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    
    // 下载文件
    downloadBlob(zipBlob, data.filename);
    
  } catch (error) {
    console.error('ZIP文件创建失败:', error);
    
    // 如果ZIP创建失败，至少下载markdown文件
    if (data.markdown) {
      const markdownFileName = data.filename.replace('.zip', '.md');
      downloadTextFile(data.markdown, markdownFileName, 'text/markdown;charset=utf-8');
    }
    
    // 如果有HTML文件也下载
    if (data.htmlContent) {
      const htmlFileName = data.filename.replace('.zip', '.html');
      downloadTextFile(data.htmlContent, htmlFileName, 'text/html;charset=utf-8');
    }
    
    throw new Error(`ZIP打包失败，已下载单独文件: ${error.message}`);
  }
}

// 下载文本文件的函数
function downloadTextFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  downloadBlob(blob, filename);
}

// 通用的blob下载函数
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  
  console.log(`文件下载完成: ${filename}`);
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

  if (namespace === 'sync' && changes.enablePostDownload) {
    enablePostDownload = changes.enablePostDownload.newValue !== false;
    console.log('帖子下载开关已更新:', enablePostDownload);
    updateDownloadButtonVisibility();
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
      console.log('点击刷新按钮，当前URL:', currentIframeUrl);
      
      // 添加加载状态
      refreshBtn.style.pointerEvents = 'none';
      refreshBtn.style.opacity = '0.6';
      
      // 使用当前实际URL刷新iframe，而不是初始的src
      if (iframe) {
        const urlToRefresh = currentIframeUrl || iframe.src;
        iframe.src = urlToRefresh;
        console.log('刷新iframe到URL:', urlToRefresh);
        
        // 更新存储的URL
        currentIframeUrl = urlToRefresh;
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
        // 更新当前URL
        currentIframeUrl = 'https://web.okjike.com';
        // 更新下载按钮状态（回到主页需要隐藏下载按钮）
        updateDownloadButtonVisibility();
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
      console.log('点击下载按钮，当前URL:', currentIframeUrl);
      
      try {
        // 由于按钮只在个人主页显示，直接提取用户名
        const userMatch = currentIframeUrl.match(/\/u\/([^\/\?]+)/);
        if (userMatch) {
          const username = userMatch[1];
          console.log('开始下载，用户名:', username);
          
          // 添加加载状态
          downloadBtn.style.pointerEvents = 'none';
          downloadBtn.style.opacity = '0.6';
          
          // 通过消息传递让iframe内的页面执行下载
          if (iframe && iframe.contentWindow) {
            try {
              iframe.contentWindow.postMessage({
                type: 'START_DOWNLOAD',
                username: username,
                isCollection: isCollectionPage(currentIframeUrl),
                isInSidePanel: true
              }, 'https://web.okjike.com');
              console.log('已发送下载指令到iframe');
            } catch (e) {
              console.error('发送下载指令失败:', e);
              alert('下载功能暂时不可用，请稍后再试');
            }
          } else {
            console.error('iframe不可用');
            alert('下载功能暂时不可用，请稍后再试');
          }
          
          // 2秒后恢复按钮状态
          setTimeout(() => {
            downloadBtn.style.pointerEvents = 'auto';
            downloadBtn.style.opacity = '1';
          }, 2000);
          
        } else {
          console.error('无法提取用户名，URL:', currentIframeUrl);
          alert('获取用户信息失败，请稍后重试');
        }
        
      } catch (error) {
        console.error('下载功能出错:', error);
        alert('下载功能暂时不可用，请稍后再试');
      }
    });
  }
  
  // iframe加载完成后立即请求URL更新
  if (iframe) {
    iframe.addEventListener('load', function() {
      console.log('iframe加载完成，请求URL更新');
      // 延迟一下确保页面完全加载
      setTimeout(() => {
        try {
          iframe.contentWindow.postMessage({ type: 'REQUEST_URL' }, 'https://web.okjike.com');
        } catch (e) {
          console.log('无法发送URL请求消息:', e);
        }
        // 更新下载按钮状态
        updateDownloadButtonVisibility();
      }, 1000);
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

// 定期请求URL更新（作为备用机制）
setInterval(() => {
  try {
    if (iframe && iframe.contentWindow) {
      iframe.contentWindow.postMessage({ type: 'REQUEST_URL' }, 'https://web.okjike.com');
    }
  } catch (e) {
    // 忽略跨域错误
  }
}, 3000); // 每3秒请求一次

// 页面可见性变化事件
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    console.log('侧边栏变为可见');
    // 再次尝试隐藏固定按钮
    setTimeout(hidePinButton, 100);
    // 请求URL更新
    try {
      if (iframe && iframe.contentWindow) {
        iframe.contentWindow.postMessage({ type: 'REQUEST_URL' }, 'https://web.okjike.com');
      }
    } catch (e) {
      // 忽略跨域错误
    }
    // 更新下载按钮状态
    setTimeout(updateDownloadButtonVisibility, 200);
  } else {
    console.log('侧边栏变为隐藏');
  }
});

console.log('jike plus 侧边栏脚本初始化完成'); 