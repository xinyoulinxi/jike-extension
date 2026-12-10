/**
 * 用户预览功能模块
 * 负责显示用户预览卡片和相关交互
 */

class UserPreview {
  constructor() {
    this.cache = new Map();
    this.currentRequest = null;
    this.hoverTimeout = null;
    this.hideTimeout = null;
    this.previewCard = null;
    this.initialized = false;
    this.mode = 'hotCommentsOnly'; // 'all' | 'hotCommentsOnly' | 'off'
  }

  // 动态切换预览生效范围
  setMode(mode) {
    this.mode = mode || 'off';
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.classList.toggle(
        'jike-plus-override-native-hovercard',
        this.mode === 'all'
      );
    }
    if (this.mode === 'off') {
      clearTimeout(this.hoverTimeout);
      this.hoverTimeout = null;
      this.clearHideTimeout();
      if (this.previewCard) {
        this.hidePreview();
      }
    }
  }

  // 兼容旧调用
  setEnabled(enabled) {
    this.setMode(enabled ? 'all' : 'off');
  }

  // 判断当前链接是否允许触发预览卡片
  canTriggerOnLink(link) {
    if (!link || this.mode === 'off') return false;
    if (this.mode === 'hotCommentsOnly') {
      return Boolean(link.closest('.hot-comments-container'));
    }
    return true;
  }

  // 初始化用户预览功能
  init() {
    if (this.initialized) {
      console.log('用户预览功能已经初始化，跳过重复加载');
      return;
    }
    
    console.log('🚀 开始初始化用户预览功能...');
    
    // 等待DOM加载完成
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        setTimeout(() => this.createPreviewCard(), 500);
      });
    } else {
      setTimeout(() => this.createPreviewCard(), 500);
    }
    
    this.initialized = true;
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
    
    this.bindEvents();
    console.log('✅ 用户预览卡片功能已初始化');
  }

  // 绑定事件监听器
  bindEvents() {
    // 鼠标悬停事件
    document.addEventListener('mouseover', (e) => {
      if (this.mode === 'off') return;
      const avatarLink = e.target.closest('a[href*="/u/"]');
      if (avatarLink && this.canTriggerOnLink(avatarLink) && this.isAvatarLink(avatarLink)) {
        this.handleMouseEnter(e, avatarLink);
      }
    });

    document.addEventListener('mouseout', (e) => {
      if (this.mode === 'off') return;
      const avatarLink = e.target.closest('a[href*="/u/"]');
      if (avatarLink && this.canTriggerOnLink(avatarLink) && this.isAvatarLink(avatarLink)) {
        this.handleMouseLeave(e);
      }
    });

    // 点击事件
    document.addEventListener('click', (e) => {
      if (this.mode === 'off') return;
      const avatarLink = e.target.closest('a[href*="/u/"]');
      if (avatarLink && this.canTriggerOnLink(avatarLink) && this.isAvatarLink(avatarLink)) {
        this.handleClick(e, avatarLink);
      }
    });

    // 全局鼠标移动事件
    document.addEventListener('mousemove', (e) => {
      if (this.mode === 'off') return;
      this.handleMouseMove(e);
    });

    // 预览卡片事件
    this.previewCard.addEventListener('mouseenter', () => {
      this.clearHideTimeout();
    });

    this.previewCard.addEventListener('mouseleave', () => {
      if (!this.hideTimeout) {
        this.hideTimeout = setTimeout(() => {
          this.hidePreview();
        }, 100);
      }
    });
    
    // 监听URL变化
    this.observeUrlChanges();
  }

  // 处理鼠标进入事件
  handleMouseEnter(event, avatarLink) {
    if (!this.canTriggerOnLink(avatarLink)) return;
    this.clearHideTimeout();
    
    this.hoverTimeout = setTimeout(() => {
      if (!this.canTriggerOnLink(avatarLink)) return;
      const uid = this.extractUID(avatarLink.href);
      
      if (!this.shouldShowPreview(uid)) {
        console.log('跳过显示预览：当前用户自己的链接');
        return;
      }
      
      // 获取原始头像（兼容昵称链接，从同级评论用户容器取头像）
      let originalAvatar = '';
      const img =
        avatarLink.querySelector('img') ||
        avatarLink.closest('.comment-user')?.querySelector('img.comment-avatar');
      if (img && img.src && !img.src.startsWith('data:image/svg+xml')) {
        originalAvatar = img.src;
        // 如果是小头像，尝试获取更大尺寸的版本
        if (originalAvatar.includes('!120x120r')) {
          originalAvatar = originalAvatar.replace('!120x120r', '!240x240r');
        } else if (originalAvatar.includes('thumbnail/!120x120r')) {
          originalAvatar = originalAvatar.replace('thumbnail/!120x120r', 'thumbnail/!240x240r');
        }
      }
      
      console.log('准备显示预览:', {
        uid,
        originalAvatar,
        linkText: avatarLink.textContent.trim(),
        hasImage: !!img
      });
      
      if (uid) {
        this.showPreview(event, uid, originalAvatar);
      }
    }, 500);
  }

  // 处理鼠标离开事件
  handleMouseLeave(event) {
    clearTimeout(this.hoverTimeout);
    
    this.hideTimeout = setTimeout(() => {
      this.hidePreview();
    }, 300);
  }

  // 处理点击事件
  handleClick(event, avatarLink) {
    // 立即清除悬停定时器，防止点击后还触发预览
    clearTimeout(this.hoverTimeout);
    this.hoverTimeout = null;
    
    // 如果预览卡片正在显示，阻止默认跳转并手动跳转
    if (this.previewCard.classList.contains('show')) {
      event.preventDefault();
      event.stopPropagation();
      
      // 获取UID并跳转
      const uid = this.extractUID(avatarLink.href);
      if (uid) {
        this.hidePreview();
        window.location.href = `https://web.okjike.com/u/${uid}`;
      }
    } else {
      // 如果预览没有显示，允许正常跳转，但确保不会触发预览
      this.hidePreview();
    }
  }

  // 处理鼠标移动事件
  handleMouseMove(event) {
    if (!this.previewCard.classList.contains('show')) {
      return;
    }
    
    // 检查鼠标是否在预览卡片上
    const cardRect = this.previewCard.getBoundingClientRect();
    const isOverCard = event.clientX >= cardRect.left && 
                      event.clientX <= cardRect.right && 
                      event.clientY >= cardRect.top && 
                      event.clientY <= cardRect.bottom;
    
    // 检查鼠标是否在头像链接上
    const avatarLink = event.target.closest('a[href*="/u/"]');
    const isOverAvatar = avatarLink && this.canTriggerOnLink(avatarLink) && this.isAvatarLink(avatarLink);
    
    if (isOverCard || isOverAvatar) {
      // 鼠标在卡片上或头像上，清除隐藏定时器
      this.clearHideTimeout();
    } else {
      // 鼠标不在卡片或头像上，开始隐藏倒计时
      if (!this.hideTimeout) {
        this.hideTimeout = setTimeout(() => {
          this.hidePreview();
        }, 300);
      }
    }
  }

  // 监听URL变化
  observeUrlChanges() {
    let lastUrl = window.location.href;
    const urlObserver = new MutationObserver(() => {
      if (window.location.href !== lastUrl) {
        lastUrl = window.location.href;
        this.hidePreview();
        clearTimeout(this.hoverTimeout);
        this.hoverTimeout = null;
      }
    });
    
    urlObserver.observe(document, {
      subtree: true,
      childList: true
    });
  }

  // 清除隐藏定时器
  clearHideTimeout() {
    if (this.hideTimeout) {
      clearTimeout(this.hideTimeout);
      this.hideTimeout = null;
    }
  }

  // 隐藏预览卡片
  hidePreview() {
    if (!this.previewCard) return;
    this.previewCard.classList.remove('show');
    
    // 清除当前用户标记
    delete this.previewCard.dataset.currentUid;
    
    setTimeout(() => {
      const content = this.previewCard.querySelector('.preview-content');
      const error = this.previewCard.querySelector('.preview-error');
      if (content) content.remove();
      if (error) error.remove();
    }, 200);
  }

  // 显示成功提示
  showToast(message) {
    const toast = document.createElement('div');
    toast.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: #1da1f2;
      color: white;
      padding: 12px 20px;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 500;
      box-shadow: 0 4px 12px rgba(29, 161, 242, 0.3);
      z-index: 10001;
      opacity: 0;
      transform: translateX(100%);
      transition: all 0.3s ease;
    `;
    toast.textContent = message;
    
    document.body.appendChild(toast);
    
    // 显示动画
    setTimeout(() => {
      toast.style.opacity = '1';
      toast.style.transform = 'translateX(0)';
    }, 100);
    
    // 自动隐藏
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(100%)';
      setTimeout(() => {
        if (toast.parentNode) {
          toast.parentNode.removeChild(toast);
        }
      }, 300);
    }, 3000);
  }
}

// 导出模块
window.UserPreview = UserPreview; 