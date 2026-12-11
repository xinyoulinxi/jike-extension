/**
 * jike plus Chrome 插件 - 主入口文件
 * 整合所有功能模块
 */

// 全局标记，避免重复初始化
let userPreviewInitialized = false;
let userPreviewInstance = null;
let hotCommentsInstance = null;
let userRemarksInstance = null;
let feedFilterInstance = null;
let postClipperInstance = null;
let repostPreviewInstance = null;

// 下载功能相关变量
let postDownloader = null;
let profileActionsGroup = null;

// 功能开关默认配置（全局用户预览默认关闭，仅在热评区生效，避免与即刻原生弹窗重叠）
const DEFAULT_FEATURE_SETTINGS = {
  enableUserPreview: false,
  enableHotComments: true,
  enableRepostPreview: true,
  enablePostClipper: true,
  enableFeedFilter: true,
  enableUserRemarks: true,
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

// 检查并注入个人主页操作组（导出帖子 / 导出收藏 / 即友备注）
function checkAndInjectDownloadButton() {
  if (!featureSettings.enablePostDownload && !featureSettings.enableUserRemarks) {
    checkAndCleanupDownloadButton(true);
    return;
  }
  // 检查是否在side panel中且工具栏可见
  if (window.parent !== window) {
    try {
      let resolved = false;
      let fallbackTimer = null;

      const handleToolbarResponse = (event) => {
        if (event.data && event.data.type === 'TOOLBAR_STATUS_RESPONSE') {
          if (resolved) return;
          resolved = true;
          if (fallbackTimer) clearTimeout(fallbackTimer);
          window.removeEventListener('message', handleToolbarResponse);
          proceedWithInjection(Boolean(event.data.isVisible));
        }
      };

      window.addEventListener('message', handleToolbarResponse);
      window.parent.postMessage(
        {
          type: 'REQUEST_TOOLBAR_STATUS'
        },
        '*'
      );

      fallbackTimer = setTimeout(() => {
        if (resolved) return;
        resolved = true;
        window.removeEventListener('message', handleToolbarResponse);
        proceedWithInjection(false);
      }, 120);

      return;
    } catch (error) {
      // 发生错误时继续注入
    }
  }
  
  proceedWithInjection(false);
}

// 执行个人主页动态流顶部工具条注入
function proceedWithInjection(hideDownloadInSidePanel = false) {
  if (!PostDownloader.isUserProfilePage()) {
    checkAndCleanupDownloadButton(true);
    return;
  }

  const username = PostDownloader.getUsernameFromUrl();
  if (!username) return;

  const isCollectionTab = PostDownloader.isCollectionPage();
  const showDownload = featureSettings.enablePostDownload && !hideDownloadInSidePanel;
  const showRemark = featureSettings.enableUserRemarks;

  if (!showDownload && !showRemark) {
    checkAndCleanupDownloadButton(true);
    return;
  }

  injectProfileToolbar(username, { isCollectionTab, showDownload, showRemark });
}

// 判断当前个人主页是否为登录用户自己的主页
function isViewingOwnProfile(username) {
  const myProfileNav = document.querySelector('a[href^="/u/"] div[title="个人主页"]')?.closest('a[href^="/u/"]');
  if (myProfileNav) {
    const match = (myProfileNav.getAttribute('href') || '').match(/\/u\/([^\/\?]+)/);
    if (match && match[1]) {
      return match[1] === username;
    }
  }
  const tabTexts = Array.from(document.querySelectorAll('[role="tablist"] [role="tab"], [role="tablist"] a')).map((el) =>
    (el.textContent || '').trim()
  );
  return tabTexts.includes('收藏');
}

// 在个人主页 Tab 栏正下方、动态信息流最上方注入清爽的导出与备注工具条（正常文档流，永不被遮挡）
function injectProfileToolbar(username, { isCollectionTab, showDownload, showRemark }) {
  const isOwn = isViewingOwnProfile(username);
  const stateSignature = `${username}|${isOwn}|${isCollectionTab}|${showDownload}|${showRemark}`;
  const existingToolbar = document.querySelector('.jike-plus-profile-toolbar');
  if (existingToolbar && existingToolbar.dataset.signature === stateSignature) {
    updateProfileRemarkBtnState(existingToolbar, username);
    return;
  }

  // 清理旧工具条与残留按钮
  document
    .querySelectorAll('.jike-plus-profile-toolbar, .jike-plus-profile-actions, .jike-plus-collection-banner, .jike-plus-export-btn, .profile-download-btn, .profile-download-fixed-container')
    .forEach((el) => el.remove());
  profileActionsGroup = null;

  const tablist = document.querySelector('[role="tablist"]');
  if (!tablist || !tablist.parentNode) {
    // 页面 Tab 尚未挂载完成时稍后重试
    setTimeout(() => {
      if (PostDownloader.isUserProfilePage() && !document.querySelector('.jike-plus-profile-toolbar')) {
        proceedWithInjection(false);
      }
    }, 500);
    return;
  }

  const nameRow = document.querySelector('div[class*="_nameRow_"]');
  const screenNameText = (
    nameRow?.querySelector('[class*="_screenName_"]')?.textContent || ''
  ).trim();

  const toolbar = document.createElement('div');
  toolbar.className = `jike-plus-profile-toolbar ${isCollectionTab ? 'is-collection' : ''}`;
  toolbar.dataset.signature = stateSignature;
  toolbar.dataset.uid = username;

  const infoDiv = document.createElement('div');
  infoDiv.className = 'jike-plus-profile-toolbar-info';
  if (isCollectionTab) {
    infoDiv.innerHTML = `
      <span class="jike-plus-profile-toolbar-title">我的收藏离线归档</span>
      <span class="jike-plus-profile-toolbar-desc">支持导出 Markdown / 可检索离线 HTML / 配图 ZIP</span>
    `;
  } else {
    infoDiv.innerHTML = `
      <span class="jike-plus-profile-toolbar-title">${isOwn ? '我的动态离线归档' : '主页快捷工具'}</span>
      <span class="jike-plus-profile-toolbar-desc">支持导出 Markdown / 离线 HTML / 配图 ZIP</span>
    `;
  }

  const group = document.createElement('div');
  group.className = 'jike-plus-profile-actions';
  group.dataset.uid = username;

  // 1. 他人主页显示「备注」按钮
  if (showRemark && !isOwn) {
    const remarkInfo = window.UserRemarks ? UserRemarks.getRemark(username) : null;
    const hasRemark = Boolean(remarkInfo && (remarkInfo.remark || (remarkInfo.tags && remarkInfo.tags.length > 0)));
    const remarkBtn = document.createElement('button');
    remarkBtn.type = 'button';
    remarkBtn.className = `jike-plus-pill-btn jike-plus-profile-remark-btn ${hasRemark ? 'has-remark' : ''}`;
    remarkBtn.title = hasRemark ? `已备注：${remarkInfo.remark || remarkInfo.tags.join(' / ')}` : '添加即友备注与标签';
    remarkBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path>
        <line x1="7" y1="7" x2="7.01" y2="7"></line>
      </svg>
      <span>${hasRemark ? '已备注' : '备注'}</span>
    `;
    remarkBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (window.UserRemarks) {
        UserRemarks.openEditor(username, screenNameText);
      }
    });
    group.appendChild(remarkBtn);
  }

  // 2. 导出按钮（注意：不再携带旧版 .profile-download-btn 类名，防止被旧版 fixed 样式抽离到页面右上角）
  if (showDownload) {
    if (isCollectionTab) {
      const colBtn = document.createElement('button');
      colBtn.type = 'button';
      colBtn.className = 'jike-plus-pill-btn is-primary jike-plus-export-btn';
      colBtn.title = '导出我的收藏为 Markdown / 交互式离线 HTML / ZIP';
      colBtn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
        </svg>
        <span>导出我的收藏</span>
      `;
      colBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!postDownloader) postDownloader = new PostDownloader();
        postDownloader.showCollectionDownloadOptions(false);
      });
      group.appendChild(colBtn);
    }

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = `jike-plus-pill-btn ${isCollectionTab ? '' : 'is-primary'} jike-plus-export-btn`;
    dlBtn.title = '批量导出该用户的即刻帖子存档';
    dlBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
        <polyline points="7 10 12 15 17 10"></polyline>
        <line x1="12" y1="15" x2="12" y2="3"></line>
      </svg>
      <span>导出帖子</span>
    `;
    dlBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!postDownloader) postDownloader = new PostDownloader();
      postDownloader.showDownloadOptions(username, false);
    });
    group.appendChild(dlBtn);
  }

  if (group.children.length === 0) return;

  toolbar.appendChild(infoDiv);
  toolbar.appendChild(group);
  if (group.children.length === 1) {
    toolbar.style.cursor = 'pointer';
  }
  toolbar.addEventListener('click', (e) => {
    e.stopPropagation();
    if (group.children.length === 1 && !e.target.closest('button')) {
      group.firstElementChild.click();
    }
  });
  profileActionsGroup = toolbar;

  // 插在 mantine-Tabs-root 外层的紧邻后方（位于 Tab 栏与动态列表 _root_1v88f_1 之间），避免被 Tabs 组件拦截点击或重渲染清除
  const tabsRoot = tablist.closest('.mantine-Tabs-root') || tablist;
  if (tabsRoot.parentNode) {
    tabsRoot.parentNode.insertBefore(toolbar, tabsRoot.nextSibling);
  } else {
    tablist.parentNode.insertBefore(toolbar, tablist.nextSibling);
  }
}

function updateProfileRemarkBtnState(container, username) {
  const remarkBtn = container.querySelector('.jike-plus-profile-remark-btn');
  if (!remarkBtn || !window.UserRemarks) return;
  const info = UserRemarks.getRemark(username);
  const hasRemark = Boolean(info && (info.remark || (info.tags && info.tags.length > 0)));
  remarkBtn.classList.toggle('has-remark', hasRemark);
  const span = remarkBtn.querySelector('span');
  if (span) span.textContent = hasRemark ? '已备注' : '备注';
}

window.addEventListener('jike-plus-remarks-updated', () => {
  const toolbar = document.querySelector('.jike-plus-profile-toolbar');
  if (toolbar && toolbar.dataset.uid) {
    updateProfileRemarkBtnState(toolbar, toolbar.dataset.uid);
  }
});

// 监听URL变化
function observeUrlChange() {
  let lastUrl = location.href;
  new MutationObserver(() => {
    const url = location.href;
    if (url !== lastUrl) {
      lastUrl = url;
      checkAndCleanupDownloadButton(true);
      setTimeout(() => checkAndInjectDownloadButton(), 400);
      setTimeout(() => checkAndInjectDownloadButton(), 1000);
      setTimeout(() => checkAndInjectDownloadButton(), 2000);
    }
  }).observe(document, { subtree: true, childList: true });
}

// 检查并清理下载与个人主页工具条
function checkAndCleanupDownloadButton(force = false) {
  if (force || (!featureSettings.enablePostDownload && !featureSettings.enableUserRemarks) || !PostDownloader.isUserProfilePage()) {
    document
      .querySelectorAll('.jike-plus-profile-toolbar, .jike-plus-profile-actions, .jike-plus-collection-banner, .jike-plus-export-btn, .profile-download-btn, .profile-download-fixed-container')
      .forEach((el) => el.remove());
    profileActionsGroup = null;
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

  // 即友备注与标签
  if (typeof UserRemarks !== 'undefined') {
    if (!userRemarksInstance) {
      userRemarksInstance = UserRemarks.getInstance();
      userRemarksInstance.init(featureSettings.enableUserRemarks);
    } else {
      userRemarksInstance.setEnabled(featureSettings.enableUserRemarks);
    }
  }

  // 信息流降噪
  if (typeof FeedFilter !== 'undefined') {
    if (!feedFilterInstance) {
      feedFilterInstance = FeedFilter.getInstance();
      feedFilterInstance.init(featureSettings.enableFeedFilter);
    } else {
      feedFilterInstance.setEnabled(featureSettings.enableFeedFilter);
    }
  }

  // 单帖剪藏与卡片图
  if (typeof PostClipper !== 'undefined') {
    if (!postClipperInstance) {
      postClipperInstance = new PostClipper();
      postClipperInstance.init(featureSettings.enablePostClipper);
    } else {
      postClipperInstance.setEnabled(featureSettings.enablePostClipper);
    }
  }

  // 转发/分享内容右侧悬停详情弹窗
  if (typeof RepostPreview !== 'undefined') {
    if (!repostPreviewInstance) {
      repostPreviewInstance = new RepostPreview();
      repostPreviewInstance.init(featureSettings.enableRepostPreview);
    } else {
      repostPreviewInstance.setEnabled(featureSettings.enableRepostPreview);
    }
  }

  if (featureSettings.enablePostDownload) {
    initDownloadFeature();
  } else {
    disableDownloadFeature();
    // 若仍开启备注，他人主页仍保留“备注”按钮
    if (featureSettings.enableUserRemarks) {
      checkAndInjectDownloadButton();
    }
  }
}

// 读取持久化的功能开关并启动
function bootstrapFeatures() {
  if (typeof chrome !== 'undefined' && chrome.storage?.sync) {
    chrome.storage.sync.get(DEFAULT_FEATURE_SETTINGS, (items) => {
      featureSettings = {
        enableUserPreview: Boolean(items.enableUserPreview),
        enableHotComments: items.enableHotComments !== false,
        enableRepostPreview: items.enableRepostPreview !== false,
        enablePostClipper: items.enablePostClipper !== false,
        enableFeedFilter: items.enableFeedFilter !== false,
        enableUserRemarks: items.enableUserRemarks !== false,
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
      ['enableHotComments', 'enableRepostPreview', 'enablePostClipper', 'enableFeedFilter', 'enableUserRemarks', 'enablePostDownload'].forEach((key) => {
        if (changes[key]) {
          featureSettings[key] = changes[key].newValue !== false;
          updated = true;
        }
      });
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
          postDownloader.downloadAsZip = async function(markdown, htmlContent, targetUser, images, userInfo) {
            console.log('重写downloadAsZip，传递数据到side panel');
            const now = new Date();
            const dateStr = now.toISOString().split('T')[0];
            const { zipFileName } = this.buildArchiveFileNames(targetUser, userInfo, dateStr);
            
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
                filename: zipFileName,
                userInfo: userInfo,
                stats: this.stats
              }
            }, '*');
          };
          
          postDownloader.downloadMarkdownFile = function(markdown, targetUser, userInfo) {
            console.log('重写downloadMarkdownFile，传递数据到side panel');
            const now = new Date();
            const dateStr = now.toISOString().split('T')[0];
            const { markdownFileName } = this.buildArchiveFileNames(targetUser, userInfo, dateStr);
            
            window.parent.postMessage({
              type: 'DOWNLOAD_DATA',
              data: {
                type: 'markdown',
                content: markdown,
                filename: markdownFileName
              }
            }, '*');
          };
          
          postDownloader.downloadHTMLFile = function(htmlContent, targetUser, userInfo) {
            console.log('重写downloadHTMLFile，传递数据到side panel');
            const now = new Date();
            const dateStr = now.toISOString().split('T')[0];
            const { htmlFileName } = this.buildArchiveFileNames(targetUser, userInfo, dateStr);
            
            window.parent.postMessage({
              type: 'DOWNLOAD_DATA',
              data: {
                type: 'html',
                content: htmlContent,
                filename: htmlFileName
              }
            }, '*');
          };
        }
        
        if (event.data.isCollection || PostDownloader.isCollectionPage()) {
          postDownloader.showCollectionDownloadOptions(isInSidePanel);
        } else {
          postDownloader.showDownloadOptions(username, isInSidePanel);
        }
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