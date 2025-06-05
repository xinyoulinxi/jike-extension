/**
 * API服务模块
 * 负责与即刻API的交互，包括用户数据获取和关注操作
 */

class ApiService {
  constructor() {
    this.cache = new Map();
    this.currentRequest = null;
  }

  // 获取认证头信息
  async getAuthHeaders() {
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
    if (user.avatarImage && user.avatarImage.picUrl) {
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

  // 关注/取消关注用户
  async followUser(uid, isCurrentlyFollowing) {
    const authHeaders = await this.getAuthHeaders();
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
    
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`${response.status}: ${errorText}`);
    }
    
    return await response.json();
  }
}

// 导出模块
window.ApiService = ApiService; 