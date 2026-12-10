/**
 * 信息流降噪模块
 * 支持按关键词（含正则）、圈子、用户和转发类型过滤即刻信息流，
 * 默认提供优雅的单行折叠条（可随时点击展开），也可切换为彻底隐藏。
 */

class FeedFilter {
  static CONFIG_KEY = 'feedFilterConfig';
  static DEFAULT_CONFIG = {
    hideReposts: false,
    displayMode: 'collapse', // 'collapse' | 'hide'
    keywords: [],
    topics: [],
    users: [] // Array<{ uid: string, name?: string }>
  };
  static instance = null;

  constructor() {
    this.enabled = true;
    this.config = { ...FeedFilter.DEFAULT_CONFIG };
    this.observer = null;
    this.debounceTimer = null;
    this.expandedCards = new WeakSet();
    this.boundHandleStorageChange = this.handleStorageChange.bind(this);
    FeedFilter.instance = this;
  }

  static getInstance() {
    if (!FeedFilter.instance) {
      FeedFilter.instance = new FeedFilter();
    }
    return FeedFilter.instance;
  }

  static async blockUser(uid, name = '') {
    if (!uid) return;
    const inst = FeedFilter.getInstance();
    await inst.loadConfig();
    const users = Array.isArray(inst.config.users) ? [...inst.config.users] : [];
    if (!users.some((u) => (typeof u === 'string' ? u === uid : u.uid === uid))) {
      users.push({ uid, name: name || uid.slice(0, 8) });
      inst.config = { ...inst.config, users };
      await new Promise((resolve) => {
        if (typeof chrome === 'undefined' || !chrome.storage?.sync) {
          resolve();
          return;
        }
        chrome.storage.sync.set({ [FeedFilter.CONFIG_KEY]: inst.config }, () => resolve());
      });
      inst.reapplyAll();
      if (window.UserRemarks?.showToast) {
        UserRemarks.showToast(`已将 ${name || '该用户'} 加入信息流屏蔽列表`);
      }
    } else if (window.UserRemarks?.showToast) {
      UserRemarks.showToast('该用户已在屏蔽列表中');
    }
  }

  async init(enabled = true) {
    this.enabled = !!enabled;
    await this.loadConfig();

    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.removeListener(this.boundHandleStorageChange);
      chrome.storage.onChanged.addListener(this.boundHandleStorageChange);
    }

    if (this.enabled) {
      this.startObserver();
      this.applyFilters();
    }
  }

  setEnabled(enabled) {
    this.enabled = !!enabled;
    if (this.enabled) {
      this.startObserver();
      this.reapplyAll();
    } else {
      this.stopObserver();
      this.restoreAll();
    }
  }

  async loadConfig() {
    return new Promise((resolve) => {
      if (typeof chrome === 'undefined' || !chrome.storage?.sync) {
        resolve();
        return;
      }
      chrome.storage.sync.get({ [FeedFilter.CONFIG_KEY]: FeedFilter.DEFAULT_CONFIG }, (items) => {
        this.config = {
          ...FeedFilter.DEFAULT_CONFIG,
          ...(items[FeedFilter.CONFIG_KEY] || {})
        };
        resolve();
      });
    });
  }

  handleStorageChange(changes, namespace) {
    if (namespace === 'sync' && changes[FeedFilter.CONFIG_KEY]) {
      this.config = {
        ...FeedFilter.DEFAULT_CONFIG,
        ...(changes[FeedFilter.CONFIG_KEY].newValue || {})
      };
      if (this.enabled) {
        this.reapplyAll();
      }
    }
  }

  // 仅在信息流页面启用降噪，不在个人主页和帖子详情页误伤内容
  shouldFilterCurrentPage() {
    const pathname = window.location.pathname || '';
    if (pathname.startsWith('/u/') || pathname.startsWith('/originalPost/') || pathname.startsWith('/repost/')) {
      return false;
    }
    return true;
  }

  hasActiveRules() {
    const c = this.config;
    return Boolean(
      c.hideReposts ||
        (Array.isArray(c.keywords) && c.keywords.length > 0) ||
        (Array.isArray(c.topics) && c.topics.length > 0) ||
        (Array.isArray(c.users) && c.users.length > 0)
    );
  }

  startObserver() {
    if (this.observer) return;
    this.observer = new MutationObserver((mutations) => {
      if (!this.enabled) return;
      let shouldRun = false;
      for (const m of mutations) {
        if (m.type !== 'childList' || m.addedNodes.length === 0) continue;
        for (const node of m.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          if (
            node.classList?.contains('jike-plus-filtered-bar') ||
            node.classList?.contains('hot-comments-container') ||
            node.classList?.contains('jike-plus-toast')
          ) {
            continue;
          }
          if (
            node.matches?.('button[aria-label="评论"], [class*="_post_"]') ||
            node.querySelector?.('button[aria-label="评论"]')
          ) {
            shouldRun = true;
            break;
          }
        }
        if (shouldRun) break;
      }
      if (shouldRun) {
        this.scheduleApply();
      }
    });

    this.observer.observe(document.body, { childList: true, subtree: true });
  }

  stopObserver() {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  scheduleApply() {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      if (this.enabled) this.applyFilters();
    }, 180);
  }

  findPostCards() {
    const cards = new Set();
    document.querySelectorAll('button[aria-label="评论"]').forEach((btn) => {
      let el = btn.parentElement;
      let depth = 0;
      let best = null;
      while (el && el !== document.body && depth < 10) {
        if (el.querySelector('header') && el.querySelector('a[href*="/u/"]')) {
          if (el.querySelectorAll('button[aria-label="评论"]').length === 1) {
            best = el;
            if (typeof el.className === 'string' && (el.className.includes('_root_') || el.className.includes('_post_'))) {
              break;
            }
          } else {
            break;
          }
        }
        el = el.parentElement;
        depth++;
      }
      if (best) cards.add(best);
    });
    return Array.from(cards);
  }

  matchCard(card) {
    const c = this.config;

    // 1. 屏蔽转发
    if (c.hideReposts) {
      const isRepost = Boolean(
        card.querySelector('[data-anonymous-gated-interaction="true"], [class*="_root_1kp3y_"]')
      );
      if (isRepost) {
        return '已开启屏蔽转发';
      }
    }

    // 2. 屏蔽用户
    if (Array.isArray(c.users) && c.users.length > 0) {
      const header = card.querySelector('header');
      const authorLink = header?.querySelector('a[href*="/u/"]');
      const href = authorLink?.getAttribute('href') || '';
      const uidMatch = href.match(/\/u\/([^\/\?]+)/);
      const uid = uidMatch ? uidMatch[1] : '';
      const nameEl = header?.querySelector('span[class*="_username_"] a');
      const screenName = (nameEl?.textContent || '').trim();

      for (const entry of c.users) {
        const targetUid = typeof entry === 'string' ? entry : entry.uid;
        const targetName = typeof entry === 'string' ? entry : entry.name || '';
        if ((uid && targetUid && uid === targetUid) || (screenName && targetName && screenName === targetName)) {
          return `屏蔽用户「${screenName || targetName || uid.slice(0, 8)}」`;
        }
      }
    }

    // 3. 屏蔽圈子
    if (Array.isArray(c.topics) && c.topics.length > 0) {
      const topicLinks = card.querySelectorAll('a[href*="/topic/"]');
      for (const link of topicLinks) {
        const topicName = (link.textContent || '').trim();
        if (!topicName) continue;
        for (const blocked of c.topics) {
          const b = String(blocked || '').trim().toLowerCase();
          if (b && topicName.toLowerCase().includes(b)) {
            return `屏蔽圈子「${topicName}」`;
          }
        }
      }
    }

    // 4. 屏蔽关键词（支持普通不区分大小写包含与 /regex/flags）
    if (Array.isArray(c.keywords) && c.keywords.length > 0) {
      const contentWrapper = card.querySelector('[class*="_contentWrapper_"]') || card;
      const text = (contentWrapper.textContent || '').trim();
      if (text) {
        const lowerText = text.toLowerCase();
        for (const rawKw of c.keywords) {
          const kw = String(rawKw || '').trim();
          if (!kw) continue;
          const regexMatch = kw.match(/^\/(.+)\/([gimsuy]*)$/);
          if (regexMatch) {
            try {
              const re = new RegExp(regexMatch[1], regexMatch[2] || 'i');
              if (re.test(text)) {
                return `正则规则「${kw}」`;
              }
            } catch (e) {
              // 忽略非法正则
            }
          } else if (lowerText.includes(kw.toLowerCase())) {
            return `关键词「${kw}」`;
          }
        }
      }
    }

    return null;
  }

  restoreAll() {
    document.querySelectorAll('.jike-plus-filtered-bar').forEach((el) => el.remove());
    document.querySelectorAll('.jike-plus-filtered-hidden').forEach((el) => {
      el.classList.remove('jike-plus-filtered-hidden');
    });
  }

  reapplyAll() {
    this.restoreAll();
    if (this.enabled) {
      this.applyFilters();
    }
  }

  applyFilters() {
    if (!this.enabled || !this.shouldFilterCurrentPage() || !this.hasActiveRules()) {
      this.restoreAll();
      return;
    }

    const cards = this.findPostCards();
    cards.forEach((card) => {
      if (this.expandedCards.has(card)) return;

      const reason = this.matchCard(card);
      const existingBar =
        card.previousElementSibling &&
        card.previousElementSibling.classList.contains('jike-plus-filtered-bar')
          ? card.previousElementSibling
          : null;

      if (!reason) {
        card.classList.remove('jike-plus-filtered-hidden');
        if (existingBar) existingBar.remove();
        return;
      }

      card.classList.add('jike-plus-filtered-hidden');

      if (this.config.displayMode === 'hide') {
        if (existingBar) existingBar.remove();
        return;
      }

      // collapse 模式：展示优雅的单行折叠提示条
      if (!existingBar) {
        const bar = document.createElement('div');
        bar.className = 'jike-plus-filtered-bar';
        bar.innerHTML = `
          <div class="jike-plus-filtered-bar-left">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink: 0;"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon></svg>
            <span>已折叠动态 · ${this.escapeHtml(reason)}</span>
          </div>
          <button type="button" class="jike-plus-filtered-bar-btn">展开查看</button>
        `;

        bar.addEventListener('click', (e) => e.stopPropagation());
        const toggleBtn = bar.querySelector('.jike-plus-filtered-bar-btn');
        toggleBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const isHidden = card.classList.contains('jike-plus-filtered-hidden');
          if (isHidden) {
            this.expandedCards.add(card);
            card.classList.remove('jike-plus-filtered-hidden');
            toggleBtn.textContent = '重新折叠';
          } else {
            this.expandedCards.delete(card);
            card.classList.add('jike-plus-filtered-hidden');
            toggleBtn.textContent = '展开查看';
          }
        });

        card.parentNode?.insertBefore(bar, card);
      }
    });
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
}

window.FeedFilter = FeedFilter;
