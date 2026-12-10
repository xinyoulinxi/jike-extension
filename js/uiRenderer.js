/**
 * UI渲染模块
 * 负责预览卡片的显示、定位和渲染
 */

class UIRenderer {
  constructor(previewCard, apiService) {
    this.previewCard = previewCard;
    this.apiService = apiService;
  }

  // 显示预览卡片
  async showPreview(event, uid, originalAvatar, apiService) {
    if (apiService.currentRequest) {
      apiService.currentRequest.abort();
    }

    // 防止重复触发同一个用户的预览
    if (this.previewCard.classList.contains('show') && 
        this.previewCard.dataset.currentUid === uid) {
      return;
    }

    // 确保传递正确的链接元素给定位函数
    const avatarLink = event.target.closest('a[href*="/u/"]');
    
    // 标记当前显示的用户
    this.previewCard.dataset.currentUid = uid;

    // 命中缓存时先渲染内容再按真实高度一次性定位并淡入，彻底消除加载闪烁与位置跳动
    if (apiService.cache && apiService.cache.has(uid)) {
      const cachedData = apiService.cache.get(uid);
      this.previewCard.classList.remove('show');
      await this.showUserData(cachedData, uid, originalAvatar);
      this.placeCard(avatarLink || event.target, true);
      void this.previewCard.offsetWidth;
      this.previewCard.classList.add('show');
      return;
    }
    
    // 未命中缓存：先在目标位置就地定位并轻柔淡入加载态
    this.previewCard.classList.remove('show');
    this.placeCard(avatarLink || event.target, false);
    void this.previewCard.offsetWidth;
    this.showLoading();
    
    try {
      const userData = await apiService.fetchUserData(uid);
      // 防止异步返回时用户已经移走或切换了目标
      if (this.previewCard.dataset.currentUid !== uid) {
        return;
      }
      await this.showUserData(userData, uid, originalAvatar);
      
      // 同步下一帧按真实高度微调，不做跨屏过渡
      requestAnimationFrame(() => {
        if (this.previewCard.dataset.currentUid === uid && this.previewCard.classList.contains('show')) {
          this.placeCard(avatarLink || event.target, true);
        }
      });
    } catch (error) {
      if (error?.name === 'AbortError' || this.previewCard.dataset.currentUid !== uid) {
        return;
      }
      console.error('获取用户数据失败:', error);
      this.showError('加载用户信息失败');
    }
  }

  // 统一锚点定位（紧贴目标下方/上方/右侧/左侧，不弹到屏幕中央，无跨屏飞入）
  placeCard(targetEl, useActualHeight = false) {
    if (!targetEl || !targetEl.getBoundingClientRect) return;
    const rect = targetEl.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const margin = viewportWidth <= 480 ? 8 : 12;
    const gap = 8;

    let cardWidth = 300;
    if (viewportWidth <= 320) {
      cardWidth = Math.min(240, viewportWidth - margin * 2);
    } else if (viewportWidth <= 480) {
      cardWidth = Math.min(260, viewportWidth - margin * 2);
    } else if (viewportWidth <= 768) {
      cardWidth = Math.min(280, viewportWidth - margin * 2);
    }

    this.previewCard.style.width = `${cardWidth}px`;
    const measuredHeight = useActualHeight ? this.previewCard.offsetHeight : 0;
    const cardHeight = measuredHeight > 40 ? measuredHeight : 140;

    const spaceBelow = viewportHeight - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const spaceRight = viewportWidth - rect.right - margin;
    const spaceLeft = rect.left - margin;

    let left = rect.left;
    let top = rect.bottom + gap;
    let position = 'bottom';

    if (spaceBelow >= cardHeight + gap) {
      position = 'bottom';
      top = rect.bottom + gap;
      left = rect.left;
    } else if (spaceAbove >= cardHeight + gap) {
      position = 'top';
      top = rect.top - cardHeight - gap;
      left = rect.left;
    } else if (spaceRight >= cardWidth + gap) {
      position = 'right';
      left = rect.right + gap;
      top = rect.top;
    } else if (spaceLeft >= cardWidth + gap) {
      position = 'left';
      left = rect.left - cardWidth - gap;
      top = rect.top;
    } else if (spaceBelow >= spaceAbove) {
      position = 'bottom';
      top = rect.bottom + gap;
      left = rect.left;
    } else {
      position = 'top';
      top = rect.top - cardHeight - gap;
      left = rect.left;
    }

    // 边界钳制，确保完整落在视口内
    if (left + cardWidth > viewportWidth - margin) {
      left = viewportWidth - cardWidth - margin;
    }
    if (left < margin) {
      left = margin;
    }
    if (top + cardHeight > viewportHeight - margin) {
      top = viewportHeight - cardHeight - margin;
    }
    if (top < margin) {
      top = margin;
    }

    this.previewCard.style.left = `${Math.round(left)}px`;
    this.previewCard.style.top = `${Math.round(top)}px`;
    this.previewCard.style.removeProperty('transform');

    this.previewCard.classList.remove('position-bottom', 'position-top', 'position-left', 'position-right', 'position-overlay');
    this.previewCard.classList.add(`position-${position}`);
  }

  // 兼容旧方法名
  initialPosition(event, avatarLink) {
    this.placeCard(avatarLink || event.target, false);
  }

  repositionCard(event, avatarLink) {
    this.placeCard(avatarLink || event.target, true);
  }

  // 显示加载状态
  showLoading() {
    this.previewCard.querySelector('.preview-loading').style.display = 'flex';
    const content = this.previewCard.querySelector('.preview-content');
    if (content) content.remove();
    
    this.previewCard.classList.add('show');
    
    console.log('显示加载状态');
  }

  // 显示用户数据
  async showUserData(userData, uid, originalAvatar) {
    this.previewCard.querySelector('.preview-loading').style.display = 'none';
    this.previewCard.querySelectorAll('.preview-content, .preview-error').forEach((el) => el.remove());
    
    const contentDiv = document.createElement('div');
    contentDiv.className = 'preview-content loaded';
    
    // 构建个人信息标签
    const profileTags = [];
    if (userData.profileInfo.gender) profileTags.push(userData.profileInfo.gender);
    if (userData.profileInfo.age) profileTags.push(userData.profileInfo.age);
    if (userData.profileInfo.zodiac) profileTags.push(userData.profileInfo.zodiac);
    
    // 确定要显示的头像
    const displayAvatar = originalAvatar || userData.avatar;
    
    // 检查关注状态（从用户数据中获取，如果没有则默认为未关注）
    const isFollowing = userData.isFollowing || false;
    
    contentDiv.innerHTML = this.generateUserCardHTML(userData, uid, displayAvatar, isFollowing, profileTags);
    
    this.previewCard.appendChild(contentDiv);
    
    // 绑定事件
    this.bindCardEvents(contentDiv, uid, userData.name);

    // 同步渲染即友备注徽章
    if (window.UserRemarks?.instance?.enabled) {
      window.UserRemarks.instance.applyAllBadges();
    }
    
    // 验证内容加载后的实际位置
    setTimeout(() => {
      const actualRect = this.previewCard.getBoundingClientRect();
      console.log('内容加载后的实际位置:', {
        计算样式: {
          left: this.previewCard.style.left,
          top: this.previewCard.style.top,
          transform: this.previewCard.style.transform,
          width: this.previewCard.style.width,
          maxHeight: this.previewCard.style.maxHeight
        },
        实际位置: {
          top: actualRect.top,
          bottom: actualRect.bottom,
          left: actualRect.left,
          right: actualRect.right,
          width: actualRect.width,
          height: actualRect.height
        },
        CSS类名: this.previewCard.className,
        内容高度: contentDiv.offsetHeight
      });
    }, 100);
  }

  // 添加滚动支持
  addScrollSupport(contentDiv) {
    // 找到可滚动的内容区域
    const scrollableArea = contentDiv.querySelector('.preview-content-main, .preview-content-overlay');
    
    if (scrollableArea) {
      // 简单的滚轮事件处理，只阻止向上冒泡，不干预滚动本身
      scrollableArea.addEventListener('wheel', (e) => {
        // 阻止事件冒泡到页面，但允许在内部正常滚动
        e.stopPropagation();
      });
      
      console.log('已添加滚轮事件监听到:', scrollableArea.className);
    }
  }

  // 生成用户卡片HTML
  generateUserCardHTML(userData, uid, displayAvatar, isFollowing, profileTags) {
    // 调试背景图片
    console.log('生成用户卡片HTML - 背景图片检查:', {
      hasBackgroundImage: !!userData.backgroundImage,
      backgroundImageUrl: userData.backgroundImage,
      userData: userData
    });
    
    return `
      ${userData.backgroundImage ? `
        <div class="preview-background-section">
          <div class="preview-background-image">
            <img loading="lazy" src="${userData.backgroundImage}" class="preview-bg-img" style="opacity: 1;" onload="console.log('背景图片加载成功:', this.src)" onerror="console.error('背景图片加载失败:', this.src)">
          </div>
          <div class="preview-content-overlay">
      ` : '<div class="preview-content-main">'}
      
        <div class="preview-header">
          <div class="preview-avatar-container">
            ${displayAvatar ? 
              `<img src="${displayAvatar}" alt="avatar" class="preview-avatar clickable-avatar" data-uid="${uid}">` : 
              `<div class="preview-avatar-placeholder clickable-avatar" data-uid="${uid}">
                <span class="avatar-initial">${userData.name.charAt(0).toUpperCase()}</span>
              </div>`
            }
            ${userData.userLevel ? `<img width="14" height="14" loading="lazy" src="https://cdnv2.ruguoapp.com/resources/userProfile/DEFAULT_STROKED_SPONSOR_ICON_LIGHT.png" class="sponsor-icon" alt="sponsor">` : ''}
          </div>
          <div class="preview-user-info">
            <div class="preview-name">
              ${userData.name}
              ${userData.isVerified ? '<span class="verified-badge">✓</span>' : ''}
            </div>
            ${userData.verifyMessage ? `<div class="verify-message">${userData.verifyMessage}</div>` : ''}
            ${userData.relationMessage ? `<div class="relation-message">${userData.relationMessage}</div>` : ''}
            ${profileTags.length > 0 ? `
              <div class="profile-tags">
                ${profileTags.map(tag => {
                  // 为性别标签添加特定的CSS类名
                  if (tag === '男') {
                    return `<span class="profile-tag gender-male">${tag}</span>`;
                  } else if (tag === '女') {
                    return `<span class="profile-tag gender-female">${tag}</span>`;
                  } else {
                    return `<span class="profile-tag">${tag}</span>`;
                  }
                }).join('')}
              </div>
            ` : ''}
          </div>
        </div>
        
        <div class="preview-stats">
          ${userData.stats['关注'] ? `
            <div class="stat-item">
              <span class="stat-count">${userData.stats['关注']}</span>
              <span class="stat-label">关注</span>
            </div>
          ` : ''}
          ${userData.stats['被关注'] ? `
            <div class="stat-item">
              <span class="stat-count">${userData.stats['被关注']}</span>
              <span class="stat-label">被关注</span>
            </div>
          ` : ''}
          ${userData.stats['夸夸'] ? `
            <div class="stat-item">
              <span class="stat-count">${userData.stats['夸夸']}</span>
              <span class="stat-label">夸夸</span>
            </div>
          ` : ''}
          ${userData.stats['创建圈子'] ? `
            <div class="stat-item">
              <span class="stat-count">${userData.stats['创建圈子']}</span>
              <span class="stat-label">创建圈子</span>
            </div>
          ` : ''}
        </div>
        
        ${userData.bio ? `<div class="preview-bio selectable">${userData.bio}</div>` : ''}
        
        ${userData.profileInfo.occupation ? `
          <div class="profile-detail">
            <span class="detail-icon">💼</span>
            <span class="detail-text selectable">${userData.profileInfo.occupation}</span>
          </div>
        ` : ''}
        
        ${userData.profileInfo.school ? `
          <div class="profile-detail">
            <span class="detail-icon">🎓</span>
            <span class="detail-text selectable">${userData.profileInfo.school}</span>
          </div>
        ` : ''}
        
        ${userData.profileInfo.company ? `
          <div class="profile-detail">
            <span class="detail-icon">🏢</span>
            <span class="detail-text selectable">${userData.profileInfo.company}</span>
          </div>
        ` : ''}
        
        ${userData.location.length > 0 ? `
          <div class="profile-detail">
            <span class="detail-icon">📍</span>
            <div class="location-tags">
              ${userData.location.map(loc => `<span class="location-item selectable">${loc}</span>`).join('')}
            </div>
          </div>
        ` : ''}
        
        ${userData.profileInfo.interests.length > 0 ? `
          <div class="profile-detail">
            <span class="detail-icon">❤️</span>
            <div class="interest-tags">
              ${userData.profileInfo.interests.slice(0, 3).map(interest => 
                `<span class="interest-item selectable">${interest}</span>`
              ).join('')}
              ${userData.profileInfo.interests.length > 3 ? 
                `<span class="more-interests">${userData.profileInfo.interests.length - 3}+</span>` : ''}
            </div>
          </div>
        ` : ''}
        
        ${userData.profileInfo.email ? `
          <div class="profile-detail">
            <span class="detail-icon">📧</span>
            <span class="detail-text selectable">${userData.profileInfo.email}</span>
          </div>
        ` : ''}
        
        ${userData.profileInfo.weibo ? `
          <div class="profile-detail">
            <span class="detail-icon">📱</span>
            <span class="detail-text selectable">${userData.profileInfo.weibo}</span>
          </div>
        ` : ''}
        
        <!-- 用户帖子容器 -->
        <div class="user-posts-container">
          <div class="posts-load-section">
            <button class="load-posts-button" data-uid="${uid}" data-username="${userData.name}">
              <span class="load-posts-text">加载最近帖子</span>
              <span class="load-posts-hint">查看最近一周动态</span>
            </button>
          </div>
        </div>
        
      ${userData.backgroundImage ? `
          </div>
        </div>
        <div class="preview-actions" style="display: flex; gap: 8px; align-items: center;">
          <button class="follow-button ${isFollowing ? 'unfollow' : 'follow'}" data-uid="${uid}" data-following="${isFollowing}" style="flex: 1;">
            <span class="follow-button-icon">
              ${isFollowing ? 
                `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M12 4.5L6.5 10L4 7.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>` :
                `<svg width="17" height="16" viewBox="0 0 17 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M3.41675 8H14.0834" stroke="currentColor" stroke-width="1.66667" stroke-linecap="round"></path>
                  <path d="M8.75 2.6665L8.75 13.3332" stroke="currentColor" stroke-width="1.66667" stroke-linecap="round"></path>
                </svg>`
              }
            </span>
            <span class="follow-button-text">${isFollowing ? '已关注' : '关注'}</span>
          </button>
          <button class="jike-plus-card-remark-btn" type="button" data-uid="${uid}" title="添加或编辑即友备注" style="height: 36px; padding: 0 12px; border-radius: 18px; border: 1px solid rgba(212,168,0,0.45); background: rgba(255,228,17,0.16); color: #7a5900; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap;">备注</button>
        </div>
      ` : `
        </div>
        <div class="preview-actions" style="display: flex; gap: 8px; align-items: center;">
          <button class="follow-button ${isFollowing ? 'unfollow' : 'follow'}" data-uid="${uid}" data-following="${isFollowing}" style="flex: 1;">
            <span class="follow-button-icon">
              ${isFollowing ? 
                `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M12 4.5L6.5 10L4 7.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>` :
                `<svg width="17" height="16" viewBox="0 0 17 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M3.41675 8H14.0834" stroke="currentColor" stroke-width="1.66667" stroke-linecap="round"></path>
                  <path d="M8.75 2.6665L8.75 13.3332" stroke="currentColor" stroke-width="1.66667" stroke-linecap="round"></path>
                </svg>`
              }
            </span>
            <span class="follow-button-text">${isFollowing ? '已关注' : '关注'}</span>
          </button>
          <button class="jike-plus-card-remark-btn" type="button" data-uid="${uid}" title="添加或编辑即友备注" style="height: 36px; padding: 0 12px; border-radius: 18px; border: 1px solid rgba(212,168,0,0.45); background: rgba(255,228,17,0.16); color: #7a5900; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap;">备注</button>
        </div>
      `}
    `;
  }

  // 截断文本内容
  truncateText(text, maxLength = 300) {
    if (!text || text.length <= maxLength) {
      return text;
    }
    
    // 截断文本并添加省略号
    const truncated = text.substring(0, maxLength);
    
    // 尝试在最后一个完整的句子或词汇处截断
    const lastPunctuation = Math.max(
      truncated.lastIndexOf('。'),
      truncated.lastIndexOf('！'),
      truncated.lastIndexOf('？'),
      truncated.lastIndexOf('，'),
      truncated.lastIndexOf('；'),
      truncated.lastIndexOf('：')
    );
    
    if (lastPunctuation > maxLength * 0.8) {
      // 如果标点符号位置合理，在标点符号处截断
      return truncated.substring(0, lastPunctuation + 1) + '...';
    } else {
      // 否则直接截断并添加省略号
      return truncated + '...';
    }
  }

  // 生成用户帖子HTML
  generatePostsHTML(posts) {
    return `
      <div class="posts-header">
        <span class="posts-title">最近动态</span>
        <span class="posts-week-tip">最近一周</span>
        <span class="posts-count">${posts.length}条</span>
      </div>
      <div class="posts-list">
        ${posts.map(post => `
          <div class="post-item" data-post-id="${post.id}">
            ${post.topic ? `
              <div class="post-topic">
                <span class="topic-icon">${this.getTopicIcon(post.topic.likeIcon)}</span>
                <span class="topic-name">${post.topic.content}</span>
              </div>
            ` : ''}
            
            ${post.content ? `
              <div class="post-content">${this.truncateText(post.content)}</div>
            ` : ''}
            
            ${post.pictures && post.pictures.length > 0 ? `
              <div class="post-images">
                ${post.pictures.slice(0, 3).map(pic => `
                  <img src="${pic.thumbnailUrl}" class="post-image" alt="图片" loading="lazy">
                `).join('')}
                ${post.pictures.length > 3 ? `<span class="more-images">+${post.pictures.length - 3}</span>` : ''}
              </div>
            ` : ''}
            
            <div class="post-meta">
              <span class="post-time">${post.timeAgo}</span>
              <div class="post-stats">
                ${post.likeCount > 0 ? `<span class="stat-item">❤️ ${post.likeCount}</span>` : ''}
                ${post.commentCount > 0 ? `<span class="stat-item">💬 ${post.commentCount}</span>` : ''}
                ${post.repostCount > 0 ? `<span class="stat-item">🔄 ${post.repostCount}</span>` : ''}
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  // 获取圈子图标
  getTopicIcon(likeIcon) {
    const iconMap = {
      'showerThought': '🚿',
      'book': '📚',
      'music': '🎵',
      'movie': '🎬',
      'food': '🍕',
      'travel': '✈️',
      'game': '🎮',
      'fitness': '💪',
      'photography': '📷',
      'tech': '💻'
    };
    return iconMap[likeIcon] || '💭';
  }

  // 绑定帖子事件
  bindPostEvents(postsContainer) {
    // 点击帖子跳转到详情
    const postItems = postsContainer.querySelectorAll('.post-item');
    postItems.forEach(item => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        const postId = item.dataset.postId;
        if (postId) {
          // 打开帖子详情页
          window.open(`https://web.okjike.com/originalPost/${postId}`, '_blank');
        }
      });
    });

    // 图片点击事件
    const postImages = postsContainer.querySelectorAll('.post-image');
    postImages.forEach(img => {
      img.addEventListener('click', (e) => {
        e.stopPropagation();
        // 可以添加图片预览功能
        console.log('点击图片:', img.src);
      });
    });
  }

  // 绑定卡片事件
  bindCardEvents(contentDiv, uid, screenName = '') {
    // 备注按钮事件
    const remarkBtn = contentDiv.querySelector('.jike-plus-card-remark-btn');
    if (remarkBtn) {
      remarkBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.hidePreview();
        if (window.UserRemarks) {
          UserRemarks.openEditor(uid, screenName);
        }
      });
    }
    // 添加头像点击事件监听（包括占位符）
    const clickableAvatar = contentDiv.querySelector('.clickable-avatar');
    if (clickableAvatar) {
      clickableAvatar.addEventListener('click', (e) => {
        e.stopPropagation();
        const uid = clickableAvatar.dataset.uid;
        if (uid) {
          // 跳转到用户主页
          window.location.href = `https://web.okjike.com/u/${uid}`;
          this.hidePreview();
        }
      });
    }
    
    // 添加关注按钮事件监听
    const followButton = contentDiv.querySelector('.follow-button');
    if (followButton) {
      followButton.addEventListener('click', async (e) => {
        e.stopPropagation();
        await this.handleFollowAction(followButton);
      });
    }
    
    // 添加加载帖子按钮事件监听
    const loadPostsButton = contentDiv.querySelector('.load-posts-button');
    if (loadPostsButton) {
      loadPostsButton.addEventListener('click', async (e) => {
        e.stopPropagation();
        const uid = loadPostsButton.dataset.uid;
        const username = loadPostsButton.dataset.username;
        await this.handleLoadPosts(loadPostsButton, uid, username);
      });
    }
  }

  // 处理关注/取消关注操作
  async handleFollowAction(button) {
    const uid = button.dataset.uid;
    const isCurrentlyFollowing = button.dataset.following === 'true';
    
    // 设置加载状态
    button.disabled = true;
    const iconElement = button.querySelector('.follow-button-icon');
    const textElement = button.querySelector('.follow-button-text');
    
    // 显示加载动画
    iconElement.innerHTML = '<div class="follow-button-loading"></div>';
    textElement.textContent = isCurrentlyFollowing ? '取消中...' : '关注中...';
    
    try {
      const result = await this.apiService.followUser(uid, isCurrentlyFollowing);
      console.log(`${isCurrentlyFollowing ? '取消关注' : '关注'}成功:`, result);
      
      // 更新按钮状态
      const newFollowingState = !isCurrentlyFollowing;
      button.dataset.following = newFollowingState.toString();
      button.className = `follow-button ${newFollowingState ? 'unfollow' : 'follow'}`;
      
      // 更新图标和文本
      iconElement.innerHTML = newFollowingState ? 
        `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 4.5L6.5 10L4 7.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>` :
        `<svg width="17" height="16" viewBox="0 0 17 16" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M3.41675 8H14.0834" stroke="currentColor" stroke-width="1.66667" stroke-linecap="round"></path>
          <path d="M8.75 2.6665L8.75 13.3332" stroke="currentColor" stroke-width="1.66667" stroke-linecap="round"></path>
        </svg>`;
      
      textElement.textContent = newFollowingState ? '已关注' : '关注';
      
      // 更新缓存中的用户数据
      if (this.apiService.cache.has(uid)) {
        const cachedUserData = this.apiService.cache.get(uid);
        cachedUserData.isFollowing = newFollowingState;
        this.apiService.cache.set(uid, cachedUserData);
        console.log('已更新缓存中的关注状态:', { uid, newFollowingState });
      }
      
      // 显示成功提示
      this.showToast(newFollowingState ? '关注成功' : '取消关注成功');
      
    } catch (error) {
      console.error(`${isCurrentlyFollowing ? '取消关注' : '关注'}请求失败:`, error);
      this.showToast(`${isCurrentlyFollowing ? '取消关注' : '关注'}失败，请重试`);
      
      // 恢复原始状态
      iconElement.innerHTML = isCurrentlyFollowing ? 
        `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 4.5L6.5 10L4 7.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>` :
        `<svg width="17" height="16" viewBox="0 0 17 16" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M3.41675 8H14.0834" stroke="currentColor" stroke-width="1.66667" stroke-linecap="round"></path>
          <path d="M8.75 2.6665L8.75 13.3332" stroke="currentColor" stroke-width="1.66667" stroke-linecap="round"></path>
        </svg>`;
      
      textElement.textContent = isCurrentlyFollowing ? '已关注' : '关注';
    } finally {
      button.disabled = false;
    }
  }

  // 显示错误
  showError(message) {
    this.previewCard.querySelector('.preview-loading').style.display = 'none';
    
    const errorDiv = document.createElement('div');
    errorDiv.className = 'preview-error';
    errorDiv.textContent = message;
    
    this.previewCard.appendChild(errorDiv);
  }

  // 显示提示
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

  // 隐藏预览卡片
  hidePreview() {
    this.previewCard.classList.remove('show');
    this.previewCard.dataset.currentUid = '';
    
    // 清理内容
    setTimeout(() => {
      const content = this.previewCard.querySelector('.preview-content');
      if (content) {
        content.remove();
      }
    }, 300);
  }

  // 处理加载帖子操作
  async handleLoadPosts(button, uid, username) {
    try {
      // 设置加载状态
      button.disabled = true;
      const textElement = button.querySelector('.load-posts-text');
      const hintElement = button.querySelector('.load-posts-hint');
      
      // 添加加载动画类
      button.classList.add('loading');
      
      // 显示加载动画 - 在文本前添加加载器
      textElement.innerHTML = '<div class="posts-loading-spinner" style="display:inline-block;margin-right:6px;"></div>加载中...';
      hintElement.textContent = '正在获取最近动态';
      
      // 获取设置中的帖子数量
      const settings = await new Promise((resolve) => {
        chrome.storage.sync.get({
          postCount: 10
        }, resolve);
      });
      
      console.log('使用设置中的帖子数量:', settings.postCount);
      
      // 获取用户帖子
      const posts = await this.apiService.fetchUserPosts(uid, settings.postCount);
      
      // 获取帖子容器
      const postsContainer = this.previewCard.querySelector('.user-posts-container');
      if (!postsContainer) return;
      
      if (posts && posts.length > 0) {
        // 添加成功动画
        button.classList.remove('loading');
        button.classList.add('load-posts-success');
        
        // 短暂显示成功状态
        textElement.innerHTML = '加载完成';
        hintElement.textContent = `找到 ${posts.length} 条动态`;
        
        // 显示帖子列表并添加动画
        postsContainer.innerHTML = this.generatePostsHTML(posts);
        postsContainer.classList.add('posts-container-loaded');
        this.bindPostEvents(postsContainer);
        
        // 显示成功提示
        this.showToast(`已加载 ${posts.length} 条最近动态`);
        
      } else {
        // 显示空状态
        button.classList.remove('loading');
        textElement.textContent = '暂无动态';
        hintElement.textContent = '最近一周无新内容';
        
        setTimeout(() => {
          postsContainer.innerHTML = `
            <div class="posts-header">
              <span class="posts-title">最近动态</span>
              <span class="posts-week-tip">最近一周</span>
            </div>
            <div class="posts-empty">
              <span class="empty-text">最近一周暂无动态</span>
            </div>
          `;
          postsContainer.classList.add('posts-container-loaded');
        }, 300);
      }
      
    } catch (error) {
      console.error('加载用户帖子失败:', error);
      
      // 移除加载状态
      button.classList.remove('loading');
      
      // 显示错误状态
      const postsContainer = this.previewCard.querySelector('.user-posts-container');
      if (postsContainer) {
        // 添加错误动画
        button.style.animation = 'shake 0.5s ease-in-out';
        
        postsContainer.innerHTML = `
          <div class="posts-header">
            <span class="posts-title">最近动态</span>
            <span class="posts-week-tip">最近一周</span>
          </div>
          <div class="posts-error">
            <span class="error-text">加载失败，点击重试</span>
            <button class="retry-load-posts" data-uid="${uid}" data-username="${username}">重试</button>
          </div>
        `;
        
        // 绑定重试按钮事件
        const retryButton = postsContainer.querySelector('.retry-load-posts');
        if (retryButton) {
          retryButton.addEventListener('click', async (e) => {
            e.stopPropagation();
            // 重置按钮状态
            button.classList.remove('load-posts-success');
            button.style.animation = '';
            const textElement = button.querySelector('.load-posts-text');
            const hintElement = button.querySelector('.load-posts-hint');
            textElement.textContent = '加载最近帖子';
            hintElement.textContent = '查看最近一周动态';
            button.disabled = false;
            
            // 重新加载
            await this.handleLoadPosts(button, uid, username);
          });
        }
        
        // 清除动画
        setTimeout(() => {
          button.style.animation = '';
        }, 500);
      }
      
      this.showToast('加载帖子失败，请重试');
    }
  }
}

// 导出模块
window.UIRenderer = UIRenderer; 