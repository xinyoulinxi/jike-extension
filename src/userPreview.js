/**
 * 用户预览卡片功能
 * 在鼠标悬停头像时显示用户信息预览
 */

class UserPreviewCard {
  constructor() {
    this.previewCard = null;
    this.currentRequest = null;
    this.cache = new Map(); // 缓存用户数据
    this.hoverTimeout = null;
    this.hideTimeout = null;
    
    this.init();
  }

  init() {
    this.createPreviewCard();
    this.bindEvents();
    console.log('用户预览卡片功能已初始化');
  }

  // 创建预览卡片元素
  createPreviewCard() {
    this.previewCard = document.createElement('div');
    this.previewCard.className = 'user-preview-card';
    this.previewCard.innerHTML = `
      <div class="preview-loading">
        <div class="loading-spinner"></div>
        <span>加载中...</span>
      </div>
    `;
    
    // 添加样式
    this.addStyles();
    
    // 添加到页面
    document.body.appendChild(this.previewCard);
  }

  // 添加样式
  addStyles() {
    const style = document.createElement('style');
    style.textContent = `
      .user-preview-card {
        position: fixed;
        z-index: 10000;
        background: white;
        border-radius: 12px;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.12);
        border: 1px solid #e1e8ed;
        padding: 16px;
        width: 280px;
        opacity: 0;
        visibility: hidden;
        transition: all 0.2s ease;
        pointer-events: none;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }

      .user-preview-card.show {
        opacity: 1;
        visibility: visible;
      }

      .preview-loading {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        color: #666;
      }

      .loading-spinner {
        width: 16px;
        height: 16px;
        border: 2px solid #e1e8ed;
        border-top: 2px solid #1da1f2;
        border-radius: 50%;
        animation: spin 1s linear infinite;
        margin-right: 8px;
      }

      @keyframes spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }

      .preview-content {
        display: none;
      }

      .preview-content.loaded {
        display: block;
      }

      .preview-header {
        display: flex;
        align-items: center;
        margin-bottom: 12px;
      }

      .preview-avatar {
        width: 48px;
        height: 48px;
        border-radius: 50%;
        margin-right: 12px;
        object-fit: cover;
      }

      .preview-name {
        font-size: 16px;
        font-weight: 600;
        color: #14171a;
        margin-bottom: 4px;
      }

      .preview-stats {
        display: flex;
        gap: 16px;
        margin-bottom: 12px;
      }

      .stat-item {
        display: flex;
        flex-direction: column;
        align-items: center;
      }

      .stat-count {
        font-size: 14px;
        font-weight: 600;
        color: #14171a;
      }

      .stat-label {
        font-size: 12px;
        color: #657786;
        margin-top: 2px;
      }

      .preview-bio {
        font-size: 14px;
        color: #14171a;
        line-height: 1.4;
        margin-bottom: 12px;
      }

      .preview-location {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 12px;
        color: #657786;
      }

      .location-item {
        display: flex;
        align-items: center;
        gap: 4px;
      }

      .preview-error {
        padding: 20px;
        text-align: center;
        color: #e0245e;
        font-size: 14px;
      }
    `;
    document.head.appendChild(style);
  }

  // 绑定事件
  bindEvents() {
    // 使用事件委托监听所有头像链接
    document.addEventListener('mouseover', (e) => {
      const avatarLink = e.target.closest('a[href*="/u/"]');
      if (avatarLink && this.isAvatarLink(avatarLink)) {
        this.handleMouseEnter(e, avatarLink);
      }
    });

    document.addEventListener('mouseout', (e) => {
      const avatarLink = e.target.closest('a[href*="/u/"]');
      if (avatarLink && this.isAvatarLink(avatarLink)) {
        this.handleMouseLeave(e);
      }
    });

    // 预览卡片的鼠标事件
    this.previewCard.addEventListener('mouseenter', () => {
      this.clearHideTimeout();
    });

    this.previewCard.addEventListener('mouseleave', () => {
      this.hidePreview();
    });
  }

  // 判断是否是头像链接
  isAvatarLink(link) {
    const img = link.querySelector('img');
    const href = link.href || '';
    
    // 检查链接是否指向用户页面
    const isUserLink = href.includes('/u/');
    
    // 检查是否包含头像图片
    const hasAvatar = img && (
      img.classList.contains('jk-avatar') || 
      img.alt === 'avatar' ||
      img.src.includes('avatar') ||
      img.src.includes('ruguoapp.com') ||
      link.classList.contains('jk-169spd9') ||
      // 添加更多可能的头像类名
      img.className.includes('avatar') ||
      img.className.includes('profile')
    );
    
    const result = isUserLink && hasAvatar;
    
    if (isUserLink) {
      console.log('检测到用户链接:', {
        href,
        hasAvatar,
        imgSrc: img?.src,
        imgClass: img?.className,
        imgAlt: img?.alt,
        linkClass: link.className,
        result
      });
    }
    
    return result;
  }

  // 鼠标进入事件
  handleMouseEnter(event, avatarLink) {
    this.clearHideTimeout();
    
    // 延迟显示预览卡片
    this.hoverTimeout = setTimeout(() => {
      const uid = this.extractUID(avatarLink.href);
      if (uid) {
        this.showPreview(event, uid);
      }
    }, 500); // 500ms 延迟
  }

  // 鼠标离开事件
  handleMouseLeave(event) {
    clearTimeout(this.hoverTimeout);
    
    // 延迟隐藏预览卡片
    this.hideTimeout = setTimeout(() => {
      this.hidePreview();
    }, 300);
  }

  // 清除隐藏定时器
  clearHideTimeout() {
    if (this.hideTimeout) {
      clearTimeout(this.hideTimeout);
      this.hideTimeout = null;
    }
  }

  // 提取用户 UID
  extractUID(href) {
    const match = href.match(/\/u\/([a-f0-9-]+)/);
    return match ? match[1] : null;
  }

  // 显示预览卡片
  async showPreview(event, uid) {
    // 取消之前的请求
    if (this.currentRequest) {
      this.currentRequest.abort();
    }

    // 定位预览卡片
    this.positionCard(event);
    
    // 显示加载状态
    this.showLoading();
    
    try {
      // 获取用户数据
      const userData = await this.fetchUserData(uid);
      
      // 显示用户数据
      this.showUserData(userData);
    } catch (error) {
      console.error('获取用户数据失败:', error);
      this.showError('加载用户信息失败');
    }
  }

  // 定位预览卡片
  positionCard(event) {
    const rect = event.target.getBoundingClientRect();
    const cardWidth = 280;
    const cardHeight = 200; // 估算高度
    
    let left = rect.right + 10;
    let top = rect.top;
    
    // 防止超出右边界
    if (left + cardWidth > window.innerWidth) {
      left = rect.left - cardWidth - 10;
    }
    
    // 防止超出下边界
    if (top + cardHeight > window.innerHeight) {
      top = window.innerHeight - cardHeight - 10;
    }
    
    // 防止超出上边界
    if (top < 10) {
      top = 10;
    }
    
    this.previewCard.style.left = `${left}px`;
    this.previewCard.style.top = `${top}px`;
  }

  // 显示加载状态
  showLoading() {
    this.previewCard.querySelector('.preview-loading').style.display = 'flex';
    this.previewCard.querySelector('.preview-content')?.remove();
    this.previewCard.classList.add('show');
  }

  // 获取用户数据
  async fetchUserData(uid) {
    // 检查缓存
    if (this.cache.has(uid)) {
      console.log('从缓存获取用户数据:', uid);
      return this.cache.get(uid);
    }

    // 创建 AbortController
    const controller = new AbortController();
    this.currentRequest = controller;

    try {
      console.log(`开始获取用户数据，UID: ${uid}`);
      
      // 尝试多个API URL
      const apiUrls = [
        `https://api.ruguoapp.com/1.0/users/${uid}/profile`,
        `https://api.ruguoapp.com/1.0/users/profile?username=${uid}`,
        `https://api.ruguoapp.com/1.0/users/profile/${uid}`
      ];
      
      for (const apiUrl of apiUrls) {
        try {
          console.log(`尝试API URL: ${apiUrl}`);
          
          const response = await fetch(apiUrl, {
            signal: controller.signal,
            method: 'GET',
            headers: {
              'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
              'Accept': 'application/json, text/plain, */*',
              'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
              'Origin': 'https://web.okjike.com',
              'Referer': 'https://web.okjike.com/',
              'Sec-Fetch-Dest': 'empty',
              'Sec-Fetch-Mode': 'cors',
              'Sec-Fetch-Site': 'cross-site'
            }
          });

          console.log(`API响应状态: ${response.status} ${response.statusText}`);
          console.log('响应头:', Object.fromEntries(response.headers.entries()));

          if (response.ok) {
            const data = await response.json();
            console.log('API返回数据:', data);
            
            const userData = this.parseApiUserData(data);
            
            // 缓存数据（5分钟过期）
            this.cache.set(uid, userData);
            setTimeout(() => this.cache.delete(uid), 5 * 60 * 1000);
            
            return userData;
          } else {
            const errorText = await response.text();
            console.log(`API错误响应: ${errorText}`);
          }
        } catch (apiError) {
          console.log(`API URL ${apiUrl} 失败:`, apiError.message);
          continue;
        }
      }
      
      throw new Error('所有API URL都失败了');
      
    } catch (error) {
      console.error('API请求失败，尝试备用方案:', error);
      
      // 如果API失败，回退到HTML解析方案
      try {
        console.log('尝试HTML解析方案...');
        const response = await fetch(`https://web.okjike.com/u/${uid}`, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
          }
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const html = await response.text();
        console.log('HTML长度:', html.length);
        console.log('HTML前500字符:', html.substring(0, 500));
        
        const userData = this.parseUserData(html);
        
        // 缓存数据（5分钟过期）
        this.cache.set(uid, userData);
        setTimeout(() => this.cache.delete(uid), 5 * 60 * 1000);
        
        return userData;
      } catch (htmlError) {
        console.error('HTML解析也失败:', htmlError);
        
        // 返回基本的用户数据而不是抛出错误
        const basicUserData = {
          name: `用户 ${uid.substring(0, 8)}...`,
          stats: {},
          bio: '无法获取用户信息',
          location: [],
          avatar: ''
        };
        
        console.log('返回基本用户数据:', basicUserData);
        return basicUserData;
      }
    } finally {
      this.currentRequest = null;
    }
  }

  // 解析API返回的用户数据
  parseApiUserData(data) {
    console.log('开始解析API用户数据...');
    
    if (!data || !data.user) {
      throw new Error('API返回数据格式错误');
    }
    
    const user = data.user;
    
    // 提取用户名
    const name = user.screenName || user.username || '未知用户';
    console.log('用户名:', name);
    
    // 提取统计数据
    const stats = {};
    if (user.statsCount) {
      if (user.statsCount.followingCount !== undefined) {
        stats['关注'] = user.statsCount.followingCount.toString();
      }
      if (user.statsCount.followedCount !== undefined) {
        stats['被关注'] = user.statsCount.followedCount.toString();
      }
      if (user.statsCount.respectedCount !== undefined) {
        stats['夸夸'] = user.statsCount.respectedCount.toString();
      }
      if (user.statsCount.liked !== undefined) {
        stats['获赞'] = user.statsCount.liked.toString();
      }
    }
    console.log('统计数据:', stats);
    
    // 提取简介
    const bio = user.bio || user.briefIntro || '';
    console.log('简介:', bio);
    
    // 提取位置信息
    const location = [];
    if (user.profileTags) {
      for (const tag of user.profileTags) {
        if (tag.type === 'NORMAL' && tag.text) {
          // 检查是否看起来像位置信息
          if (tag.text.includes('市') || tag.text.includes('省') || tag.text.includes('区') || 
              tag.text.includes('国') || tag.text.includes('州') || tag.text.length < 20) {
            location.push(tag.text);
          }
        }
      }
    }
    console.log('位置信息:', location);
    
    // 提取头像
    let avatar = '';
    if (user.avatarImage && user.avatarImage.smallPicUrl) {
      avatar = user.avatarImage.smallPicUrl;
    } else if (user.avatarImage && user.avatarImage.thumbnailUrl) {
      avatar = user.avatarImage.thumbnailUrl;
    } else if (user.avatarImage && user.avatarImage.picUrl) {
      avatar = user.avatarImage.picUrl;
    } else if (user.profileImageUrl) {
      avatar = user.profileImageUrl;
    }
    console.log('头像:', avatar);
    
    const result = {
      name,
      stats,
      bio,
      location,
      avatar
    };
    
    console.log('API解析结果:', result);
    return result;
  }

  // 解析用户数据
  parseUserData(html) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    
    console.log('开始解析用户数据...');
    
    // 多重策略提取用户名
    let name = '未知用户';
    const nameSelectors = [
      'h1', 'h2', 'h3',
      '[class*="name"]', '[class*="title"]', '[class*="user"]',
      '.jk-bjn8wh', '.username', '.user-name', '.profile-name',
      'meta[property="og:title"]'
    ];
    
    for (const selector of nameSelectors) {
      try {
        if (selector.startsWith('meta')) {
          const meta = doc.querySelector(selector);
          if (meta && meta.content) {
            name = meta.content.trim();
            console.log(`通过 ${selector} 找到用户名:`, name);
            break;
          }
        } else {
          const element = doc.querySelector(selector);
          if (element && element.textContent.trim()) {
            const text = element.textContent.trim();
            // 过滤掉明显不是用户名的内容
            if (text.length > 0 && text.length < 50 && !text.includes('即刻') && !text.includes('登录')) {
              name = text;
              console.log(`通过 ${selector} 找到用户名:`, name);
              break;
            }
          }
        }
      } catch (e) {
        continue;
      }
    }

    // 多重策略提取统计数据
    const stats = {};
    const statSelectors = [
      '[class*="stat"]', '[class*="count"]', '[class*="number"]',
      '.jk-stat', '.stat-item', '.profile-stat'
    ];
    
    // 查找包含数字的元素
    const allElements = doc.querySelectorAll('*');
    const numberPattern = /^\d+(\.\d+)?[kKwW万千百十]?$/;
    const statKeywords = ['关注', '被关注', '粉丝', '动态', '夸夸', '获赞', '点赞'];
    
    for (const element of allElements) {
      const text = element.textContent?.trim();
      if (text && numberPattern.test(text)) {
        // 查找相邻的标签元素
        const parent = element.parentElement;
        const siblings = parent ? Array.from(parent.children) : [];
        
        for (const sibling of siblings) {
          const siblingText = sibling.textContent?.trim();
          if (siblingText && statKeywords.some(keyword => siblingText.includes(keyword))) {
            stats[siblingText] = text;
            console.log(`找到统计数据: ${siblingText} = ${text}`);
            break;
          }
        }
        
        // 也检查父元素的文本
        if (parent) {
          const parentText = parent.textContent?.trim();
          if (parentText) {
            for (const keyword of statKeywords) {
              if (parentText.includes(keyword) && parentText.includes(text)) {
                stats[keyword] = text;
                console.log(`找到统计数据: ${keyword} = ${text}`);
                break;
              }
            }
          }
        }
      }
    }

    // 多重策略提取简介
    let bio = '';
    const bioSelectors = [
      '[class*="bio"]', '[class*="desc"]', '[class*="intro"]', '[class*="about"]',
      '.jk-1vbzczh', '.profile-bio', '.user-bio', '.description',
      'meta[name="description"]', 'meta[property="og:description"]'
    ];
    
    for (const selector of bioSelectors) {
      try {
        if (selector.startsWith('meta')) {
          const meta = doc.querySelector(selector);
          if (meta && meta.content && meta.content.trim().length > 10) {
            bio = meta.content.trim();
            console.log(`通过 ${selector} 找到简介:`, bio.substring(0, 50) + '...');
            break;
          }
        } else {
          const element = doc.querySelector(selector);
          if (element && element.textContent.trim().length > 5) {
            const text = element.textContent.trim();
            // 过滤掉明显不是简介的内容
            if (!text.includes('登录') && !text.includes('注册') && text.length < 200) {
              bio = text;
              console.log(`通过 ${selector} 找到简介:`, bio.substring(0, 50) + '...');
              break;
            }
          }
        }
      } catch (e) {
        continue;
      }
    }

    // 多重策略提取位置信息
    const locationInfo = [];
    const locationSelectors = [
      '[class*="location"]', '[class*="place"]', '[class*="address"]',
      '.jk-uwfy6e', '.jk-1sn5fts', '.location', '.place'
    ];
    
    for (const selector of locationSelectors) {
      try {
        const elements = doc.querySelectorAll(selector);
        for (const element of elements) {
          const text = element.textContent?.trim();
          if (text && text.length > 0 && text.length < 50) {
            // 检查是否看起来像位置信息
            if (text.includes('市') || text.includes('省') || text.includes('区') || 
                text.includes('国') || text.includes('州') || text.length < 20) {
              locationInfo.push(text);
              console.log(`找到位置信息:`, text);
            }
          }
        }
      } catch (e) {
        continue;
      }
    }

    // 多重策略提取头像
    let avatar = '';
    const avatarSelectors = [
      'img[alt*="avatar"]', 'img[alt*="头像"]', 'img[class*="avatar"]',
      'img[class*="profile"]', 'img[src*="avatar"]', 'img[src*="profile"]',
      '.jk-avatar img', '.avatar img', '.profile-avatar img'
    ];
    
    for (const selector of avatarSelectors) {
      try {
        const img = doc.querySelector(selector);
        if (img && img.src && img.src.startsWith('http')) {
          avatar = img.src;
          console.log(`通过 ${selector} 找到头像:`, avatar);
          break;
        }
      } catch (e) {
        continue;
      }
    }

    const result = {
      name,
      stats,
      bio,
      location: [...new Set(locationInfo)], // 去重
      avatar
    };
    
    console.log('解析结果:', result);
    
    // 检查是否找到了足够的信息
    const hasValidInfo = name !== '未知用户' || 
                        Object.keys(stats).length > 0 || 
                        bio.length > 0 || 
                        locationInfo.length > 0 || 
                        avatar.length > 0;
    
    if (!hasValidInfo) {
      console.log('未找到足够的用户信息，返回基本数据');
      // 尝试从页面标题获取用户名
      const title = doc.querySelector('title');
      if (title && title.textContent) {
        const titleText = title.textContent.trim();
        if (titleText && !titleText.includes('即刻') && titleText.length < 50) {
          result.name = titleText.split('-')[0].trim() || titleText.split('|')[0].trim() || titleText;
        }
      }
    }
    
    return result;
  }

  // 显示用户数据
  showUserData(userData) {
    // 隐藏加载状态
    this.previewCard.querySelector('.preview-loading').style.display = 'none';
    
    // 创建内容元素
    const contentDiv = document.createElement('div');
    contentDiv.className = 'preview-content loaded';
    
    contentDiv.innerHTML = `
      <div class="preview-header">
        ${userData.avatar ? `<img src="${userData.avatar}" alt="avatar" class="preview-avatar">` : ''}
        <div>
          <div class="preview-name">${userData.name}</div>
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
      </div>
      
      ${userData.bio ? `<div class="preview-bio">${userData.bio}</div>` : ''}
      
      ${userData.location.length > 0 ? `
        <div class="preview-location">
          ${userData.location.map(loc => `
            <span class="location-item">${loc}</span>
          `).join('')}
        </div>
      ` : ''}
    `;
    
    this.previewCard.appendChild(contentDiv);
  }

  // 显示错误
  showError(message) {
    this.previewCard.querySelector('.preview-loading').style.display = 'none';
    
    const errorDiv = document.createElement('div');
    errorDiv.className = 'preview-error';
    errorDiv.textContent = message;
    
    this.previewCard.appendChild(errorDiv);
  }

  // 隐藏预览卡片
  hidePreview() {
    this.previewCard.classList.remove('show');
    
    // 清理内容
    setTimeout(() => {
      const content = this.previewCard.querySelector('.preview-content');
      const error = this.previewCard.querySelector('.preview-error');
      if (content) content.remove();
      if (error) error.remove();
    }, 200);
  }
}

// 导出类
window.UserPreviewCard = UserPreviewCard; 