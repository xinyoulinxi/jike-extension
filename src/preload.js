const { contextBridge, ipcRenderer } = require('electron');

// 向渲染进程暴露安全的API
contextBridge.exposeInMainWorld('electronAPI', {
  // 获取用户UID
  getUserUID: () => ipcRenderer.invoke('get-user-uid'),
  
  // 切换显示模式
  toggleVerticalMode: () => ipcRenderer.invoke('toggle-vertical-mode'),
  toggleHorizontalMode: () => ipcRenderer.invoke('toggle-horizontal-mode'),
  
  // 平台信息
  platform: process.platform,
  
  // 版本信息
  versions: {
    node: process.versions.node,
    chrome: process.versions.chrome,
    electron: process.versions.electron
  }
});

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
  
  // 添加样式
  addUserPreviewStyles();
  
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
    
    const result = isUserLink && (hasTraditionalAvatar || hasInlineUserElement || hasUserNameElement);
    
    if (isUserLink) {
      console.log('检测到用户链接:', {
        href,
        hasTraditionalAvatar,
        hasInlineUserElement,
        hasUserNameElement,
        imgSrc: img?.src,
        imgClass: img?.className,
        imgAlt: img?.alt,
        linkClass: link.className,
        linkHTML: link.innerHTML.substring(0, 200),
        result
      });
    }
    
    return result;
  }
  
  // 鼠标进入事件
  function handleMouseEnter(event, avatarLink) {
    // 如果在个人页面，不显示预览
    if (isOnUserProfilePage()) {
      return;
    }
    
    clearHideTimeout();
    
    hoverTimeout = setTimeout(() => {
      const uid = extractUID(avatarLink.href);
      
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

    positionCard(event);
    showLoading();
    
    try {
      const userData = await fetchUserData(uid);
      showUserData(userData, uid, originalAvatar);
    } catch (error) {
      console.error('获取用户数据失败:', error);
      showError('加载用户信息失败');
    }
  }
  
  // 定位预览卡片
  function positionCard(event) {
    const rect = event.target.getBoundingClientRect();
    const cardWidth = 320;
    const cardHeight = 300;
    
    let left = rect.right + 10;
    let top = rect.top;
    
    if (left + cardWidth > window.innerWidth) {
      left = rect.left - cardWidth - 10;
    }
    
    if (top + cardHeight > window.innerHeight) {
      top = window.innerHeight - cardHeight - 10;
    }
    
    if (top < 10) {
      top = 10;
    }
    
    previewCard.style.left = `${left}px`;
    previewCard.style.top = `${top}px`;
  }
  
  // 显示加载状态
  function showLoading() {
    previewCard.querySelector('.preview-loading').style.display = 'flex';
    const content = previewCard.querySelector('.preview-content');
    if (content) content.remove();
    previewCard.classList.add('show');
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
      verifyMessage
    };
    console.log('API解析结果:', result);
    console.log('性别识别结果:', profileInfo.gender);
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
    
    contentDiv.innerHTML = `
      <div class="preview-header">
        ${originalAvatar ? `<img src="${originalAvatar}" alt="avatar" class="preview-avatar clickable-avatar" data-uid="${uid}">` : ''}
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
    `;
    
    previewCard.appendChild(contentDiv);
    
    // 添加头像点击事件监听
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
    
    setTimeout(() => {
      const content = previewCard.querySelector('.preview-content');
      const error = previewCard.querySelector('.preview-error');
      if (content) content.remove();
      if (error) error.remove();
    }, 200);
  }
  
  console.log('✅ 用户预览卡片功能已初始化');
}

// 添加样式
function addUserPreviewStyles() {
  if (document.querySelector('#user-preview-styles')) {
    return;
  }
  
  const style = document.createElement('style');
  style.id = 'user-preview-styles';
  style.textContent = `
    .user-preview-card {
      position: fixed;
      z-index: 10000;
      background: white;
      border-radius: 12px;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.12);
      border: 1px solid #e1e8ed;
      padding: 16px;
      width: 320px;
      max-height: 500px;
      overflow-y: auto;
      opacity: 0;
      visibility: hidden;
      transform: scale(0.8) translateY(10px);
      transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
      pointer-events: auto;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }

    .user-preview-card.show {
      opacity: 1;
      visibility: visible;
      transform: scale(1) translateY(0);
      pointer-events: auto;
    }

    .preview-loading {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      color: #666;
      animation: fadeIn 0.3s ease;
    }

    @keyframes fadeIn {
      from {
        opacity: 0;
        transform: translateY(10px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }

    @keyframes slideInUp {
      from {
        opacity: 0;
        transform: translateY(20px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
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
      animation: slideInUp 0.4s ease;
    }

    .preview-header {
      display: flex;
      align-items: flex-start;
      margin-bottom: 12px;
    }

    .preview-avatar {
      width: 48px;
      height: 48px;
      border-radius: 50%;
      margin-right: 12px;
      object-fit: cover;
      flex-shrink: 0;
    }

    .clickable-avatar {
      cursor: pointer;
      transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
      border: 2px solid transparent;
    }

    .clickable-avatar:hover {
      transform: scale(1.05);
      border-color: #1da1f2;
      box-shadow: 0 4px 12px rgba(29, 161, 242, 0.25);
    }

    .clickable-avatar:active {
      transform: scale(0.98);
      box-shadow: 0 2px 8px rgba(29, 161, 242, 0.35);
    }

    .preview-user-info {
      flex: 1;
      min-width: 0;
    }

    .preview-name {
      font-size: 16px;
      font-weight: 600;
      color: #14171a;
      margin-bottom: 4px;
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    .verified-badge {
      background: #1da1f2;
      color: white;
      border-radius: 50%;
      width: 16px;
      height: 16px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 10px;
      font-weight: bold;
    }

    .user-level {
      background: #ff6b6b;
      color: white;
      padding: 2px 6px;
      border-radius: 10px;
      font-size: 10px;
      font-weight: 500;
    }

    .verify-message {
      font-size: 12px;
      color: #1da1f2;
      margin-bottom: 4px;
    }

    .profile-tags {
      display: flex;
      gap: 4px;
      flex-wrap: wrap;
      margin-top: 4px;
    }

    .profile-tag {
      background: #f0f8ff;
      color: #1da1f2;
      padding: 2px 6px;
      border-radius: 8px;
      font-size: 11px;
      border: 1px solid #e1f5fe;
    }

    .preview-stats {
      display: flex;
      gap: 12px;
      margin-bottom: 12px;
      flex-wrap: wrap;
    }

    .stat-item {
      display: flex;
      flex-direction: column;
      align-items: center;
      min-width: 50px;
    }

    .stat-count {
      font-size: 14px;
      font-weight: 600;
      color: #14171a;
    }

    .stat-label {
      font-size: 11px;
      color: #657786;
      margin-top: 2px;
    }

    .preview-bio {
      font-size: 14px;
      color: #14171a;
      line-height: 1.4;
      margin-bottom: 12px;
      word-wrap: break-word;
    }

    .profile-detail {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin-bottom: 8px;
      font-size: 12px;
    }

    .detail-icon {
      font-size: 14px;
      flex-shrink: 0;
      margin-top: 1px;
    }

    .detail-text {
      color: #657786;
      word-wrap: break-word;
      flex: 1;
    }

    .location-tags, .interest-tags {
      display: flex;
      gap: 4px;
      flex-wrap: wrap;
      flex: 1;
    }

    .location-item, .interest-item {
      background: #f5f5f5;
      color: #657786;
      padding: 2px 6px;
      border-radius: 6px;
      font-size: 11px;
      border: 1px solid #e1e8ed;
    }

    .interest-item {
      background: #fff3e0;
      color: #ff9800;
      border-color: #ffcc80;
    }

    .more-interests {
      background: #e0e0e0;
      color: #757575;
      padding: 2px 6px;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 500;
    }

    .preview-error {
      padding: 20px;
      text-align: center;
      color: #e0245e;
      font-size: 14px;
    }

    /* 滚动条样式 */
    .user-preview-card::-webkit-scrollbar {
      width: 4px;
    }

    .user-preview-card::-webkit-scrollbar-track {
      background: transparent;
    }

    .user-preview-card::-webkit-scrollbar-thumb {
      background: #e1e8ed;
      border-radius: 2px;
    }

    .user-preview-card::-webkit-scrollbar-thumb:hover {
      background: #c1c8cd;
    }

    .selectable {
      user-select: text;
      cursor: text;
    }

    .selectable:hover {
      background: rgba(29, 161, 242, 0.05);
      border-radius: 4px;
    }
    
    /* 帖子中用户链接的悬停效果 */
    a[href*="/u/"]:hover div[class*="jk-"] {
      background: rgba(29, 161, 242, 0.05);
      border-radius: 4px;
      transition: background 0.2s ease;
    }
    
    a[href*="/u/"]:hover img {
      transform: scale(1.05);
      transition: transform 0.2s ease;
    }
  `;
  document.head.appendChild(style);
}

// 启动用户预览功能
initUserPreviewFeature();

// 页面加载完成后的增强功能
window.addEventListener('DOMContentLoaded', () => {
  console.log('即刻桌面端已加载');
  
  setTimeout(() => {
    // 添加桌面端样式增强
    const style = document.createElement('style');
    style.textContent = `
      /* 桌面端样式增强 */
      body::before {
        content: '';
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        height: 2px;
        background: linear-gradient(90deg, #ff6b6b, #4ecdc4, #45b7d1);
        z-index: 9999;
        pointer-events: none;
      }
      
      /* 优化滚动条样式 */
      ::-webkit-scrollbar {
        width: 8px;
      }
      
      ::-webkit-scrollbar-track {
        background: #f1f1f1;
        border-radius: 4px;
      }
      
      ::-webkit-scrollbar-thumb {
        background: #c1c1c1;
        border-radius: 4px;
      }
      
      ::-webkit-scrollbar-thumb:hover {
        background: #a8a8a8;
      }
    `;
    document.head.appendChild(style);
    
    // 添加键盘快捷键支持
    document.addEventListener('keydown', (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'r') {
        event.preventDefault();
        window.location.reload();
      }
      
      if ((event.metaKey || event.ctrlKey) && event.key === 'w') {
        event.preventDefault();
      }
    });
    
    console.log('桌面端增强功能已加载');
  }, 1000);
}); 