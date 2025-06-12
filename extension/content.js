// 即刻用户预览 Chrome 插件
// 基于桌面端的用户预览功能

// 全局标记，避免重复初始化
let userPreviewInitialized = false;
let userPreviewInstance = null;

// 直接定义用户预览功能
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

// 创建用户预览卡片功能
function createUserPreviewCard() {
  console.log('正在创建用户预览卡片功能...');
  
  // 创建预览卡片元素
  let previewCard = document.querySelector('.user-preview-card');
  if (previewCard) {
    previewCard.remove();
  }
  
  previewCard = document.createElement('div');
  previewCard.className = 'user-preview-card';
  previewCard.innerHTML = `
    <div class="preview-loading">
      <div class="loading-spinner"></div>
      <span>加载中...</span>
    </div>
  `;
  
  // 添加到页面
  document.body.appendChild(previewCard);
  
  // 缓存和状态
  const cache = new Map();
  let currentRequest = null;
  let hoverTimeout = null;
  let hideTimeout = null;
  
  // 绑定事件
  document.addEventListener('mouseover', (e) => {
    const avatarLink = e.target.closest('a[href*="/u/"]');
    if (avatarLink && isAvatarLink(avatarLink)) {
      handleMouseEnter(e, avatarLink);
    }
  });

  document.addEventListener('mouseout', (e) => {
    const avatarLink = e.target.closest('a[href*="/u/"]');
    if (avatarLink && isAvatarLink(avatarLink)) {
      handleMouseLeave(e);
    }
  });

  // 添加点击事件监听器，阻止原始头像链接的默认跳转
  document.addEventListener('click', (e) => {
    const avatarLink = e.target.closest('a[href*="/u/"]');
    if (avatarLink && isAvatarLink(avatarLink)) {
      // 立即清除悬停定时器，防止点击后还触发预览
      clearTimeout(hoverTimeout);
      hoverTimeout = null;
      
      // 如果预览卡片正在显示，阻止默认跳转并手动跳转
      if (previewCard.classList.contains('show')) {
        e.preventDefault();
        e.stopPropagation();
        
        // 获取UID并跳转
        const uid = extractUID(avatarLink.href);
        if (uid) {
          hidePreview();
          window.location.href = `https://web.okjike.com/u/${uid}`;
        }
      } else {
        // 如果预览没有显示，允许正常跳转，但确保不会触发预览
        hidePreview();
      }
    }
  });

  // 全局鼠标移动事件，用于精确控制预览卡片的显示
  document.addEventListener('mousemove', (e) => {
    if (!previewCard.classList.contains('show')) {
      return;
    }
    
    // 检查鼠标是否在预览卡片上
    const cardRect = previewCard.getBoundingClientRect();
    const isOverCard = e.clientX >= cardRect.left && 
                      e.clientX <= cardRect.right && 
                      e.clientY >= cardRect.top && 
                      e.clientY <= cardRect.bottom;
    
    // 检查鼠标是否在头像链接上
    const avatarLink = e.target.closest('a[href*="/u/"]');
    const isOverAvatar = avatarLink && isAvatarLink(avatarLink);
    
    if (isOverCard || isOverAvatar) {
      // 鼠标在卡片上或头像上，清除隐藏定时器
      clearHideTimeout();
    } else {
      // 鼠标不在卡片或头像上，开始隐藏倒计时
      if (!hideTimeout) {
        hideTimeout = setTimeout(() => {
          hidePreview();
        }, 300);
      }
    }
  });

  previewCard.addEventListener('mouseenter', () => {
    clearHideTimeout();
  });

  previewCard.addEventListener('mouseleave', () => {
    // 不立即隐藏，让mousemove事件处理
    if (!hideTimeout) {
      hideTimeout = setTimeout(() => {
        hidePreview();
      }, 100);
    }
  });
  
  // 监听URL变化，在路由变化时隐藏预览
  let lastUrl = window.location.href;
  const urlObserver = new MutationObserver(() => {
    if (window.location.href !== lastUrl) {
      lastUrl = window.location.href;
      hidePreview();
      clearTimeout(hoverTimeout);
      hoverTimeout = null;
    }
  });
  
  urlObserver.observe(document, {
    subtree: true,
    childList: true
  });
  
  // 判断是否在个人页面
  function isOnUserProfilePage() {
    const currentUrl = window.location.href;
    const pathname = window.location.pathname;
    
    // 检查URL是否匹配个人页面模式
    const isUserPage = pathname.match(/^\/u\/[^\/]+\/?$/) || 
                      currentUrl.includes('/u/') && !pathname.includes('/post/') && !pathname.includes('/topic/');
    
    console.log('页面检测:', {
      currentUrl,
      pathname,
      isUserPage
    });
    
    return isUserPage;
  }
  
  // 检查是否应该显示预览（新增函数）
  function shouldShowPreview(targetUid) {
    const currentUrl = window.location.href;
    const pathname = window.location.pathname;
    
    // 如果不在个人页面，总是显示预览
    const isUserPage = pathname.match(/^\/u\/[^\/]+\/?$/) || 
                      currentUrl.includes('/u/') && !pathname.includes('/post/') && !pathname.includes('/topic/');
    
    if (!isUserPage) {
      return true;
    }
    
    // 如果在个人页面，提取当前页面的用户ID
    const currentUserIdMatch = pathname.match(/\/u\/([^\/]+)/);
    const currentUserId = currentUserIdMatch ? currentUserIdMatch[1] : null;
    
    // 如果目标用户ID与当前页面用户ID不同，显示预览
    const shouldShow = currentUserId !== targetUid;
    
    console.log('预览显示检查:', {
      isUserPage,
      currentUserId,
      targetUid,
      shouldShow
    });
    
    return shouldShow;
  }
  
  // 判断是否是头像链接或用户链接
  function isAvatarLink(link) {
    const img = link.querySelector('img');
    const href = link.href || '';
    
    const isUserLink = href.includes('/u/');
    
    if (!isUserLink) {
      return false;
    }
    
    // 检查是否是传统头像链接
    const hasTraditionalAvatar = img && (
      img.classList.contains('jk-avatar') || 
      img.alt === 'avatar' ||
      img.src.includes('avatar') ||
      img.src.includes('ruguoapp.com') ||
      link.classList.contains('jk-169spd9') ||
      img.className.includes('avatar') ||
      img.className.includes('profile')
    );
    
    // 检查是否是帖子中的用户链接（包含小头像和用户名）
    const hasInlineUserElement = link.querySelector('div') && 
                                img && 
                                link.querySelector('span') &&
                                img.src.includes('ruguoapp.com');
    
    // 检查是否是用户名链接（可能包含类似 jk-1knk2fd 的类名）
    const hasUserNameElement = link.querySelector('div[class*="jk-"]') &&
                              link.querySelector('span[class*="jk-"]');
    
    // 检查是否是@用户链接（帖子详情中的@用户）
    const hasAtUserElement = link.textContent.includes('@') || 
                            link.querySelector('span') && link.textContent.trim().startsWith('@');
    
    // 检查是否是纯文本用户链接（没有头像但有用户名）
    const hasTextUserElement = !img && link.textContent.trim() && 
                              (link.querySelector('span') || link.querySelector('div'));
    
    // 检查是否是即刻实际的用户链接结构（基于你提供的HTML）
    const hasJikeUserStructure = link.querySelector('div[class*="jk-"]') && 
                                 link.querySelector('img[class*="jk-"]') && 
                                 link.querySelector('span[class*="jk-"]') &&
                                 img && img.src.includes('ruguoapp.com');
    
    // 检查是否有tabindex属性（即刻用户链接的特征）
    const hasTabIndex = link.querySelector('div[tabindex]') || 
                       link.querySelector('[tabindex="0"]');
    
    const result = isUserLink && (hasTraditionalAvatar || hasInlineUserElement || hasUserNameElement || hasAtUserElement || hasTextUserElement || hasJikeUserStructure || hasTabIndex);
    
    if (isUserLink) {
      console.log('检测到用户链接:', {
        href,
        hasTraditionalAvatar,
        hasInlineUserElement,
        hasUserNameElement,
        hasAtUserElement,
        hasTextUserElement,
        hasJikeUserStructure,
        hasTabIndex,
        imgSrc: img?.src,
        imgClass: img?.className,
        imgAlt: img?.alt,
        linkClass: link.className,
        linkText: link.textContent.trim(),
        linkHTML: link.innerHTML.substring(0, 300),
        result
      });
    }
    
    return result;
  }
  
  // 鼠标进入事件
  function handleMouseEnter(event, avatarLink) {
    clearHideTimeout();
    
    hoverTimeout = setTimeout(() => {
      const uid = extractUID(avatarLink.href);
      
      // 使用新的预览显示逻辑
      if (!shouldShowPreview(uid)) {
        console.log('跳过显示预览：当前用户自己的链接');
        return;
      }
      
      // 获取原始头像，优先使用小头像，如果没有则使用大头像
      let originalAvatar = '';
      const img = avatarLink.querySelector('img');
      if (img && img.src) {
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
        showPreview(event, uid, originalAvatar);
      }
    }, 500);
  }
  
  // 鼠标离开事件
  function handleMouseLeave(event) {
    clearTimeout(hoverTimeout);
    
    hideTimeout = setTimeout(() => {
      hidePreview();
    }, 300);
  }
  
  // 清除隐藏定时器
  function clearHideTimeout() {
    if (hideTimeout) {
      clearTimeout(hideTimeout);
      hideTimeout = null;
    }
  }
  
  // 提取用户 UID
  function extractUID(href) {
    // 匹配完整的UUID格式
    const uuidMatch = href.match(/\/u\/([A-Fa-f0-9]{8}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{12})/);
    if (uuidMatch) {
      return uuidMatch[1];
    }
    
    // 备用匹配：32位十六进制
    const hexMatch = href.match(/\/u\/([A-Fa-f0-9]{32})/);
    if (hexMatch) {
      return hexMatch[1];
    }
    
    // 最后尝试：任何字母数字组合
    const generalMatch = href.match(/\/u\/([a-zA-Z0-9-]+)/);
    return generalMatch ? generalMatch[1] : null;
  }
  
  // 显示预览卡片
  async function showPreview(event, uid, originalAvatar) {
    if (currentRequest) {
      currentRequest.abort();
    }

    // 防止重复触发同一个用户的预览
    if (previewCard.classList.contains('show') && 
        previewCard.dataset.currentUid === uid) {
      console.log('预览已显示，跳过重复触发:', uid);
      return;
    }

    // 确保传递正确的链接元素给定位函数
    const avatarLink = event.target.closest('a[href*="/u/"]');
    
    // 标记当前显示的用户
    previewCard.dataset.currentUid = uid;
    
    // 先进行初步定位，然后显示加载状态
    initialPosition(event, avatarLink);
    showLoading();
    
    try {
      const userData = await fetchUserData(uid);
      showUserData(userData, uid, originalAvatar);
      
      // 数据加载完成后，重新计算精确位置
      setTimeout(() => {
        repositionCard(event, avatarLink);
      }, 50);
      
    } catch (error) {
      console.error('获取用户数据失败:', error);
      showError('加载用户信息失败');
    }
  }
  
  // 初步定位（使用估算高度）
  function initialPosition(event, avatarLink) {
    const rect = avatarLink ? avatarLink.getBoundingClientRect() : event.target.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    
    // 估算卡片尺寸
    let estimatedWidth = 320;
    let estimatedHeight = 200; // 进一步降低估算高度
    
    if (viewportWidth < 768) {
      estimatedWidth = 280;
      estimatedHeight = 180;
    }
    
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;
    const spaceRight = viewportWidth - rect.right;
    const spaceLeft = rect.left;
    
    let left, top, position;
    
    // 更保守的空间判断
    const minSpaceBuffer = 30; // 增加缓冲区
    
    if (spaceBelow >= estimatedHeight + minSpaceBuffer) {
      // 下方有足够空间
      position = 'bottom';
      top = rect.bottom + 8;
      left = rect.left;
    } else if (spaceAbove >= estimatedHeight + minSpaceBuffer) {
      // 上方有足够空间
      position = 'top';
      top = rect.top - estimatedHeight - 8;
      left = rect.left;
    } else if (spaceRight >= estimatedWidth + minSpaceBuffer) {
      // 右侧有足够空间
      position = 'right';
      left = rect.right + 8;
      top = rect.top;
    } else if (spaceLeft >= estimatedWidth + minSpaceBuffer) {
      // 左侧有足够空间
      position = 'left';
      left = rect.left - estimatedWidth - 8;
      top = rect.top;
    } else {
      // 覆盖模式
      position = 'overlay';
      left = (viewportWidth - estimatedWidth) / 2;
      top = (viewportHeight - estimatedHeight) / 2;
    }
    
    // 严格的边界检查
    if (left + estimatedWidth > viewportWidth - 10) {
      left = viewportWidth - estimatedWidth - 10;
    }
    if (left < 10) {
      left = 10;
    }
    if (top + estimatedHeight > viewportHeight - 10) {
      if (position === 'bottom') {
        // 如果下方空间不够，强制切换到上方
        position = 'top';
        top = rect.top - estimatedHeight - 8;
        if (top < 10) {
          // 上方也不够，使用覆盖模式
          position = 'overlay';
          top = 10;
          left = (viewportWidth - estimatedWidth) / 2;
        }
      } else {
        top = viewportHeight - estimatedHeight - 10;
      }
    }
    if (top < 10) {
      top = 10;
    }
    
    // 设置初始位置
    previewCard.style.left = `${left}px`;
    previewCard.style.top = `${top}px`;
    previewCard.style.width = `${estimatedWidth}px`;
    previewCard.style.transform = 'none';
    
    // 添加位置类名
    previewCard.className = previewCard.className.replace(/position-\w+/g, '');
    previewCard.classList.add(`position-${position}`);
    
    console.log('初步定位:', {
      position,
      估算尺寸: { width: estimatedWidth, height: estimatedHeight },
      初始坐标: { left, top },
      目标元素: { top: rect.top, bottom: rect.bottom },
      可用空间: { spaceBelow, spaceAbove, spaceRight, spaceLeft }
    });
  }
  
  // 重新定位卡片（使用实际高度）
  function repositionCard(event, avatarLink) {
    const rect = avatarLink ? avatarLink.getBoundingClientRect() : event.target.getBoundingClientRect();
    const actualCardRect = previewCard.getBoundingClientRect();
    const actualCardHeight = actualCardRect.height;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    
    // 使用实际卡片宽度和高度
    const cardWidth = actualCardRect.width;
    const cardHeight = actualCardHeight;
    
    // 获取当前位置
    const currentLeft = actualCardRect.left;
    const currentTop = actualCardRect.top;
    
    let left, top;
    let position = 'right';
    
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;
    const spaceRight = viewportWidth - rect.right;
    const spaceLeft = rect.left;
    
    // 检查是否是小元素
    const isSmallElement = rect.height < 50 && rect.width < 200;
    const minSpaceRequired = isSmallElement ? cardHeight + 20 : cardHeight + 30; // 增加缓冲区
    
    // 重新判断最佳位置，更严格的空间检查
    if (spaceBelow >= minSpaceRequired) {
      position = 'bottom';
      top = rect.bottom + 8;
      left = rect.left;
      
      // 检查是否会超出底部
      if (top + cardHeight > viewportHeight - 10) {
        console.log('下方空间不足，切换到上方');
        if (spaceAbove >= minSpaceRequired) {
          position = 'top';
          top = rect.top - cardHeight - 8;
          left = rect.left;
        } else {
          // 都不够，使用覆盖模式
          position = 'overlay';
          left = (viewportWidth - cardWidth) / 2;
          top = Math.max(10, (viewportHeight - cardHeight) / 2);
        }
      }
    } else if (spaceAbove >= minSpaceRequired) {
      position = 'top';
      top = rect.top - cardHeight - 8;
      left = rect.left;
    } else if (spaceRight >= cardWidth + 20) {
      position = 'right';
      left = rect.right + 8;
      top = rect.top;
    } else if (spaceLeft >= cardWidth + 20) {
      position = 'left';
      left = rect.left - cardWidth - 8;
      top = rect.top;
    } else {
      position = 'overlay';
      left = (viewportWidth - cardWidth) / 2;
      top = (viewportHeight - cardHeight) / 2;
    }
    
    // 严格的边界检查
    if (left + cardWidth > viewportWidth - 10) {
      left = viewportWidth - cardWidth - 10;
    }
    if (left < 10) {
      left = 10;
    }
    if (top + cardHeight > viewportHeight - 10) {
      top = viewportHeight - cardHeight - 10;
      console.log('强制调整到屏幕内:', { 原top: top + cardHeight - viewportHeight + 10, 新top: top });
    }
    if (top < 10) {
      top = 10;
    }
    
    // 计算位置差异
    const leftDiff = Math.abs(left - currentLeft);
    const topDiff = Math.abs(top - currentTop);
    const needsRepositioning = leftDiff > 5 || topDiff > 5; // 只有差异超过5px才重新定位
    
    console.log('重新定位计算:', {
      实际卡片尺寸: { width: cardWidth, height: cardHeight },
      当前位置: { left: currentLeft, top: currentTop },
      计算位置: { left, top },
      位置差异: { leftDiff, topDiff },
      需要重新定位: needsRepositioning,
      最小空间需求: minSpaceRequired,
      边界检查: {
        会超出右边: left + cardWidth > viewportWidth - 10,
        会超出底部: top + cardHeight > viewportHeight - 10,
        会超出左边: left < 10,
        会超出顶部: top < 10
      }
    });
    
    if (needsRepositioning) {
      console.log('执行位置调整:', {
        position,
        从: { left: currentLeft, top: currentTop },
        到: { left, top },
        预期间距: position === 'top' ? rect.top - (top + cardHeight) : (top - rect.bottom)
      });
      
      // 应用新位置
      previewCard.style.left = `${left}px`;
      previewCard.style.top = `${top}px`;
      
      // 更新位置类名
      previewCard.className = previewCard.className.replace(/position-\w+/g, '');
      previewCard.classList.add(`position-${position}`);
      
      // 验证最终位置
      setTimeout(() => {
        const finalRect = previewCard.getBoundingClientRect();
        const actualGap = position === 'top' ? rect.top - finalRect.bottom : finalRect.top - rect.bottom;
        console.log('最终位置验证:', {
          设置位置: { left, top },
          实际位置: { top: finalRect.top, bottom: finalRect.bottom },
          目标位置: { top: rect.top, bottom: rect.bottom },
          实际间距: actualGap,
          是否在屏幕内: {
            右边: finalRect.right <= viewportWidth,
            底部: finalRect.bottom <= viewportHeight,
            左边: finalRect.left >= 0,
            顶部: finalRect.top >= 0
          }
        });
      }, 50);
    } else {
      console.log('位置无需调整，保持当前位置');
    }
  }
  
  // 显示加载状态
  function showLoading() {
    previewCard.querySelector('.preview-loading').style.display = 'flex';
    const content = previewCard.querySelector('.preview-content');
    if (content) content.remove();
    
    previewCard.classList.add('show');
    
    console.log('显示加载状态');
  }
  
  // 获取用户数据
  async function fetchUserData(uid) {
    if (cache.has(uid)) {
      console.log('从缓存获取用户数据:', uid);
      return cache.get(uid);
    }

    const controller = new AbortController();
    currentRequest = controller;

    try {
      console.log(`开始获取用户数据，UID: ${uid}`);
      
      const authHeaders = await getAuthHeaders();
      console.log('认证头信息:', authHeaders);
      
      const apiUrls = [
        `https://api.ruguoapp.com/1.0/users/${uid}/profile`,
        `https://api.ruguoapp.com/1.0/users/profile?username=${uid}`,
        `https://api.ruguoapp.com/1.0/users/${uid}`,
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
              'Sec-Fetch-Site': 'cross-site',
              ...authHeaders
            }
          });

          console.log(`API响应状态: ${response.status} ${response.statusText}`);

          if (response.ok) {
            const data = await response.json();
            console.log('API返回数据:', data);
            
            const userData = parseApiUserData(data);
            
            cache.set(uid, userData);
            setTimeout(() => cache.delete(uid), 5 * 60 * 1000);
            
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
      
      const basicUserData = {
        name: `用户 ${uid.substring(0, 8)}...`,
        stats: {},
        bio: '无法获取用户信息',
        location: [],
        avatar: ''
      };
      
      console.log('返回基本用户数据:', basicUserData);
      return basicUserData;
    } finally {
      currentRequest = null;
    }
  }
  
  // 获取认证头信息
  async function getAuthHeaders() {
    try {
      console.log('=== 开始获取认证信息 ===');
      
      const authHeaders = {};
      
      // 检查localStorage
      console.log('检查localStorage...');
      const localStorageKeys = [
        'JK_ACCESS_TOKEN',
        'JK_REFRESH_TOKEN',
        'access_token',
        'token',
        'auth_token'
      ];
      
      for (const key of localStorageKeys) {
        const token = localStorage.getItem(key);
        if (token) {
          console.log(`从localStorage找到token: ${key} = ${token.substring(0, 20)}...`);
          authHeaders['Authorization'] = `Bearer ${token}`;
          authHeaders['X-Jike-Access-Token'] = token;
          break;
        }
      }
      
      console.log('=== 最终认证头信息 ===', authHeaders);
      return authHeaders;
    } catch (error) {
      console.error('获取认证信息失败:', error);
      return {};
    }
  }
  
  // 解析API返回的用户数据
  function parseApiUserData(data) {
    console.log('开始解析API用户数据...');
    
    if (!data || !data.user) {
      throw new Error('API返回数据格式错误');
    }
    
    const user = data.user;
    const name = user.screenName || user.username || '未知用户';
    
    // 检查关注状态
    const isFollowing = user.following === true || user.isFollowing === true || false;
    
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
      if (user.statsCount.topicCreatedCount !== undefined) {
        stats['创建圈子'] = user.statsCount.topicCreatedCount.toString();
      }
      if (user.statsCount.topicSubscribedCount !== undefined) {
        stats['订阅圈子'] = user.statsCount.topicSubscribedCount.toString();
      }
    }
    
    const bio = user.bio || user.briefIntro || '';
    const location = [];
    const profileInfo = {
      gender: '',
      zodiac: '',
      age: '',
      occupation: '',
      school: '',
      company: '',
      interests: []
    };
    
    // 首先检查API直接返回的性别信息
    if (user.gender) {
      if (user.gender === 'MALE' || user.gender === 'male' || user.gender === 'M') {
        profileInfo.gender = '男';
      } else if (user.gender === 'FEMALE' || user.gender === 'female' || user.gender === 'F') {
        profileInfo.gender = '女';
      }
    }
    
    // 检查用户基本信息中的性别
    if (user.profile && user.profile.gender) {
      const gender = user.profile.gender.toLowerCase();
      if (gender.includes('male') && !gender.includes('female')) {
        profileInfo.gender = '男';
      } else if (gender.includes('female')) {
        profileInfo.gender = '女';
      }
    }
    
    // 解析个人标签获取更多信息
    if (user.profileTags) {
      for (const tag of user.profileTags) {
        if (tag.type === 'NORMAL' && tag.text) {
          const text = tag.text.trim();
          
          // 地理位置
          if (text.includes('市') || text.includes('省') || text.includes('区') || 
              text.includes('国') || text.includes('州') || text.length < 20) {
            location.push(text);
          }
          
          // 星座识别
          const zodiacSigns = ['白羊座', '金牛座', '双子座', '巨蟹座', '狮子座', '处女座', 
                              '天秤座', '天蝎座', '射手座', '摩羯座', '水瓶座', '双鱼座'];
          if (zodiacSigns.some(sign => text.includes(sign))) {
            profileInfo.zodiac = text;
          }
          
          // 年龄识别
          const ageMatch = text.match(/(\d{2,4})[年岁]|(\d{1,2})岁/);
          if (ageMatch) {
            const year = ageMatch[1];
            const age = ageMatch[2];
            if (year && year.length === 4) {
              const currentYear = new Date().getFullYear();
              profileInfo.age = `${currentYear - parseInt(year)}岁`;
            } else if (age) {
              profileInfo.age = `${age}岁`;
            }
          }
          
          // 职业识别
          const occupationKeywords = ['工程师', '设计师', '产品经理', '运营', '销售', '老师', '学生', 
                                    '医生', '律师', '记者', '编辑', '程序员', '开发', '创业', 'CEO', 
                                    'CTO', 'PM', 'UI', 'UX', 'HR', '市场', '财务', '会计'];
          if (occupationKeywords.some(keyword => text.includes(keyword))) {
            profileInfo.occupation = text;
          }
          
          // 学校识别
          if (text.includes('大学') || text.includes('学院') || text.includes('University') || 
              text.includes('College') || text.includes('校友')) {
            profileInfo.school = text;
          }
          
          // 公司识别
          if (text.includes('公司') || text.includes('科技') || text.includes('集团') || 
              text.includes('有限') || text.includes('Inc') || text.includes('Ltd')) {
            profileInfo.company = text;
          }
          
          // 兴趣爱好
          const interestKeywords = ['摄影', '旅行', '音乐', '电影', '读书', '运动', '游戏', '美食', 
                                  '健身', '瑜伽', '跑步', '篮球', '足球', '羽毛球', '游泳', '登山',
                                  '画画', '写作', '编程', '设计', '烹饪', '咖啡', '茶', '宠物',
                                  '猫', '狗', '植物', '花卉', '手工', 'DIY'];
          if (interestKeywords.some(keyword => text.includes(keyword))) {
            profileInfo.interests.push(text);
          }
          
          // 性别识别 - 改进逻辑（只有在还没有识别到性别时才进行）
          if (!profileInfo.gender) {
            const genderKeywords = {
              male: ['男', '男生', '先生', 'Male', 'male', 'M', '♂', '男性', '帅哥', '小哥哥'],
              female: ['女', '女生', '女士', 'Female', 'female', 'F', '♀', '女性', '美女', '小姐姐', '妹子']
            };
            
            // 检查是否包含性别关键词
            const isMale = genderKeywords.male.some(keyword => text.includes(keyword));
            const isFemale = genderKeywords.female.some(keyword => text.includes(keyword));
            
            if (isMale && !isFemale) {
              profileInfo.gender = '男';
            } else if (isFemale && !isMale) {
              profileInfo.gender = '女';
            }
          }
        }
      }
    }
    
    // 从个人简介中提取额外信息
    if (bio) {
      // 提取邮箱
      const emailMatch = bio.match(/[\w.-]+@[\w.-]+\.\w+/);
      if (emailMatch) {
        profileInfo.email = emailMatch[0];
      }
      
      // 提取微博
      const weiboMatch = bio.match(/@[\w\u4e00-\u9fa5]+/);
      if (weiboMatch) {
        profileInfo.weibo = weiboMatch[0];
      }
    }
    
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
    
    // 获取用户等级和认证信息
    const userLevel = user.level || '';
    const isVerified = user.isVerified || false;
    const verifyMessage = user.verifyMessage || '';
    
    const result = { 
      name, 
      stats, 
      bio, 
      location, 
      avatar, 
      profileInfo,
      userLevel,
      isVerified,
      verifyMessage,
      isFollowing
    };
    console.log('API解析结果:', result);
    console.log('性别识别结果:', profileInfo.gender);
    console.log('关注状态:', isFollowing);
    if (user.profileTags) {
      console.log('用户标签:', user.profileTags.map(tag => tag.text));
    }
    return result;
  }
  
  // 显示用户数据
  function showUserData(userData, uid, originalAvatar) {
    previewCard.querySelector('.preview-loading').style.display = 'none';
    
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
    
    contentDiv.innerHTML = `
      <div class="preview-header">
        ${displayAvatar ? 
          `<img src="${displayAvatar}" alt="avatar" class="preview-avatar clickable-avatar" data-uid="${uid}">` : 
          `<div class="preview-avatar-placeholder clickable-avatar" data-uid="${uid}">
            <span class="avatar-initial">${userData.name.charAt(0).toUpperCase()}</span>
          </div>`
        }
        <div class="preview-user-info">
          <div class="preview-name">
            ${userData.name}
            ${userData.isVerified ? '<span class="verified-badge">✓</span>' : ''}
            ${userData.userLevel ? `<span class="user-level">Lv.${userData.userLevel}</span>` : ''}
          </div>
          ${userData.verifyMessage ? `<div class="verify-message">${userData.verifyMessage}</div>` : ''}
          ${profileTags.length > 0 ? `
            <div class="profile-tags">
              ${profileTags.map(tag => `<span class="profile-tag">${tag}</span>`).join('')}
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
      
      <div class="preview-actions">
        <button class="follow-button ${isFollowing ? 'unfollow' : 'follow'}" data-uid="${uid}" data-following="${isFollowing}">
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
      </div>
    `;
    
    previewCard.appendChild(contentDiv);
    
    // 添加头像点击事件监听（包括占位符）
    const clickableAvatar = contentDiv.querySelector('.clickable-avatar');
    if (clickableAvatar) {
      clickableAvatar.addEventListener('click', (e) => {
        e.stopPropagation();
        const uid = clickableAvatar.dataset.uid;
        if (uid) {
          // 跳转到用户主页
          window.location.href = `https://web.okjike.com/u/${uid}`;
          hidePreview();
        }
      });
    }
    
    // 添加关注按钮事件监听
    const followButton = contentDiv.querySelector('.follow-button');
    if (followButton) {
      followButton.addEventListener('click', async (e) => {
        e.stopPropagation();
        await handleFollowAction(followButton);
      });
    }
    
    // 验证内容加载后的实际位置
    setTimeout(() => {
      const actualRect = previewCard.getBoundingClientRect();
      console.log('内容加载后的实际位置:', {
        计算样式: {
          left: previewCard.style.left,
          top: previewCard.style.top,
          transform: previewCard.style.transform,
          width: previewCard.style.width,
          maxHeight: previewCard.style.maxHeight
        },
        实际位置: {
          top: actualRect.top,
          bottom: actualRect.bottom,
          left: actualRect.left,
          right: actualRect.right,
          width: actualRect.width,
          height: actualRect.height
        },
        CSS类名: previewCard.className,
        内容高度: contentDiv.offsetHeight
      });
    }, 100);
  }
  
  // 处理关注/取消关注操作
  async function handleFollowAction(button) {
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
      const authHeaders = await getAuthHeaders();
      const apiUrl = isCurrentlyFollowing ? 
        'https://api.ruguoapp.com/1.0/userRelation/unfollow' :
        'https://api.ruguoapp.com/1.0/userRelation/follow';
      
      console.log(`${isCurrentlyFollowing ? '取消关注' : '关注'}用户:`, uid);
      
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json, text/plain, */*',
          'Origin': 'https://web.okjike.com',
          'Referer': 'https://web.okjike.com/',
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          ...authHeaders
        },
        body: JSON.stringify({
          username: uid
        })
      });
      
      if (response.ok) {
        const result = await response.json();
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
        
        // 显示成功提示
        showFollowToast(newFollowingState ? '关注成功' : '取消关注成功');
        
      } else {
        const errorText = await response.text();
        console.error(`${isCurrentlyFollowing ? '取消关注' : '关注'}失败:`, response.status, errorText);
        showFollowToast(`${isCurrentlyFollowing ? '取消关注' : '关注'}失败，请重试`);
        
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
      }
      
    } catch (error) {
      console.error(`${isCurrentlyFollowing ? '取消关注' : '关注'}请求失败:`, error);
      showFollowToast('网络错误，请重试');
      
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
  
  // 显示关注操作提示
  function showFollowToast(message) {
    // 创建提示元素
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
  
  // 显示错误
  function showError(message) {
    previewCard.querySelector('.preview-loading').style.display = 'none';
    
    const errorDiv = document.createElement('div');
    errorDiv.className = 'preview-error';
    errorDiv.textContent = message;
    
    previewCard.appendChild(errorDiv);
  }
  
  // 隐藏预览卡片
  function hidePreview() {
    previewCard.classList.remove('show');
    
    // 清除当前用户标记
    delete previewCard.dataset.currentUid;
    
    setTimeout(() => {
      const content = previewCard.querySelector('.preview-content');
      const error = previewCard.querySelector('.preview-error');
      if (content) content.remove();
      if (error) error.remove();
    }, 200);
  }
  
  console.log('✅ 用户预览卡片功能已初始化');
}

// 启动用户预览功能
initUserPreviewFeature();

// 页面加载完成后的增强功能
window.addEventListener('DOMContentLoaded', () => {
  console.log('即刻用户预览插件已加载');
  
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

// jike plus Chrome 插件 