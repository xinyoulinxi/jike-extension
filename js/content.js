/**
 * jike plus Chrome 插件 - 主入口文件
 * 整合所有功能模块
 */

// 全局标记，避免重复初始化
let userPreviewInitialized = false;
let userPreviewInstance = null;
let hotCommentsInstance = null;

// 下载功能相关变量
let postDownloader = null;
let profileDownloadBtn = null;

// 功能开关默认配置（全局用户预览默认关闭，仅在热评区生效，避免与即刻原生弹窗重叠）
const DEFAULT_FEATURE_SETTINGS = {
  enableUserPreview: false,
  enableHotComments: true,
  enablePostDownload: true
};
let featureSettings = { ...DEFAULT_FEATURE_SETTINGS };

// 扩展UserPreview类，添加缺失的方法
class ExtendedUserPreview extends UserPreview {
  constructor() {
    super();
    this.apiService = new ApiService();
    this.uiRenderer = null;
  }

  // 创建预览卡片
  createPreviewCard() {
    console.log('正在创建用户预览卡片功能...');
    
    // 移除已存在的预览卡片
    let existingCard = document.querySelector('.user-preview-card');
    if (existingCard) {
      existingCard.remove();
    }
    
    // 创建新的预览卡片
    this.previewCard = document.createElement('div');
    this.previewCard.className = 'user-preview-card';
    this.previewCard.innerHTML = `
      <div class="preview-loading">
        <div class="loading-spinner"></div>
        <span>加载中...</span>
      </div>
    `;
    
    document.body.appendChild(this.previewCard);
    
    // 初始化UI渲染器
    this.uiRenderer = new UIRenderer(this.previewCard, this.apiService);
    
    this.bindEvents();
    console.log('✅ 用户预览卡片功能已初始化');
  }

  // 添加缺失的方法
  isAvatarLink(link) {
    return UserUtils.isAvatarLink(link);
  }

  extractUID(href) {
    return UserUtils.extractUID(href);
  }

  shouldShowPreview(targetUid) {
    return UserUtils.shouldShowPreview(targetUid);
  }

  // 显示预览
  async showPreview(event, uid, originalAvatar) {
    await this.uiRenderer.showPreview(event, uid, originalAvatar, this.apiService);
  }
}

function initHotCommentsFeature() {
  if (!featureSettings.enableHotComments) {
    console.log('热评功能已关闭，跳过初始化。');
    return;
  }
  if (hotCommentsInstance) {
    console.log('热评功能已经初始化，跳过。');
    return;
  }
  console.log('🚀 开始初始化热评功能...');
  hotCommentsInstance = new HotComments();
}

function disableHotCommentsFeature() {
  if (hotCommentsInstance) {
    console.log('🛑 关闭热评功能...');
    hotCommentsInstance.destroy();
    hotCommentsInstance = null;
  }
}

// 初始化下载功能
function initDownloadFeature() {
  if (!featureSettings.enablePostDownload) {
    console.log('帖子下载功能已关闭，跳过初始化。');
    checkAndCleanupDownloadButton(true);
    return;
  }
  if (!postDownloader) {
    console.log('🚀 开始初始化下载功能...');
    postDownloader = new PostDownloader();
  }
  
  // 初始化时检查并清理下载按钮
  checkAndCleanupDownloadButton();
  
  // 检查是否在个人页面
  checkAndInjectDownloadButton();
}

function disableDownloadFeature() {
  console.log('🛑 关闭帖子下载功能...');
  checkAndCleanupDownloadButton(true);
}

// 检查并注入下载按钮
function checkAndInjectDownloadButton() {
  if (!featureSettings.enablePostDownload) {
    checkAndCleanupDownloadButton(true);
    return;
  }
  // 检查是否在side panel中且工具栏可见
  if (window.parent !== window) {
    // 在iframe中运行，通过消息询问工具栏状态
    try {
      window.parent.postMessage({
        type: 'REQUEST_TOOLBAR_STATUS'
      }, '*');
      
      // 等待响应，如果工具栏可见则不注入
      const handleToolbarResponse = (event) => {
        if (event.data.type === 'TOOLBAR_STATUS_RESPONSE') {
          window.removeEventListener('message', handleToolbarResponse);
          
          if (event.data.isVisible) {
            console.log('检测到side panel工具栏可见，跳过页面内下载按钮注入');
            return;
          } else {
            // 工具栏不可见，继续注入逻辑
            proceedWithInjection();
          }
        }
      };
      
      window.addEventListener('message', handleToolbarResponse);
      
      // 设置超时，如果没有响应则默认注入
      setTimeout(() => {
        window.removeEventListener('message', handleToolbarResponse);
        console.log('未收到工具栏状态响应，默认注入下载按钮');
        proceedWithInjection();
      }, 100);
      
      return;
    } catch (error) {
      console.log('检查工具栏状态失败，继续注入:', error);
      // 发生错误时继续注入
    }
  }
  
  // 不在iframe中，直接注入
  proceedWithInjection();
}

// 执行注入逻辑的函数
function proceedWithInjection() {
  if (!featureSettings.enablePostDownload) {
    checkAndCleanupDownloadButton(true);
    return;
  }
  // 检查是否在个人页面
  if (!PostDownloader.isUserProfilePage()) {
    // 如果不在个人页面，清理所有下载按钮
    checkAndCleanupDownloadButton();
    return;
  }
  
  const username = PostDownloader.getUsernameFromUrl();
  if (!username) {
    console.log('无法获取用户名，跳过下载按钮注入');
    return;
  }
  
  // 检查是否已经存在下载按钮
  const existingButton = document.querySelector('.profile-download-btn');
  if (existingButton) {
    console.log('下载按钮已存在，跳过注入');
    return;
  }
  
  // 移除已存在的下载按钮（清理可能的残留）
  if (profileDownloadBtn) {
    profileDownloadBtn.remove();
    profileDownloadBtn = null;
  }
  
  console.log('检测到个人页面，用户名:', username, '准备注入下载按钮');
  injectProfileDownloadButton(username);
}

// 在个人页面注入下载按钮
function injectProfileDownloadButton(username) {
  // 移除旧按钮，防止重复注入
  if (profileDownloadBtn) {
    profileDownloadBtn.remove();
  }

  // 创建下载按钮
  profileDownloadBtn = document.createElement('button');
  profileDownloadBtn.className = 'profile-download-btn';
  profileDownloadBtn.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 16px; height: 16px; margin-right: 6px;">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
      <polyline points="7,10 12,15 17,10"></polyline>
      <line x1="12" y1="15" x2="12" y2="3"></line>
    </svg>
    下载帖子
  `;
  
  // 添加样式，使其融入即刻UI
  Object.assign(profileDownloadBtn.style, {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '8px 14px',
    fontSize: '14px',
    fontWeight: '500',
    borderRadius: '8px',
    cursor: 'pointer',
    backgroundColor: '#ffffff',
    color: '#495057',
    border: '1px solid #e1e8ed',
    marginLeft: '12px',
    transition: 'all 0.2s ease',
    boxShadow: '0 2px 4px rgba(0, 0, 0, 0.05)',
    position: 'relative',
    zIndex: '9999',
    pointerEvents: 'auto',
    marginTop: '12px',
  });

  profileDownloadBtn.onmouseover = () => {
    profileDownloadBtn.style.backgroundColor = '#f8f9fa';
    profileDownloadBtn.style.borderColor = '#007bff';
    profileDownloadBtn.style.color = '#007bff';
    profileDownloadBtn.style.transform = 'translateY(-1px)';
    profileDownloadBtn.style.boxShadow = '0 4px 12px rgba(0, 123, 255, 0.15)';
  };
  profileDownloadBtn.onmouseout = () => {
    profileDownloadBtn.style.backgroundColor = '#ffffff';
    profileDownloadBtn.style.borderColor = '#e1e8ed';
    profileDownloadBtn.style.color = '#495057';
    profileDownloadBtn.style.transform = 'translateY(0)';
    profileDownloadBtn.style.boxShadow = '0 2px 4px rgba(0, 0, 0, 0.05)';
  };
  
  // 添加点击事件
  profileDownloadBtn.addEventListener('click', () => {
    console.log('个人页面下载按钮被点击，用户名:', username);
    postDownloader.showDownloadOptions(username, false);
  });
  
  // 多个可能的注入点选择器，按优先级排序
  const possibleSelectors = [
    '[class*="Profile__ActionButtons"]',           // 原选择器
    '[class*="ActionButtons"]',                    // 简化版
    '.jk-profile-action-buttons',                  // 可能的class名
    '[class*="profile-action"]',                   // 包含profile-action的class
    '[class*="ProfileHeader"] [class*="action"]',  // 头部中的action按钮
    '[class*="UserProfile"] button',               // 用户资料中的按钮
    '.jk-button',                                  // 即刻按钮样式
    'button[class*="follow"]',                     // 关注按钮附近
    '[class*="follow-button"]'                     // 关注按钮容器
  ];
  
  let anchor = null;
  let usedSelector = '';
  
  // 逐个尝试选择器
  for (const selector of possibleSelectors) {
    const elements = document.querySelectorAll(selector);
    console.log(`尝试选择器 "${selector}": 找到 ${elements.length} 个元素`);
    
    if (elements.length > 0) {
      // 优先选择最后一个元素（通常是操作按钮容器）
      anchor = elements[elements.length - 1];
      usedSelector = selector;
      break;
    }
  }
  
  if (anchor) {
    // 检查是否为按钮容器还是单个按钮
    if (anchor.tagName === 'BUTTON') {
      // 如果是按钮，插入到其父容器中
      anchor.parentNode.insertBefore(profileDownloadBtn, anchor.nextSibling);
    } else {
      // 如果是容器，直接添加
      anchor.appendChild(profileDownloadBtn);
    }
    console.log(`✅ 个人页面下载按钮已注入，使用选择器: ${usedSelector}`);
  } else {
    // 备用方案：寻找页面中的任何按钮并插入在附近
    const allButtons = document.querySelectorAll('button');
    console.log(`备用方案：页面中找到 ${allButtons.length} 个按钮`);
    
    // 尝试找到关注相关的按钮
    const followButton = Array.from(allButtons).find(btn => 
      btn.textContent.includes('关注') || 
      btn.textContent.includes('已关注') ||
      btn.textContent.includes('Follow') ||
      btn.className.includes('follow')
    );
    
    if (followButton) {
      followButton.parentNode.insertBefore(profileDownloadBtn, followButton.nextSibling);
      console.log('✅ 下载按钮已插入到关注按钮附近');
    } else {
      // 最后的备用方案：添加到页面顶部的固定位置
      const fixedContainer = document.createElement('div');
      fixedContainer.className = 'profile-download-fixed-container';
      fixedContainer.style.cssText = `
        position: fixed;
        top: 12px;
        right: 20px;
        z-index: 9999;
        background: white;
        border-radius: 8px;
        box-shadow: 0 2px 8px rgba(0,0,0,0.1);
        padding: 8px;
      `;
      fixedContainer.appendChild(profileDownloadBtn);
      document.body.appendChild(fixedContainer);
      console.log('⚠️ 使用固定位置显示下载按钮');
    }
  }
}

// 监听URL变化
function observeUrlChange() {
  let lastUrl = location.href;
  new MutationObserver(() => {
    const url = location.href;
    if (url !== lastUrl) {
      lastUrl = url;
      console.log('URL变化:', url);
      
      // URL变化时，先检查并清理不合适的下载按钮
      checkAndCleanupDownloadButton();
      
      // 多次重试，确保页面完全加载
      setTimeout(() => checkAndInjectDownloadButton(), 500);
      setTimeout(() => checkAndInjectDownloadButton(), 1000);
      setTimeout(() => checkAndInjectDownloadButton(), 2000);
    }
  }).observe(document, { subtree: true, childList: true });
}

// 检查并清理下载按钮
function checkAndCleanupDownloadButton(force = false) {
  // 如果强制清理、功能被关闭或不在个人页面，移除所有下载按钮
  if (force || !featureSettings.enablePostDownload || !PostDownloader.isUserProfilePage()) {
    const existingButtons = document.querySelectorAll('.profile-download-btn');
    existingButtons.forEach(btn => {
      console.log('移除下载按钮');
      btn.remove();
    });

    const fixedContainers = document.querySelectorAll('.profile-download-fixed-container');
    fixedContainers.forEach(container => container.remove());
    
    // 清理全局变量
    if (profileDownloadBtn) {
      profileDownloadBtn.remove();
      profileDownloadBtn = null;
    }
  }
}

// 计算用户预览卡片应处于的模式
function getUserPreviewMode() {
  if (featureSettings.enableUserPreview) {
    return 'all';
  }
  if (featureSettings.enableHotComments) {
    return 'hotCommentsOnly';
  }
  return 'off';
}

// 直接定义用户预览功能初始化
function initUserPreviewFeature() {
  const mode = getUserPreviewMode();
  if (mode === 'off') {
    disableUserPreviewFeature();
    return;
  }
  if (userPreviewInstance) {
    userPreviewInstance.setMode(mode);
    return;
  }
  if (userPreviewInitialized) {
    console.log('用户预览功能已经初始化，跳过重复加载');
    return;
  }
  
  console.log('🚀 开始初始化用户预览功能，模式:', mode);
  
  // 等待DOM加载完成
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      setTimeout(createUserPreviewCard, 500);
    });
  } else {
    setTimeout(createUserPreviewCard, 500);
  }
  
  userPreviewInitialized = true;
}

function disableUserPreviewFeature() {
  if (userPreviewInstance) {
    console.log('🛑 关闭用户预览功能...');
    userPreviewInstance.setMode('off');
  }
}

// 创建用户预览实例
function createUserPreviewCard() {
  const mode = getUserPreviewMode();
  if (mode === 'off') {
    userPreviewInitialized = false;
    return;
  }
  userPreviewInstance = new ExtendedUserPreview();
  userPreviewInstance.setMode(mode);
  userPreviewInstance.init();
}

// 应用功能开关配置
function applyFeatureSettings() {
  const previewMode = getUserPreviewMode();
  if (document.documentElement) {
    document.documentElement.classList.toggle(
      'jike-plus-override-native-hovercard',
      previewMode === 'all'
    );
  }
  if (previewMode !== 'off') {
    initUserPreviewFeature();
  } else {
    disableUserPreviewFeature();
  }

  if (featureSettings.enableHotComments) {
    initHotCommentsFeature();
  } else {
    disableHotCommentsFeature();
  }

  if (featureSettings.enablePostDownload) {
    initDownloadFeature();
  } else {
    disableDownloadFeature();
  }
}

// 读取持久化的功能开关并启动
function bootstrapFeatures() {
  if (typeof chrome !== 'undefined' && chrome.storage?.sync) {
    chrome.storage.sync.get(DEFAULT_FEATURE_SETTINGS, (items) => {
      featureSettings = {
        enableUserPreview: Boolean(items.enableUserPreview),
        enableHotComments: items.enableHotComments !== false,
        enablePostDownload: items.enablePostDownload !== false
      };
      console.log('📋 已加载功能开关设置:', featureSettings);
      applyFeatureSettings();
    });

    // 监听弹窗中的实时开关变化
    chrome.storage.onChanged.addListener((changes, namespace) => {
      if (namespace !== 'sync') return;
      let updated = false;
      if (changes.enableUserPreview) {
        featureSettings.enableUserPreview = Boolean(changes.enableUserPreview.newValue);
        updated = true;
      }
      if (changes.enableHotComments) {
        featureSettings.enableHotComments = changes.enableHotComments.newValue !== false;
        updated = true;
      }
      if (changes.enablePostDownload) {
        featureSettings.enablePostDownload = changes.enablePostDownload.newValue !== false;
        updated = true;
      }
      if (updated) {
        console.log('🔄 功能开关已更新:', featureSettings);
        applyFeatureSettings();
      }
    });
  } else {
    applyFeatureSettings();
  }
}

// 启动所有功能
bootstrapFeatures();

// 监听URL变化
observeUrlChange();

// 页面加载完成后的增强功能
window.addEventListener('DOMContentLoaded', () => {
  console.log('jike plus插件已加载');
  
  setTimeout(() => {
    // 添加键盘快捷键支持
    document.addEventListener('keydown', (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'r') {
        event.preventDefault();
        window.location.reload();
      }
    });
    
    // 页面加载后先清理，再尝试注入下载按钮
    checkAndCleanupDownloadButton();
    checkAndInjectDownloadButton();
    
    console.log('插件增强功能已加载');
  }, 1000);
  
  // 额外的重试机制
  setTimeout(() => {
    checkAndInjectDownloadButton();
  }, 3000);
});

// === Side Panel URL同步功能 ===

// 监听来自侧边栏的消息
window.addEventListener('message', function(event) {
  // 只处理来自Chrome extension的消息
  if (event.source !== window.parent) {
    return;
  }
  
  // 处理URL请求
  if (event.data.type === 'REQUEST_URL') {
    console.log('收到URL请求，当前URL:', window.location.href);
    // 回复当前页面URL
    window.parent.postMessage({
      type: 'URL_CHANGED',
      url: window.location.href
    }, '*');
  }
  
  // 处理side panel的下载请求
  if (event.data.type === 'START_DOWNLOAD') {
    console.log('收到side panel下载请求:', event.data);
    const { username, isInSidePanel } = event.data;
    
    // 详细的调试信息
    console.log('下载请求调试信息:', {
      username: username,
      isInSidePanel: isInSidePanel,
      postDownloaderExists: !!postDownloader,
      PostDownloaderClass: typeof PostDownloader,
      windowLocation: window.location.href,
      postDownloaderType: typeof postDownloader
    });
    
    if (!postDownloader) {
      console.warn('postDownloader不存在，尝试创建新实例');
      try {
        if (typeof PostDownloader !== 'undefined') {
          postDownloader = new PostDownloader();
          console.log('成功创建postDownloader实例');
        } else {
          throw new Error('PostDownloader类未定义');
        }
      } catch (createError) {
        console.error('创建postDownloader失败:', createError);
        window.parent.postMessage({
          type: 'DOWNLOAD_ERROR',
          error: `无法创建下载器: ${createError.message}`
        }, '*');
        return;
      }
    }
    
    if (postDownloader && username) {
      try {
        console.log('在iframe内执行下载，用户名:', username);
        
        if (isInSidePanel) {
          // side panel模式：重写下载器的文件下载方法
          const originalDownloadAsZip = postDownloader.downloadAsZip.bind(postDownloader);
          const originalDownloadMarkdownFile = postDownloader.downloadMarkdownFile.bind(postDownloader);
          const originalDownloadHTMLFile = postDownloader.downloadHTMLFile.bind(postDownloader);
          
          // 重写下载方法，改为传递数据到side panel
          postDownloader.downloadAsZip = async function(markdown, htmlContent, username, images, userInfo) {
            console.log('重写downloadAsZip，传递数据到side panel');
            const now = new Date();
            const dateStr = now.toISOString().split('T')[0];
            const displayName = userInfo && userInfo.name ? userInfo.name : username;
            const safeDisplayName = displayName.replace(/[^\w\u4e00-\u9fa5]/g, '_');
            
            // 转换images的blob为base64，因为blob无法通过postMessage传递
            const imageData = [];
            for (const image of images) {
              try {
                const base64 = await new Promise((resolve) => {
                  const reader = new FileReader();
                  reader.onload = () => resolve(reader.result);
                  reader.readAsDataURL(image.blob);
                });
                imageData.push({
                  filename: image.filename,
                  data: base64
                });
              } catch (error) {
                console.error('图片转换base64失败:', error);
              }
            }
            
            // 发送下载数据到side panel
            window.parent.postMessage({
              type: 'DOWNLOAD_DATA',
              data: {
                type: 'zip',
                markdown: markdown,
                htmlContent: htmlContent,
                images: imageData,
                filename: `${safeDisplayName}_即刻帖子存档_${dateStr}.zip`,
                userInfo: userInfo,
                stats: this.stats
              }
            }, '*');
          };
          
          postDownloader.downloadMarkdownFile = function(markdown, username, userInfo) {
            console.log('重写downloadMarkdownFile，传递数据到side panel');
            const now = new Date();
            const dateStr = now.toISOString().split('T')[0];
            const displayName = userInfo && userInfo.name ? userInfo.name : username;
            const safeDisplayName = displayName.replace(/[^\w\u4e00-\u9fa5]/g, '_');
            
            window.parent.postMessage({
              type: 'DOWNLOAD_DATA',
              data: {
                type: 'markdown',
                content: markdown,
                filename: `${safeDisplayName}_即刻帖子_${dateStr}.md`
              }
            }, '*');
          };
          
          postDownloader.downloadHTMLFile = function(htmlContent, username, userInfo) {
            console.log('重写downloadHTMLFile，传递数据到side panel');
            const now = new Date();
            const dateStr = now.toISOString().split('T')[0];
            const displayName = userInfo && userInfo.name ? userInfo.name : username;
            const safeDisplayName = displayName.replace(/[^\w\u4e00-\u9fa5]/g, '_');
            
            window.parent.postMessage({
              type: 'DOWNLOAD_DATA',
              data: {
                type: 'html',
                content: htmlContent,
                filename: `${safeDisplayName}_即刻帖子_${dateStr}.html`
              }
            }, '*');
          };
        }
        
        postDownloader.showDownloadOptions(username, isInSidePanel);
      } catch (error) {
        console.error('iframe内下载执行失败:', error);
        // 向side panel报告错误
        window.parent.postMessage({
          type: 'DOWNLOAD_ERROR',
          error: error.message
        }, '*');
      }
    } else {
      const errorMsg = !postDownloader ? 'postDownloader不可用' : '用户名无效';
      console.error(errorMsg);
      window.parent.postMessage({
        type: 'DOWNLOAD_ERROR',
        error: errorMsg
      }, '*');
    }
  }
});

// 监听URL变化并主动报告给侧边栏
let lastReportedUrl = location.href;

function reportUrlChange() {
  const currentUrl = location.href;
  if (currentUrl !== lastReportedUrl) {
    lastReportedUrl = currentUrl;
    console.log('检测到URL变化，报告给侧边栏:', currentUrl);
    
    // 向侧边栏报告URL变化
    try {
      window.parent.postMessage({
        type: 'URL_CHANGED',
        url: currentUrl
      }, '*');
    } catch (e) {
      console.log('无法发送URL变化消息:', e);
    }
  }
}

// 使用 MutationObserver 监听页面变化
const urlObserver = new MutationObserver(() => {
  reportUrlChange();
});

// 开始观察
urlObserver.observe(document, { 
  childList: true, 
  subtree: true,
  attributes: true,
  attributeFilter: ['href']
});

// 使用 popstate 监听浏览器导航
window.addEventListener('popstate', () => {
  setTimeout(reportUrlChange, 100);
});

// 使用 pushstate 和 replacestate 的代理
const originalPushState = history.pushState;
const originalReplaceState = history.replaceState;

history.pushState = function(...args) {
  originalPushState.apply(history, args);
  setTimeout(reportUrlChange, 100);
};

history.replaceState = function(...args) {
  originalReplaceState.apply(history, args);
  setTimeout(reportUrlChange, 100);
};

// 定期检查URL变化（备用机制）
setInterval(() => {
  reportUrlChange();
}, 2000);

// 页面加载完成后立即报告当前URL
setTimeout(() => {
  reportUrlChange();
}, 500);

console.log('jike plus content script 初始化完成，包含URL同步功能'); 