/**
 * jike plus Chrome 插件 - 主入口文件
 * 整合所有功能模块
 */

// 全局标记，避免重复初始化
let userPreviewInitialized = false;
let userPreviewInstance = null;
let hotCommentsInstance = null;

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
  if (hotCommentsInstance) {
    console.log('热评功能已经初始化，跳过。');
    return;
  }
  console.log('🚀 开始初始化热评功能...');
  hotCommentsInstance = new HotComments();
}

// 直接定义用户预览功能初始化
function initUserPreviewFeature() {
  if (userPreviewInitialized) {
    console.log('用户预览功能已经初始化，跳过重复加载');
    return;
  }
  
  console.log('🚀 开始初始化用户预览功能...');
  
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

// 创建用户预览实例
function createUserPreviewCard() {
  userPreviewInstance = new ExtendedUserPreview();
  userPreviewInstance.init();
}

// 启动用户预览功能
initUserPreviewFeature();

// 初始化热评功能
initHotCommentsFeature();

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
    
    console.log('插件增强功能已加载');
  }, 1000);
}); 