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
    this.commentCache = new Map();
    this.boundHandleCommentClick = this.handleCommentClick.bind(this);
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
    
    posts.forEach((post) => {
      // 使用 WeakSet 来自动处理从DOM中移除的元素
      if (this.processedPosts.has(post)) {
        return;
      }
      this.processPost(post);
    });
  }

  async processPost(postElement) {
    // 检查是否已经添加了评论区或加载按钮，防止重复处理
    if (postElement.querySelector('.hot-comments-container, .load-comments-button-wrapper')) {
        return;
    }

    const userLink = postElement.querySelector('a[href*="/u/"]');
    const contentElement = postElement.querySelector('.jk-1i93uyw, .jk-r803v3');
    const timeElement = postElement.querySelector('.jk-1pi78hi');

    // A post must have a user and a time. Content is optional (e.g. image-only posts).
    if (!userLink || !timeElement) {
      return;
    }

    const userId = this.extractUserIdFromHref(userLink.getAttribute('href'));
    const postContent = contentElement ? contentElement.textContent.trim() : '';
    const timeString = timeElement.textContent.trim();

    if (!userId) return;
    
    // 标记该帖子元素已处理
    this.processedPosts.add(postElement);

    const cacheKeyContent = postContent || '[media_post]';
    const cacheKey = `${userId}_${cacheKeyContent.substring(0, 50)}_${timeString || ''}`;

    if (this.commentCache.has(cacheKey)) {
        console.log(`✅ 缓存命中: ${cacheKey}`);
        this.renderFromCache(postElement, cacheKey);
        return;
    }

    console.log(`❌ 缓存未命中: ${cacheKey}`);
    const args = { postElement, userId, postContent, timeString, cacheKey };

    if (this.settings.loadCommentsByDefault) {
      const container = this.addHotCommentsContainer(postElement);
      this.loadAndCacheComments(container, args);
    } else {
      this.addLoadCommentsButton(args);
    }
  }

  renderFromCache(postElement, cacheKey) {
    const cached = this.commentCache.get(cacheKey);
    const { status, data } = cached;
    
    if (status === 'MANUAL_LOAD') {
        this.addLoadCommentsButton(data);
        return;
    }

    const container = this.addHotCommentsContainer(postElement);
    if (!container) return;
    
    const loadingElement = container.querySelector('.hot-comments-loading');
    loadingElement.style.display = 'none';

    switch (status) {
        case 'SUCCESS':
            const topComments = data.comments
              .sort((a, b) => b.likeCount - a.likeCount)
              .slice(0, 5);
            this.renderComments(container.querySelector('.hot-comments-list'), topComments);
            break;
        case 'NO_COMMENTS':
            this.showNoComments(container);
            break;
        case 'AWAITING_RETRY':
            this.showRetryForPost(container, data);
            break;
        case 'NOT_FOUND_RETRY':
            loadingElement.innerHTML = `<span class="no-comments">扩大搜索范围后仍未找到该帖子。</span>`;
            loadingElement.style.display = 'flex';
            break;
        case 'ERROR':
            this.showError(container, data);
            break;
    }
  }

  // 从href中提取用户ID
  extractUserIdFromHref(href) {
    const match = href.match(/\/u\/([^\/\?]+)/);
    return match ? match[1] : null;
  }

  addLoadCommentsButton(args) {
    const { postElement, cacheKey } = args;
    const actionBar = postElement.querySelector('.jk-7yjp5b');
    if (!actionBar || actionBar.parentNode.querySelector('.load-comments-button-wrapper, .hot-comments-container')) {
        return;
    }
    
    this.commentCache.set(cacheKey, { status: 'MANUAL_LOAD', data: args });

    const buttonWrapper = document.createElement('div');
    buttonWrapper.className = 'load-comments-button-wrapper';
    buttonWrapper.innerHTML = `<button class="load-comments-button">查看评论</button>`;
    
    actionBar.parentNode.insertBefore(buttonWrapper, actionBar.nextSibling);

    buttonWrapper.querySelector('.load-comments-button').addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        
        buttonWrapper.remove();
        
        const container = this.addHotCommentsContainer(postElement);
        this.loadAndCacheComments(container, args);
    }, { once: true });
  }

  // 添加热评容器
  addHotCommentsContainer(postElement) {
    const actionBar = postElement.querySelector('.jk-7yjp5b');
    if (!actionBar || postElement.querySelector('.hot-comments-container')) {
      return postElement.querySelector('.hot-comments-container');
    }

    const hotCommentsContainer = document.createElement('div');
    hotCommentsContainer.className = 'hot-comments-container';
    hotCommentsContainer.innerHTML = `
      <div class="hot-comments-header">
        <span class="hot-comments-title">热评</span>
      </div>
      <div class="hot-comments-loading">
        <div class="loading-spinner"></div>
        <span>正在加载评论...</span>
      </div>
      <div class="hot-comments-list"></div>
    `;

    actionBar.parentNode.insertBefore(hotCommentsContainer, actionBar.nextSibling);
    
    // Add the event listener once, when the container is created.
    const listElement = hotCommentsContainer.querySelector('.hot-comments-list');
    listElement.addEventListener('click', this.boundHandleCommentClick);

    return hotCommentsContainer;
  }

  parseDomTime(timeString) {
    if (!timeString) return null;

    const now = new Date();
    let startDate, endDate;

    // 格式: 5分钟前, 1小时前, 1天前
    const relativeMatch = timeString.match(/(\d+)\s*(分钟|小时|天)前/);
    if (relativeMatch) {
      const value = parseInt(relativeMatch[1]);
      const unit = relativeMatch[2];
      
      if (unit === '分钟') {
        startDate = new Date(now.getTime() - (value + 1) * 60 * 1000);
        endDate = new Date(now.getTime() - value * 60 * 1000);
      } else if (unit === '小时') {
        startDate = new Date(now.getTime() - (value + 1) * 3600 * 1000);
        endDate = new Date(now.getTime() - value * 3600 * 1000);
      } else if (unit === '天') {
        startDate = new Date(now.getTime() - (value + 1) * 24 * 3600 * 1000);
        endDate = new Date(now.getTime() - value * 24 * 3600 * 1000);
      }
      return { startDate, endDate };
    }

    // 格式: 刚刚
    if (timeString === '刚刚') {
      startDate = new Date(now.getTime() - 5 * 60 * 1000); // 5分钟内
      endDate = now;
      return { startDate, endDate };
    }

    // 格式: 昨天 14:30
    const yesterdayMatch = timeString.match(/昨天\s*(\d{1,2}):(\d{1,2})/);
    if (yesterdayMatch) {
      startDate = new Date();
      startDate.setDate(startDate.getDate() - 1);
      startDate.setHours(parseInt(yesterdayMatch[1]), parseInt(yesterdayMatch[2]), 0, 0);
      endDate = new Date(startDate.getTime() + 60 * 1000 - 1);
      return { startDate, endDate };
    }
    
    // 格式: 2024/12/15普洱市 或 YYYY/MM/DD + 地名
    const yearMonthDayLocationMatch = timeString.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})[^\d\/]+$/);
    if (yearMonthDayLocationMatch) {
      const year = parseInt(yearMonthDayLocationMatch[1]);
      const month = parseInt(yearMonthDayLocationMatch[2]) - 1;
      const day = parseInt(yearMonthDayLocationMatch[3]);
      
      startDate = new Date(year, month, day, 0, 0, 0, 0);
      endDate = new Date(year, month, day, 23, 59, 59, 999);
      
      console.log(`解析带地名的完整日期: ${timeString} -> ${startDate.toLocaleDateString()}`);
      return { startDate, endDate };
    }
    
    // 格式: 05/21小樽厩 或 MM/DD + 地名
    const monthDayLocationMatch = timeString.match(/^(\d{1,2})\/(\d{1,2})[^\d\/]+$/);
    if (monthDayLocationMatch) {
      const month = parseInt(monthDayLocationMatch[1]) - 1;
      const day = parseInt(monthDayLocationMatch[2]);
      
      startDate = new Date(now.getFullYear(), month, day, 0, 0, 0, 0);
      endDate = new Date(now.getFullYear(), month, day, 23, 59, 59, 999);
      
      if (startDate > now) {
          startDate.setFullYear(startDate.getFullYear() - 1);
          endDate.setFullYear(endDate.getFullYear() - 1);
      }
      
      console.log(`解析带地名的月日: ${timeString} -> ${startDate.toLocaleDateString()}`);
      return { startDate, endDate };
    }

    // 格式: 2021/11/21 或 YYYY/MM/DD (不带地名)
    const yearMonthDayMatch = timeString.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
    if (yearMonthDayMatch) {
      const year = parseInt(yearMonthDayMatch[1]);
      const month = parseInt(yearMonthDayMatch[2]) - 1;
      const day = parseInt(yearMonthDayMatch[3]);
      
      startDate = new Date(year, month, day, 0, 0, 0, 0);
      endDate = new Date(year, month, day, 23, 59, 59, 999);
      
      return { startDate, endDate };
    }
    
    // 格式: 05/21 (不带地名)
    const monthDayMatch = timeString.match(/^(\d{1,2})\/(\d{1,2})$/);
    if (monthDayMatch) {
      const month = parseInt(monthDayMatch[1]) - 1;
      const day = parseInt(monthDayMatch[2]);
      
      startDate = new Date(now.getFullYear(), month, day, 0, 0, 0, 0);
      endDate = new Date(now.getFullYear(), month, day, 23, 59, 59, 999);
      
      if (startDate > now) {
          startDate.setFullYear(startDate.getFullYear() - 1);
          endDate.setFullYear(endDate.getFullYear() - 1);
      }
      
      return { startDate, endDate };
    }

    console.warn('无法解析的时间格式:', timeString);
    return null;
  }

  // 加载热评
  async loadAndCacheComments(container, args, isRetry = false) {
    const { userId, postContent, timeString, cacheKey } = args;
    try {
      const loadingElement = container.querySelector('.hot-comments-loading');
      const listElement = container.querySelector('.hot-comments-list');
      
      const findPost = (posts, content, timeStr) => {
        if (!posts) return null;
        
        const normalizedDomContent = content.replace(/\s/g, '');
        const timeRange = this.parseDomTime(timeStr);

        if (timeRange) {
            const candidatePosts = posts.filter(p => {
                const postDate = new Date(p.createdAt);
                return postDate >= timeRange.startDate && postDate <= timeRange.endDate;
            });

            if (candidatePosts.length === 1) {
                console.log('通过时间戳精准匹配成功');
                return candidatePosts[0];
            }
            if (candidatePosts.length > 1) {
                console.log('时间戳匹配到多个结果，使用内容进行二次匹配');
                
                const isDomContentEmojiLike = /^(\[.+?\])+$/.test(normalizedDomContent);

                if (!normalizedDomContent) {
                    console.log('DOM内容为空，尝试匹配无文字内容的帖子');
                    return candidatePosts.find(p => !p.content || p.content.trim() === '') || candidatePosts[0];
                } 
                
                if (isDomContentEmojiLike) {
                    console.log('DOM内容为表情符号，尝试匹配仅含表情的帖子');
                    // This regex checks if the string consists of one or more emoji characters.
                    const emojiRegex = /^(?:[\u2700-\u27bf]|(?:\ud83c[\udde6-\uddff]){2}|[\ud800-\udbff][\udc00-\udfff]|[\u0023-\u0039]\ufe0f?\u20e3|\u3299|\u3297|\u303d|\u3030|\u24c2|\ud83c[\udd70-\udd71]|\ud83c[\udd7e-\udd7f]|\ud83c\udd8e|\ud83c[\udd91-\udd9a]|\ud83c[\udde6-\uddff]|\ud83c[\ude01-\ude02]|\ud83c\ude1a|\ud83c\ude2f|\ud83c[\ude32-\ude3a]|\ud83c[\ude50-\ude51]|\u203c|\u2049|[\u25aa-\u25ab]|\u25b6|\u25c0|[\u25fb-\u25fe]|\u00a9|\u00ae|\u2122|\u2139|\ud83c\udc04|[\u2600-\u26FF]|\u2b05|\u2b06|\u2b07|\u2b1b|\u2b1c|\u2b50|\u2b55|\u2ce9|\u2cf1|\u2d30-\u2d67|\u2e00-\u2e52|\u3000-\u303f|\u3200-\u32ff|\ud83c[\udc00-\udfff]|\ud83d[\udc00-\udfff]|\ud83e[\udc00-\udfff])+$/u;
                    return candidatePosts.find(p => p.content && emojiRegex.test(p.content.replace(/\s/g, ''))) || candidatePosts[0];
                }

                return candidatePosts.find(p => {
                    if (!p.content) return false;
                    const normalizedApiContent = p.content.replace(/\s/g, '');
                    return normalizedApiContent.startsWith(normalizedDomContent);
                }) || candidatePosts[0];
            }
        }

        console.log('时间戳匹配失败或无法解析，回退到内容匹配');
        if (!normalizedDomContent) {
            console.warn('无文本内容且时间戳匹配失败，无法可靠地定位帖子。');
            return null;
        }
        return posts.find(p => {
            if (!p.content) return false;
            const normalizedApiContent = p.content.replace(/\s/g, '');
            return normalizedApiContent.startsWith(normalizedDomContent);
        });
      };
      
      const isOnUserPage = window.location.pathname.startsWith('/u/');
      let currentPost = null;

      if (isRetry) {
        console.log('重试: 尝试获取最近100条帖子...');
        const posts = await this.apiService.fetchUserPosts(userId, 100);
        currentPost = findPost(posts, postContent, timeString);
      } else if (isOnUserPage) {
        // 在用户个人主页，直接获取更多帖子以确保能找到
        console.log('在用户个人主页，尝试获取更多帖子...');
        const posts = await this.apiService.fetchUserPosts(userId, 100);
        currentPost = findPost(posts, postContent, timeString);
      } else {
        // 在其他页面（如首页feed），先尝试20条
        console.log('尝试获取最近20条帖子...');
        let posts = await this.apiService.fetchUserPosts(userId, 20);
        currentPost = findPost(posts, postContent, timeString);

        // 如果20条里没有，再尝试50条
        if (!currentPost) {
          console.log('最近20条未找到，尝试获取最近50条帖子...');
          posts = await this.apiService.fetchUserPosts(userId, 50);
          currentPost = findPost(posts, postContent, timeString);
        }
      }

      if (!currentPost) {
        if (isRetry) {
          this.commentCache.set(cacheKey, { status: 'NOT_FOUND_RETRY', data: args });
          loadingElement.innerHTML = `<span class="no-comments">扩大搜索范围后仍未找到该帖子。</span>`;
          loadingElement.style.display = 'flex';
        } else {
          this.commentCache.set(cacheKey, { status: 'AWAITING_RETRY', data: args });
          this.showRetryForPost(container, args);
        }
        return;
      }

      const comments = await this.apiService.fetchPostComments(currentPost.id, currentPost.type, 20);
      loadingElement.style.display = 'none';

      if (comments && comments.length > 0) {
        this.commentCache.set(cacheKey, { status: 'SUCCESS', data: { ...args, comments }});
        const topComments = comments.sort((a, b) => b.likeCount - a.likeCount).slice(0, 5);
        this.renderComments(listElement, topComments);
      } else {
        this.commentCache.set(cacheKey, { status: 'NO_COMMENTS', data: args });
        this.showNoComments(container);
      }
    } catch (error) {
      console.error('加载热评时出错:', error);
      this.commentCache.set(cacheKey, { status: 'ERROR', data: args });
      this.showError(container, args);
    }
  }

  // 渲染评论
  renderComments(listElement, comments) {
    if (!comments || comments.length === 0) {
      const container = listElement.closest('.hot-comments-container');
      if (container) {
        container.remove();
      }
      return;
    }

    listElement.innerHTML = comments.map((comment, index) => {
      const likedClass = comment.liked ? 'liked' : '';
      const bestCommentBadge = index === 0 && comment.likeCount > 20 ? '<span class="best-comment-badge">热评</span>' : '';
      return `
      <div class="hot-comment-item">
        <div class="comment-user">
          <a href="/u/${comment.user.username}" target="_blank">
            <img class="comment-avatar" src="${comment.user.avatar}" alt="${comment.user.screenName}" onerror="this.src='data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjQiIGhlaWdodD0iMjQiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPGNpcmNsZSBjeD0iMTIiIGN5PSIxMiIgcj0iMTAiIGZpbGw9IiNmMGYwZjAiLz4KPHBhdGggZD0iTTEyIDEyYzIuMjA5IDAgNC0xLjc5MSA0LTRzLTEuNzkxLTQtNC00LTQgMS43OTEtNCA0IDEuNzkxIDQgNCA0eiIgZmlsbD0iI2NjYyIvPgo8cGF0aCBkPSJNNCAyMGMwLTQgMy42LTggOC04czggNCA4IDgiIGZpbGw9IiNjY2MiLz4KPC9zdmc+'">
          </a>
          <a href="/u/${comment.user.username}" target="_blank" class="comment-username">${comment.user.screenName}</a>
          ${bestCommentBadge}
          <div class="comment-likes ${likedClass}" 
               data-comment-id="${comment.id}" 
               data-target-type="${comment.targetType || 'ORIGINAL_POST'}" 
               data-liked="${comment.liked}"
               role="button">
            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" width="16px" height="16px"><path d="M13.2 2.4c-1.848 0-3.383 3.813-4.526 6.076A.965.965 0 0 1 7.807 9H5.4A2.4 2.4 0 0 0 3 11.4V18a2.4 2.4 0 0 0 2.4 2.4h11.162a3.6 3.6 0 0 0 3.432-2.516l1.82-5.761A2.4 2.4 0 0 0 19.526 9h-3.554c-.732 0-1.215-.764-.984-1.46 1.11-3.336-.03-5.14-1.788-5.14ZM8.1 8.4v12" stroke="currentColor" stroke-width="1.8"></path></svg>
            <span>${comment.likeCount}</span>
          </div>
        </div>
        <div class="comment-content">${this.formatCommentContent(comment.content)}</div>
        ${comment.pictures && comment.pictures.length > 0 ? 
          `<div class="comment-images">
            ${comment.pictures.slice(0, 3).map(pic => `
              <a href="${pic.picUrl}" target="_blank" class="comment-image-link">
                <img class="comment-image" src="${pic.thumbnailUrl || pic.picUrl}" alt="评论图片">
              </a>
            `).join('')}
          </div>` : ''
        }
      </div>
    `}).join('');
  }

  handleCommentClick(event) {
    // 阻止链接跳转和预览
    if (event.target.closest('.comment-user a')) {
        event.stopPropagation();
        return;
    }

    const likeButton = event.target.closest('.comment-likes');
    if (likeButton) {
        event.stopPropagation();
        this.handleLike(likeButton);
        return;
    }
    
    const imageLink = event.target.closest('.comment-image-link');
    if (imageLink) {
        event.preventDefault();
        event.stopPropagation();
        this.showLightbox(imageLink.href);
    }
  }

  showLightbox(src) {
    if (document.querySelector('.jike-plus-lightbox')) {
      return;
    }

    const lightbox = document.createElement('div');
    lightbox.className = 'jike-plus-lightbox';
    lightbox.innerHTML = `
      <div class="lightbox-content">
        <img src="${src}" alt="预览图片">
        <div class="lightbox-spinner"></div>
      </div>
    `;
    document.body.appendChild(lightbox);

    const img = lightbox.querySelector('img');
    const spinner = lightbox.querySelector('.lightbox-spinner');
    
    img.onload = () => {
        spinner.style.display = 'none';
        img.style.opacity = '1';
    };

    lightbox.addEventListener('click', () => {
      lightbox.classList.add('lightbox-fadeout');
      setTimeout(() => {
        lightbox.remove();
      }, 300);
    });
  }

  async handleLike(likeButton) {
    const commentId = likeButton.dataset.commentId;
    const targetType = likeButton.dataset.targetType;
    let isLiked = likeButton.dataset.liked === 'true';
    const countSpan = likeButton.querySelector('span');
    let likeCount = parseInt(countSpan.textContent);

    const originalState = { isLiked, likeCount };

    // Optimistic UI update
    const newState = {
        isLiked: !isLiked,
        likeCount: originalState.likeCount + (isLiked ? -1 : 1)
    };
    
    likeButton.classList.toggle('liked', newState.isLiked);
    countSpan.textContent = newState.likeCount;
    likeButton.dataset.liked = newState.isLiked;

    try {
        await this.apiService.toggleCommentLike(commentId, targetType, originalState.isLiked);
        console.log('点赞/取消点赞成功');
    } catch (error) {
        console.error('点赞/取消点赞失败, 恢复UI', error);
        // Revert UI on failure
        likeButton.classList.toggle('liked', originalState.isLiked);
        countSpan.textContent = originalState.likeCount;
        likeButton.dataset.liked = originalState.isLiked;
    }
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
    if (container) {
      container.remove();
    }
  }

  showRetryForPost(container, args) {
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
            
            this.loadAndCacheComments(container, args, true);
        }, { once: true });
    }
  }

  // 显示错误状态
  showError(container, args) {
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
        
        this.loadAndCacheComments(container, args);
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