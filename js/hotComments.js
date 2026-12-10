/**
 * 热评显示功能模块
 * 兼容即刻新版 CSS Modules + 虚拟列表结构，优先利用 MAIN-world 拦截到的真实信息流帖子 ID，
 * 辅以 Cookie/Token 兼容的 REST 兜底查询，在信息流帖子下方稳定展示热门评论。
 */

class HotComments {
  constructor() {
    this.apiService = new ApiService();
    this.processedPosts = new WeakSet();
    this.observer = null;
    this.debounceTimer = null;
    this.settings = { loadCommentsByDefault: true, maxHotComments: 5 };
    this.commentCache = new Map();
    this.inFlightMap = new Map();
    this.feedPostsByUser = new Map();
    this.feedPostsById = new Map();
    this.activeFetches = 0;
    this.maxConcurrentFetches = 3;
    this.fetchQueue = [];
    this.destroyed = false;

    this.boundHandleCommentClick = this.handleCommentClick.bind(this);
    this.boundHandleInterceptorMessage = this.handleInterceptorMessage.bind(this);
    this.boundHandleStorageChange = this.handleStorageChange.bind(this);

    this.init();
  }

  async init() {
    window.addEventListener('message', this.boundHandleInterceptorMessage);
    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener(this.boundHandleStorageChange);
    }

    // 向 MAIN-world 拦截器请求回放早期已捕获的帖子与 Token
    this.requestInterceptedData();

    await this.loadSettings();
    if (this.destroyed) return;

    console.log('🔥 初始化热评功能, 设置:', this.settings);
    this.startObserver();
    this.processExistingPosts();

    // 虚拟列表与首屏异步渲染补扫
    setTimeout(() => {
      if (!this.destroyed) this.processExistingPosts();
    }, 800);
    setTimeout(() => {
      if (!this.destroyed) this.processExistingPosts();
    }, 2000);
  }

  requestInterceptedData() {
    try {
      window.postMessage(
        {
          source: 'jike-plus-content',
          type: 'REQUEST_INTERCEPTED_DATA'
        },
        window.location.origin
      );
    } catch (e) {
      // 忽略异常
    }
  }

  handleInterceptorMessage(event) {
    if (this.destroyed) return;
    if (event.source !== window || event.origin !== window.location.origin) return;
    const msg = event.data;
    if (!msg || msg.source !== 'jike-plus-interceptor') return;

    if (msg.type === 'FEED_POSTS' && Array.isArray(msg.posts)) {
      let added = 0;
      for (const post of msg.posts) {
        if (!post || !post.id || !post.username) continue;
        this.feedPostsById.set(post.id, post);
        if (!this.feedPostsByUser.has(post.username)) {
          this.feedPostsByUser.set(post.username, new Map());
        }
        this.feedPostsByUser.get(post.username).set(post.id, post);
        added++;
      }
      if (added > 0) {
        this.scheduleProcessPosts(200);
      }
    }
  }

  getMaxHotComments() {
    const num = parseInt(this.settings.maxHotComments, 10);
    if (isNaN(num)) return 5;
    return Math.min(10, Math.max(1, num));
  }

  handleStorageChange(changes, namespace) {
    if (this.destroyed) return;
    if (namespace === 'local' && changes.loadCommentsByDefault) {
      this.settings.loadCommentsByDefault = changes.loadCommentsByDefault.newValue !== false;
    }
    if (namespace === 'sync' && changes.maxHotComments) {
      const nextVal = parseInt(changes.maxHotComments.newValue, 10);
      this.settings.maxHotComments = !isNaN(nextVal) ? Math.min(10, Math.max(1, nextVal)) : 5;
      // 实时刷新页面上已渲染的热评条数
      document.querySelectorAll('.hot-comments-container[data-cache-key]').forEach((container) => {
        const key = container.dataset.cacheKey;
        if (key && this.commentCache.has(key)) {
          this.renderIntoExistingContainer(container, key);
        }
      });
    }
  }

  async loadSettings() {
    if (typeof chrome === 'undefined' || !chrome.storage) {
      return;
    }
    const localPromise = new Promise((resolve) => {
      if (!chrome.storage.local) {
        resolve();
        return;
      }
      chrome.storage.local.get(['loadCommentsByDefault'], (result) => {
        this.settings.loadCommentsByDefault = result.loadCommentsByDefault !== false;
        resolve();
      });
    });

    const syncPromise = new Promise((resolve) => {
      if (!chrome.storage.sync) {
        resolve();
        return;
      }
      chrome.storage.sync.get({ maxHotComments: 5 }, (result) => {
        const num = parseInt(result.maxHotComments, 10);
        this.settings.maxHotComments = !isNaN(num) ? Math.min(10, Math.max(1, num)) : 5;
        resolve();
      });
    });

    await Promise.all([localPromise, syncPromise]);
  }

  // 帖子详情页原生已展示完整评论，避免重复渲染
  isPostDetailPage() {
    const pathname = window.location.pathname || '';
    if (
      /^\/u\/[^/]+\/post\//.test(pathname) ||
      /^\/(originalPost|repost|post|post-detail)\//.test(pathname)
    ) {
      return true;
    }
    // DOM 兜底检测：页面已存在即刻原生评论输入区
    if (document.querySelector('[class*="_commentForm_"]')) {
      return true;
    }
    return false;
  }

  // 清理页面上已渲染的热评容器与按钮
  clearRenderedComments() {
    document
      .querySelectorAll('.hot-comments-container, .load-comments-button-wrapper')
      .forEach((el) => el.remove());
  }

  // 并发限制器，避免滚动时瞬时并发请求触发限流
  enqueueTask(taskFn) {
    return new Promise((resolve, reject) => {
      const run = () => {
        if (this.destroyed) {
          resolve(null);
          return;
        }
        this.activeFetches++;
        Promise.resolve()
          .then(taskFn)
          .then(resolve, reject)
          .finally(() => {
            this.activeFetches--;
            if (this.fetchQueue.length > 0 && !this.destroyed) {
              const next = this.fetchQueue.shift();
              next();
            }
          });
      };

      if (this.activeFetches < this.maxConcurrentFetches) {
        run();
      } else {
        this.fetchQueue.push(run);
      }
    });
  }

  scheduleProcessPosts(delay = 300) {
    if (this.destroyed) return;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      if (!this.destroyed) {
        this.processExistingPosts();
      }
    }, delay);
  }

  // 启动 DOM 监听器（适配虚拟列表动态挂载与 SPA 路由切换）
  startObserver() {
    this.lastPathname = window.location.pathname;
    this.observer = new MutationObserver((mutations) => {
      if (this.destroyed) return;

      if (window.location.pathname !== this.lastPathname) {
        this.lastPathname = window.location.pathname;
        if (this.isPostDetailPage()) {
          this.clearRenderedComments();
          return;
        }
        this.scheduleProcessPosts(300);
        return;
      }

      if (this.isPostDetailPage()) {
        this.clearRenderedComments();
        return;
      }

      let shouldProcess = false;

      for (const mutation of mutations) {
        if (mutation.type !== 'childList' || mutation.addedNodes.length === 0) continue;
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          // 忽略插件自己插入的容器，防止死循环
          if (
            node.classList?.contains('hot-comments-container') ||
            node.classList?.contains('load-comments-button-wrapper') ||
            node.classList?.contains('jike-plus-lightbox')
          ) {
            continue;
          }
          if (
            node.matches?.('button[aria-label="评论"], .jk-7fx8pr, [class*="_post_"], [class*="_actions_"]') ||
            node.querySelector?.('button[aria-label="评论"], .jk-7fx8pr')
          ) {
            shouldProcess = true;
            break;
          }
        }
        if (shouldProcess) break;
      }

      if (shouldProcess) {
        this.scheduleProcessPosts(300);
      }
    });

    this.observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  // 基于无障碍属性与结构特征定位当前页面所有帖子卡片，不依赖易变的哈希类名
  findPostCards() {
    const cards = new Set();

    // 方式 1：新版 CSS Modules + Mantine 结构（通过“评论”操作按钮反推卡片）
    const commentButtons = document.querySelectorAll('button[aria-label="评论"]');
    commentButtons.forEach((btn) => {
      const card = this.findCardRootFromCommentButton(btn);
      if (card) {
        cards.add(card);
      }
    });

    // 方式 2：兼容旧版 .jk-7fx8pr 结构
    document.querySelectorAll('.jk-7fx8pr').forEach((card) => {
      cards.add(card);
    });

    return Array.from(cards);
  }

  findCardRootFromCommentButton(commentBtn) {
    let el = commentBtn.parentElement;
    let depth = 0;
    let bestCandidate = null;

    while (el && el !== document.body && depth < 10) {
      const hasHeader = !!el.querySelector('header');
      const hasAuthorLink = !!el.querySelector('a[href*="/u/"]');
      if (hasHeader && hasAuthorLink) {
        // 确保不是整个虚拟列表容器（里面不应包含多个评论按钮）
        const btnCount = el.querySelectorAll('button[aria-label="评论"]').length;
        if (btnCount === 1) {
          bestCandidate = el;
          // 如果已经命中帖子根节点特征则停止继续上爬
          if (
            typeof el.className === 'string' &&
            (el.className.includes('_root_') || el.className.includes('_post_'))
          ) {
            break;
          }
        } else {
          break;
        }
      }
      el = el.parentElement;
      depth++;
    }

    return bestCandidate;
  }

  // 解析操作栏元素
  findActionBar(postElement) {
    const commentBtn = postElement.querySelector('button[aria-label="评论"]');
    if (commentBtn) {
      return (
        commentBtn.closest('[class*="_actions_"]') ||
        commentBtn.closest('.jk-7yjp5b') ||
        commentBtn.parentElement
      );
    }
    return postElement.querySelector('[class*="_actions_"], .jk-7yjp5b');
  }

  // 解析评论按钮上的评论数（"0" 直接跳过，支持 "1.2k"/"1万"）
  parseCommentCount(actionBar) {
    if (!actionBar) return null;
    const commentBtn = actionBar.querySelector('button[aria-label="评论"]');
    if (!commentBtn) return null;
    const text = (commentBtn.textContent || '').trim();
    if (!text) return null;
    if (/^0$/.test(text)) return 0;
    if (/^\d+$/.test(text)) return parseInt(text, 10);
    if (/^\d+(\.\d+)?[kKwW万]$/.test(text)) return 999;
    return null;
  }

  // 提取卡片的时间文本（自动剥离地名节点）
  extractTimeString(postElement) {
    const header = postElement.querySelector('header');
    const descContainer =
      (header && header.querySelector('[class*="_descContainer_"], [class*="_desc_"]')) ||
      postElement.querySelector('.jk-1pi78hi, time');

    if (!descContainer) return '';

    const clone = descContainer.cloneNode(true);
    clone
      .querySelectorAll('[class*="_locationContainer_"], svg')
      .forEach((node) => node.remove());

    return (clone.textContent || '').trim();
  }

  // 提取主贴正文和转发引用正文
  extractPostContents(postElement) {
    const contentWrapper =
      postElement.querySelector('[class*="_contentWrapper_"]') || postElement;

    const quotedCard = contentWrapper.querySelector(
      '[data-anonymous-gated-interaction="true"], [class*="_root_1kp3y_"]'
    );

    let postContent = '';
    const contentNodes = contentWrapper.querySelectorAll(
      '[class*="_content_"], .jk-1i93uyw, .jk-r803v3'
    );
    for (const node of contentNodes) {
      if (quotedCard && quotedCard.contains(node)) continue;
      if (node.closest('header') || node.closest('[class*="_actions_"]')) continue;
      if (node.closest('.hot-comments-container')) continue;
      const text = (node.textContent || '').trim();
      if (text) {
        postContent = text;
        break;
      }
    }

    let repostContent = '';
    if (quotedCard) {
      const quotedContentNode = quotedCard.querySelector('[class*="_content_"]');
      if (quotedContentNode) {
        repostContent = (quotedContentNode.textContent || '').trim();
      }
    }

    return { postContent, repostContent };
  }

  // 处理现有帖子
  processExistingPosts() {
    if (this.destroyed) return;
    if (this.isPostDetailPage()) {
      this.clearRenderedComments();
      return;
    }

    const posts = this.findPostCards();
    if (posts.length === 0) return;

    posts.forEach((post) => {
      if (this.processedPosts.has(post)) {
        return;
      }
      this.processPost(post);
    });
  }

  async processPost(postElement) {
    if (this.destroyed) return;
    if (postElement.querySelector('.hot-comments-container, .load-comments-button-wrapper')) {
      this.processedPosts.add(postElement);
      return;
    }

    const actionBar = this.findActionBar(postElement);
    if (!actionBar) return;

    // 评论数为 0 时直接跳过，避免无意义的接口请求
    const commentCount = this.parseCommentCount(actionBar);
    if (commentCount === 0) {
      this.processedPosts.add(postElement);
      return;
    }

    const header = postElement.querySelector('header');
    const userLink =
      (header && header.querySelector('a[href*="/u/"]')) ||
      postElement.querySelector('a[href*="/u/"]');
    if (!userLink) return;

    const userId = this.extractUserIdFromHref(userLink.getAttribute('href') || '');
    if (!userId) return;

    const timeString = this.extractTimeString(postElement);
    const { postContent, repostContent } = this.extractPostContents(postElement);

    // 标记已处理
    this.processedPosts.add(postElement);

    const cacheKeyContent = postContent || repostContent || '[media_post]';
    const cacheKey = `${userId}_${this.normalizeText(cacheKeyContent).substring(0, 40)}_${timeString || ''}`;

    if (this.commentCache.has(cacheKey)) {
      this.renderFromCache(postElement, cacheKey);
      return;
    }

    const args = {
      postElement,
      userId,
      postContent,
      repostContent,
      timeString,
      cacheKey
    };

    if (this.settings.loadCommentsByDefault) {
      const container = this.addHotCommentsContainer(postElement);
      if (container) {
        this.loadAndCacheComments(container, args);
      }
    } else {
      this.addLoadCommentsButton(args);
    }
  }

  renderFromCache(postElement, cacheKey) {
    const cached = this.commentCache.get(cacheKey);
    if (!cached) return;
    const { status, data } = cached;

    if (status === 'NO_COMMENTS') {
      return;
    }

    if (status === 'MANUAL_LOAD') {
      this.addLoadCommentsButton({ ...data, postElement });
      return;
    }

    const container = this.addHotCommentsContainer(postElement);
    if (!container) return;
    container.dataset.cacheKey = cacheKey;

    const loadingElement = container.querySelector('.hot-comments-loading');
    loadingElement.style.display = 'none';

    switch (status) {
      case 'SUCCESS': {
        const topComments = [...data.comments]
          .sort((a, b) => b.likeCount - a.likeCount)
          .slice(0, this.getMaxHotComments());
        this.renderComments(container.querySelector('.hot-comments-list'), topComments);
        break;
      }
      case 'AWAITING_RETRY':
        this.showRetryForPost(container, { ...data, postElement });
        break;
      case 'NOT_FOUND_RETRY':
        loadingElement.innerHTML = `<span class="no-comments">扩大搜索范围后仍未找到该帖子。</span>`;
        loadingElement.style.display = 'flex';
        break;
      case 'ERROR':
        this.showError(container, { ...data, postElement });
        break;
    }
  }

  // 从 href 中提取用户 ID
  extractUserIdFromHref(href) {
    const match = href.match(/\/u\/([^\/\?]+)/);
    return match ? match[1] : null;
  }

  // 文本归一化（去空白、去末尾省略号与展开/收起字样）
  normalizeText(text) {
    if (!text) return '';
    return text
      .replace(/\s+/g, '')
      .replace(/(展开|收起|全文)$/g, '')
      .replace(/(\.{3}|…+)$/g, '');
  }

  addLoadCommentsButton(args) {
    const { postElement, cacheKey } = args;
    const actionBar = this.findActionBar(postElement);
    if (
      !actionBar ||
      !actionBar.parentNode ||
      actionBar.parentNode.querySelector('.load-comments-button-wrapper, .hot-comments-container')
    ) {
      return;
    }

    this.commentCache.set(cacheKey, { status: 'MANUAL_LOAD', data: args });

    const buttonWrapper = document.createElement('div');
    buttonWrapper.className = 'load-comments-button-wrapper';
    buttonWrapper.innerHTML = `<button class="load-comments-button" type="button">查看评论</button>`;

    // 阻止冒泡到即刻卡片根节点的点击跳转
    buttonWrapper.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    actionBar.parentNode.insertBefore(buttonWrapper, actionBar.nextSibling);

    buttonWrapper.querySelector('.load-comments-button').addEventListener(
      'click',
      (e) => {
        e.preventDefault();
        e.stopPropagation();

        buttonWrapper.remove();

        const container = this.addHotCommentsContainer(postElement);
        if (container) {
          this.loadAndCacheComments(container, args);
        }
      },
      { once: true }
    );
  }

  // 添加热评容器
  addHotCommentsContainer(postElement) {
    const existing = postElement.querySelector('.hot-comments-container');
    if (existing) return existing;

    const actionBar = this.findActionBar(postElement);
    if (!actionBar || !actionBar.parentNode) {
      return null;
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

    // 阻止卡片级点击跳转到详情页（内部 <a> 链接仍可正常打开）
    hotCommentsContainer.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    actionBar.parentNode.insertBefore(hotCommentsContainer, actionBar.nextSibling);

    const listElement = hotCommentsContainer.querySelector('.hot-comments-list');
    listElement.addEventListener('click', this.boundHandleCommentClick);

    return hotCommentsContainer;
  }

  // 放宽容差的 DOM 时间解析，兼容相对时间漂移与多种格式
  parseDomTime(rawTimeString) {
    if (!rawTimeString) return null;
    const timeString = rawTimeString.trim();
    const now = new Date();
    let startDate, endDate;

    // 刚刚 / X秒前
    if (timeString.startsWith('刚刚') || /^\d+\s*秒前/.test(timeString)) {
      startDate = new Date(now.getTime() - 15 * 60 * 1000);
      endDate = new Date(now.getTime() + 2 * 60 * 1000);
      return { startDate, endDate };
    }

    // X分钟前 / X小时前 / X天前（放宽容差避免页面停留导致失配）
    const relativeMatch = timeString.match(/(\d+)\s*(分钟|小时|天)前/);
    if (relativeMatch) {
      const value = parseInt(relativeMatch[1], 10);
      const unit = relativeMatch[2];

      if (unit === '分钟') {
        const tolerance = Math.max(5, Math.ceil(value * 0.25)) * 60 * 1000;
        const center = now.getTime() - value * 60 * 1000;
        startDate = new Date(center - tolerance);
        endDate = new Date(center + tolerance);
      } else if (unit === '小时') {
        const tolerance = 90 * 60 * 1000;
        const center = now.getTime() - value * 3600 * 1000;
        startDate = new Date(center - tolerance);
        endDate = new Date(center + tolerance);
      } else if (unit === '天') {
        const tolerance = 30 * 3600 * 1000;
        const center = now.getTime() - value * 24 * 3600 * 1000;
        startDate = new Date(center - tolerance);
        endDate = new Date(center + tolerance);
      }
      return { startDate, endDate };
    }

    // 昨天 HH:mm 或 昨天
    const yesterdayTimeMatch = timeString.match(/昨天\s*(\d{1,2}):(\d{1,2})/);
    if (yesterdayTimeMatch) {
      const center = new Date();
      center.setDate(center.getDate() - 1);
      center.setHours(parseInt(yesterdayTimeMatch[1], 10), parseInt(yesterdayTimeMatch[2], 10), 0, 0);
      startDate = new Date(center.getTime() - 5 * 60 * 1000);
      endDate = new Date(center.getTime() + 5 * 60 * 1000);
      return { startDate, endDate };
    }
    if (timeString.startsWith('昨天')) {
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0, 0);
      endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59, 999);
      return { startDate, endDate };
    }

    // 前天
    if (timeString.startsWith('前天')) {
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2, 0, 0, 0, 0);
      endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2, 23, 59, 59, 999);
      return { startDate, endDate };
    }

    // YYYY/MM/DD 或 YYYY-MM-DD（允许后跟地名）
    const ymdMatch = timeString.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);
    if (ymdMatch) {
      const year = parseInt(ymdMatch[1], 10);
      const month = parseInt(ymdMatch[2], 10) - 1;
      const day = parseInt(ymdMatch[3], 10);
      startDate = new Date(year, month, day, 0, 0, 0, 0);
      endDate = new Date(year, month, day, 23, 59, 59, 999);
      return { startDate, endDate };
    }

    // MM/DD 或 MM-DD（允许后跟地名）
    const mdMatch = timeString.match(/^(\d{1,2})[\/-](\d{1,2})/);
    if (mdMatch) {
      const month = parseInt(mdMatch[1], 10) - 1;
      const day = parseInt(mdMatch[2], 10);
      startDate = new Date(now.getFullYear(), month, day, 0, 0, 0, 0);
      endDate = new Date(now.getFullYear(), month, day, 23, 59, 59, 999);
      if (startDate > now) {
        startDate.setFullYear(startDate.getFullYear() - 1);
        endDate.setFullYear(endDate.getFullYear() - 1);
      }
      return { startDate, endDate };
    }

    return null;
  }

  // 对候选帖子进行综合打分匹配（正文 + 转发原帖正文 + 时间戳）
  findMatchingPost(posts, { postContent, repostContent, timeString }) {
    if (!Array.isArray(posts) || posts.length === 0) return null;

    const normDom = this.normalizeText(postContent);
    const normRepost = this.normalizeText(repostContent);
    const timeRange = this.parseDomTime(timeString);

    let bestPost = null;
    let bestScore = 0;

    for (const post of posts) {
      let score = 0;
      const normApi = this.normalizeText(post.content || '');
      const normApiRepost = this.normalizeText(
        post.repostContent || post.repostTarget?.content || ''
      );

      // 1. 正文匹配
      if (normDom && normApi) {
        if (normApi === normDom) {
          score += 100;
        } else if (normApi.startsWith(normDom) || normDom.startsWith(normApi)) {
          score += 85;
        } else {
          const domSample = normDom.substring(0, 20);
          const apiSample = normApi.substring(0, 20);
          if (
            (domSample.length >= 6 && normApi.includes(domSample)) ||
            (apiSample.length >= 6 && normDom.includes(apiSample))
          ) {
            score += 70;
          }
        }
      } else if (!normDom && !normApi) {
        // 纯图贴或无正文转发贴
        score += 15;
      }

      // 2. 转发原帖正文匹配
      if (normRepost && normApiRepost) {
        if (
          normApiRepost === normRepost ||
          normApiRepost.startsWith(normRepost) ||
          normRepost.startsWith(normApiRepost)
        ) {
          score += 60;
        } else {
          const sample = normRepost.substring(0, 20);
          if (sample.length >= 6 && normApiRepost.includes(sample)) {
            score += 45;
          }
        }
      }

      // 3. 时间窗口匹配
      if (timeRange) {
        const timestamps = [post.createdAt, post.actionTime].filter(Boolean);
        const timeMatched = timestamps.some((ts) => {
          const d = new Date(ts);
          return !isNaN(d.getTime()) && d >= timeRange.startDate && d <= timeRange.endDate;
        });
        if (timeMatched) {
          score += 35;
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestPost = post;
      }
    }

    // 纯文本/转发有明确文本命中，或无文本贴命中时间窗口（15 + 35 = 50）
    if (bestScore >= 50) {
      return bestPost;
    }

    // 兜底：仅有时间窗口唯一命中
    if (timeRange) {
      const timeOnlyMatches = posts.filter((post) => {
        const timestamps = [post.createdAt, post.actionTime].filter(Boolean);
        return timestamps.some((ts) => {
          const d = new Date(ts);
          return !isNaN(d.getTime()) && d >= timeRange.startDate && d <= timeRange.endDate;
        });
      });
      if (timeOnlyMatches.length === 1) {
        return timeOnlyMatches[0];
      }
    }

    return null;
  }

  // 解析帖子对象：优先从拦截到的实时信息流数据池匹配（0额外请求），未命中再兜底查询作者动态
  async resolvePost(args, isRetry = false) {
    const { userId, postContent, repostContent, timeString } = args;

    // 1. 优先命中拦截到的信息流数据池（支持推荐流/关注流/圈子流/老帖/转发贴）
    const interceptedUserPosts = this.feedPostsByUser.get(userId);
    if (interceptedUserPosts && interceptedUserPosts.size > 0) {
      const matched = this.findMatchingPost(Array.from(interceptedUserPosts.values()), {
        postContent,
        repostContent,
        timeString
      });
      if (matched) {
        console.log('⚡ 拦截数据池直接命中帖子:', matched.id, matched.type);
        return matched;
      }
    }

    // 2. 兜底查询作者个人动态
    const isOnUserPage = window.location.pathname.startsWith('/u/');
    const limits = isRetry ? [100] : isOnUserPage ? [50, 100] : [20, 50];

    for (const limit of limits) {
      const posts = await this.enqueueTask(() =>
        this.apiService.fetchUserPosts(userId, limit)
      );
      if (this.destroyed) return null;
      const matched = this.findMatchingPost(posts, {
        postContent,
        repostContent,
        timeString
      });
      if (matched) {
        return matched;
      }
      // 如果作者总帖子数已经少于请求的 limit，无需再扩大
      if (Array.isArray(posts) && posts.length < limit) {
        break;
      }
    }

    return null;
  }

  // 加载热评（带同 cacheKey 并发去重）
  async loadAndCacheComments(container, args, isRetry = false) {
    const { cacheKey } = args;
    container.dataset.cacheKey = cacheKey;

    // 防止虚拟列表快速滚动反复挂载触发重复请求
    if (!isRetry && this.inFlightMap.has(cacheKey)) {
      try {
        await this.inFlightMap.get(cacheKey);
        if (!this.destroyed && container.isConnected && this.commentCache.has(cacheKey)) {
          this.renderIntoExistingContainer(container, cacheKey);
        }
      } catch (e) {
        // 由主请求处理
      }
      return;
    }

    const work = (async () => {
      try {
        const loadingElement = container.querySelector('.hot-comments-loading');
        const listElement = container.querySelector('.hot-comments-list');

        const currentPost = await this.resolvePost(args, isRetry);
        if (this.destroyed || this.isPostDetailPage()) {
          this.showNoComments(container);
          return;
        }

        if (!currentPost) {
          if (isRetry) {
            this.commentCache.set(cacheKey, { status: 'NOT_FOUND_RETRY', data: args });
            if (loadingElement) {
              loadingElement.innerHTML = `<span class="no-comments">扩大搜索范围后仍未找到该帖子。</span>`;
              loadingElement.style.display = 'flex';
            }
          } else {
            this.commentCache.set(cacheKey, { status: 'AWAITING_RETRY', data: args });
            this.showRetryForPost(container, args);
          }
          return;
        }

        // 如果拦截数据明确告知评论数为 0，直接移除加载框
        if (currentPost.commentCount === 0) {
          this.commentCache.set(cacheKey, { status: 'NO_COMMENTS', data: args });
          this.showNoComments(container);
          return;
        }

        const comments = await this.enqueueTask(() =>
          this.apiService.fetchPostComments(currentPost.id, currentPost.type, 20)
        );
        if (this.destroyed || this.isPostDetailPage()) {
          this.showNoComments(container);
          return;
        }

        if (loadingElement) {
          loadingElement.style.display = 'none';
        }

        if (comments && comments.length > 0) {
          this.commentCache.set(cacheKey, {
            status: 'SUCCESS',
            data: { ...args, comments }
          });
          const topComments = [...comments]
            .sort((a, b) => b.likeCount - a.likeCount)
            .slice(0, this.getMaxHotComments());
          if (listElement) {
            this.renderComments(listElement, topComments);
          }
        } else {
          this.commentCache.set(cacheKey, { status: 'NO_COMMENTS', data: args });
          this.showNoComments(container);
        }
      } catch (error) {
        if (this.destroyed) return;
        console.warn('加载热评时出错:', error.message || error);
        this.commentCache.set(cacheKey, { status: 'ERROR', data: args });
        this.showError(container, args);
      } finally {
        this.inFlightMap.delete(cacheKey);
      }
    })();

    this.inFlightMap.set(cacheKey, work);
    return work;
  }

  renderIntoExistingContainer(container, cacheKey) {
    const cached = this.commentCache.get(cacheKey);
    if (!cached) return;
    const loadingElement = container.querySelector('.hot-comments-loading');
    const listElement = container.querySelector('.hot-comments-list');

    if (cached.status === 'SUCCESS') {
      if (loadingElement) loadingElement.style.display = 'none';
      const topComments = [...cached.data.comments]
        .sort((a, b) => b.likeCount - a.likeCount)
        .slice(0, this.getMaxHotComments());
      if (listElement) this.renderComments(listElement, topComments);
    } else if (cached.status === 'NO_COMMENTS') {
      this.showNoComments(container);
    } else if (cached.status === 'AWAITING_RETRY') {
      this.showRetryForPost(container, cached.data);
    } else if (cached.status === 'ERROR') {
      this.showError(container, cached.data);
    }
  }

  escapeHtml(text) {
    if (!text) return '';
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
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

    const fallbackAvatar =
      "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjQiIGhlaWdodD0iMjQiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPGNpcmNsZSBjeD0iMTIiIGN5PSIxMiIgcj0iMTAiIGZpbGw9IiNmMGYwZjAiLz4KPHBhdGggZD0iTTEyIDEyYzIuMjA5IDAgNC0xLjc5MSA0LTRzLTEuNzkxLTQtNC00LTQgMS43OTEtNCA0IDEuNzkxIDQgNCA0eiIgZmlsbD0iI2NjYyIvPgo8cGF0aCBkPSJNNCAyMGMwLTQgMy42LTggOC04czggNCA4IDgiIGZpbGw9IiNjY2MiLz4KPC9zdmc+";

    listElement.innerHTML = comments
      .map((comment, index) => {
        const likedClass = comment.liked ? 'liked' : '';
        const bestCommentBadge =
          index === 0 && comment.likeCount > 20
            ? '<span class="best-comment-badge">热评</span>'
            : '';
        const safeScreenName = this.escapeHtml(comment.user.screenName);
        const safeUsername = encodeURIComponent(comment.user.username || '');
        const safeAvatar = this.escapeHtml(comment.user.avatar || fallbackAvatar);

        return `
      <div class="hot-comment-item">
        <div class="comment-user">
          <a href="/u/${safeUsername}" target="_blank" rel="noopener" class="comment-avatar-link">
            <img class="comment-avatar" src="${safeAvatar}" alt="${safeScreenName}" onerror="this.src='${fallbackAvatar}'">
          </a>
          <a href="/u/${safeUsername}" target="_blank" rel="noopener" class="comment-username">${safeScreenName}</a>
          ${bestCommentBadge}
          <div class="comment-likes ${likedClass}" 
               data-comment-id="${this.escapeHtml(comment.id)}" 
               data-target-type="${this.escapeHtml(comment.targetType || 'ORIGINAL_POST')}" 
               data-liked="${Boolean(comment.liked)}"
               role="button">
            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" width="16px" height="16px"><path d="M13.2 2.4c-1.848 0-3.383 3.813-4.526 6.076A.965.965 0 0 1 7.807 9H5.4A2.4 2.4 0 0 0 3 11.4V18a2.4 2.4 0 0 0 2.4 2.4h11.162a3.6 3.6 0 0 0 3.432-2.516l1.82-5.761A2.4 2.4 0 0 0 19.526 9h-3.554c-.732 0-1.215-.764-.984-1.46 1.11-3.336-.03-5.14-1.788-5.14ZM8.1 8.4v12" stroke="currentColor" stroke-width="1.8"></path></svg>
            <span>${comment.likeCount}</span>
          </div>
        </div>
        <div class="comment-content">${this.formatCommentContent(comment.content)}</div>
        ${
          comment.pictures && comment.pictures.length > 0
            ? `<div class="comment-images">
            ${comment.pictures
              .slice(0, 3)
              .map(
                (pic) => `
              <a href="${this.escapeHtml(pic.picUrl)}" target="_blank" rel="noopener" class="comment-image-link">
                <img class="comment-image" src="${this.escapeHtml(pic.thumbnailUrl || pic.picUrl)}" alt="评论图片">
              </a>
            `
              )
              .join('')}
          </div>`
            : ''
        }
      </div>
    `;
      })
      .join('');
  }

  handleCommentClick(event) {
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
        <img src="${this.escapeHtml(src)}" alt="预览图片">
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
    const isLiked = likeButton.dataset.liked === 'true';
    const countSpan = likeButton.querySelector('span');
    const likeCount = parseInt(countSpan.textContent, 10) || 0;

    const originalState = { isLiked, likeCount };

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
      likeButton.classList.toggle('liked', originalState.isLiked);
      countSpan.textContent = originalState.likeCount;
      likeButton.dataset.liked = originalState.isLiked;
    }
  }

  // 格式化评论内容（先分段转义再链接化，避免 URL 被破坏或 XSS）
  formatCommentContent(content) {
    if (!content) return '';

    let text = content;
    if (text.length > 120) {
      text = text.substring(0, 120) + '...';
    }

    const urlRegex = /(https?:\/\/[^\s]+)/g;
    let lastIndex = 0;
    let result = '';
    let match;

    while ((match = urlRegex.exec(text)) !== null) {
      result += this.escapeHtml(text.slice(lastIndex, match.index));
      const safeUrl = this.escapeHtml(match[0]);
      result += `<a href="${safeUrl}" target="_blank" rel="noopener">${safeUrl}</a>`;
      lastIndex = urlRegex.lastIndex;
    }

    result += this.escapeHtml(text.slice(lastIndex));
    return result;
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
          <button class="retry-button" type="button">扩大搜索 (100篇)</button>
        </div>
      `;
      loadingElement.style.display = 'flex';

      loadingElement.querySelector('.retry-button').addEventListener(
        'click',
        (e) => {
          e.preventDefault();
          e.stopPropagation();

          loadingElement.innerHTML = `
            <div class="loading-spinner"></div>
            <span>正在加载评论...</span>
          `;

          this.loadAndCacheComments(container, args, true);
        },
        { once: true }
      );
    }
  }

  // 显示错误状态
  showError(container, args) {
    const loadingElement = container.querySelector('.hot-comments-loading');
    if (loadingElement) {
      loadingElement.innerHTML = `
        <div class="error-wrapper">
          <span class="error-message">加载失败</span>
          <button class="retry-button" type="button">重试</button>
        </div>
      `;
      loadingElement.style.display = 'flex';

      loadingElement.querySelector('.retry-button').addEventListener(
        'click',
        (e) => {
          e.preventDefault();
          e.stopPropagation();

          loadingElement.innerHTML = `
            <div class="loading-spinner"></div>
            <span>正在加载评论...</span>
          `;

          this.loadAndCacheComments(container, args);
        },
        { once: true }
      );
    }
  }

  // 销毁
  destroy() {
    this.destroyed = true;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    window.removeEventListener('message', this.boundHandleInterceptorMessage);
    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.removeListener(this.boundHandleStorageChange);
    }
    this.fetchQueue = [];
    this.inFlightMap.clear();
    // 移除所有热评容器和手动加载按钮
    document
      .querySelectorAll('.hot-comments-container, .load-comments-button-wrapper')
      .forEach((el) => el.remove());
  }
}

// 导出模块
window.HotComments = HotComments;
