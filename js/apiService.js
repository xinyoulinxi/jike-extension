/**
 * API服务模块
 * 负责与即刻API的交互，包括用户数据获取和关注操作
 */

class ApiService {
  constructor() {
    this.cache = new Map();
    this.currentRequest = null;
  }

  // 从 document.cookie 读取指定键
  static getCookieValue(name) {
    try {
      if (typeof document === 'undefined' || !document.cookie) return null;
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
      return match ? decodeURIComponent(match[1]) : null;
    } catch (e) {
      return null;
    }
  }

  // 规范化从存储中读取的 token（去掉可能的引号包裹）
  static cleanToken(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const trimmed = raw.trim().replace(/^"(.*)"$/, '$1');
    return trimmed || null;
  }

  // 判断 JWT 是否已过期（留 10 秒缓冲）
  static isJwtExpired(token) {
    try {
      if (!token || typeof token !== 'string') return false;
      const parts = token.split('.');
      if (parts.length !== 3) return false;
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
      const payload = JSON.parse(atob(padded));
      if (payload && typeof payload.exp === 'number') {
        return payload.exp * 1000 < Date.now() - 10 * 1000;
      }
    } catch (e) {
      return false;
    }
    return false;
  }

  static saveCapturedAccessToken(token) {
    const cleaned = ApiService.cleanToken(token);
    if (!cleaned) return;
    ApiService.capturedToken = cleaned;
    try {
      sessionStorage.setItem('__jike_plus_access_token', cleaned);
    } catch (e) {
      // 忽略存储异常
    }
  }

  static saveCapturedRefreshToken(token) {
    const cleaned = ApiService.cleanToken(token);
    if (!cleaned) return;
    ApiService.capturedRefreshToken = cleaned;
    try {
      sessionStorage.setItem('__jike_plus_refresh_token', cleaned);
    } catch (e) {
      // 忽略存储异常
    }
  }

  // 从 sessionStorage / localStorage / Cookie 中检索最佳 Token（优先未过期的 JWT）
  static findStoredToken(isRefresh = false, excludeToken = null) {
    const candidates = [];
    const pushCandidate = (val) => {
      const cleaned = ApiService.cleanToken(val);
      if (cleaned && cleaned !== excludeToken && !candidates.includes(cleaned)) {
        candidates.push(cleaned);
      }
    };

    if (isRefresh) {
      pushCandidate(ApiService.capturedRefreshToken);
      try {
        pushCandidate(sessionStorage.getItem('__jike_plus_refresh_token'));
      } catch (e) {}
    } else {
      pushCandidate(ApiService.capturedToken);
      try {
        pushCandidate(sessionStorage.getItem('__jike_plus_access_token'));
      } catch (e) {}
    }

    const explicitKeys = isRefresh
      ? ['JK_REFRESH_TOKEN', 'x-jike-refresh-token', 'jike-refresh-token', 'refresh_token', 'refreshToken']
      : ['JK_ACCESS_TOKEN', 'x-jike-access-token', 'jike-access-token', 'access_token', 'accessToken', 'auth_token', 'token'];

    try {
      if (typeof localStorage !== 'undefined') {
        for (const key of explicitKeys) {
          pushCandidate(localStorage.getItem(key));
        }
      }
    } catch (e) {}

    for (const key of explicitKeys) {
      pushCandidate(ApiService.getCookieValue(key));
    }

    // 扫描 localStorage 与 Cookie 中的 JWT 值（兼容即刻前端任意键名变更）
    const jwtRegex = /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g;
    try {
      if (typeof localStorage !== 'undefined') {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i) || '';
          if (k.startsWith('__jike_plus_')) continue;
          const keyIsRefresh = /refresh/i.test(k);
          if (keyIsRefresh !== isRefresh) continue;
          const rawVal = localStorage.getItem(k);
          if (!rawVal) continue;
          const matches = rawVal.match(jwtRegex);
          if (matches) {
            matches.forEach(pushCandidate);
          }
        }
      }
    } catch (e) {}

    try {
      if (typeof document !== 'undefined' && document.cookie) {
        const pairs = document.cookie.split(';');
        for (const pair of pairs) {
          const eqIdx = pair.indexOf('=');
          if (eqIdx < 0) continue;
          const k = pair.slice(0, eqIdx).trim();
          const v = decodeURIComponent(pair.slice(eqIdx + 1).trim());
          const keyIsRefresh = /refresh/i.test(k);
          if (keyIsRefresh !== isRefresh) continue;
          const matches = v.match(jwtRegex);
          if (matches) {
            matches.forEach(pushCandidate);
          }
        }
      }
    } catch (e) {}

    // 优先返回未过期的 Token
    for (const token of candidates) {
      if (!ApiService.isJwtExpired(token)) {
        return token;
      }
    }
    return candidates[0] || null;
  }

  // 从 localStorage 读取最新 token（兼容旧调用）
  static getLocalStorageToken() {
    return ApiService.findStoredToken(false);
  }

  // 使用 refresh token 主动刷新 access token（并发去重）
  static async refreshAccessToken(failedAccessToken = null) {
    if (ApiService.inFlightTokenRefresh) {
      return ApiService.inFlightTokenRefresh;
    }

    ApiService.inFlightTokenRefresh = (async () => {
      try {
        const refreshToken = ApiService.findStoredToken(true);
        const headers = {
          Accept: 'application/json, text/plain, */*'
        };
        if (refreshToken) {
          headers['x-jike-refresh-token'] = refreshToken;
        }
        if (failedAccessToken) {
          headers['x-jike-access-token'] = failedAccessToken;
        }

        for (const method of ['POST', 'GET']) {
          try {
            const resp = await fetch('https://api.ruguoapp.com/app_auth_tokens.refresh', {
              method,
              credentials: 'include',
              headers
            });
            if (!resp.ok) continue;
            const data = await resp.json();
            const newAccess =
              data?.['x-jike-access-token'] ||
              data?.data?.['x-jike-access-token'] ||
              data?.accessToken ||
              null;
            const newRefresh =
              data?.['x-jike-refresh-token'] ||
              data?.data?.['x-jike-refresh-token'] ||
              data?.refreshToken ||
              null;
            if (newRefresh) {
              ApiService.saveCapturedRefreshToken(newRefresh);
            }
            if (newAccess && newAccess !== failedAccessToken) {
              ApiService.saveCapturedAccessToken(newAccess);
              return ApiService.cleanToken(newAccess);
            }
          } catch (e) {
            // 继续尝试下一种方式
          }
        }
      } finally {
        ApiService.inFlightTokenRefresh = null;
      }
      return null;
    })();

    return ApiService.inFlightTokenRefresh;
  }

  // 获取认证头信息（支持拦截到的 Token、sessionStorage、localStorage 与 Cookie）
  async getAuthHeaders() {
    try {
      const authHeaders = {};
      const token = ApiService.findStoredToken(false);
      if (token) {
        authHeaders['x-jike-access-token'] = token;
      }
      return authHeaders;
    } catch (error) {
      console.warn('获取认证信息失败:', error);
      return {};
    }
  }

  // 统一带鉴权与 401 自动刷新 Token / Cookie 重试的 fetch
  async authedFetch(url, options = {}) {
    const baseHeaders = { ...(options.headers || {}) };
    const authHeaders = await this.getAuthHeaders();
    const usedToken = authHeaders['x-jike-access-token'] || null;

    let response = await fetch(url, {
      ...options,
      credentials: 'include',
      headers: {
        ...authHeaders,
        ...baseHeaders
      }
    });

    if (response.status !== 401) {
      return response;
    }

    // 若刚使用的 Token 已失效，先清除内存缓存中的旧值
    if (usedToken && ApiService.capturedToken === usedToken) {
      ApiService.capturedToken = null;
    }

    // 401 恢复 1：检查页面自身是否刚刚完成了刷新并写入了新 Token
    let newerToken = ApiService.findStoredToken(false, usedToken);
    if (!newerToken) {
      // 主动调用 app_auth_tokens.refresh 刷新 Token
      newerToken = await ApiService.refreshAccessToken(usedToken);
    }

    if (newerToken && newerToken !== usedToken) {
      const retryResp = await fetch(url, {
        ...options,
        credentials: 'include',
        headers: {
          'x-jike-access-token': newerToken,
          ...baseHeaders
        }
      });
      if (retryResp.status !== 401) {
        return retryResp;
      }
      response = retryResp;
    }

    // 401 恢复 2：若同域或 Cookie 可鉴权，不带过期 Token 纯 Cookie 兜底试一次
    if (usedToken) {
      const cookieResp = await fetch(url, {
        ...options,
        credentials: 'include',
        headers: baseHeaders
      });
      if (cookieResp.ok) {
        return cookieResp;
      }
    }

    return response;
  }

  // 获取用户数据
  async fetchUserData(uid) {
    if (this.cache.has(uid)) {
      console.log('从缓存获取用户数据:', uid);
      return this.cache.get(uid);
    }

    const controller = new AbortController();
    this.currentRequest = controller;

    try {
      console.log(`开始获取用户数据，UID: ${uid}`);
      
      const authHeaders = await this.getAuthHeaders();
      console.log('认证头信息:', authHeaders);
      
      const encodedUid = encodeURIComponent(uid);
      const apiUrls = [
        `https://api.ruguoapp.com/1.0/users/profile?username=${encodedUid}`,
        `https://api.ruguoapp.com/1.0/users/${encodedUid}/profile`,
        `https://api.ruguoapp.com/1.0/users/${encodedUid}`,
        `https://api.ruguoapp.com/1.0/users/profile/${encodedUid}`
      ];
      
      for (const apiUrl of apiUrls) {
        try {
          console.log(`尝试API URL: ${apiUrl}`);
          
          const response = await this.authedFetch(apiUrl, {
            signal: controller.signal,
            method: 'GET',
            headers: {
              'Accept': 'application/json, text/plain, */*',
              'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8'
            }
          });

          console.log(`API响应状态: ${response.status} ${response.statusText}`);

          if (response.ok) {
            const data = await response.json();
            console.log('API返回数据:', data);
            
            const userData = this.parseApiUserData(data);
            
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
      
      const basicUserData = {
        name: `用户 ${uid.substring(0, 8)}...`,
        stats: {},
        bio: '无法获取用户信息',
        location: [],
        avatar: '',
        isFollowing: false
      };
      
      console.log('返回基本用户数据:', basicUserData);
      return basicUserData;
    } finally {
      this.currentRequest = null;
    }
  }

  // 解析API返回的用户数据
  parseApiUserData(data) {
    console.log('开始解析API数据:', data);
    
    const user = data.user || data;
    const name = user.screenName || user.username || '未知用户';
    
    // 解析统计数据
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
      if (user.statsCount.topicCreated !== undefined) {
        stats['创建圈子'] = user.statsCount.topicCreated.toString();
      }
    }
    
    // 获取个人简介
    const bio = user.bio || user.briefIntro || '';
    
    // 解析地理位置
    const location = [];
    if (user.city || user.province || user.country) {
      // 这里可以根据需要添加地理位置解析逻辑
      // 目前先从profileTags中获取
    }
    
    // 解析个人信息
    const profileInfo = {
      gender: '',
      zodiac: user.zodiac || '',
      age: '',
      occupation: '',
      school: '',
      company: '',
      interests: [],
      email: '',
      weibo: ''
    };
    
    // 解析性别
    if (user.gender) {
      if (user.gender === 'MALE') {
        profileInfo.gender = '男';
      } else if (user.gender === 'FEMALE') {
        profileInfo.gender = '女';
      }
    }
    
    // 解析学校信息
    if (user.school && user.school.name) {
      profileInfo.school = user.school.name;
      if (user.school.major && user.school.major.trim() !== '') {
        profileInfo.school += ` · ${user.school.major}`;
      }
      if (user.school.enrollmentYear) {
        profileInfo.school += ` · ${user.school.enrollmentYear}级`;
      }
    }
    
    // 解析个人标签获取更多信息
    if (user.profileTags) {
      for (const tag of user.profileTags) {
        if (tag.text) {
          const text = tag.text.trim();
          
          // 地理位置
          if (text.includes('市') || text.includes('省') || text.includes('区') || 
              text.includes('国') || text.includes('州') || text.length < 20) {
            location.push(text);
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
    
    // 获取头像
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
    
    // 获取背景图片
    let backgroundImage = '';
    console.log('背景图片解析调试:', {
      hasBackgroundImage: !!user.backgroundImage,
      backgroundImageObject: user.backgroundImage,
      hasPicUrl: user.backgroundImage && user.backgroundImage.picUrl,
      picUrl: user.backgroundImage && user.backgroundImage.picUrl
    });
    
    if (user.backgroundImage && user.backgroundImage.picUrl) {
      backgroundImage = user.backgroundImage.picUrl;
      console.log('成功获取背景图片URL:', backgroundImage);
    } else {
      console.log('未找到背景图片或picUrl字段');
    }
    
    // 获取用户等级和认证信息
    const userLevel = user.isSponsor ? 'Yellow' : '';
    const isVerified = user.isVerified || false;
    const verifyMessage = user.verifyMessage || '';
    
    // 获取关注状态
    const isFollowing = user.following || false;
    
    // 获取关系信息
    const relationMessage = data.relationMessage || '';
    
    const result = { 
      name, 
      stats, 
      bio, 
      location, 
      avatar, 
      backgroundImage,
      profileInfo,
      userLevel,
      isVerified,
      verifyMessage,
      isFollowing,
      relationMessage
    };
    
    console.log('API解析结果:', result);
    console.log('背景图片:', backgroundImage);
    console.log('关注状态:', isFollowing);
    console.log('关系信息:', relationMessage);
    
    return result;
  }

  // 关注/取消关注用户
  async followUser(uid, isCurrentlyFollowing) {
    const authHeaders = await this.getAuthHeaders();
    const apiUrl = isCurrentlyFollowing ? 
      'https://api.ruguoapp.com/1.0/userRelation/unfollow' :
      'https://api.ruguoapp.com/1.0/userRelation/follow';
    
    console.log(`${isCurrentlyFollowing ? '取消关注' : '关注'}用户:`, uid);
    
    const response = await this.authedFetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/plain, */*'
      },
      body: JSON.stringify({
        username: uid
      })
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`${response.status}: ${errorText}`);
    }
    
    return await response.json();
  }

  // 获取用户帖子（带短时缓存与并发去重，兼容 Cookie 认证）
  async fetchUserPosts(username, limit = 10) {
    const cacheKey = `${username}_${limit}`;
    const now = Date.now();
    const cached = ApiService.userPostsCache.get(cacheKey);
    if (cached && now - cached.timestamp < 60 * 1000) {
      return cached.posts;
    }

    // 如果已缓存该用户更大 limit 的结果，直接复用
    for (const [key, entry] of ApiService.userPostsCache.entries()) {
      if (key.startsWith(`${username}_`) && now - entry.timestamp < 60 * 1000) {
        const cachedLimit = parseInt(key.split('_').pop(), 10);
        if (!isNaN(cachedLimit) && cachedLimit >= limit && entry.posts.length > 0) {
          return entry.posts.slice(0, limit);
        }
      }
    }

    if (ApiService.inFlightUserPosts.has(cacheKey)) {
      return ApiService.inFlightUserPosts.get(cacheKey);
    }

    const requestPromise = (async () => {
      try {
        console.log('开始获取用户帖子 (REST):', { username, limit });
        
        const response = await this.authedFetch('https://api.ruguoapp.com/1.0/personalUpdate/single', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json, text/plain, */*'
          },
          body: JSON.stringify({
            limit: limit,
            username: username
          })
        });

        if (!response.ok) {
          throw new Error(`获取用户帖子失败: ${response.status}`);
        }

        const data = await response.json();

        if (data && data.success && Array.isArray(data.data)) {
          const posts = data.data
            .slice(0, limit)
            .map(post => {
              const formatTime = (timeStr) => {
                if (!timeStr) return '未知时间';
                const date = new Date(timeStr);
                const diff = Date.now() - date;
                const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                const hours = Math.floor(diff / (1000 * 60 * 60));
                const minutes = Math.floor(diff / (1000 * 60));
                
                if (days > 0) return `${days}天前`;
                if (hours > 0) return `${hours}小时前`;
                if (minutes > 0) return `${minutes}分钟前`;
                return '刚刚';
              };

              return {
                id: post.id,
                content: post.content || '',
                pictures: post.pictures || [],
                createdAt: post.createdAt || post.actionTime,
                actionTime: post.actionTime || post.createdAt,
                timeAgo: formatTime(post.actionTime || post.createdAt),
                likeCount: post.likeCount || 0,
                commentCount: post.commentCount || 0,
                repostCount: post.repostCount || 0,
                shareCount: post.shareCount || 0,
                topic: post.topic ? {
                  content: post.topic.content,
                  id: post.topic.id,
                  likeIcon: post.topic.likeIcon
                } : null,
                urlsInText: post.urlsInText || [],
                linkInfo: post.linkInfo || null,
                type: post.type || 'ORIGINAL_POST',
                repostTarget: post.target || null,
                repostContent: post.target?.content || '',
                user: post.user || null
              };
            });
          
          ApiService.userPostsCache.set(cacheKey, { timestamp: Date.now(), posts });
          console.log(`解析后的用户帖子 (REST): ${posts.length}条`);
          return posts;
        }

        console.warn('REST API返回格式异常:', data);
        return [];
      } catch (error) {
        console.warn('获取用户帖子时出错 (REST):', error.message || error);
        throw error;
      } finally {
        ApiService.inFlightUserPosts.delete(cacheKey);
      }
    })();

    ApiService.inFlightUserPosts.set(cacheKey, requestPromise);
    return requestPromise;
  }

  // 获取用户帖子（支持分页）
  async fetchUserPostsWithPagination(username, limit = 20, loadMoreKey = null) {
    try {
      console.log('开始获取用户帖子(分页):', { username, limit, loadMoreKey });
      
      const headers = await this.getAuthHeaders();

      // 构建请求体
      const requestBody = {
        limit: limit,
        username: username
      };

      // 如果有loadMoreKey，添加到请求体
      if (loadMoreKey) {
        requestBody.loadMoreKey = loadMoreKey;
      }

      console.log('分页请求参数 (REST):', requestBody);

      const response = await this.authedFetch('https://api.ruguoapp.com/1.0/personalUpdate/single', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        throw new Error(`获取用户帖子失败: ${response.status}`);
      }

      const data = await response.json();
      console.log('分页帖子原始数据 (REST):', data);

      if (data && data.success && data.data) {
        const posts = data.data.map(post => {
          return {
            id: post.id,
            content: post.content || '',
            pictures: post.pictures || [],
            createdAt: post.actionTime || post.createdAt,
            actionTime: post.actionTime, // 保留actionTime用于可能的备用分页
            timeAgo: this.formatTimeAgo(post.actionTime || post.createdAt),
            likeCount: post.likeCount || 0,
            commentCount: post.commentCount || 0,
            repostCount: post.repostCount || 0,
            shareCount: post.shareCount || 0,
            topic: post.topic ? {
              content: post.topic.content,
              id: post.topic.id
            } : null,
            urlsInText: post.urlsInText || [],
            linkInfo: post.linkInfo || null,
            type: post.type || 'ORIGINAL_POST',
            repostTarget: post.target || null,
            user: post.user || null
          };
        });
        
        // 判断是否还有更多数据的逻辑
        // 1. 如果API明确返回了hasMore字段，使用它
        // 2. 如果没有hasMore字段，通过以下逻辑判断：
        //    - 有loadMoreKey且返回数据量等于或超过请求的limit，说明可能还有更多
        //    - 返回数据量小于请求的limit，说明已经是最后一页
        let hasMore = false;
        if (data.hasMore !== undefined) {
          hasMore = data.hasMore;
        } else {
          // 备用判断逻辑：如果有loadMoreKey且返回数据量>=limit，认为还有更多
          hasMore = !!(data.loadMoreKey && posts.length >= limit);
        }
        
        console.log(`REST分页获取完成：返回${posts.length}条帖子，hasMore: ${hasMore}, loadMoreKey: ${data.loadMoreKey ? 'exists' : 'null'}`);
        return {
          posts,
          hasMore: hasMore,
          nextLoadMoreKey: data.loadMoreKey
        };
      }

      return { posts: [], hasMore: false, nextLoadMoreKey: null };
    } catch (error) {
      console.error('获取用户帖子(分页)时出错:', error);
      throw error;
    }
  }

  // GraphQL API支持 - 获取用户动态（参考Python代码）
  async fetchUserFeedsViaGraphQL(username, loadMoreKey = null, limit = 20) {
    try {
      console.log('使用GraphQL获取用户动态:', { username, loadMoreKey, limit });
      
      const headers = await this.getAuthHeaders();
      
      // GraphQL查询，参考Python代码
      const query = `
        query UserFeeds($username: String!, $loadMoreKey: JSON) {
          userProfile(username: $username) {
            username
            feeds(loadMoreKey: $loadMoreKey) {
              ...BasicFeedItem
              __typename
            }
            __typename
          }
        }

        ${this.getGraphQLFragments()}
      `;

      const variables = {
        username: username
      };

      if (loadMoreKey) {
        // 修正：根据Python代码，loadMoreKey应为 { lastId: "..." } 格式
        // 传入的loadMoreKey是上次API返回的完整对象，我们只取lastId
        variables.loadMoreKey = { lastId: loadMoreKey.lastId };
      }

      const requestData = {
        operationName: "UserFeeds",
        query: query,
        variables: variables
      };

      const response = await fetch('https://web-api.okjike.com/api/graphql', {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
          'Accept': '*/*',
          'Origin': 'https://web.okjike.com',
          'Referer': 'https://web.okjike.com/',
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36'
        },
        body: JSON.stringify(requestData)
      });

      if (!response.ok) {
        throw new Error(`GraphQL请求失败: ${response.status}`);
      }

      const data = await response.json();

      if (data.errors) {
        console.error('GraphQL API返回错误:', data.errors);
        throw new Error(`GraphQL错误: ${data.errors[0].message}`);
      }

      console.log('GraphQL响应数据:', data);

      if (data && data.data && data.data.userProfile && data.data.userProfile.feeds) {
        const feedsData = data.data.userProfile.feeds;
        const posts = feedsData.nodes
          .filter(node => node.__typename === 'OriginalPost' || node.__typename === 'Repost')
          .map(node => ({
            id: node.id,
            content: node.content || '',
            pictures: node.pictures || [],
            createdAt: node.createdAt,
            timeAgo: this.formatTimeAgo(node.createdAt),
            likeCount: node.likeCount || 0,
            commentCount: node.commentCount || 0,
            repostCount: node.repostCount || 0,
            shareCount: node.shareCount || 0,
            liked: node.liked || false,
            collected: node.collected || false,
            type: node.__typename === 'Repost' ? 'REPOST' : 'ORIGINAL_POST',
            topic: node.topic ? {
              content: node.topic.content,
              id: node.topic.id
            } : null,
            urlsInText: node.urlsInText || [],
            linkInfo: node.linkInfo || null,
            user: node.user ? {
              username: node.user.username,
              screenName: node.user.screenName,
              briefIntro: node.user.briefIntro,
              avatarImage: node.user.avatarImage
            } : null,
            // 转发的目标内容
            repostTarget: node.target || null
          }));

        console.log(`GraphQL获取到${posts.length}条帖子`);
        
        // 关键修正：返回完整的loadMoreKey对象，供下一次迭代使用
        console.log('GraphQL Page Info:', { 
            hasNextPage: feedsData.pageInfo.hasNextPage,
            loadMoreKey: feedsData.pageInfo.loadMoreKey 
        });

        return {
          posts,
          hasNextPage: feedsData.pageInfo.hasNextPage,
          nextLoadMoreKey: feedsData.pageInfo.loadMoreKey
        };
      }

      return { posts: [], hasNextPage: false, nextLoadMoreKey: null };
    } catch (error) {
      console.error('GraphQL获取用户动态失败:', error);
      throw error; // 重新抛出错误，让上层捕获
    }
  }

  // 提取GraphQL片段，保持代码整洁
  getGraphQLFragments() {
    return `
      fragment BasicFeedItem on FeedsConnection {
        pageInfo {
          loadMoreKey
          hasNextPage
          __typename
        }
        nodes {
          ... on MessageEssential {
            ...FeedMessageFragment
            __typename
          }
          __typename
        }
        __typename
      }

      fragment FeedMessageFragment on MessageEssential {
        ...EssentialFragment
        ... on OriginalPost {
          ...LikeableFragment
          ...CommentableFragment
          ...RootMessageFragment
          ...UserPostFragment
          ...MessageInfoFragment
          isPrivate
          __typename
        }
        ... on Repost {
          ...LikeableFragment
          ...CommentableFragment
          ...UserPostFragment
          ...RepostFragment
          isPrivate
          __typename
        }
        __typename
      }

      fragment EssentialFragment on MessageEssential {
        id
        type
        content
        shareCount
        repostCount
        createdAt
        collected
        pictures {
          format
          watermarkPicUrl
          picUrl
          thumbnailUrl
          smallPicUrl
          width
          height
          __typename
        }
        urlsInText {
          url
          originalUrl
          title
          __typename
        }
        __typename
      }

      fragment LikeableFragment on LikeableMessage {
        liked
        likeCount
        __typename
      }

      fragment CommentableFragment on CommentableMessage {
        commentCount
        __typename
      }

      fragment RootMessageFragment on RootMessage {
        topic {
          id
          content
          __typename
        }
        __typename
      }

      fragment UserPostFragment on MessageUserPost {
        readTrackInfo
        user {
          ...TinyUserFragment
          __typename
        }
        __typename
      }

      fragment TinyUserFragment on UserInfo {
        avatarImage {
          thumbnailUrl
          smallPicUrl
          picUrl
          __typename
        }
        isSponsor
        username
        screenName
        briefIntro
        __typename
      }

      fragment MessageInfoFragment on MessageInfo {
        video {
          title
          type
          image {
            picUrl
            __typename
          }
          __typename
        }
        linkInfo {
          originalLinkUrl
          linkUrl
          title
          pictureUrl
          linkIcon
          __typename
        }
        __typename
      }

      fragment RepostFragment on Repost {
        target {
          ...RepostTargetFragment
          __typename
        }
        targetType
        __typename
      }

      fragment RepostTargetFragment on RepostTarget {
        ... on OriginalPost {
          id
          type
          content
          pictures {
            thumbnailUrl
            __typename
          }
          topic {
            id
            content
            __typename
          }
          user {
            ...TinyUserFragment
            __typename
          }
          __typename
        }
        ... on Repost {
          id
          type
          content
          pictures {
            thumbnailUrl
            __typename
          }
          user {
            ...TinyUserFragment
            __typename
          }
          __typename
        }
        __typename
      }
    `;
  }

  // 格式化时间
  formatTimeAgo(timeStr) {
    if (!timeStr) return '未知时间';
    const date = new Date(timeStr);
    const now = new Date();
    const diff = now - date;
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor(diff / (1000 * 60));
    
    if (days > 0) return `${days}天前`;
    if (hours > 0) return `${hours}小时前`;
    if (minutes > 0) return `${minutes}分钟前`;
    return '刚刚';
  }

  // 获取帖子评论（兼容 Cookie 认证与 401 自动重试，错误向上抛出便于重试）
  async fetchPostComments(postId, postType = 'ORIGINAL_POST', limit = 20) {
    console.log('开始获取帖子评论:', { postId, postType, limit });

    const response = await this.authedFetch('https://api.ruguoapp.com/1.0/comments/listPrimary', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/plain, */*'
      },
      body: JSON.stringify({
        limit: limit,
        targetId: postId,
        targetType: postType,
        order: "LIKES"
      })
    });

    if (!response.ok) {
      throw new Error(`获取帖子评论失败: ${response.status}`);
    }

    const data = await response.json();

    if (data && Array.isArray(data.data)) {
      const comments = data.data
        .filter(comment => !comment.type || comment.type === 'COMMENT')
        .slice(0, limit)
        .map(comment => {
          return {
            id: comment.id,
            content: comment.content || '',
            likeCount: comment.likeCount || 0,
            user: {
              username: comment.user?.username || '匿名用户',
              screenName: comment.user?.screenName || '匿名用户',
              avatar: comment.user?.avatarImage?.smallPicUrl || comment.user?.avatarImage?.thumbnailUrl || comment.user?.avatarImage?.picUrl || ''
            },
            createdAt: comment.createdAt,
            pictures: comment.pictures || [],
            targetType: comment.targetType || postType,
            liked: comment.liked || false
          };
        });
      
      console.log(`解析后的热评 (${comments.length}条):`, postId);
      return comments;
    }

    return [];
  }

  async toggleCommentLike(commentId, targetType, isLiked) {
    const endpoint = isLiked ? 'unlike' : 'like';
    const apiUrl = `https://api.ruguoapp.com/1.0/comments/${endpoint}`;
    console.log(`${isLiked ? '取消点赞' : '点赞'}评论:`, { commentId, targetType });

    try {
        const response = await this.authedFetch(apiUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                id: commentId,
                targetType: targetType
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`请求失败: ${response.status} ${errorText}`);
        }

        const data = await response.json();
        console.log(`评论${endpoint}成功:`, data);
        return data;
    } catch (error) {
        console.error(`评论${endpoint}出错:`, error);
        throw error;
    }
  }

  // 分页获取当前登录用户的「我的收藏」
  async fetchMyCollectionsWithPagination(limit = 20, loadMoreKey = null) {
    const requestBody = { limit };
    if (loadMoreKey) {
      requestBody.loadMoreKey = loadMoreKey;
    }

    const response = await this.authedFetch('https://api.ruguoapp.com/1.0/collections/list', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/plain, */*'
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      throw new Error(`获取收藏列表失败: ${response.status}`);
    }

    const data = await response.json();
    const rawList = Array.isArray(data?.data) ? data.data : [];
    const posts = rawList
      .map((entry) => {
        const post = entry?.item && entry.item.id ? entry.item : entry;
        if (!post || !post.id) return null;
        return {
          id: post.id,
          content: post.content || '',
          pictures: post.pictures || [],
          createdAt: post.createdAt || post.collectedTime || entry?.collectedTime || new Date().toISOString(),
          actionTime: post.actionTime || post.createdAt,
          timeAgo: this.formatTimeAgo(post.createdAt || post.collectedTime),
          likeCount: post.likeCount || 0,
          commentCount: post.commentCount || 0,
          repostCount: post.repostCount || 0,
          shareCount: post.shareCount || 0,
          topic: post.topic
            ? {
                content: post.topic.content,
                id: post.topic.id
              }
            : null,
          urlsInText: post.urlsInText || [],
          linkInfo: post.linkInfo || null,
          type: post.type || (post.target ? 'REPOST' : 'ORIGINAL_POST'),
          repostTarget: post.target || null,
          user: post.user || null
        };
      })
      .filter(Boolean);

    const nextLoadMoreKey = data?.loadMoreKey || null;
    const hasMore =
      data?.hasMore !== undefined
        ? Boolean(data.hasMore)
        : Boolean(nextLoadMoreKey && posts.length > 0);

    return {
      posts,
      hasMore,
      nextLoadMoreKey
    };
  }

  // 标准化单条帖子详情（兼容 REST 原帖/转发/回答及嵌套 target）
  normalizePostDetail(raw, depth = 0) {
    if (!raw || typeof raw !== 'object') return null;
    const post = raw.data && raw.data.id ? raw.data : raw.item && raw.item.id ? raw.item : raw;
    if (!post.id) return null;

    const rawUser = post.user || null;
    const avatar =
      rawUser?.avatarImage?.smallPicUrl ||
      rawUser?.avatarImage?.thumbnailUrl ||
      rawUser?.avatarImage?.picUrl ||
      rawUser?.profileImageUrl ||
      rawUser?.avatar ||
      '';

    const pictures = Array.isArray(post.pictures)
      ? post.pictures
          .filter((p) => p && (p.picUrl || p.thumbnailUrl || p.middlePicUrl || p.smallPicUrl))
          .slice(0, 9)
          .map((p) => ({
            picUrl: p.picUrl || p.middlePicUrl || p.thumbnailUrl || p.smallPicUrl || '',
            thumbnailUrl: p.thumbnailUrl || p.smallPicUrl || p.middlePicUrl || p.picUrl || '',
            middlePicUrl: p.middlePicUrl || p.picUrl || p.thumbnailUrl || '',
            width: p.width || 0,
            height: p.height || 0
          }))
      : [];

    const repostTarget =
      depth < 2 && (post.target || post.repostTarget)
        ? this.normalizePostDetail(post.target || post.repostTarget, depth + 1)
        : null;

    return {
      id: post.id,
      type: post.type || (repostTarget ? 'REPOST' : 'ORIGINAL_POST'),
      username: rawUser?.username || post.username || '',
      user: rawUser
        ? {
            username: rawUser.username || '',
            screenName: rawUser.screenName || rawUser.username || '未知用户',
            briefIntro: rawUser.briefIntro || rawUser.bio || '',
            avatar,
            isVerified: Boolean(rawUser.isVerified),
            verifyMessage: rawUser.verifyMessage || ''
          }
        : null,
      content: post.content || '',
      pictures,
      topic: post.topic
        ? {
            id: post.topic.id || '',
            content: post.topic.content || ''
          }
        : null,
      linkInfo: post.linkInfo
        ? {
            title: post.linkInfo.title || '',
            linkUrl: post.linkInfo.linkUrl || post.linkInfo.originalLinkUrl || '',
            originalLinkUrl: post.linkInfo.originalLinkUrl || post.linkInfo.linkUrl || '',
            pictureUrl: post.linkInfo.pictureUrl || '',
            source: post.linkInfo.source || '',
            abstract: post.linkInfo.abstract || post.linkInfo.description || ''
          }
        : null,
      video: post.video
        ? {
            title: post.video.title || '',
            type: post.video.type || '',
            picUrl: post.video.image?.picUrl || post.video.picUrl || ''
          }
        : null,
      audio: post.audio
        ? {
            title: post.audio.title || '',
            author: post.audio.author || '',
            picUrl: post.audio.image?.picUrl || post.audio.picUrl || ''
          }
        : null,
      urlsInText: Array.isArray(post.urlsInText) ? post.urlsInText : [],
      repostTarget,
      createdAt: post.createdAt || post.actionTime || '',
      likeCount: typeof post.likeCount === 'number' ? post.likeCount : 0,
      commentCount: typeof post.commentCount === 'number' ? post.commentCount : 0,
      repostCount: typeof post.repostCount === 'number' ? post.repostCount : 0,
      shareCount: typeof post.shareCount === 'number' ? post.shareCount : 0
    };
  }

  // 获取单条帖子的完整详情（带短时缓存与并发去重，支持原帖/转发/问答自动兜底）
  async fetchPostDetail(postId, postType = 'ORIGINAL_POST') {
    if (!postId) return null;
    const cacheKey = `${postType || 'ORIGINAL_POST'}_${postId}`;
    const now = Date.now();
    const cached = ApiService.postDetailCache.get(cacheKey);
    if (cached && now - cached.timestamp < 5 * 60 * 1000) {
      return cached.detail;
    }

    if (ApiService.inFlightPostDetails.has(cacheKey)) {
      return ApiService.inFlightPostDetails.get(cacheKey);
    }

    const endpointMap = {
      REPOST: ['reposts/get', 'originalPosts/get'],
      ANSWER: ['answers/get', 'originalPosts/get'],
      QUESTION: ['questions/get', 'originalPosts/get'],
      ORIGINAL_POST: ['originalPosts/get', 'reposts/get']
    };
    const endpoints = endpointMap[postType] || endpointMap.ORIGINAL_POST;

    const promise = (async () => {
      try {
        for (const ep of endpoints) {
          try {
            const url = `https://api.ruguoapp.com/1.0/${ep}?id=${encodeURIComponent(postId)}`;
            const response = await this.authedFetch(url, {
              method: 'GET',
              headers: {
                Accept: 'application/json, text/plain, */*'
              }
            });
            if (!response.ok) continue;
            const json = await response.json();
            const detail = this.normalizePostDetail(json);
            if (detail) {
              ApiService.postDetailCache.set(cacheKey, { timestamp: Date.now(), detail });
              return detail;
            }
          } catch (e) {
            // 尝试下一个端点
          }
        }
        return null;
      } finally {
        ApiService.inFlightPostDetails.delete(cacheKey);
      }
    })();

    ApiService.inFlightPostDetails.set(cacheKey, promise);
    return promise;
  }
}

// 静态共享状态（所有 ApiService 实例复用拦截到的 Token 与用户帖子缓存）
ApiService.capturedToken = null;
ApiService.capturedRefreshToken = null;
ApiService.inFlightTokenRefresh = null;
ApiService.userPostsCache = new Map();
ApiService.inFlightUserPosts = new Map();
ApiService.postDetailCache = new Map();
ApiService.inFlightPostDetails = new Map();

if (typeof window !== 'undefined') {
  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    if (event.data?.source !== 'jike-plus-interceptor') return;
    if (event.data.type === 'AUTH_TOKEN' && event.data.token) {
      ApiService.saveCapturedAccessToken(event.data.token);
    } else if (event.data.type === 'REFRESH_TOKEN' && event.data.token) {
      ApiService.saveCapturedRefreshToken(event.data.token);
    }
  });
  try {
    window.postMessage(
      { source: 'jike-plus-content', type: 'REQUEST_INTERCEPTED_DATA' },
      window.location.origin
    );
  } catch (e) {
    // 忽略异常
  }
}

// 导出模块
window.ApiService = ApiService; 