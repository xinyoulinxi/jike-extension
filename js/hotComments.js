/**
 * 热评显示功能模块
 * 兼容即刻新版 CSS Modules + 虚拟列表结构，优先利用 MAIN-world 拦截到的真实信息流帖子 ID，
 * 辅以 Cookie/Token 兼容的 REST 兜底查询，在信息流帖子下方稳定展示热门评论。
 */

class HotComments {
  constructor() {
    this.apiService = new ApiService();
    this.processedPosts = new WeakMap();
    this.slotCache = new WeakMap();
    this.observer = null;
    this.debounceTimer = null;
    this.scrollSettleTimer = null;
    this.isScrolling = false;
    this.settings = { loadCommentsByDefault: true, maxHotComments: 5 };
    this.commentCache = new Map();
    this.commentCacheByPostId = new Map();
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
    this.boundHandleScroll = this.handleScroll.bind(this);

    this.init();
  }

  async init() {
    window.addEventListener('message', this.boundHandleInterceptorMessage);
    window.addEventListener('scroll', this.boundHandleScroll, { capture: true, passive: true });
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
      if (!this.destroyed && !this.isScrolling) this.processExistingPosts();
    }, 800);
    setTimeout(() => {
      if (!this.destroyed && !this.isScrolling) this.processExistingPosts();
    }, 2000);
  }

  // 监听滚动容器（包括 div.mantine-ScrollArea-viewport）：滚动期间暂停 DOM 高度注入，彻底杜绝向上滚动被顶回的死锁
  handleScroll(event) {
    if (this.destroyed) return;
    const target = event?.target;
    if (
      target &&
      target !== document &&
      target !== window &&
      target.closest?.('.jike-plus-repost-popover, .download-modal, .jike-plus-modal-overlay')
    ) {
      return;
    }

    this.isScrolling = true;
    if (this.scrollSettleTimer) {
      clearTimeout(this.scrollSettleTimer);
    }
    this.scrollSettleTimer = setTimeout(() => {
      this.scrollSettleTimer = null;
      this.isScrolling = false;
      if (!this.destroyed) {
        this.processExistingPosts();
      }
    }, 160);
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

  scheduleProcessPosts(delay = 220) {
    if (this.destroyed) return;
    // 滚动进行中等待 scroll settle 统一处理，避免在虚拟列表重排期间注入高度引发反弹死锁
    if (this.isScrolling) return;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      if (!this.destroyed && !this.isScrolling) {
        this.processExistingPosts();
      }
    }, delay);
  }

  // 启动 DOM 监听器（在微任务阶段同步恢复已缓存的热评 DOM 节点，抢在 Layout / ResizeObserver / Paint 之前还原精确高度）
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

      let hasUncachedNewCard = false;

      for (const mutation of mutations) {
        if (mutation.type !== 'childList' || mutation.addedNodes.length === 0) continue;

        // 快路径 1：虚拟列表把 _post_ 挂载回已有槽位 div，在微任务内同步挂回原热评节点（Δ高度 = 0px，零跳动）
        const targetSlot = mutation.target;
        if (targetSlot && targetSlot.nodeType === Node.ELEMENT_NODE && this.slotCache.has(targetSlot)) {
          if (this.trySyncRestoreSlot(targetSlot)) {
            continue;
          }
        }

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

          if (this.slotCache.has(node) && this.trySyncRestoreSlot(node)) {
            continue;
          }

          if (
            node.matches?.('button[aria-label="评论"], .jk-7fx8pr, [class*="_post_"], [class*="_actions_"], [data-index]') ||
            node.querySelector?.('button[aria-label="评论"], .jk-7fx8pr')
          ) {
            // 快路径 2：检查新挂载卡片是否命中会话缓存（支持微任务内同步还原）
            const allRestored = this.trySyncRestoreAddedSubtree(node);
            if (!allRestored) {
              hasUncachedNewCard = true;
            }
          }
        }
      }

      if (hasUncachedNewCard) {
        this.scheduleProcessPosts(220);
      }
    });

    this.observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  // 在 MutationObserver 微任务阶段同步把缓存的真实 DOM 节点挂回槽位（抢在 ResizeObserver 与浏览器首帧绘制之前）
  trySyncRestoreSlot(slotEl) {
    const slotRecord = this.slotCache.get(slotEl);
    if (!slotRecord || !slotRecord.entry) return false;
    const entry = slotRecord.entry;

    const commentBtn = slotEl.querySelector('button[aria-label="评论"]');
    if (!commentBtn) return false;
    const card = this.findCardRootFromCommentButton(commentBtn);
    if (!card) return false;

    if (entry.status === 'NO_COMMENTS') {
      this.processedPosts.set(card, slotRecord.cacheKey || '');
      return true;
    }

    if (entry.status === 'SUCCESS' && entry.hasBeenMeasuredWithComments) {
      this.attachCachedContainer(card, entry, true, slotEl, slotRecord.userId);
      this.processedPosts.set(card, slotRecord.cacheKey || '');
      return true;
    }

    return false;
  }

  // 检查新挂载子树中的卡片：若已测量并缓存过热评则微任务同步还原，否则返回 false 交给后续静默拉取
  trySyncRestoreAddedSubtree(rootNode) {
    const commentButtons = [];
    if (rootNode.matches?.('button[aria-label="评论"]')) {
      commentButtons.push(rootNode);
    } else if (rootNode.querySelectorAll) {
      commentButtons.push(...rootNode.querySelectorAll('button[aria-label="评论"]'));
    }
    if (commentButtons.length === 0) return false;

    let allHandled = true;
    for (const btn of commentButtons) {
      const card = this.findCardRootFromCommentButton(btn);
      if (!card) continue;
      if (card.querySelector('.hot-comments-container, .load-comments-button-wrapper')) continue;

      const slotEl = this.getFeedSlotElement(card);
      if (slotEl && this.slotCache.has(slotEl) && this.trySyncRestoreSlot(slotEl)) {
        continue;
      }

      const header = card.querySelector('header');
      const userLink =
        (header && header.querySelector('a[href*="/u/"]')) ||
        card.querySelector('a[href*="/u/"]');
      const userId = this.extractUserIdFromHref(userLink?.getAttribute('href') || '');
      if (!userId) {
        allHandled = false;
        continue;
      }

      const timeString = this.extractTimeString(card);
      const { postContent, repostContent, repostAuthorUid } = this.extractPostContents(card);
      const mediaFingerprint = postContent.length < 16 ? this.extractMediaFingerprint(card) : '';
      const cacheKey = this.buildStableCacheKey(
        userId,
        postContent,
        repostContent,
        mediaFingerprint,
        timeString,
        repostAuthorUid
      );

      const matchedPost = this.matchInterceptedPostSync(userId, postContent, repostContent, timeString);
      const cached = this.getCachedEntry(cacheKey, matchedPost?.id || null, slotEl, userId);

      if (cached && cached.status === 'NO_COMMENTS') {
        this.processedPosts.set(card, cacheKey);
        continue;
      }

      if (cached && cached.status === 'SUCCESS' && cached.hasBeenMeasuredWithComments) {
        this.attachCachedContainer(card, cached, true, slotEl, userId);
        this.processedPosts.set(card, cacheKey);
        continue;
      }

      allHandled = false;
    }

    return allHandled;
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

  // 提取主贴正文、转发引用正文与被转发原作者（严格排除圈子胶囊、操作栏、热评区，防止纯图贴撞键漂移）
  extractPostContents(postElement) {
    const contentWrapper =
      postElement.querySelector('[class*="_contentWrapper_"]') || postElement;

    const quotedCards = Array.from(
      contentWrapper.querySelectorAll('[data-anonymous-gated-interaction="true"], [class*="_root_1kp3y_"]')
    );

    let postContent = '';
    const contentNodes = contentWrapper.querySelectorAll(
      '[class*="_content_"], .jk-1i93uyw, .jk-r803v3'
    );
    for (const node of contentNodes) {
      if (quotedCards.some((qc) => qc.contains(node))) continue;
      if (node.closest('a[href*="/topic/"]')) continue;
      if (node.closest('header') || node.closest('[class*="_actions_"]')) continue;
      if (node.closest('.hot-comments-container')) continue;
      const text = (node.textContent || '').trim();
      if (text) {
        postContent = text;
        break;
      }
    }

    let repostContent = '';
    let repostAuthorUid = '';
    for (const qc of quotedCards) {
      const quotedContentNode = qc.querySelector('[class*="_content_"]');
      const quotedAuthorLink = qc.querySelector('a[href*="/u/"]');
      if (quotedContentNode) {
        repostContent = (quotedContentNode.textContent || '').trim();
        repostAuthorUid = this.extractUserIdFromHref(quotedAuthorLink?.getAttribute('href') || '') || '';
        break;
      }
    }

    return { postContent, repostContent, repostAuthorUid };
  }

  // 提取帖子首张正文配图的稳定路径作为纯图贴/短文贴缓存指纹（不受相对时间变化影响）
  extractMediaFingerprint(postElement) {
    const contentWrapper =
      postElement.querySelector('[class*="_contentWrapper_"]') || postElement;
    const imgs = contentWrapper.querySelectorAll('img[src]');
    for (const img of imgs) {
      if (img.closest('header') || img.closest('.hot-comments-container')) continue;
      if (img.closest('[class*="_avatar_"]') || img.closest('.mantine-Avatar-root')) continue;
      const src = img.getAttribute('src') || '';
      if (!src || src.startsWith('data:')) continue;
      try {
        const u = new URL(src, window.location.origin);
        return u.pathname.slice(-48);
      } catch (e) {
        return src.split('?')[0].slice(-48);
      }
    }
    return '';
  }

  // 获取即刻虚拟列表永久保留的槽位外层 div（滚动卸载 _post_ 时该槽位节点不会被销毁）
  getFeedSlotElement(postElement) {
    const postWrapper = postElement.closest('[class*="_post_"]') || postElement;
    const slot = postWrapper.parentElement;
    if (slot && slot !== document.body && slot.parentElement) {
      return slot;
    }
    return null;
  }

  // 判断当前卡片是否处于安全可注入热评的视口状态：
  // 1) 跳过虚拟列表正在测量中的 opacity: 0 槽位
  // 2) 仅注入操作栏已进入视口顶部下方（barRect.top >= 0）的可见卡片，严禁向视口上方离屏卡片增高，避免滚动锚定把页面顶回下方
  isCardSafeToInject(postElement, actionBar) {
    if (!postElement || !postElement.isConnected || !actionBar || !actionBar.isConnected) {
      return false;
    }
    const slot = this.getFeedSlotElement(postElement);
    if (slot && slot.style && slot.style.opacity === '0') {
      return false;
    }
    const barRect = actionBar.getBoundingClientRect();
    if (barRect.width === 0 && barRect.height === 0) {
      return false;
    }
    const vh = window.innerHeight || document.documentElement.clientHeight || 900;
    return barRect.top >= 0 && barRect.top <= vh + 80;
  }

  // 构建抗时间漂移且防撞键的稳定缓存键（页面刷新前永久命中）
  buildStableCacheKey(userId, postContent, repostContent, mediaFingerprint, timeString, repostAuthorUid = '') {
    const normPost = this.normalizeText(postContent).substring(0, 60);
    const normRepost = this.normalizeText(repostContent).substring(0, 40);
    const mediaTag = mediaFingerprint && normPost.length < 16 ? `|m:${mediaFingerprint}` : '';
    const repostTag = repostAuthorUid ? `|r:${repostAuthorUid}` : '';
    if (normPost || normRepost) {
      return `${userId}|t|${normPost}|${normRepost}${repostTag}${mediaTag}`;
    }
    if (mediaFingerprint) {
      return `${userId}|m|${mediaFingerprint}${repostTag}`;
    }
    return `${userId}|x|${timeString || 'empty'}${repostTag}`;
  }

  // 同步尝试在拦截数据池中匹配帖子对象（0额外请求）
  matchInterceptedPostSync(userId, postContent, repostContent, timeString) {
    const interceptedUserPosts = this.feedPostsByUser.get(userId);
    if (!interceptedUserPosts || interceptedUserPosts.size === 0) return null;
    return this.findMatchingPost(Array.from(interceptedUserPosts.values()), {
      postContent,
      repostContent,
      timeString
    });
  }

  getCachedEntry(cacheKey, postId = null, slotEl = null, userId = '') {
    // 1. 优先命中永久槽位缓存（同一条动态在虚拟列表滚出再滚回时槽位 1 对 1 对应，绝不漂移）
    if (slotEl && this.slotCache.has(slotEl)) {
      const slotRecord = this.slotCache.get(slotEl);
      if (slotRecord && (!userId || slotRecord.userId === userId)) {
        return slotRecord.entry;
      }
    }
    // 2. 命中精确 postId 会话缓存
    if (postId && this.commentCacheByPostId.has(postId)) {
      const entry = this.commentCacheByPostId.get(postId);
      if (cacheKey) this.commentCache.set(cacheKey, entry);
      if (slotEl && userId) this.slotCache.set(slotEl, { userId, cacheKey, postId, entry });
      return entry;
    }
    // 3. 命中稳定内容指纹缓存
    if (cacheKey && this.commentCache.has(cacheKey)) {
      const entry = this.commentCache.get(cacheKey);
      if (slotEl && userId) this.slotCache.set(slotEl, { userId, cacheKey, postId: entry.postId || null, entry });
      return entry;
    }
    return null;
  }

  setCachedEntry(cacheKey, entry, postId = null, slotEl = null, userId = '') {
    // 清理缓存对象中的 DOM 引用，避免虚拟列表卸载节点后内存泄漏（containerEl 为可复用的热评子树）
    const sanitizedData = entry.data ? { ...entry.data } : {};
    delete sanitizedData.postElement;
    delete sanitizedData.slotEl;
    const prev = (cacheKey && this.commentCache.get(cacheKey)) || (postId && this.commentCacheByPostId.get(postId)) || null;
    const stored = {
      status: entry.status,
      postId: postId || entry.postId || prev?.postId || null,
      cacheKey: cacheKey || entry.cacheKey || prev?.cacheKey || '',
      hasBeenMeasuredWithComments: Boolean(
        entry.hasBeenMeasuredWithComments || prev?.hasBeenMeasuredWithComments
      ),
      containerEl: entry.containerEl || prev?.containerEl || null,
      data: sanitizedData
    };
    if (cacheKey) {
      this.commentCache.set(cacheKey, stored);
    }
    if (stored.postId) {
      this.commentCacheByPostId.set(stored.postId, stored);
    }
    if (slotEl && userId) {
      this.slotCache.set(slotEl, { userId, cacheKey: stored.cacheKey, postId: stored.postId, entry: stored });
    }
    return stored;
  }

  // 构建并缓存独立的可复用热评容器 DOM 节点
  buildCommentContainerElement(cacheKey, comments, fromCache = false) {
    const container = document.createElement('div');
    container.className = fromCache
      ? 'hot-comments-container from-cache'
      : 'hot-comments-container';
    container.dataset.cacheKey = cacheKey || '';
    container.dataset.maxCount = String(this.getMaxHotComments());
    container.innerHTML = `
      <div class="hot-comments-header">
        <span class="hot-comments-title">热评</span>
      </div>
      <div class="hot-comments-loading" style="display: none;">
        <div class="loading-spinner"></div>
        <span>正在加载评论...</span>
      </div>
      <div class="hot-comments-list"></div>
    `;

    container.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    const listElement = container.querySelector('.hot-comments-list');
    listElement.addEventListener('click', this.boundHandleCommentClick);

    const topComments = [...comments]
      .sort((a, b) => b.likeCount - a.likeCount)
      .slice(0, this.getMaxHotComments());
    this.renderComments(listElement, topComments);

    return container;
  }

  // 将缓存的热评 DOM 节点无闪挂载到卡片操作栏之后，并标记该槽位已被虚拟列表测量过热评高度
  attachCachedContainer(postElement, cachedEntry, isSyncRestore = false, slotEl = null, userId = '') {
    if (!cachedEntry || cachedEntry.status !== 'SUCCESS' || !cachedEntry.data?.comments?.length) {
      return false;
    }
    if (postElement.querySelector('.hot-comments-container')) {
      return true;
    }

    const actionBar = this.findActionBar(postElement);
    if (!actionBar || !actionBar.parentNode) {
      return false;
    }

    const maxCountStr = String(this.getMaxHotComments());
    let containerEl = cachedEntry.containerEl;

    // 若尚未构建、条数设置变更、或该节点当前仍挂在另一张可见卡片上，则构建新节点
    if (!containerEl || containerEl.dataset.maxCount !== maxCountStr || containerEl.isConnected) {
      containerEl = this.buildCommentContainerElement(
        cachedEntry.cacheKey || '',
        cachedEntry.data.comments,
        isSyncRestore
      );
      if (!cachedEntry.containerEl || !cachedEntry.containerEl.isConnected) {
        cachedEntry.containerEl = containerEl;
      }
    } else if (isSyncRestore) {
      containerEl.classList.add('from-cache');
    }

    actionBar.parentNode.insertBefore(containerEl, actionBar.nextSibling);
    cachedEntry.hasBeenMeasuredWithComments = true;

    const targetSlot = slotEl || this.getFeedSlotElement(postElement);
    if (targetSlot && userId) {
      this.slotCache.set(targetSlot, {
        userId,
        cacheKey: cachedEntry.cacheKey || '',
        postId: cachedEntry.postId || null,
        entry: cachedEntry
      });
    }
    return true;
  }

  // 处理当前视口内可见帖子
  processExistingPosts() {
    if (this.destroyed || this.isScrolling) return;
    if (this.isPostDetailPage()) {
      this.clearRenderedComments();
      return;
    }

    const posts = this.findPostCards();
    if (posts.length === 0) return;

    posts.forEach((post) => {
      this.processPost(post);
    });
  }

  async processPost(postElement) {
    if (this.destroyed || this.isScrolling) return;

    const actionBar = this.findActionBar(postElement);
    if (!actionBar) return;

    // 评论数为 0 时直接跳过，避免无意义的接口请求
    const commentCount = this.parseCommentCount(actionBar);
    if (commentCount === 0) {
      return;
    }

    // 关键：仅处理操作栏已在视口内（top >= 0）且已完成测量的帖子，绝不修改视口上方离屏槽位高度
    if (!this.isCardSafeToInject(postElement, actionBar)) {
      return;
    }

    const header = postElement.querySelector('header');
    const userLink =
      (header && header.querySelector('a[href*="/u/"]')) ||
      postElement.querySelector('a[href*="/u/"]');
    if (!userLink) return;

    const userId = this.extractUserIdFromHref(userLink.getAttribute('href') || '');
    if (!userId) return;

    const slotEl = this.getFeedSlotElement(postElement);
    const timeString = this.extractTimeString(postElement);
    const { postContent, repostContent, repostAuthorUid } = this.extractPostContents(postElement);
    const mediaFingerprint = postContent.length < 16 ? this.extractMediaFingerprint(postElement) : '';

    const cacheKey = this.buildStableCacheKey(
      userId,
      postContent,
      repostContent,
      mediaFingerprint,
      timeString,
      repostAuthorUid
    );

    // 若当前 DOM 卡片已经挂载了热评或手动按钮，则保持不动（避免重复渲染与抖动）
    const existingContainer = postElement.querySelector('.hot-comments-container');
    const existingBtn = postElement.querySelector('.load-comments-button-wrapper');
    if (existingContainer || existingBtn) {
      this.processedPosts.set(postElement, cacheKey);
      return;
    }

    // 优先通过永久槽位缓存 / 精确 postId / 稳定指纹命中会话缓存（0网络请求、无动画瞬时恢复）
    const matchedPost = this.matchInterceptedPostSync(userId, postContent, repostContent, timeString);
    const cached = this.getCachedEntry(cacheKey, matchedPost?.id || null, slotEl, userId);
    if (cached) {
      this.processedPosts.set(postElement, cacheKey);
      this.renderFromCache(postElement, cached.cacheKey || cacheKey, cached, true);
      return;
    }

    this.processedPosts.set(postElement, cacheKey);

    const args = {
      postElement,
      slotEl,
      userId,
      postContent,
      repostContent,
      timeString,
      cacheKey
    };

    if (this.settings.loadCommentsByDefault) {
      // 静默后台拉取，不提前插入“正在加载评论...”占位框，避免两次高度跳动与加载闪烁
      this.fetchAndRenderSilently(args);
    } else {
      this.addLoadCommentsButton(args);
    }
  }

  renderFromCache(postElement, cacheKey, cachedEntry = null, instant = false) {
    const cached = cachedEntry || this.commentCache.get(cacheKey);
    if (!cached) return;
    const { status, data } = cached;

    if (status === 'NO_COMMENTS') {
      return;
    }

    if (status === 'MANUAL_LOAD') {
      this.addLoadCommentsButton({ ...data, postElement, cacheKey });
      return;
    }

    if (status === 'SUCCESS') {
      const slotEl = this.getFeedSlotElement(postElement);
      const userId = data?.userId || '';
      this.attachCachedContainer(postElement, cached, instant, slotEl, userId);
      return;
    }

    // 静默策略：未匹配或网络错误时不强行塞入报错盒子撑坏信息流布局（仅手动点击加载时展示错误提示）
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

    this.setCachedEntry(cacheKey, { status: 'MANUAL_LOAD', data: args });

    const buttonWrapper = document.createElement('div');
    buttonWrapper.className = 'load-comments-button-wrapper';
    buttonWrapper.dataset.cacheKey = cacheKey;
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

  // 添加热评容器（fromCache = true 时禁用入场动画，实现滚动回来无感秒现）
  addHotCommentsContainer(postElement, fromCache = false) {
    const existing = postElement.querySelector('.hot-comments-container');
    if (existing) return existing;

    const actionBar = this.findActionBar(postElement);
    if (!actionBar || !actionBar.parentNode) {
      return null;
    }

    const hotCommentsContainer = document.createElement('div');
    hotCommentsContainer.className = fromCache
      ? 'hot-comments-container from-cache'
      : 'hot-comments-container';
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
    const strippedRepost = repostContent ? repostContent.replace(/^[^:：\n]{1,30}[:：]\s*/, '') : '';
    const normRepost = this.normalizeText(strippedRepost || repostContent);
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

  // 静默后台拉取并缓存热评，拉取完成后仅在帖子仍可见且未滚动时一次性插入 DOM（零占位跳动、绝不重复请求）
  async fetchAndRenderSilently(args) {
    const { postElement, slotEl, userId, cacheKey } = args;

    if (this.inFlightMap.has(cacheKey)) {
      try {
        await this.inFlightMap.get(cacheKey);
        if (!this.destroyed && !this.isScrolling && postElement.isConnected) {
          const actionBar = this.findActionBar(postElement);
          const cached = this.getCachedEntry(cacheKey, null, slotEl, userId);
          if (cached && actionBar && this.isCardSafeToInject(postElement, actionBar)) {
            this.renderFromCache(postElement, cached.cacheKey || cacheKey, cached, false);
          }
        }
      } catch (e) {}
      return;
    }

    const work = (async () => {
      try {
        const currentPost = await this.resolvePost(args, false);
        if (this.destroyed || this.isPostDetailPage()) return;

        if (!currentPost) {
          this.setCachedEntry(cacheKey, { status: 'NO_COMMENTS', data: args }, null, slotEl, userId);
          return;
        }

        const cachedById = this.commentCacheByPostId.get(currentPost.id);
        let storedEntry = null;
        if (cachedById) {
          storedEntry = this.setCachedEntry(cacheKey, cachedById, currentPost.id, slotEl, userId);
        } else if (currentPost.commentCount === 0) {
          storedEntry = this.setCachedEntry(cacheKey, { status: 'NO_COMMENTS', data: args }, currentPost.id, slotEl, userId);
        } else {
          const comments = await this.enqueueTask(() =>
            this.apiService.fetchPostComments(currentPost.id, currentPost.type, 20)
          );
          if (this.destroyed || this.isPostDetailPage()) return;

          if (comments && comments.length > 0) {
            storedEntry = this.setCachedEntry(
              cacheKey,
              { status: 'SUCCESS', data: { ...args, comments } },
              currentPost.id,
              slotEl,
              userId
            );
          } else {
            storedEntry = this.setCachedEntry(cacheKey, { status: 'NO_COMMENTS', data: args }, currentPost.id, slotEl, userId);
          }
        }

        // 仅在卡片仍然挂在 DOM 上、当前未滚动、且操作栏处于视口安全区时一次性渲染热评
        if (storedEntry && storedEntry.status === 'SUCCESS' && !this.isScrolling && postElement.isConnected) {
          const actionBar = this.findActionBar(postElement);
          if (actionBar && this.isCardSafeToInject(postElement, actionBar)) {
            this.renderFromCache(postElement, cacheKey, storedEntry, false);
          }
        }
      } catch (error) {
        if (this.destroyed) return;
        console.warn('静默加载热评失败:', error.message || error);
      } finally {
        this.inFlightMap.delete(cacheKey);
      }
    })();

    this.inFlightMap.set(cacheKey, work);
    return work;
  }

  // 加载热评（手动点击查看按钮或重试时使用，带同 cacheKey 并发去重）
  async loadAndCacheComments(container, args, isRetry = false) {
    const { cacheKey, slotEl, userId } = args;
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
            this.setCachedEntry(cacheKey, { status: 'NOT_FOUND_RETRY', data: args });
            if (loadingElement) {
              loadingElement.innerHTML = `<span class="no-comments">扩大搜索范围后仍未找到该帖子。</span>`;
              loadingElement.style.display = 'flex';
            }
          } else {
            this.setCachedEntry(cacheKey, { status: 'AWAITING_RETRY', data: args });
            this.showRetryForPost(container, args);
          }
          return;
        }

        // 若该 postId 之前在本页会话中已经拉取过热评，直接复用缓存，绝不重复请求
        const cachedById = this.commentCacheByPostId.get(currentPost.id);
        if (cachedById && !isRetry) {
          this.setCachedEntry(cacheKey, cachedById, currentPost.id, slotEl, userId);
          this.renderIntoExistingContainer(container, cacheKey);
          return;
        }

        // 如果拦截数据明确告知评论数为 0，直接移除加载框
        if (currentPost.commentCount === 0) {
          this.setCachedEntry(cacheKey, { status: 'NO_COMMENTS', data: args }, currentPost.id, slotEl, userId);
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
          container.dataset.maxCount = String(this.getMaxHotComments());
          const topComments = [...comments]
            .sort((a, b) => b.likeCount - a.likeCount)
            .slice(0, this.getMaxHotComments());
          if (listElement) {
            this.renderComments(listElement, topComments);
          }
          this.setCachedEntry(
            cacheKey,
            {
              status: 'SUCCESS',
              hasBeenMeasuredWithComments: true,
              containerEl: container,
              data: { ...args, comments }
            },
            currentPost.id,
            slotEl,
            userId
          );
        } else {
          this.setCachedEntry(cacheKey, { status: 'NO_COMMENTS', data: args }, currentPost.id, slotEl, userId);
          this.showNoComments(container);
        }
      } catch (error) {
        if (this.destroyed) return;
        console.warn('加载热评时出错:', error.message || error);
        this.setCachedEntry(cacheKey, { status: 'ERROR', data: args });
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
      container.dataset.maxCount = String(this.getMaxHotComments());
      const topComments = [...cached.data.comments]
        .sort((a, b) => b.likeCount - a.likeCount)
        .slice(0, this.getMaxHotComments());
      if (listElement) this.renderComments(listElement, topComments);
      cached.containerEl = container;
      cached.hasBeenMeasuredWithComments = true;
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
      // 同步点赞状态到内存缓存，滚出屏幕再滚回来时保留点赞状态
      const container = likeButton.closest('.hot-comments-container');
      const cacheKey = container?.dataset?.cacheKey;
      const cached = cacheKey ? this.commentCache.get(cacheKey) : null;
      if (cached?.data?.comments) {
        const target = cached.data.comments.find((c) => c.id === commentId);
        if (target) {
          target.liked = newState.isLiked;
          target.likeCount = newState.likeCount;
        }
      }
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
    if (this.scrollSettleTimer) {
      clearTimeout(this.scrollSettleTimer);
      this.scrollSettleTimer = null;
    }
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    window.removeEventListener('message', this.boundHandleInterceptorMessage);
    window.removeEventListener('scroll', this.boundHandleScroll, { capture: true });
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
