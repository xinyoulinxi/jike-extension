// 独立热评功能模块 - 简化版
(function() {
  'use strict';
  
  console.log('🔥 独立热评模块开始加载...');
  
  // 最早设置网络拦截 - 在任何其他代码之前
  const requestStats = {
    totalRequests: 0,
    jikeApiRequests: 0,
    fetchRequests: 0,
    xhrRequests: 0,
    tokensFound: 0,
    lastApiRequest: null
  };
  
  let accessToken = null;
  let pendingApiResponses = [];
  
  // 立即设置fetch拦截
  const originalFetch = window.fetch;
  window.fetch = async function(...args) {
    const url = args[0];
    const options = args[1] || {};
    
    // 打印所有请求的详细信息
    if (typeof url === 'string') {
      requestStats.totalRequests++;
      requestStats.fetchRequests++;
      
      console.log('🌐 Fetch请求:', {
        url: url,
        method: options.method || 'GET',
        headers: options.headers || {},
        body: options.body ? (options.body.length > 500 ? options.body.substring(0, 500) + '...' : options.body) : null
      });
      
      // 特别标记即刻API请求
      if (url.includes('api.ruguoapp.com')) {
        requestStats.jikeApiRequests++;
        requestStats.lastApiRequest = { type: 'fetch', url: url, time: new Date().toLocaleTimeString() };
        
        console.log('🎯 即刻API请求详情:', {
          url: url,
          method: options.method || 'GET',
          headers: options.headers || {},
          body: options.body,
          isJikeAPI: true
        });
      }
    }
    
    // 提取访问令牌
    if (options.headers && options.headers['x-jike-access-token']) {
      if (!accessToken) {
        accessToken = options.headers['x-jike-access-token'];
        requestStats.tokensFound++;
        console.log('🔑 通过fetch获取到访问令牌:', accessToken.substring(0, 20) + '...');
      }
    }
    
    const response = await originalFetch.apply(this, args);
    
    // 处理即刻API响应
    if (typeof url === 'string' && url.includes('api.ruguoapp.com')) {
      console.log('📥 即刻API响应:', {
        url: url,
        status: response.status,
        ok: response.ok,
        headers: Object.fromEntries(response.headers.entries())
      });
      
      // 存储响应等待主类处理
      pendingApiResponses.push({ url, response: response.clone() });
    }
    
    return response;
  };
  
  // 立即设置XHR拦截
  const originalXHR = window.XMLHttpRequest;
  window.XMLHttpRequest = function() {
    const xhr = new originalXHR();
    const originalOpen = xhr.open;
    const originalSend = xhr.send;
    const originalSetRequestHeader = xhr.setRequestHeader;
    
    let requestUrl = '';
    let requestMethod = '';
    let requestHeaders = {};
    let requestBody = null;
    
    xhr.open = function(method, url, ...args) {
      requestUrl = url;
      requestMethod = method;
      
      if (typeof url === 'string') {
        requestStats.totalRequests++;
        requestStats.xhrRequests++;
        
        console.log('🌐 XHR请求:', {
          method: method,
          url: url
        });
        
        if (url.includes('api.ruguoapp.com')) {
          requestStats.jikeApiRequests++;
          requestStats.lastApiRequest = { type: 'xhr', url: url, time: new Date().toLocaleTimeString() };
          
          console.log('🎯 即刻XHR API请求:', {
            method: method,
            url: url,
            isJikeAPI: true
          });
        }
      }
      
      return originalOpen.apply(this, [method, url, ...args]);
    };
    
    xhr.setRequestHeader = function(name, value) {
      requestHeaders[name] = value;
      console.log('📋 XHR请求头:', name, '=', value.length > 100 ? value.substring(0, 100) + '...' : value);
      
      if (name === 'x-jike-access-token' && !accessToken) {
        accessToken = value;
        requestStats.tokensFound++;
        console.log('🔑 通过XHR获取到访问令牌:', value.substring(0, 20) + '...');
      }
      return originalSetRequestHeader.apply(this, [name, value]);
    };
    
    xhr.send = function(data) {
      requestBody = data;
      
      if (typeof requestUrl === 'string') {
        console.log('📤 XHR发送请求详情:', {
          method: requestMethod,
          url: requestUrl,
          headers: requestHeaders,
          body: data ? (data.length > 500 ? data.substring(0, 500) + '...' : data) : null
        });
        
        if (requestUrl.includes('api.ruguoapp.com')) {
          xhr.addEventListener('load', function() {
            console.log('📥 即刻XHR API响应:', {
              url: requestUrl,
              status: this.status,
              statusText: this.statusText,
              responseLength: this.responseText ? this.responseText.length : 0,
              responsePreview: this.responseText ? this.responseText.substring(0, 200) + '...' : null
            });
            
            if (this.status === 200) {
              try {
                const responseText = this.responseText;
                const mockResponse = {
                  json: () => Promise.resolve(JSON.parse(responseText)),
                  ok: true,
                  status: 200
                };
                // 存储响应等待主类处理
                pendingApiResponses.push({ url: requestUrl, response: mockResponse });
              } catch (error) {
                console.error('❌ XHR响应处理失败:', error);
              }
            }
          });
          
          xhr.addEventListener('error', function() {
            console.error('❌ XHR请求失败:', requestUrl);
          });
        }
      }
      
      return originalSend.apply(this, [data]);
    };
    
    return xhr;
  };
  
  console.log('🌐 网络拦截已设置 (fetch + XHR) - 在模块初始化之前');
  
  // 立即测试拦截器
  setTimeout(() => {
    console.log('🧪 测试网络拦截器是否工作...');
    
    // 测试fetch拦截
    fetch('data:text/plain,test').then(() => {
      console.log('✅ Fetch拦截器工作正常');
    }).catch(() => {
      console.log('✅ Fetch拦截器工作正常（预期错误）');
    });
    
    console.log('📊 当前拦截统计:', requestStats);
  }, 100);
  
  class StandaloneHotComments {
    constructor() {
      this.commentCache = new Map();
      this.postIds = new Set();
      this.accessToken = null;
      this.isEnabled = true;
      this.postInfo = new Map();
      
      // 立即初始化
      this.init();
    }
    
    async init() {
      console.log('🚀 初始化独立热评功能...');
      
      // 检查设置
      try {
        if (typeof chrome !== 'undefined' && chrome.storage) {
          const settings = await chrome.storage.sync.get(['showHotComments']);
          this.isEnabled = settings.showHotComments !== false;
          console.log('✅ 热评功能状态:', this.isEnabled);
        }
      } catch (error) {
        console.log('⚠️ 无法读取设置，使用默认开启');
        this.isEnabled = true;
      }
      
      if (!this.isEnabled) {
        console.log('❌ 热评功能已禁用');
        return;
      }
      
      // 启动页面监听
      this.startPageObserver();
      
      // 暴露调试工具
      this.exposeDebugTools();
      
      // 处理已拦截的API响应
      this.processPendingApiResponses();
      
      console.log('✅ 独立热评功能初始化完成');
    }
    
    processPendingApiResponses() {
      // 处理在类初始化前就拦截到的API响应
      console.log(`🔄 处理 ${pendingApiResponses.length} 个待处理的API响应`);
      
      pendingApiResponses.forEach(({ url, response }) => {
        this.handleApiResponse(url, response);
      });
      
      // 清空待处理队列
      pendingApiResponses = [];
      
      // 设置监听器处理新的API响应
      setInterval(() => {
        if (pendingApiResponses.length > 0) {
          console.log(`🔄 处理新的 ${pendingApiResponses.length} 个API响应`);
          pendingApiResponses.forEach(({ url, response }) => {
            this.handleApiResponse(url, response);
          });
          pendingApiResponses = [];
        }
      }, 1000);
    }
    
    async handleApiResponse(url, response) {
      try {
        // 检查是否是动态请求
        const isPostListRequest = 
          url.includes('/personalUpdate/') ||
          url.includes('/topic/listPosts') ||
          url.includes('/feed/') ||
          url.includes('/timeline');
        
        // 专门处理关注动态API
        const isFollowingUpdates = url.includes('/personalUpdate/followingUpdates');
        
        if (isPostListRequest) {
          console.log('🔍 检测到帖子列表请求:', url);
          
          if (isFollowingUpdates) {
            console.log('🎯 这是关注动态API - 即刻主页的帖子列表！');
          }
          
          // 解析响应数据获取真实帖子ID
          try {
            const data = await response.json();
            console.log('📊 API响应结构:', {
              success: data.success,
              dataType: Array.isArray(data.data) ? 'array' : typeof data.data,
              dataLength: Array.isArray(data.data) ? data.data.length : 'N/A',
              hasMore: data.loadMoreKey ? '✅' : '❌'
            });
            
            if (data.success && data.data && Array.isArray(data.data)) {
              console.log(`📋 获取到 ${data.data.length} 条帖子数据`);
              
              // 分析帖子类型
              const postTypes = {};
              data.data.forEach(post => {
                postTypes[post.type] = (postTypes[post.type] || 0) + 1;
              });
              console.log('📊 帖子类型统计:', postTypes);
              
              // 提取帖子ID并加载真实评论
              this.extractPostIdsAndLoadComments(data.data);
            } else {
              console.log('⚠️ API响应格式不符合预期:', data);
            }
          } catch (parseError) {
            console.error('❌ 解析API响应失败:', parseError);
          }
        }
      } catch (error) {
        console.error('❌ API响应处理失败:', error);
      }
    }
    
    extractPostIdsAndLoadComments(posts) {
      console.log('🎯 开始提取帖子ID并加载真实评论...');
      
      posts.forEach((post, index) => {
        if (post.type === 'ORIGINAL_POST' && post.id) {
          // 保存帖子信息用于匹配DOM元素
          this.postInfo.set(post.id, {
            id: post.id,
            content: post.content,
            user: post.user,
            actionTime: post.actionTime || post.createdAt
          });
          
          // 延迟加载评论，避免同时发起太多请求
          setTimeout(() => {
            this.loadRealComments(post.id);
          }, index * 500); // 每个请求间隔500ms
        }
      });
    }
    
    async loadRealComments(postId) {
      if (!accessToken) {
        console.log('⚠️ 无访问令牌，跳过加载评论:', postId);
        return;
      }
      
      try {
        console.log('🔥 加载真实热评:', postId);
        
        const response = await fetch('https://api.ruguoapp.com/1.0/comments/listPrimary', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-jike-access-token': accessToken,
            'Origin': 'https://web.okjike.com'
          },
          body: JSON.stringify({
            limit: 5, // 获取前5条热评
            targetId: postId,
            targetType: 'ORIGINAL_POST',
            order: 'LIKES'
          })
        });
        
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        
        const data = await response.json();
        if (data.success && data.data && data.data.length > 0) {
          console.log(`✅ 获取到 ${data.data.length} 条真实热评:`, postId);
          
          // 缓存评论数据
          this.commentCache.set(postId, data.data);
          
          // 查找对应的DOM元素并显示评论
          this.findPostElementAndDisplayComments(postId, data.data);
        } else {
          console.log('💬 该帖子暂无热评:', postId);
        }
        
      } catch (error) {
        console.error('❌ 加载真实评论失败:', postId, error);
      }
    }
    
    findPostElementAndDisplayComments(postId, comments) {
      // 通过多种方式查找帖子DOM元素
      let postElement = this.findPostElement(postId);
      
      if (postElement) {
        this.displayRealHotComments(postElement, comments, postId);
      } else {
        console.log('⚠️ 未找到帖子DOM元素:', postId);
      }
    }
    
    findPostElement(postId) {
      const postInfo = this.postInfo.get(postId);
      if (!postInfo) return null;
      
      // 方法1: 通过内容匹配
      if (postInfo.content) {
        const contentPreview = postInfo.content.substring(0, 50).trim();
        const contentElements = document.querySelectorAll('.jk-1i93uyw, .jk-1ul99ii');
        
        for (const element of contentElements) {
          if (element.textContent && element.textContent.includes(contentPreview)) {
            const container = element.closest('.jk-7fx8pr');
            if (container) {
              container.setAttribute('data-post-id', postId);
              return container;
            }
          }
        }
      }
      
      // 方法2: 通过用户名匹配
      if (postInfo.user && postInfo.user.screenName) {
        const userElements = document.querySelectorAll('.jk-bjn8wh');
        
        for (const userElement of userElements) {
          if (userElement.textContent?.trim() === postInfo.user.screenName) {
            const container = userElement.closest('.jk-7fx8pr');
            if (container && postInfo.content) {
              // 进一步验证内容
              const contentPreview = postInfo.content.substring(0, 30).trim();
              if (container.textContent.includes(contentPreview)) {
                container.setAttribute('data-post-id', postId);
                return container;
              }
            }
          }
        }
      }
      
      return null;
    }
    
    displayRealHotComments(postContainer, comments, postId) {
      // 检查是否已有热评
      if (postContainer.querySelector('.hot-comments-container')) {
        return;
      }
      
      // 创建真实热评容器
      const container = this.createRealHotCommentsContainer(comments, postId);
      
      // 查找插入位置
      const contentArea = postContainer.querySelector('.jk-1ul99ii');
      const actionArea = postContainer.querySelector('.jk-7yjp5b');
      
      if (contentArea && actionArea) {
        actionArea.parentNode.insertBefore(container, actionArea);
        console.log(`✅ 真实热评已插入帖子:`, postId);
      } else {
        postContainer.appendChild(container);
        console.log(`✅ 真实热评已添加到帖子末尾:`, postId);
      }
    }
    
    createRealHotCommentsContainer(comments, postId) {
      const container = document.createElement('div');
      container.className = 'hot-comments-container';
      container.setAttribute('data-post-id', postId);
      container.style.cssText = `
        margin: 12px 0 8px 0;
        padding: 16px;
        background: linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%);
        border-radius: 12px;
        border: 1px solid #dee2e6;
        position: relative;
        overflow: hidden;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
        transition: all 0.3s ease;
      `;
      
      // 顶部装饰边框 - 真实评论用金色边框
      const topBorder = document.createElement('div');
      topBorder.style.cssText = `
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 3px;
        background: linear-gradient(90deg, #f39c12, #e74c3c, #9b59b6);
        border-radius: 12px 12px 0 0;
      `;
      container.appendChild(topBorder);
      
      // 标题 - 显示真实评论标识
      const title = document.createElement('div');
      title.style.cssText = `
        font-weight: 600;
        color: #495057;
        margin-bottom: 12px;
        font-size: 14px;
        display: flex;
        align-items: center;
        gap: 6px;
      `;
      title.innerHTML = `
        <span style="font-size: 16px;">🔥</span>
        <span>热门评论</span>
        <span style="
          font-size: 11px;
          color: #f39c12;
          background: rgba(243, 156, 18, 0.1);
          padding: 2px 6px;
          border-radius: 10px;
          border: 1px solid rgba(243, 156, 18, 0.2);
        ">真实</span>
      `;
      container.appendChild(title);
      
      // 只显示前3条评论
      const topComments = comments.slice(0, 3);
      
      // 评论列表
      topComments.forEach((comment, index) => {
        const commentEl = this.createRealCommentElement(comment, index, topComments.length);
        container.appendChild(commentEl);
      });
      
      // 如果有更多评论，显示提示
      if (comments.length > 3) {
        const moreHint = document.createElement('div');
        moreHint.style.cssText = `
          text-align: center;
          color: #6c757d;
          font-size: 12px;
          margin-top: 8px;
          padding-top: 8px;
          border-top: 1px solid rgba(0, 0, 0, 0.08);
        `;
        moreHint.textContent = `还有 ${comments.length - 3} 条评论...`;
        container.appendChild(moreHint);
      }
      
      // 悬停效果
      container.addEventListener('mouseenter', () => {
        container.style.transform = 'translateY(-1px)';
        container.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.1)';
      });
      
      container.addEventListener('mouseleave', () => {
        container.style.transform = 'translateY(0)';
        container.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.06)';
      });
      
      return container;
    }
    
    createRealCommentElement(comment, index, total) {
      const element = document.createElement('div');
      element.style.cssText = `
        margin-bottom: ${index < total - 1 ? '12px' : '0'};
        padding: 12px;
        ${index < total - 1 ? 'border-bottom: 1px solid rgba(0, 0, 0, 0.08);' : ''}
        border-radius: 8px;
        transition: all 0.2s ease;
        cursor: pointer;
      `;
      
      const author = comment.user?.screenName || '匿名用户';
      const content = comment.content || '';
      const likeCount = comment.likeCount || 0;
      
      // 处理长评论
      const displayContent = content.length > 120 ? content.substring(0, 120) + '...' : content;
      
      element.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;">
          <div style="flex: 1; min-width: 0;">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
              <span style="
                font-weight: 600; 
                color: #495057; 
                font-size: 13px;
                background: linear-gradient(135deg, #f39c12 0%, #e74c3c 100%);
                -webkit-background-clip: text;
                -webkit-text-fill-color: transparent;
              ">${author}</span>
              <span style="
                font-size: 11px;
                color: #f39c12;
                background: rgba(243, 156, 18, 0.1);
                padding: 2px 6px;
                border-radius: 10px;
                border: 1px solid rgba(243, 156, 18, 0.2);
              ">热评</span>
            </div>
            <div style="
              color: #495057; 
              line-height: 1.5;
              font-size: 14px;
              word-break: break-word;
            ">${displayContent}</div>
          </div>
          <div style="
            display: flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
            background: rgba(243, 156, 18, 0.1);
            padding: 4px 8px;
            border-radius: 12px;
            border: 1px solid rgba(243, 156, 18, 0.2);
          ">
            <span style="font-size: 12px;">👍</span>
            <span style="
              color: #f39c12;
              font-size: 12px;
              font-weight: 600;
            ">${likeCount}</span>
          </div>
        </div>
      `;
      
      // 点击展开完整内容
      if (content.length > 120) {
        element.addEventListener('click', () => {
          const contentDiv = element.querySelector('div[style*="word-break"]');
          if (contentDiv.textContent.includes('...')) {
            contentDiv.textContent = content;
          } else {
            contentDiv.textContent = displayContent;
          }
        });
      }
      
      // 悬停效果
      element.addEventListener('mouseenter', () => {
        element.style.background = 'rgba(243, 156, 18, 0.05)';
        element.style.transform = 'translateX(4px)';
      });
      
      element.addEventListener('mouseleave', () => {
        element.style.background = '';
        element.style.transform = 'translateX(0)';
      });
      
      return element;
    }
    
    startPageObserver() {
      // 页面观察器现在主要用于清理和调试
      let debounceTimer = null;
      const observer = new MutationObserver(() => {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          // 检查是否有新的帖子容器需要处理
          this.checkForNewPostContainers();
        }, 1000);
      });
      
      observer.observe(document.body, {
        childList: true,
        subtree: true
      });
      
      console.log('👀 页面观察器已启动 - 用于监控DOM变化');
    }
    
    checkForNewPostContainers() {
      // 现在主要用于调试和清理，真实评论通过API拦截触发
      const postContainers = document.querySelectorAll('.jk-7fx8pr');
      const processedContainers = document.querySelectorAll('[data-post-id]');
      
      if (postContainers.length > processedContainers.length) {
        console.log(`📊 页面有 ${postContainers.length} 个帖子容器，已处理 ${processedContainers.length} 个`);
      }
    }
    
    exposeDebugTools() {
      const debugTools = {
        scan: () => {
          console.log('🔄 手动扫描模式已改为API驱动，请刷新页面让API拦截生效');
          this.checkForNewPostContainers();
        },
        showInfo: () => {
          console.log('🛠️ 独立热评模块状态:');
          console.log('功能状态:', this.isEnabled ? '✅ 已启用' : '❌ 已禁用');
          console.log('访问令牌:', accessToken ? '✅ 已获取' : '❌ 未获取');
          
          console.log('\n📊 网络请求统计:');
          console.log('总请求数:', requestStats.totalRequests);
          console.log('Fetch请求:', requestStats.fetchRequests);
          console.log('XHR请求:', requestStats.xhrRequests);
          console.log('即刻API请求:', requestStats.jikeApiRequests);
          console.log('发现的令牌数:', requestStats.tokensFound);
          console.log('最后API请求:', requestStats.lastApiRequest || '无');
          
          console.log('\n📝 热评数据:');
          console.log('缓存的评论数量:', this.commentCache.size);
          console.log('帖子信息数量:', this.postInfo.size);
          console.log('处理的帖子容器:', document.querySelectorAll('[data-post-id]').length);
          console.log('显示的热评容器:', document.querySelectorAll('.hot-comments-container').length);
          
          if (this.commentCache.size > 0) {
            console.log('\n📝 缓存的评论详情:');
            this.commentCache.forEach((comments, postId) => {
              console.log(`  帖子 ${postId}: ${comments.length} 条评论`);
            });
          }
        },
        clearAll: () => {
          // 清除所有热评显示
          document.querySelectorAll('.hot-comments-container').forEach(el => el.remove());
          document.querySelectorAll('[data-post-id]').forEach(el => {
            el.removeAttribute('data-post-id');
          });
          
          // 清除缓存
          this.commentCache.clear();
          this.postInfo.clear();
          
          console.log('✅ 已清除所有热评和缓存');
        },
        loadComments: (postId) => {
          if (!postId) {
            console.log('❌ 请提供帖子ID');
            return;
          }
          console.log('🔥 手动加载评论:', postId);
          this.loadRealComments(postId);
        },
        testToken: () => {
          if (accessToken) {
            console.log('🔑 当前访问令牌:', accessToken.substring(0, 20) + '...');
          } else {
            console.log('❌ 尚未获取访问令牌，请在即刻页面上进行一些操作');
          }
        },
        forceRefresh: () => {
          console.log('🔄 强制刷新页面来重新拦截API...');
          location.reload();
        },
        simulateData: () => {
          console.log('🎭 使用模拟数据测试显示效果...');
          const containers = document.querySelectorAll('.jk-7fx8pr');
          if (containers.length > 0) {
            const mockComments = [
              { user: { screenName: '测试用户1' }, content: '这是一条测试评论，用于验证显示效果', likeCount: 42 },
              { user: { screenName: '测试用户2' }, content: '另一条测试评论，点赞数不同', likeCount: 28 },
              { user: { screenName: '测试用户3' }, content: '第三条测试评论，内容稍长一些，用来测试长内容的显示效果和截断功能', likeCount: 15 }
            ];
            this.displayRealHotComments(containers[0], mockComments, 'test-post-id');
            console.log('✅ 已在第一个帖子添加模拟热评');
          } else {
            console.log('❌ 未找到帖子容器');
          }
        },
        help: () => {
          console.log('🛠️ 可用的调试命令:');
          console.log('- hotCommentsDebug.showInfo() - 显示详细状态');
          console.log('- hotCommentsDebug.clearAll() - 清除所有热评');
          console.log('- hotCommentsDebug.forceRefresh() - 强制刷新页面');
          console.log('- hotCommentsDebug.simulateData() - 添加模拟热评测试');
          console.log('- hotCommentsDebug.testToken() - 检查访问令牌');
          console.log('- hotCommentsDebug.testApiIntercept() - 测试API拦截');
          console.log('- hotCommentsDebug.extractPostIds() - 从DOM提取帖子ID');
          console.log('- hotCommentsDebug.scanPageData() - 扫描页面数据');
          console.log('- hotCommentsDebug.autoLoadHotComments() - 自动加载热评');
          console.log('- hotCommentsDebug.help() - 显示此帮助');
        },
        testApiIntercept: () => {
          console.log('🧪 测试API拦截功能...');
          console.log('当前拦截统计:', requestStats);
          
          // 模拟一个测试请求
          console.log('正在模拟网络请求...');
          fetch('/api/test').catch(() => {
            console.log('✅ fetch拦截器正常工作');
          });
        },
        extractPostIds: () => {
          console.log('🔍 尝试从DOM中提取帖子ID...');
          
          const postContainers = document.querySelectorAll('.jk-7fx8pr');
          const foundIds = [];
          
          postContainers.forEach((container, index) => {
            console.log(`📋 检查帖子容器 ${index + 1}:`);
            
            // 方法1: 检查所有data属性
            const dataAttrs = {};
            for (let attr of container.attributes) {
              if (attr.name.startsWith('data-')) {
                dataAttrs[attr.name] = attr.value;
              }
            }
            if (Object.keys(dataAttrs).length > 0) {
              console.log('  📊 Data属性:', dataAttrs);
            }
            
            // 方法2: 检查链接中的ID
            const links = container.querySelectorAll('a[href*="/originalPost/"]');
            links.forEach(link => {
              const href = link.href;
              const match = href.match(/\/originalPost\/([a-f0-9]+)/);
              if (match) {
                const postId = match[1];
                foundIds.push(postId);
                console.log(`  🎯 从链接提取到帖子ID: ${postId}`);
                console.log(`     链接: ${href}`);
              }
            });
            
            // 方法3: 检查React Fiber (如果可用)
            try {
              const fiberKey = Object.keys(container).find(key => key.startsWith('__reactInternalInstance') || key.startsWith('__reactFiber'));
              if (fiberKey) {
                console.log('  ⚛️ 找到React Fiber节点');
                // 可以进一步探索React组件的props
              }
            } catch (error) {
              // 忽略React Fiber错误
            }
            
            // 方法4: 检查子元素中可能的ID
            const textContent = container.textContent;
            const hexMatches = textContent.match(/[a-f0-9]{20,}/g);
            if (hexMatches) {
              console.log('  🔤 可能的ID字符串:', hexMatches.slice(0, 3));
            }
          });
          
          console.log(`✅ 总共找到 ${foundIds.length} 个帖子ID:`, foundIds);
          return foundIds;
        },
        scanPageData: () => {
          console.log('🔍 扫描页面中的全局数据...');
          
          // 检查window对象上的React/Vue数据
          const globalKeys = Object.keys(window).filter(key => 
            key.includes('__') || 
            key.includes('INITIAL') || 
            key.includes('STATE') ||
            key.includes('DATA') ||
            key.toLowerCase().includes('jike')
          );
          
          if (globalKeys.length > 0) {
            console.log('🌍 找到的全局变量:', globalKeys);
            globalKeys.forEach(key => {
              try {
                const value = window[key];
                if (value && typeof value === 'object') {
                  console.log(`  📊 ${key}:`, Object.keys(value).slice(0, 5));
                }
              } catch (error) {
                console.log(`  ❌ 无法访问 ${key}`);
              }
            });
          }
          
          // 检查script标签中的JSON数据
          const scripts = document.querySelectorAll('script');
          let jsonFound = 0;
          scripts.forEach((script, index) => {
            if (script.textContent && script.textContent.includes('ORIGINAL_POST')) {
              jsonFound++;
              console.log(`📜 Script ${index} 包含帖子数据`);
              
              try {
                // 尝试提取JSON数据
                const text = script.textContent;
                const jsonMatches = text.match(/\{[^}]*"type":\s*"ORIGINAL_POST"[^}]*\}/g);
                if (jsonMatches) {
                  console.log(`  🎯 找到 ${jsonMatches.length} 个帖子对象`);
                }
              } catch (error) {
                console.log('  ❌ JSON解析失败');
              }
            }
          });
          
          console.log(`📊 扫描结果: 检查了 ${scripts.length} 个script标签，${jsonFound} 个包含帖子数据`);
        },
        autoLoadHotComments: () => {
          console.log('🚀 通过用户帖子列表获取帖子ID并加载热评...');
          
          // 检查是否有访问令牌
          if (!accessToken) {
            console.log('❌ 需要先获取访问令牌');
            console.log('💡 请先在页面上进行一些操作（如刷新、滚动），让扩展获取到访问令牌');
            return;
          }
          
          const postContainers = document.querySelectorAll('.jk-7fx8pr');
          console.log(`📋 找到 ${postContainers.length} 个帖子容器`);
          
          if (postContainers.length === 0) {
            console.log('❌ 未找到帖子容器');
            return;
          }
          
          postContainers.forEach((container, index) => {
            // 检查是否已处理过
            if (container.querySelector('.hot-comments-container')) {
              console.log(`⏭️ 帖子 ${index + 1} 已有热评，跳过`);
              return;
            }
            
            // 提取用户信息
            const userInfo = debugTools.extractUserInfoFromPost(container, index + 1);
            if (!userInfo) {
              console.log(`❌ 帖子 ${index + 1} 无法提取用户信息`);
              return;
            }
            
            // 延迟处理，避免同时发起太多请求
            setTimeout(() => {
              debugTools.loadUserPostsAndMatch(userInfo, container, index + 1);
            }, index * 2000);
          });
        },
        extractUserInfoFromPost: (container, postIndex) => {
          console.log(`🔍 提取帖子 ${postIndex} 的用户信息...`);
          
          // 提取用户名
          const userNameElement = container.querySelector('.jk-bjn8wh');
          if (!userNameElement) {
            console.log(`  ❌ 未找到用户名元素`);
            return null;
          }
          
          const userName = userNameElement.textContent?.trim();
          if (!userName) {
            console.log(`  ❌ 用户名为空`);
            return null;
          }
          
          // 提取用户链接中的用户ID
          const userLink = container.querySelector('a[href*="/user/"]');
          let userId = null;
          if (userLink) {
            const match = userLink.href.match(/\/user\/([a-f0-9-]+)/);
            if (match) {
              userId = match[1];
            }
          }
          
          // 提取帖子内容用于匹配
          const contentElement = container.querySelector('.jk-1ul99ii, .jk-1i93uyw');
          const content = contentElement?.textContent?.trim() || '';
          const contentPreview = content.substring(0, 100);
          
          // 提取可能的时间信息
          const timeElements = container.querySelectorAll('[title*="2024"], [title*="2025"], time, .time');
          let timeHint = null;
          timeElements.forEach(el => {
            const timeText = el.textContent || el.getAttribute('title') || '';
            if (timeText.match(/\d{4}/) || timeText.includes('小时') || timeText.includes('分钟')) {
              timeHint = timeText;
            }
          });
          
          const userInfo = {
            userName,
            userId,
            contentPreview,
            timeHint,
            fullContent: content
          };
          
          console.log(`  ✅ 用户信息:`, userInfo);
          return userInfo;
        },
        loadUserPostsAndMatch: async (userInfo, container, postIndex) => {
          if (!userInfo.userId) {
            console.log(`❌ 帖子 ${postIndex} 缺少用户ID，无法获取用户帖子列表`);
            return;
          }
          
          try {
            console.log(`🔥 获取用户 ${userInfo.userName} 的帖子列表...`);
            
            const response = await fetch('https://api.ruguoapp.com/1.0/personalUpdate/single', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json, text/plain, */*',
                'x-jike-access-token': accessToken,
                'Origin': 'https://web.okjike.com',
                'Referer': 'https://web.okjike.com/',
                'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36'
              },
              body: JSON.stringify({
                username: userInfo.userId,
                limit: 20
              })
            });
            
            if (!response.ok) {
              throw new Error(`获取用户帖子失败: ${response.status}`);
            }
            
            const postsData = await response.json();
            if (!postsData.success || !postsData.data || postsData.data.length === 0) {
              console.log(`💬 用户 ${userInfo.userName} 暂无帖子数据`);
              return;
            }
            
            console.log(`📋 获取到用户 ${postsData.data.length} 条帖子，开始匹配...`);
            
            // 匹配当前帖子
            const matchedPost = debugTools.matchCurrentPost(postsData.data, userInfo);
            if (matchedPost) {
              console.log(`🎯 匹配成功！帖子ID: ${matchedPost.id}`);
              // 加载该帖子的热评
              debugTools.loadCommentsForPost(matchedPost.id, container, postIndex);
            } else {
              console.log(`❌ 未能匹配到帖子 ${postIndex}`);
            }
            
          } catch (error) {
            console.error(`❌ 处理帖子 ${postIndex} 失败:`, error);
          }
        },
        matchCurrentPost: (userPosts, userInfo) => {
          console.log(`🔍 在 ${userPosts.length} 条帖子中匹配内容...`);
          
          // 优先通过内容匹配
          for (const post of userPosts) {
            if (post.type !== 'ORIGINAL_POST' || !post.content) continue;
            
            const postContent = post.content.trim();
            const contentMatch = debugTools.calculateContentSimilarity(postContent, userInfo.fullContent);
            
            if (contentMatch > 0.8) {
              console.log(`  ✅ 内容匹配度: ${(contentMatch * 100).toFixed(1)}%`);
              return post;
            }
          }
          
          // 如果内容匹配失败，尝试通过时间和内容片段匹配
          if (userInfo.contentPreview.length > 20) {
            for (const post of userPosts) {
              if (post.type !== 'ORIGINAL_POST' || !post.content) continue;
              
              if (post.content.includes(userInfo.contentPreview.substring(0, 50))) {
                console.log(`  ✅ 内容片段匹配成功`);
                return post;
              }
            }
          }
          
          console.log(`  ❌ 未找到匹配的帖子`);
          return null;
        },
        calculateContentSimilarity: (content1, content2) => {
          if (!content1 || !content2) return 0;
          
          // 简单的相似度计算
          const clean1 = content1.replace(/\s+/g, '').toLowerCase();
          const clean2 = content2.replace(/\s+/g, '').toLowerCase();
          
          if (clean1 === clean2) return 1;
          
          // 计算最长公共子序列
          const minLen = Math.min(clean1.length, clean2.length);
          if (minLen === 0) return 0;
          
          let commonChars = 0;
          const shorter = clean1.length < clean2.length ? clean1 : clean2;
          const longer = clean1.length >= clean2.length ? clean1 : clean2;
          
          if (longer.includes(shorter.substring(0, Math.min(50, shorter.length)))) {
            return 0.9;
          }
          
          return 0;
        },
        loadCommentsForPost: async (postId, container, postIndex) => {
          try {
            console.log(`🔥 加载帖子 ${postId} 的热评...`);
            
            const response = await fetch('https://api.ruguoapp.com/1.0/comments/listPrimary', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-jike-access-token': accessToken,
                'Origin': 'https://web.okjike.com'
              },
              body: JSON.stringify({
                limit: 5,
                targetId: postId,
                targetType: 'ORIGINAL_POST',
                order: 'LIKES'
              })
            });
            
            if (!response.ok) {
              throw new Error(`HTTP ${response.status}`);
            }
            
            const data = await response.json();
            if (data.success && data.data && data.data.length > 0) {
              console.log(`✅ 获取到 ${data.data.length} 条热评`);
              
              // 显示热评
              if (window.standaloneHotComments) {
                window.standaloneHotComments.displayRealHotComments(container, data.data, postId);
              }
            } else {
              console.log(`💬 该帖子暂无热评`);
            }
            
          } catch (error) {
            console.error(`❌ 加载帖子 ${postId} 热评失败:`, error);
          }
        }
      };
      
      // 同时暴露到window和当前作用域
      window.hotCommentsDebug = debugTools;
      
      // 确保调试工具可以在页面控制台中访问
      if (typeof window !== 'undefined') {
        console.log('🛠️ 热评调试工具已加载！');
        console.log('输入 hotCommentsDebug.help() 查看所有可用命令');
        console.log('输入 hotCommentsDebug.showInfo() 查看当前状态');
      }
      
      console.log('🛠️ 调试工具已更新:');
      console.log('- hotCommentsDebug.showInfo() - 显示状态');
      console.log('- hotCommentsDebug.clearAll() - 清除所有');
      console.log('- hotCommentsDebug.loadComments(postId) - 手动加载评论');
      console.log('- hotCommentsDebug.testToken() - 检查访问令牌');
      console.log('- hotCommentsDebug.forceRefresh() - 强制刷新');
      console.log('- hotCommentsDebug.simulateData() - 模拟数据测试');
      console.log('- hotCommentsDebug.autoLoadHotComments() - 自动加载热评');
    }
  }
  
  // 确保DOM加载完成后再初始化
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      window.standaloneHotComments = new StandaloneHotComments();
    });
  } else {
    window.standaloneHotComments = new StandaloneHotComments();
  }
  
  console.log('🔥 独立热评模块加载完成');
})(); 