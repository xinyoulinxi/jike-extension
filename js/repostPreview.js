/**
 * 转发/分享内容右侧详情悬停弹窗模块
 * 当鼠标悬停在信息流中被截断的转发原帖卡片或分享链接卡片上时，
 * 在卡片右侧平滑弹出类似详情页的完整内容弹窗（完整正文、全部配图/大图预览、链接卡片、圈子、互动数据、热门评论）。
 */

class RepostPreview {
  constructor() {
    this.enabled = true;
    this.apiService = new ApiService();
    this.postsByUser = new Map();
    this.postsById = new Map();
    this.targetsByAuthor = new Map();
    this.domResolveCache = new Map();
    this.detailBundleCache = new Map();

    this.popover = null;
    this.currentTrigger = null;
    this.currentRequestToken = 0;
    this.hoverTimer = null;
    this.hideTimer = null;
    this.pinned = false;
    this.lastPlacement = 'right';
    this.lastUrl = window.location.href;
    this.urlObserver = null;

    this.boundHandleInterceptorMessage = this.handleInterceptorMessage.bind(this);
    this.boundHandleMouseOver = this.handleMouseOver.bind(this);
    this.boundHandleMouseOut = this.handleMouseOut.bind(this);
    this.boundHandleKeyDown = this.handleKeyDown.bind(this);
    this.boundHandleDocClick = this.handleDocClick.bind(this);
  }

  init(enabled = true) {
    this.enabled = !!enabled;
    window.addEventListener('message', this.boundHandleInterceptorMessage);
    this.requestInterceptedData();

    if (this.enabled) {
      this.attachListeners();
    }
  }

  setEnabled(enabled) {
    const next = !!enabled;
    if (this.enabled === next && (next ? !!this.popover : true)) return;
    this.enabled = next;
    if (this.enabled) {
      this.attachListeners();
      this.requestInterceptedData();
    } else {
      this.detachListeners();
      this.hidePopover(true);
    }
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
    if (event.source !== window || event.origin !== window.location.origin) return;
    const msg = event.data;
    if (!msg || msg.source !== 'jike-plus-interceptor') return;

    if (msg.type === 'FEED_POSTS' && Array.isArray(msg.posts)) {
      for (const post of msg.posts) {
        this.indexPost(post);
      }
    }
  }

  indexPost(post) {
    if (!post || !post.id) return;
    this.postsById.set(post.id, post);
    const uid = post.username || post.user?.username || '';
    if (uid) {
      if (!this.postsByUser.has(uid)) {
        this.postsByUser.set(uid, new Map());
      }
      this.postsByUser.get(uid).set(post.id, post);
    }
    if (post.repostTarget && post.repostTarget.id) {
      const target = post.repostTarget;
      this.postsById.set(target.id, target);
      const targetUid = target.username || target.user?.username || post.repostUsername || '';
      if (targetUid) {
        if (!this.targetsByAuthor.has(targetUid)) {
          this.targetsByAuthor.set(targetUid, new Map());
        }
        this.targetsByAuthor.get(targetUid).set(target.id, target);
      }
    }
  }

  ensurePopover() {
    if (this.popover && this.popover.isConnected) return this.popover;

    document.querySelectorAll('.jike-plus-repost-popover').forEach((el) => el.remove());

    const el = document.createElement('div');
    el.className = 'jike-plus-repost-popover';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', '转发与分享内容详情预览');

    el.addEventListener('mouseenter', () => {
      this.clearHideTimer();
    });

    el.addEventListener('mouseleave', () => {
      if (!this.pinned) {
        this.scheduleHide(280);
      }
    });

    el.addEventListener('click', (e) => {
      e.stopPropagation();
      this.handlePopoverClick(e);
    });

    document.body.appendChild(el);
    this.popover = el;
    return el;
  }

  attachListeners() {
    document.removeEventListener('mouseover', this.boundHandleMouseOver);
    document.removeEventListener('mouseout', this.boundHandleMouseOut);
    document.removeEventListener('keydown', this.boundHandleKeyDown);
    document.removeEventListener('click', this.boundHandleDocClick);

    document.addEventListener('mouseover', this.boundHandleMouseOver);
    document.addEventListener('mouseout', this.boundHandleMouseOut);
    document.addEventListener('keydown', this.boundHandleKeyDown);
    document.addEventListener('click', this.boundHandleDocClick);

    if (!this.urlObserver) {
      this.lastUrl = window.location.href;
      this.urlObserver = new MutationObserver(() => {
        if (window.location.href !== this.lastUrl) {
          this.lastUrl = window.location.href;
          this.hidePopover(true);
        }
      });
      this.urlObserver.observe(document.documentElement, { childList: true, subtree: true });
    }
  }

  detachListeners() {
    document.removeEventListener('mouseover', this.boundHandleMouseOver);
    document.removeEventListener('mouseout', this.boundHandleMouseOut);
    document.removeEventListener('keydown', this.boundHandleKeyDown);
    document.removeEventListener('click', this.boundHandleDocClick);
    if (this.urlObserver) {
      this.urlObserver.disconnect();
      this.urlObserver = null;
    }
  }

  clearHoverTimer() {
    if (this.hoverTimer) {
      clearTimeout(this.hoverTimer);
      this.hoverTimer = null;
    }
  }

  clearHideTimer() {
    if (this.hideTimer) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
  }

  scheduleHide(delay = 340) {
    this.clearHideTimer();
    this.hideTimer = setTimeout(() => {
      this.hideTimer = null;
      if (!this.pinned) {
        this.hidePopover(false);
      }
    }, delay);
  }

  hidePopover(force = false) {
    this.clearHoverTimer();
    this.clearHideTimer();
    if (force) {
      this.pinned = false;
    }
    this.currentTrigger = null;
    this.currentRequestToken++;
    if (this.popover) {
      this.popover.classList.remove('show', 'is-pinned');
    }
  }

  handleKeyDown(event) {
    if (event.key === 'Escape' && this.popover?.classList.contains('show')) {
      this.hidePopover(true);
    }
  }

  handleDocClick(event) {
    if (!this.popover?.classList.contains('show')) return;
    if (this.popover.contains(event.target)) return;
    if (this.currentTrigger && this.currentTrigger.contains(event.target)) return;
    this.hidePopover(true);
  }

  // 识别鼠标是否位于转发原帖卡片或分享链接卡片内
  findPreviewTrigger(target) {
    if (!target || target.nodeType !== Node.ELEMENT_NODE) return null;
    if (
      target.closest(
        '.jike-plus-repost-popover, .jike-plus-modal-overlay, .jike-plus-lightbox, .hot-comments-container, .user-preview-card, .mantine-HoverCard-dropdown'
      )
    ) {
      return null;
    }

    const candidate = target.closest(
      '[data-anonymous-gated-interaction="true"], [class*="_root_1kp3y_"]'
    );
    if (!candidate) return null;

    // 必须位于动态正文容器内，且不是整个外层帖子卡片
    const contentWrapper = candidate.closest('[class*="_contentWrapper_"]');
    if (!contentWrapper) return null;
    if (candidate.querySelector('button[aria-label="评论"]')) return null;

    // 情况 1：转发/引用原帖卡片（含原作者头像链接与引用正文）
    const hasQuotedAuthor = Boolean(candidate.querySelector('a[href*="/u/"]'));
    const hasQuotedContent = Boolean(candidate.querySelector('[class*="_content_"]'));
    if (hasQuotedAuthor && (hasQuotedContent || candidate.querySelector('main'))) {
      return { el: candidate, kind: 'repost' };
    }

    // 情况 2：分享链接/播客/外链卡片（含标题 header 与来源 footer 或封面图，不含用户主页链接）
    const hasShareHeader = Boolean(candidate.querySelector('header, [class*="_header_"]'));
    const hasShareMeta = Boolean(candidate.querySelector('footer, [class*="_footer_"], img'));
    if (!hasQuotedAuthor && hasShareHeader && hasShareMeta) {
      return { el: candidate, kind: 'share' };
    }

    return null;
  }

  handleMouseOver(event) {
    if (!this.enabled) return;

    const triggerInfo = this.findPreviewTrigger(event.target);
    if (!triggerInfo) return;

    // 如果当前已固定展示另一条内容，不自动打断用户阅读
    if (this.pinned && this.popover?.classList.contains('show')) {
      return;
    }

    this.clearHideTimer();

    if (this.currentTrigger === triggerInfo.el && this.popover?.classList.contains('show')) {
      return;
    }

    this.clearHoverTimer();
    this.hoverTimer = setTimeout(() => {
      this.hoverTimer = null;
      if (!this.enabled || !triggerInfo.el.isConnected) return;
      this.openForTrigger(triggerInfo.el, triggerInfo.kind);
    }, 260);
  }

  handleMouseOut(event) {
    if (!this.enabled) return;
    const leavingTrigger = this.findPreviewTrigger(event.target);
    if (!leavingTrigger) return;

    const related = event.relatedTarget;
    if (related && leavingTrigger.el.contains(related)) return;
    if (related && this.popover && this.popover.contains(related)) return;

    this.clearHoverTimer();
    if (!this.pinned && this.popover?.classList.contains('show')) {
      this.scheduleHide(340);
    }
  }

  findOuterPostCard(el) {
    let cur = el.parentElement;
    let depth = 0;
    while (cur && cur !== document.body && depth < 12) {
      if (cur.querySelector('header') && cur.querySelector('button[aria-label="评论"]')) {
        if (cur.querySelectorAll('button[aria-label="评论"]').length === 1) {
          return cur;
        }
        break;
      }
      cur = cur.parentElement;
      depth++;
    }
    return null;
  }

  extractUidFromHref(href) {
    if (!href) return '';
    const match = href.match(/\/u\/([^\/\?]+)/);
    return match ? match[1] : '';
  }

  normalizeText(text) {
    if (!text) return '';
    return String(text)
      .replace(/\s+/g, '')
      .replace(/(展开|收起|全文)$/g, '')
      .replace(/(\.{3}|…+)$/g, '');
  }

  stripQuotedAuthorPrefix(text) {
    if (!text) return '';
    return String(text).replace(/^[^:：\n]{1,36}[:：]\s*/, '').trim();
  }

  extractOuterCardContext(triggerEl) {
    const outerCard = this.findOuterPostCard(triggerEl);
    let parentUid = '';
    let parentText = '';
    let timeString = '';

    if (outerCard) {
      const header = outerCard.querySelector('header');
      const authorLink =
        (header && header.querySelector('a[href*="/u/"]')) ||
        outerCard.querySelector('a[href*="/u/"]');
      parentUid = this.extractUidFromHref(authorLink?.getAttribute('href') || '');

      const descContainer =
        header?.querySelector('[class*="_descContainer_"], [class*="_desc_"]') ||
        outerCard.querySelector('time');
      if (descContainer) {
        const clone = descContainer.cloneNode(true);
        clone.querySelectorAll('[class*="_locationContainer_"], svg').forEach((n) => n.remove());
        timeString = (clone.textContent || '').trim();
      }

      const contentWrapper = outerCard.querySelector('[class*="_contentWrapper_"]') || outerCard;
      const contentNodes = contentWrapper.querySelectorAll('[class*="_content_"]');
      for (const node of contentNodes) {
        if (triggerEl.contains(node)) continue;
        if (node.closest('header') || node.closest('[class*="_actions_"]') || node.closest('.hot-comments-container')) {
          continue;
        }
        const t = (node.textContent || '').trim();
        if (t) {
          parentText = t;
          break;
        }
      }
    }

    return { outerCard, parentUid, parentText, timeString };
  }

  // 解析即刻原帖链接中的 postId 与类型
  parseJikePostUrl(url) {
    if (!url || typeof url !== 'string') return null;
    const patterns = [
      { re: /okjike\.com\/u\/[^/]+\/post\/([a-f0-9]{20,32})/i, type: 'ORIGINAL_POST' },
      { re: /okjike\.com\/originalPosts?\/([a-f0-9]{20,32})/i, type: 'ORIGINAL_POST' },
      { re: /okjike\.com\/reposts?\/([a-f0-9]{20,32})/i, type: 'REPOST' },
      { re: /okjike\.com\/answers?\/([a-f0-9]{20,32})/i, type: 'ANSWER' },
      { re: /okjike\.com\/questions?\/([a-f0-9]{20,32})/i, type: 'QUESTION' }
    ];
    for (const p of patterns) {
      const m = url.match(p.re);
      if (m && m[1]) {
        return { postId: m[1], postType: p.type };
      }
    }
    return null;
  }

  // 定位弹窗在转发/分享卡片右侧（右侧空间不足时自动翻转至左侧，垂直始终限制在视口内）
  positionPopover(triggerEl, outerCard = null) {
    const popover = this.ensurePopover();
    const triggerRect = triggerEl.getBoundingClientRect();
    const outerRect = outerCard ? outerCard.getBoundingClientRect() : triggerRect;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 14;
    const gap = 14;
    const popWidth = Math.min(440, vw - margin * 2);

    popover.style.width = `${popWidth}px`;

    // 优先放在帖子卡片右侧空白区域，不遮挡正在阅读的内容
    const anchorRight = Math.max(triggerRect.right, outerRect.right);
    const anchorLeft = Math.min(triggerRect.left, outerRect.left);

    let left;
    let placement = 'right';
    if (anchorRight + gap + popWidth <= vw - margin) {
      left = anchorRight + gap;
      placement = 'right';
    } else if (triggerRect.right + gap + popWidth <= vw - margin) {
      left = triggerRect.right + gap;
      placement = 'right';
    } else if (anchorLeft - gap - popWidth >= margin) {
      left = anchorLeft - gap - popWidth;
      placement = 'left';
    } else {
      left = Math.max(margin, vw - popWidth - margin);
      placement = 'right';
    }

    const measuredHeight = popover.offsetHeight || 360;
    const maxHeight = Math.min(Math.round(vh * 0.82), 720);
    const effectiveHeight = Math.min(measuredHeight, maxHeight);

    let top = triggerRect.top - 16;
    if (top + effectiveHeight > vh - margin) {
      top = vh - effectiveHeight - margin;
    }
    if (top < margin) {
      top = margin;
    }

    this.lastPlacement = placement;
    popover.dataset.placement = placement;
    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
  }

  // 仅修正垂直边界（异步内容或图片撑高后，不改变水平位置，防止视觉跳动）
  adjustVerticalBounds() {
    if (!this.popover || !this.popover.classList.contains('show')) return;
    const vh = window.innerHeight;
    const margin = 14;
    const rect = this.popover.getBoundingClientRect();
    if (rect.bottom > vh - margin) {
      const nextTop = Math.max(margin, vh - rect.height - margin);
      this.popover.style.top = `${Math.round(nextTop)}px`;
    }
  }

  async openForTrigger(triggerEl, kind) {
    const requestToken = ++this.currentRequestToken;
    this.currentTrigger = triggerEl;

    const { outerCard, parentUid, parentText, timeString } = this.extractOuterCardContext(triggerEl);
    const popover = this.ensurePopover();

    if (kind === 'repost') {
      await this.openRepostPreview(triggerEl, { outerCard, parentUid, parentText, timeString }, requestToken);
    } else {
      await this.openSharePreview(triggerEl, { outerCard, parentUid, parentText, timeString }, requestToken);
    }
  }

  // 匹配转发原帖对象
  scoreRepostTarget(target, { quotedAuthorUid, quotedBodyNorm, quotedTopicText }) {
    if (!target) return 0;
    let score = 0;
    const targetUid = target.username || target.user?.username || '';
    if (quotedAuthorUid && targetUid === quotedAuthorUid) {
      score += 40;
    } else if (quotedAuthorUid && targetUid && targetUid !== quotedAuthorUid) {
      return -1;
    }

    const apiBodyNorm = this.normalizeText(target.content || '');
    if (quotedBodyNorm && apiBodyNorm) {
      if (apiBodyNorm === quotedBodyNorm) {
        score += 120;
      } else if (apiBodyNorm.startsWith(quotedBodyNorm) || quotedBodyNorm.startsWith(apiBodyNorm)) {
        score += 95;
      } else {
        const sample = quotedBodyNorm.substring(0, 18);
        if (sample.length >= 4 && apiBodyNorm.includes(sample)) {
          score += 75;
        }
      }
    } else if (!quotedBodyNorm && !apiBodyNorm) {
      score += 20;
    }

    if (quotedTopicText && target.topic?.content === quotedTopicText) {
      score += 25;
    }

    return score;
  }

  matchRepostInPool(posts, clues) {
    if (!Array.isArray(posts) || posts.length === 0) return null;
    const parentTextNorm = this.normalizeText(clues.parentText);
    let bestTarget = null;
    let bestScore = 0;

    for (const post of posts) {
      const candidateTarget = post.repostTarget || post.target || null;
      if (candidateTarget) {
        let score = this.scoreRepostTarget(candidateTarget, clues);
        if (score <= 0) continue;
        // 若外层转发评论也吻合，大幅加分确保 100% 精确命中
        const apiParentNorm = this.normalizeText(post.content || '');
        if (parentTextNorm && apiParentNorm) {
          if (apiParentNorm === parentTextNorm || apiParentNorm.startsWith(parentTextNorm) || parentTextNorm.startsWith(apiParentNorm)) {
            score += 60;
          }
        }
        if (score > bestScore) {
          bestScore = score;
          bestTarget = candidateTarget;
        }
      }
    }

    return bestScore >= 55 ? bestTarget : null;
  }

  matchOriginalInPool(posts, clues) {
    if (!Array.isArray(posts) || posts.length === 0) return null;
    let bestPost = null;
    let bestScore = 0;

    for (const post of posts) {
      const score = this.scoreRepostTarget(post, clues);
      if (score > bestScore) {
        bestScore = score;
        bestPost = post;
      }
    }

    return bestScore >= 75 ? bestPost : null;
  }

  async resolveRepostTarget(clues, domKey) {
    if (this.domResolveCache.has(domKey)) {
      return this.domResolveCache.get(domKey);
    }

    // 1. 优先命中拦截到的信息流数据池（0额外请求）
    if (clues.parentUid && this.postsByUser.has(clues.parentUid)) {
      const found = this.matchRepostInPool(Array.from(this.postsByUser.get(clues.parentUid).values()), clues);
      if (found) {
        this.domResolveCache.set(domKey, found);
        return found;
      }
    }

    if (clues.quotedAuthorUid && this.targetsByAuthor.has(clues.quotedAuthorUid)) {
      const found = this.matchOriginalInPool(
        Array.from(this.targetsByAuthor.get(clues.quotedAuthorUid).values()),
        clues
      );
      if (found) {
        this.domResolveCache.set(domKey, found);
        return found;
      }
    }

    if (clues.quotedAuthorUid && this.postsByUser.has(clues.quotedAuthorUid)) {
      const found = this.matchOriginalInPool(
        Array.from(this.postsByUser.get(clues.quotedAuthorUid).values()),
        clues
      );
      if (found) {
        this.domResolveCache.set(domKey, found);
        return found;
      }
    }

    // 2. 兜底查询外层转发者动态（可精准拿到含完整 target 的转发项）
    if (clues.parentUid) {
      try {
        const parentPosts = await this.apiService.fetchUserPosts(clues.parentUid, 50);
        const normalizedParent = parentPosts.map((p) => this.apiService.normalizePostDetail(p)).filter(Boolean);
        normalizedParent.forEach((p) => this.indexPost(p));
        const found = this.matchRepostInPool(normalizedParent, clues);
        if (found) {
          this.domResolveCache.set(domKey, found);
          return found;
        }
      } catch (e) {
        // 继续尝试下一层兜底
      }
    }

    // 3. 兜底查询被转发原作者动态
    if (clues.quotedAuthorUid) {
      try {
        const authorPosts = await this.apiService.fetchUserPosts(clues.quotedAuthorUid, 50);
        const normalizedAuthor = authorPosts.map((p) => this.apiService.normalizePostDetail(p)).filter(Boolean);
        normalizedAuthor.forEach((p) => this.indexPost(p));
        const found = this.matchOriginalInPool(normalizedAuthor, clues);
        if (found) {
          this.domResolveCache.set(domKey, found);
          return found;
        }
      } catch (e) {
        // 忽略错误
      }
    }

    return null;
  }

  async openRepostPreview(triggerEl, ctx, requestToken) {
    const quotedAuthorLink = triggerEl.querySelector('a[href*="/u/"]');
    const quotedAuthorUid = this.extractUidFromHref(quotedAuthorLink?.getAttribute('href') || '');
    const quotedAvatarImg = quotedAuthorLink?.querySelector('img');
    const quotedAvatarSrc = quotedAvatarImg?.src || '';
    const quotedRawText = (triggerEl.querySelector('[class*="_content_"]')?.textContent || '').trim();
    const authorNameMatch = quotedRawText.match(/^([^:：\n]{1,36})[:：]/);
    const quotedAuthorName = authorNameMatch ? authorNameMatch[1].trim() : '';
    const quotedBodySnippet = this.stripQuotedAuthorPrefix(quotedRawText);
    const quotedBodyNorm = this.normalizeText(quotedBodySnippet);
    const quotedTopicText = (triggerEl.querySelector('footer')?.textContent || '').trim();

    const clues = {
      parentUid: ctx.parentUid,
      parentText: ctx.parentText,
      quotedAuthorUid,
      quotedAuthorName,
      quotedAvatarSrc,
      quotedBodySnippet,
      quotedBodyNorm,
      quotedTopicText
    };

    const domKey = `repost|${ctx.parentUid}|${quotedAuthorUid}|${quotedBodyNorm.slice(0, 50)}`;

    // 先展示骨架/加载态（若已有完整详情缓存则直接 0ms 渲染）
    const cachedTarget = this.domResolveCache.get(domKey);
    const cachedBundle = cachedTarget?.id ? this.detailBundleCache.get(cachedTarget.id) : null;

    if (cachedBundle) {
      this.renderPostDetailPopover(cachedBundle.detail, cachedBundle.comments, false);
      this.positionPopover(triggerEl, ctx.outerCard);
      this.popover.classList.add('show');
      return;
    }

    this.renderLoadingPopover('正在加载被转发原帖详情...', quotedAuthorName, quotedAvatarSrc);
    this.positionPopover(triggerEl, ctx.outerCard);
    this.popover.classList.add('show');

    const resolvedTarget = await this.resolveRepostTarget(clues, domKey);
    if (requestToken !== this.currentRequestToken) return;

    if (!resolvedTarget) {
      this.renderFallbackTextPopover({
        badge: '转发内容预览',
        authorUid: quotedAuthorUid,
        authorName: quotedAuthorName || '原作者',
        avatar: quotedAvatarSrc,
        content: quotedBodySnippet || quotedRawText || '未能定位原帖详情（可能已被删除或为私密动态）',
        topicText: quotedTopicText
      });
      this.adjustVerticalBounds();
      return;
    }

    const baseDetail = this.apiService.normalizePostDetail(resolvedTarget) || resolvedTarget;
    if (!baseDetail.user && quotedAuthorUid) {
      baseDetail.user = {
        username: quotedAuthorUid,
        screenName: quotedAuthorName || '即友',
        avatar: quotedAvatarSrc
      };
    }

    // 如果已缓存过该 postId 的完整详情+热评，直接渲染
    if (baseDetail.id && this.detailBundleCache.has(baseDetail.id)) {
      const bundle = this.detailBundleCache.get(baseDetail.id);
      this.renderPostDetailPopover(bundle.detail, bundle.comments, false);
      this.adjustVerticalBounds();
      return;
    }

    // 立刻用拦截快照先呈现完整正文与配图，同时后台拉取最新详情与热门评论
    this.renderPostDetailPopover(baseDetail, null, true);
    this.adjustVerticalBounds();

    const [fullDetail, comments] = await Promise.all([
      this.apiService.fetchPostDetail(baseDetail.id, baseDetail.type).catch(() => null),
      baseDetail.commentCount === 0
        ? Promise.resolve([])
        : this.apiService.fetchPostComments(baseDetail.id, baseDetail.type, 6).catch(() => [])
    ]);

    if (requestToken !== this.currentRequestToken) return;

    const mergedDetail = this.mergePostDetails(baseDetail, fullDetail);
    const commentList = Array.isArray(comments) ? comments : [];
    if (mergedDetail.id) {
      this.detailBundleCache.set(mergedDetail.id, {
        detail: mergedDetail,
        comments: commentList
      });
    }

    this.renderPostDetailPopover(mergedDetail, commentList, false);
    this.adjustVerticalBounds();
  }

  mergePostDetails(base, full) {
    if (!full) return base;
    return {
      ...base,
      ...full,
      content: full.content || base.content || '',
      pictures: full.pictures?.length ? full.pictures : base.pictures || [],
      user: full.user?.screenName ? full.user : base.user,
      topic: full.topic || base.topic || null,
      linkInfo: full.linkInfo || base.linkInfo || null,
      video: full.video || base.video || null,
      audio: full.audio || base.audio || null,
      urlsInText: full.urlsInText?.length ? full.urlsInText : base.urlsInText || [],
      repostTarget: full.repostTarget || base.repostTarget || null
    };
  }

  // 解析并展示分享链接 / 分享卡片详情（若分享的是即刻原帖链接，自动升级为完整帖子详情页！）
  async openSharePreview(triggerEl, ctx, requestToken) {
    const headerText = (triggerEl.querySelector('header, [class*="_header_"]')?.textContent || '').trim();
    const footerText = (triggerEl.querySelector('footer, [class*="_footer_"]')?.textContent || '').trim();
    const coverImg = triggerEl.querySelector('img');
    const coverSrc = coverImg?.src || '';

    const domKey = `share|${ctx.parentUid}|${this.normalizeText(headerText).slice(0, 60)}`;
    const cachedShare = this.domResolveCache.get(domKey);

    // 若标题本身就是即刻帖子链接，直接解析为帖子详情
    const directJikeLink = this.parseJikePostUrl(headerText) || this.parseJikePostUrl(cachedShare?.linkUrl || '');
    if (directJikeLink) {
      await this.openJikePostById(directJikeLink.postId, directJikeLink.postType, triggerEl, ctx, requestToken);
      return;
    }

    if (cachedShare) {
      this.renderShareCardPopover(cachedShare);
      this.positionPopover(triggerEl, ctx.outerCard);
      this.popover.classList.add('show');
      return;
    }

    // 先查找父贴中的 linkInfo / video / audio
    let matchedPost = this.findShareParentPostSync(ctx.parentUid, ctx.parentText, headerText);
    if (!matchedPost && ctx.parentUid) {
      this.renderLoadingPopover('正在读取分享内容详情...', '', '');
      this.positionPopover(triggerEl, ctx.outerCard);
      this.popover.classList.add('show');
      try {
        const posts = await this.apiService.fetchUserPosts(ctx.parentUid, 50);
        const normalized = posts.map((p) => this.apiService.normalizePostDetail(p)).filter(Boolean);
        normalized.forEach((p) => this.indexPost(p));
        matchedPost = this.findShareParentPostSync(ctx.parentUid, ctx.parentText, headerText);
      } catch (e) {
        // 忽略错误，回退到 DOM 信息
      }
      if (requestToken !== this.currentRequestToken) return;
    }

    const linkInfo = matchedPost?.linkInfo || null;
    const resolvedUrl = linkInfo?.originalLinkUrl || linkInfo?.linkUrl || (/^https?:\/\//i.test(headerText) ? headerText : '');

    // 如果父贴 linkInfo 指向即刻站内帖子，升级展示完整即刻原帖详情 + 热评
    const jikeTarget = this.parseJikePostUrl(resolvedUrl);
    if (jikeTarget) {
      await this.openJikePostById(jikeTarget.postId, jikeTarget.postType, triggerEl, ctx, requestToken);
      return;
    }

    const shareData = {
      title: linkInfo?.title || matchedPost?.audio?.title || matchedPost?.video?.title || headerText || '分享内容',
      linkUrl: resolvedUrl,
      source: linkInfo?.source || matchedPost?.audio?.author || footerText || '',
      abstract: linkInfo?.abstract || '',
      pictureUrl: linkInfo?.pictureUrl || matchedPost?.audio?.picUrl || matchedPost?.video?.picUrl || coverSrc || '',
      mediaType: matchedPost?.audio ? '音频分享' : matchedPost?.video ? '视频分享' : '分享链接',
      parentContent: matchedPost?.content || ctx.parentText || '',
      parentAuthor: matchedPost?.user?.screenName || ''
    };

    this.domResolveCache.set(domKey, shareData);
    this.renderShareCardPopover(shareData);
    this.positionPopover(triggerEl, ctx.outerCard);
    this.popover.classList.add('show');
    this.adjustVerticalBounds();
  }

  async openJikePostById(postId, postType, triggerEl, ctx, requestToken) {
    if (this.detailBundleCache.has(postId)) {
      const bundle = this.detailBundleCache.get(postId);
      this.renderPostDetailPopover(bundle.detail, bundle.comments, false);
      this.positionPopover(triggerEl, ctx.outerCard);
      this.popover.classList.add('show');
      return;
    }

    this.renderLoadingPopover('正在加载分享的即刻原帖详情...', '', '');
    this.positionPopover(triggerEl, ctx.outerCard);
    this.popover.classList.add('show');

    const [detail, comments] = await Promise.all([
      this.apiService.fetchPostDetail(postId, postType).catch(() => null),
      this.apiService.fetchPostComments(postId, postType, 6).catch(() => [])
    ]);

    if (requestToken !== this.currentRequestToken) return;

    if (!detail) {
      this.renderFallbackTextPopover({
        badge: '原帖详情',
        authorUid: '',
        authorName: '即刻帖子',
        avatar: '',
        content: '未能获取到该原帖详情（可能已被删除或需要登录查看）',
        topicText: ''
      });
      this.adjustVerticalBounds();
      return;
    }

    const commentList = Array.isArray(comments) ? comments : [];
    this.detailBundleCache.set(postId, { detail, comments: commentList });
    this.renderPostDetailPopover(detail, commentList, false);
    this.adjustVerticalBounds();
  }

  findShareParentPostSync(parentUid, parentText, headerText) {
    if (!parentUid || !this.postsByUser.has(parentUid)) return null;
    const posts = Array.from(this.postsByUser.get(parentUid).values());
    const normParent = this.normalizeText(parentText);
    const normHeader = this.normalizeText(headerText);

    let best = null;
    let bestScore = 0;

    for (const p of posts) {
      if (!p.linkInfo && !p.audio && !p.video) continue;
      let score = 0;
      const titleNorm = this.normalizeText(
        p.linkInfo?.title || p.linkInfo?.linkUrl || p.audio?.title || p.video?.title || ''
      );
      if (normHeader && titleNorm) {
        if (titleNorm === normHeader || titleNorm.startsWith(normHeader) || normHeader.startsWith(titleNorm)) {
          score += 90;
        } else if (normHeader.length >= 6 && titleNorm.includes(normHeader.slice(0, 16))) {
          score += 65;
        }
      }
      const pContentNorm = this.normalizeText(p.content || '');
      if (normParent && pContentNorm) {
        if (pContentNorm === normParent || pContentNorm.startsWith(normParent) || normParent.startsWith(pContentNorm)) {
          score += 60;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }

    return bestScore >= 60 ? best : null;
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

  formatDateTime(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    const y = d.getFullYear();
    const m = pad(d.getMonth() + 1);
    const day = pad(d.getDate());
    const h = pad(d.getHours());
    const min = pad(d.getMinutes());
    return `${y}-${m}-${day} ${h}:${min}`;
  }

  formatRichText(content, urlsInText = []) {
    if (!content) return '';
    const urlTitleMap = new Map();
    if (Array.isArray(urlsInText)) {
      urlsInText.forEach((u) => {
        if (u?.url) urlTitleMap.set(u.url, u.title || u.originalUrl || u.url);
        if (u?.originalUrl) urlTitleMap.set(u.originalUrl, u.title || u.originalUrl);
      });
    }

    const urlRegex = /(https?:\/\/[^\s<>'"]+)/g;
    let lastIndex = 0;
    let html = '';
    let match;

    while ((match = urlRegex.exec(content)) !== null) {
      html += this.escapeHtml(content.slice(lastIndex, match.index));
      const rawUrl = match[0];
      const safeUrl = this.escapeHtml(rawUrl);
      const label = this.escapeHtml(urlTitleMap.get(rawUrl) || rawUrl);
      html += `<a class="jp-repost-inline-link" href="${safeUrl}" target="_blank" rel="noopener noreferrer">${label}</a>`;
      lastIndex = urlRegex.lastIndex;
    }

    html += this.escapeHtml(content.slice(lastIndex));
    return html.replace(/\n/g, '<br>');
  }

  renderHeaderActions({ openUrl = '', copyText = '', badge = '原帖详情' }) {
    const pinActive = this.pinned ? 'is-active' : '';
    return `
      <div class="jp-repost-header">
        <span class="jp-repost-badge">${this.escapeHtml(badge)}</span>
        <div class="jp-repost-header-actions">
          ${
            copyText
              ? `<button type="button" class="jp-repost-icon-btn" data-action="copy" title="复制全文">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                  <span>复制</span>
                </button>`
              : ''
          }
          ${
            openUrl
              ? `<a class="jp-repost-icon-btn" href="${this.escapeHtml(openUrl)}" target="_blank" rel="noopener noreferrer" title="在新标签页打开原帖">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
                  <span>原帖</span>
                </a>`
              : ''
          }
          <button type="button" class="jp-repost-icon-btn jp-repost-pin-btn ${pinActive}" data-action="pin" title="${this.pinned ? '取消固定' : '固定弹窗便于阅读'}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"></path><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"></path></svg>
          </button>
          <button type="button" class="jp-repost-icon-btn" data-action="close" title="关闭 (ESC)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
      </div>
    `;
  }

  renderLoadingPopover(message, authorName = '', avatarSrc = '') {
    const popover = this.ensurePopover();
    popover.__copyPayload = '';
    popover.innerHTML = `
      ${this.renderHeaderActions({ badge: '原帖详情' })}
      <div class="jp-repost-body">
        ${
          authorName
            ? `<div class="jp-repost-author">
                ${avatarSrc ? `<img class="jp-repost-avatar" src="${this.escapeHtml(avatarSrc)}" alt="">` : `<div class="jp-repost-avatar jp-repost-avatar-placeholder"></div>`}
                <div class="jp-repost-author-meta">
                  <div class="jp-repost-author-name">${this.escapeHtml(authorName)}</div>
                  <div class="jp-repost-time">读取中...</div>
                </div>
              </div>`
            : ''
        }
        <div class="jp-repost-loading">
          <div class="loading-spinner"></div>
          <span>${this.escapeHtml(message)}</span>
        </div>
      </div>
    `;
  }

  renderFallbackTextPopover({ badge, authorUid, authorName, avatar, content, topicText }) {
    const popover = this.ensurePopover();
    popover.__copyPayload = content || '';
    const profileUrl = authorUid ? `https://web.okjike.com/u/${encodeURIComponent(authorUid)}` : '';
    popover.innerHTML = `
      ${this.renderHeaderActions({ badge, openUrl: profileUrl, copyText: content })}
      <div class="jp-repost-body">
        <div class="jp-repost-author">
          ${
            avatar
              ? `<img class="jp-repost-avatar" src="${this.escapeHtml(avatar)}" alt="">`
              : `<div class="jp-repost-avatar jp-repost-avatar-placeholder">${this.escapeHtml((authorName || '即').slice(0, 1))}</div>`
          }
          <div class="jp-repost-author-meta">
            ${
              profileUrl
                ? `<a class="jp-repost-author-name" href="${this.escapeHtml(profileUrl)}" target="_blank" rel="noopener noreferrer">${this.escapeHtml(authorName)}</a>`
                : `<span class="jp-repost-author-name">${this.escapeHtml(authorName)}</span>`
            }
          </div>
        </div>
        <div class="jp-repost-content">${this.formatRichText(content)}</div>
        ${topicText ? `<div class="jp-repost-topic-row"><span class="jp-repost-topic-pill">${this.escapeHtml(topicText)}</span></div>` : ''}
      </div>
    `;
  }

  renderPostDetailPopover(detail, comments, isCommentsLoading = false) {
    const popover = this.ensurePopover();
    const user = detail.user || {};
    const uid = user.username || detail.username || '';
    const screenName = user.screenName || uid || '即友';
    const avatar = user.avatar || '';
    const postUrl =
      uid && detail.id
        ? `https://web.okjike.com/u/${encodeURIComponent(uid)}/post/${encodeURIComponent(detail.id)}`
        : detail.id
        ? `https://web.okjike.com/originalPost/${encodeURIComponent(detail.id)}`
        : '';
    const profileUrl = uid ? `https://web.okjike.com/u/${encodeURIComponent(uid)}` : '';
    const timeStr = this.formatDateTime(detail.createdAt);

    // 备注徽章集成
    let remarkHtml = '';
    if (uid && window.UserRemarks) {
      const rInfo = UserRemarks.getRemark(uid);
      if (rInfo?.remark) {
        remarkHtml = `<span class="jike-plus-remark-badge color-${this.escapeHtml(rInfo.color || 'gold')}">${this.escapeHtml(rInfo.remark)}</span>`;
      }
    }

    // 图片网格
    const pics = Array.isArray(detail.pictures) ? detail.pictures : [];
    const gridClass =
      pics.length === 1 ? 'cols-1' : pics.length === 2 || pics.length === 4 ? 'cols-2' : 'cols-3';
    const imagesHtml =
      pics.length > 0
        ? `<div class="jp-repost-gallery ${gridClass}">
            ${pics
              .map(
                (pic) => `
              <a class="jp-repost-img-link" href="${this.escapeHtml(pic.picUrl)}" data-lightbox-src="${this.escapeHtml(pic.picUrl)}">
                <img class="jp-repost-img" src="${this.escapeHtml(pic.middlePicUrl || pic.thumbnailUrl || pic.picUrl)}" alt="原帖图片" loading="lazy">
              </a>
            `
              )
              .join('')}
          </div>`
        : '';

    // 嵌套转发（转发的转发）
    let nestedQuoteHtml = '';
    if (detail.repostTarget && (detail.repostTarget.content || detail.repostTarget.pictures?.length)) {
      const nt = detail.repostTarget;
      const ntAuthor = nt.user?.screenName || '原帖作者';
      nestedQuoteHtml = `
        <div class="jp-repost-nested-quote">
          <div class="jp-repost-nested-author">${this.escapeHtml(ntAuthor)}</div>
          ${nt.content ? `<div class="jp-repost-nested-text">${this.formatRichText(nt.content, nt.urlsInText)}</div>` : ''}
        </div>
      `;
    }

    // 原帖内置外链/视频/音频卡片
    let linkCardHtml = '';
    if (detail.linkInfo && (detail.linkInfo.title || detail.linkInfo.linkUrl)) {
      const lk = detail.linkInfo;
      const href = lk.originalLinkUrl || lk.linkUrl || '#';
      linkCardHtml = `
        <a class="jp-repost-link-card" href="${this.escapeHtml(href)}" target="_blank" rel="noopener noreferrer">
          ${lk.pictureUrl ? `<img class="jp-repost-link-thumb" src="${this.escapeHtml(lk.pictureUrl)}" alt="">` : ''}
          <div class="jp-repost-link-meta">
            <div class="jp-repost-link-title">${this.escapeHtml(lk.title || href)}</div>
            <div class="jp-repost-link-sub">${this.escapeHtml(lk.source || href)}</div>
          </div>
        </a>
      `;
    } else if (detail.video?.title || detail.video?.picUrl) {
      linkCardHtml = `
        <div class="jp-repost-link-card">
          ${detail.video.picUrl ? `<img class="jp-repost-link-thumb" src="${this.escapeHtml(detail.video.picUrl)}" alt="">` : ''}
          <div class="jp-repost-link-meta">
            <div class="jp-repost-link-title">${this.escapeHtml(detail.video.title || '视频内容')}</div>
            <div class="jp-repost-link-sub">视频动态（点击右上角“原帖”播放）</div>
          </div>
        </div>
      `;
    }

    // 圈子标签
    const topicHtml = detail.topic?.content
      ? `<div class="jp-repost-topic-row">
          <a class="jp-repost-topic-pill" href="https://web.okjike.com/topic/${encodeURIComponent(detail.topic.id || '')}" target="_blank" rel="noopener noreferrer">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12"><circle cx="12" cy="12" r="9"></circle><path d="M9 12h6"></path></svg>
            <span>${this.escapeHtml(detail.topic.content)}</span>
          </a>
        </div>`
      : '';

    // 互动统计条
    const statsHtml = `
      <div class="jp-repost-stats">
        <span class="jp-repost-stat">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M13.2 2.4c-1.848 0-3.383 3.813-4.526 6.076A.965.965 0 0 1 7.807 9H5.4A2.4 2.4 0 0 0 3 11.4V18a2.4 2.4 0 0 0 2.4 2.4h11.162a3.6 3.6 0 0 0 3.432-2.516l1.82-5.761A2.4 2.4 0 0 0 19.526 9h-3.554c-.732 0-1.215-.764-.984-1.46 1.11-3.336-.03-5.14-1.788-5.14ZM8.1 8.4v12"></path></svg>
          <span>${detail.likeCount ?? 0}</span>
        </span>
        <span class="jp-repost-stat">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
          <span>${detail.commentCount ?? 0}</span>
        </span>
        <span class="jp-repost-stat">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>
          <span>${detail.repostCount ?? 0}</span>
        </span>
      </div>
    `;

    // 评论区
    let commentsHtml = '';
    if (isCommentsLoading) {
      commentsHtml = `
        <div class="jp-repost-comments-section">
          <div class="jp-repost-comments-title">热门评论</div>
          <div class="jp-repost-comments-loading">
            <div class="loading-spinner"></div>
            <span>正在加载热评...</span>
          </div>
        </div>
      `;
    } else if (Array.isArray(comments) && comments.length > 0) {
      const topComments = [...comments].sort((a, b) => (b.likeCount || 0) - (a.likeCount || 0)).slice(0, 6);
      commentsHtml = `
        <div class="jp-repost-comments-section">
          <div class="jp-repost-comments-title">热门评论（${topComments.length}）</div>
          <div class="jp-repost-comments-list">
            ${topComments
              .map((c) => {
                const cUid = encodeURIComponent(c.user?.username || '');
                const cName = this.escapeHtml(c.user?.screenName || '即友');
                const cAvatar = this.escapeHtml(c.user?.avatar || '');
                const cImgs =
                  Array.isArray(c.pictures) && c.pictures.length > 0
                    ? `<div class="jp-repost-comment-imgs">
                        ${c.pictures
                          .slice(0, 3)
                          .map(
                            (p) =>
                              `<a class="jp-repost-img-link" href="${this.escapeHtml(p.picUrl)}" data-lightbox-src="${this.escapeHtml(p.picUrl)}"><img src="${this.escapeHtml(p.thumbnailUrl || p.picUrl)}" alt="评论图片" loading="lazy"></a>`
                          )
                          .join('')}
                      </div>`
                    : '';
                return `
                  <div class="jp-repost-comment-item">
                    <div class="jp-repost-comment-head">
                      <a class="jp-repost-comment-user" href="https://web.okjike.com/u/${cUid}" target="_blank" rel="noopener noreferrer">
                        ${cAvatar ? `<img class="jp-repost-comment-avatar" src="${cAvatar}" alt="">` : ''}
                        <span>${cName}</span>
                      </a>
                      <span class="jp-repost-comment-likes">${c.likeCount || 0} 赞</span>
                    </div>
                    <div class="jp-repost-comment-text">${this.formatRichText(c.content || '')}</div>
                    ${cImgs}
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `;
    } else {
      commentsHtml = `
        <div class="jp-repost-comments-section">
          <div class="jp-repost-comments-empty">暂无热门评论</div>
        </div>
      `;
    }

    const copyText = [
      `${screenName}${timeStr ? ` (${timeStr})` : ''}`,
      detail.content || '',
      postUrl ? `原帖链接：${postUrl}` : ''
    ]
      .filter(Boolean)
      .join('\n\n');

    popover.__copyPayload = copyText;
    popover.innerHTML = `
      ${this.renderHeaderActions({
        badge: detail.type === 'REPOST' ? '转发原帖详情' : '原帖详情',
        openUrl: postUrl,
        copyText
      })}
      <div class="jp-repost-body">
        <div class="jp-repost-author">
          <a class="jp-repost-avatar-wrap" href="${this.escapeHtml(profileUrl || '#')}" target="_blank" rel="noopener noreferrer">
            ${
              avatar
                ? `<img class="jp-repost-avatar" src="${this.escapeHtml(avatar)}" alt="${this.escapeHtml(screenName)}">`
                : `<div class="jp-repost-avatar jp-repost-avatar-placeholder">${this.escapeHtml(screenName.slice(0, 1))}</div>`
            }
          </a>
          <div class="jp-repost-author-meta">
            <div class="jp-repost-author-line">
              <a class="jp-repost-author-name" href="${this.escapeHtml(profileUrl || '#')}" target="_blank" rel="noopener noreferrer">${this.escapeHtml(screenName)}</a>
              ${remarkHtml}
            </div>
            <div class="jp-repost-time">${this.escapeHtml(timeStr || user.verifyMessage || '')}</div>
          </div>
        </div>
        ${detail.content ? `<div class="jp-repost-content">${this.formatRichText(detail.content, detail.urlsInText)}</div>` : ''}
        ${imagesHtml}
        ${linkCardHtml}
        ${nestedQuoteHtml}
        ${topicHtml}
        ${statsHtml}
        ${commentsHtml}
      </div>
    `;
  }

  renderShareCardPopover(share) {
    const popover = this.ensurePopover();
    const copyText = [share.title, share.linkUrl].filter(Boolean).join('\n');
    popover.__copyPayload = copyText;

    let domain = '';
    if (share.linkUrl) {
      try {
        domain = new URL(share.linkUrl).hostname;
      } catch (e) {}
    }

    popover.innerHTML = `
      ${this.renderHeaderActions({
        badge: share.mediaType || '分享链接',
        openUrl: share.linkUrl,
        copyText
      })}
      <div class="jp-repost-body">
        ${
          share.pictureUrl && !share.pictureUrl.includes('link.png')
            ? `<div class="jp-repost-share-cover-wrap">
                <a class="jp-repost-img-link" href="${this.escapeHtml(share.pictureUrl)}" data-lightbox-src="${this.escapeHtml(share.pictureUrl)}">
                  <img class="jp-repost-share-cover" src="${this.escapeHtml(share.pictureUrl)}" alt="封面预览">
                </a>
              </div>`
            : ''
        }
        <div class="jp-repost-share-title">${this.escapeHtml(share.title)}</div>
        ${
          share.source || domain
            ? `<div class="jp-repost-share-source">${this.escapeHtml(share.source || domain)}</div>`
            : ''
        }
        ${
          share.abstract
            ? `<div class="jp-repost-content">${this.formatRichText(share.abstract)}</div>`
            : ''
        }
        ${
          share.linkUrl
            ? `<a class="jp-repost-share-url" href="${this.escapeHtml(share.linkUrl)}" target="_blank" rel="noopener noreferrer">${this.escapeHtml(share.linkUrl)}</a>`
            : ''
        }
      </div>
    `;
  }

  handlePopoverClick(event) {
    const actionBtn = event.target.closest('[data-action]');
    if (actionBtn) {
      const action = actionBtn.dataset.action;
      if (action === 'close') {
        this.hidePopover(true);
        return;
      }
      if (action === 'pin') {
        this.pinned = !this.pinned;
        actionBtn.classList.toggle('is-active', this.pinned);
        actionBtn.title = this.pinned ? '取消固定' : '固定弹窗便于阅读';
        this.popover.classList.toggle('is-pinned', this.pinned);
        return;
      }
      if (action === 'copy') {
        const text = this.popover.__copyPayload || '';
        if (text && navigator.clipboard?.writeText) {
          navigator.clipboard
            .writeText(text)
            .then(() => {
              if (window.UserRemarks?.showToast) {
                UserRemarks.showToast('已复制完整内容到剪贴板');
              }
            })
            .catch(() => {});
        }
        return;
      }
    }

    const lightboxLink = event.target.closest('[data-lightbox-src]');
    if (lightboxLink) {
      event.preventDefault();
      this.showLightbox(lightboxLink.dataset.lightboxSrc);
    }
  }

  showLightbox(src) {
    if (!src) return;
    document.querySelectorAll('.jike-plus-lightbox').forEach((el) => el.remove());

    const lightbox = document.createElement('div');
    lightbox.className = 'jike-plus-lightbox';
    lightbox.innerHTML = `
      <div class="lightbox-content">
        <img src="${this.escapeHtml(src)}" alt="原图预览">
        <div class="lightbox-spinner"></div>
      </div>
    `;
    document.body.appendChild(lightbox);

    const img = lightbox.querySelector('img');
    const spinner = lightbox.querySelector('.lightbox-spinner');
    img.onload = () => {
      if (spinner) spinner.style.display = 'none';
      img.style.opacity = '1';
    };
    img.onerror = () => {
      if (spinner) spinner.style.display = 'none';
    };

    lightbox.addEventListener('click', (e) => {
      e.stopPropagation();
      lightbox.classList.add('lightbox-fadeout');
      setTimeout(() => lightbox.remove(), 220);
    });
  }

  destroy() {
    this.detachListeners();
    window.removeEventListener('message', this.boundHandleInterceptorMessage);
    this.hidePopover(true);
    if (this.popover) {
      this.popover.remove();
      this.popover = null;
    }
  }
}

window.RepostPreview = RepostPreview;
