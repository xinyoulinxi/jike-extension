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

  // 获取认证头信息（支持拦截到的 Token、localStorage 与 Cookie 兜底）
  async getAuthHeaders() {
    try {
      const authHeaders = {};
      let token = ApiService.capturedToken || null;

      if (!token && typeof localStorage !== 'undefined') {
        const localStorageKeys = [
          'JK_ACCESS_TOKEN',
          'x-jike-access-token',
          'access_token',
          'token',
          'auth_token'
        ];
        for (const key of localStorageKeys) {
          const val = localStorage.getItem(key);
          if (val) {
            token = val;
            break;
          }
        }
      }

      if (!token) {
        token =
          ApiService.getCookieValue('x-jike-access-token') ||
          ApiService.getCookieValue('JK_ACCESS_TOKEN') ||
          null;
      }

      if (token) {
        authHeaders['Authorization'] = `Bearer ${token}`;
        authHeaders['X-Jike-Access-Token'] = token;
      }

      return authHeaders;
    } catch (error) {
      console.error('获取认证信息失败:', error);
      return {};
    }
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
          
          const response = await fetch(apiUrl, {
            signal: controller.signal,
            method: 'GET',
            credentials: 'include',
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
    
    const response = await fetch(apiUrl, {
      method: 'POST',
      credentials: 'include',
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
        
        const headers = await this.getAuthHeaders();

        const response = await fetch('https://api.ruguoapp.com/1.0/personalUpdate/single', {
          method: 'POST',
          credentials: 'include',
          headers: {
            ...headers,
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
        console.error('获取用户帖子时出错 (REST):', error);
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

      const response = await fetch('https://api.ruguoapp.com/1.0/personalUpdate/single', {
        method: 'POST',
        credentials: 'include',
        headers: {
          ...headers,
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

  // 获取帖子评论（兼容 Cookie 认证，错误向上抛出便于重试）
  async fetchPostComments(postId, postType = 'ORIGINAL_POST', limit = 20) {
    console.log('开始获取帖子评论:', { postId, postType, limit });
    
    const headers = await this.getAuthHeaders();

    const response = await fetch('https://api.ruguoapp.com/1.0/comments/listPrimary', {
      method: 'POST',
      credentials: 'include',
      headers: {
        ...headers,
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
        const authHeaders = await this.getAuthHeaders();
        const response = await fetch(apiUrl, {
            method: 'POST',
            credentials: 'include',
            headers: {
                ...authHeaders,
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
}

// 静态共享状态（所有 ApiService 实例复用拦截到的 Token 与用户帖子缓存）
ApiService.capturedToken = null;
ApiService.userPostsCache = new Map();
ApiService.inFlightUserPosts = new Map();

if (typeof window !== 'undefined') {
  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    if (event.data?.source === 'jike-plus-interceptor' && event.data?.type === 'AUTH_TOKEN' && event.data.token) {
      ApiService.capturedToken = event.data.token;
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