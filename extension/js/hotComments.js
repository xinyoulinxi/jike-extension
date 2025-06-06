/**
 * 热评显示功能模块
 * 在即刻帖子下方显示热门评论
 */

class HotComments {
  constructor() {
    this.apiService = new ApiService();
    this.processedPosts = new Set();
    this.observer = null;
    this.settings = { loadCommentsByDefault: true };
    this.init();
  }

  async init() {
    await this.loadSettings();
    console.log('🔥 初始化热评功能, 设置:', this.settings);
    this.startObserver();
    this.processExistingPosts();
  }

  async loadSettings() {
    return new Promise(resolve => {
        chrome.storage.local.get(['loadCommentsByDefault'], (result) => {
            this.settings.loadCommentsByDefault = result.loadCommentsByDefault !== false;
            resolve();
        });
    });
  }

  // 启动DOM监听器
  startObserver() {
    this.observer = new MutationObserver((mutations) => {
      let shouldProcess = false;
      
      mutations.forEach((mutation) => {
        if (mutation.type === 'childList') {
          mutation.addedNodes.forEach((node) => {
            if (node.nodeType === Node.ELEMENT_NODE) {
              // 检查是否有新的帖子
              if (node.classList?.contains('jk-7fx8pr') || 
                  node.querySelector?.('.jk-7fx8pr')) {
                shouldProcess = true;
              }
            }
          });
        }
      });
      
      if (shouldProcess) {
        setTimeout(() => this.processExistingPosts(), 500);
      }
    });

    this.observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  // 处理现有帖子
  processExistingPosts() {
    const posts = document.querySelectorAll('.jk-7fx8pr');
    console.log(`发现 ${posts.length} 个帖子`);
    
    posts.forEach((post, index) => {
      if (!this.processedPosts.has(post)) {
        this.processedPosts.add(post);
        setTimeout(() => this.processPost(post), index * 200); // 分批处理，避免过载
      }
    });
  }

  // 处理单个帖子
  async processPost(postElement) {
    try {
      // 检查是否已有热评区域
      if (postElement.querySelector('.hot-comments-container')) {
        return;
      }

      // 获取评论数
      // 使用SVG的path来精确定位评论按钮
      const commentElement = postElement.querySelector('.jk-dbwa1i:has(svg > path[d^="M20.864"])');
      const commentCount = commentElement ? parseInt(commentElement.textContent.trim().match(/\d+$/)?.[0] || '0') : 0;

      if (commentCount === 0) {
        return;
      }

      // 获取帖子内容
      const contentElement = postElement.querySelector('.jk-1i93uyw, .jk-r803v3');
      const postContent = contentElement ? contentElement.textContent.trim() : '';

      if (!postContent) {
          console.log('未找到帖子内容，跳过');
          return;
      }

      // 获取用户信息
      const userLink = postElement.querySelector('a[href*="/u/"]');
      if (!userLink) {
        console.log('未找到用户链接，跳过该帖子');
        return;
      }
      const userHref = userLink.getAttribute('href');
      const userId = this.extractUserIdFromHref(userHref);
      if (!userId) {
        console.log('无法提取用户ID，跳过该帖子');
        return;
      }

      if (this.settings.loadCommentsByDefault) {
        // 添加热评容器并自动加载
        this.addHotCommentsContainer(postElement, userId, postContent);
      } else {
        // 只添加加载按钮
        this.addLoadCommentsButton(postElement, userId, postContent);
      }
      
    } catch (error) {
      console.error('处理帖子时出错:', error);
    }
  }

  // 从href中提取用户ID
  extractUserIdFromHref(href) {
    const match = href.match(/\/u\/([^\/\?]+)/);
    return match ? match[1] : null;
  }

  addLoadCommentsButton(postElement, userId, postContent) {
    const actionBar = postElement.querySelector('.jk-7yjp5b');
    if (!actionBar || actionBar.parentNode.querySelector('.load-comments-button-wrapper, .hot-comments-container')) {
        return;
    }

    const buttonWrapper = document.createElement('div');
    buttonWrapper.className = 'load-comments-button-wrapper';
    buttonWrapper.innerHTML = `<button class="load-comments-button">查看评论</button>`;
    
    actionBar.parentNode.insertBefore(buttonWrapper, actionBar.nextSibling);

    buttonWrapper.querySelector('.load-comments-button').addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        
        buttonWrapper.remove();
        
        this.addHotCommentsContainer(postElement, userId, postContent);
    }, { once: true });
  }

  // 添加热评容器
  addHotCommentsContainer(postElement, userId, postContent) {
    // 找到帖子底部的操作栏
    const actionBar = postElement.querySelector('.jk-7yjp5b');
    if (!actionBar) {
      console.log('未找到操作栏，跳过该帖子');
      return;
    }

    // 创建热评容器
    const hotCommentsContainer = document.createElement('div');
    hotCommentsContainer.className = 'hot-comments-container';
    hotCommentsContainer.innerHTML = `
      <div class="hot-comments-header">
        <span class="hot-comments-title">评论</span>
      </div>
      <div class="hot-comments-loading">
        <div class="loading-spinner"></div>
        <span>正在加载评论...</span>
      </div>
      <div class="hot-comments-list"></div>
    `;

    // 插入到操作栏之后
    actionBar.parentNode.insertBefore(hotCommentsContainer, actionBar.nextSibling);

    // 异步加载热评
    this.loadHotComments(hotCommentsContainer, userId, postContent);
  }

  // 加载热评
  async loadHotComments(container, userId, postContent, isRetry = false) {
    try {
      const loadingElement = container.querySelector('.hot-comments-loading');
      const listElement = container.querySelector('.hot-comments-list');
      
      const findPost = (posts, content) => {
        if (!posts || !content) return null;
        // 使用 startsWith 以处理"查看更多"的截断情况
        return posts.find(p => p.content.trim().startsWith(content));
      };
      
      const isOnUserPage = window.location.pathname.startsWith('/u/');
      let currentPost = null;

      if (isRetry) {
        console.log('重试: 尝试获取最近100条帖子...');
        const posts = await this.apiService.fetchUserPosts(userId, 100);
        currentPost = findPost(posts, postContent);
      } else if (isOnUserPage) {
        // 在用户个人主页，直接获取更多帖子以确保能找到
        console.log('在用户个人主页，尝试获取更多帖子...');
        const posts = await this.apiService.fetchUserPosts(userId, 100);
        currentPost = findPost(posts, postContent);
      } else {
        // 在其他页面（如首页feed），先尝试20条
        console.log('尝试获取最近20条帖子...');
        let posts = await this.apiService.fetchUserPosts(userId, 20);
        currentPost = findPost(posts, postContent);

        // 如果20条里没有，再尝试50条
        if (!currentPost) {
          console.log('最近20条未找到，尝试获取最近50条帖子...');
          posts = await this.apiService.fetchUserPosts(userId, 50);
          currentPost = findPost(posts, postContent);
        }
      }

      if (!currentPost) {
        if (isRetry) {
          loadingElement.innerHTML = `<span class="no-comments">扩大搜索范围后仍未找到该帖子。</span>`;
          loadingElement.style.display = 'flex';
        } else {
          console.log('无法在用户帖子中匹配到当前帖子, 显示重试按钮');
          this.showRetryForPost(container, userId, postContent);
        }
        return;
      }

      const comments = await this.apiService.fetchPostComments(currentPost.id, 20);

      // 隐藏加载动画
      loadingElement.style.display = 'none';

      if (comments && comments.length > 0) {
        this.renderComments(listElement, comments);
      } else {
        // 没有评论，显示提示信息
        this.showNoComments(container);
      }
    } catch (error) {
      console.error('加载热评时出错:', error);
      // 出错时显示错误信息
      this.showError(container, userId, postContent);
    }
  }

  // 渲染评论
  renderComments(listElement, comments) {
    listElement.innerHTML = comments.map(comment => `
      <div class="hot-comment-item">
        <div class="comment-user">
          <a href="/u/${comment.user.username}" target="_blank">
            <img class="comment-avatar" src="${comment.user.avatar}" alt="${comment.user.screenName}" onerror="this.src='data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjQiIGhlaWdodD0iMjQiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPGNpcmNsZSBjeD0iMTIiIGN5PSIxMiIgcj0iMTAiIGZpbGw9IiNmMGYwZjAiLz4KPHBhdGggZD0iTTEyIDEyYzIuMjA5IDAgNC0xLjc5MSA0LTRzLTEuNzkxLTQtNC00LTQgMS43OTEtNCA0IDEuNzkxIDQgNCA0eiIgZmlsbD0iI2NjYyIvPgo8cGF0aCBkPSJNNCAyMGMwLTQgMy42LTggOC04czggNCA4IDgiIGZpbGw9IiNjY2MiLz4KPC9zdmc+'">
          </a>
          <a href="/u/${comment.user.username}" target="_blank" class="comment-username">${comment.user.screenName}</a>
          <div class="comment-likes">
            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" width="16px" height="16px"><path d="M13.2 2.4c-1.848 0-3.383 3.813-4.526 6.076A.965.965 0 0 1 7.807 9H5.4A2.4 2.4 0 0 0 3 11.4V18a2.4 2.4 0 0 0 2.4 2.4h11.162a3.6 3.6 0 0 0 3.432-2.516l1.82-5.761A2.4 2.4 0 0 0 19.526 9h-3.554c-.732 0-1.215-.764-.984-1.46 1.11-3.336-.03-5.14-1.788-5.14ZM8.1 8.4v12" stroke="currentColor" stroke-width="1.8"></path></svg>
            <span>${comment.likeCount}</span>
          </div>
        </div>
        <div class="comment-content">${this.formatCommentContent(comment.content)}</div>
        ${comment.pictures && comment.pictures.length > 0 ? 
          `<div class="comment-images">
            ${comment.pictures.slice(0, 3).map(pic => 
              `<img class="comment-image" src="${pic.thumbnailUrl || pic.picUrl}" alt="评论图片">`
            ).join('')}
          </div>` : ''
        }
      </div>
    `).join('');

    listElement.addEventListener('click', (event) => {
      // 阻止点击事件冒泡到帖子容器
      if (event.target.closest('.comment-user a')) {
        event.stopPropagation();
      }
    });
  }

  // 格式化评论内容
  formatCommentContent(content) {
    if (!content) return '';
    
    // 截断过长的内容
    if (content.length > 120) {
      content = content.substring(0, 120) + '...';
    }
    
    // 简单的链接处理
    content = content.replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
    
    return content;
  }

  // 显示无评论状态
  showNoComments(container) {
    const loadingElement = container.querySelector('.hot-comments-loading');
    if (loadingElement) {
      loadingElement.innerHTML = '<span class="no-comments">暂无热评</span>';
      loadingElement.style.display = 'flex';
    }
  }

  showRetryForPost(container, userId, postContent) {
    const loadingElement = container.querySelector('.hot-comments-loading');
    if (loadingElement) {
        loadingElement.innerHTML = `
          <div class="error-wrapper">
            <span class="error-message">未能匹配到帖子</span>
            <button class="retry-button">扩大搜索 (100篇)</button>
          </div>
        `;
        loadingElement.style.display = 'flex';
        
        loadingElement.querySelector('.retry-button').addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            
            loadingElement.innerHTML = `
              <div class="loading-spinner"></div>
              <span>正在加载评论...</span>
            `;
            
            this.loadHotComments(container, userId, postContent, true);
        }, { once: true });
    }
  }

  // 显示错误状态
  showError(container, userId, postContent) {
    const loadingElement = container.querySelector('.hot-comments-loading');
    if (loadingElement) {
      loadingElement.innerHTML = `
        <div class="error-wrapper">
          <span class="error-message">加载失败</span>
          <button class="retry-button">重试</button>
        </div>
      `;
      loadingElement.style.display = 'flex';
      
      loadingElement.querySelector('.retry-button').addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        
        loadingElement.innerHTML = `
          <div class="loading-spinner"></div>
          <span>正在加载评论...</span>
        `;
        
        this.loadHotComments(container, userId, postContent);
      }, { once: true });
    }
  }

  // 销毁
  destroy() {
    if (this.observer) {
      this.observer.disconnect();
    }
    // 移除所有热评容器
    document.querySelectorAll('.hot-comments-container').forEach(el => el.remove());
  }
}

// 导出模块
window.HotComments = HotComments; 