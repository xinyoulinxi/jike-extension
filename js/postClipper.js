/**
 * 单帖剪藏与精美分享卡片图模块
 * 在每条动态操作栏中注入轻量剪藏按钮：
 * - 一键复制为 Markdown（正文 + 圈子 + 配图 + 精选热评）
 * - 生成 2x 高清分享卡片 PNG（4 套主题、可选配图与热评、支持复制图片与下载）
 * - 快捷入口：备注作者 / 屏蔽此人
 */

class PostClipper {
  static THEMES = {
    jike: {
      name: '即刻暖黄',
      swatch: 'linear-gradient(135deg, #ffe411, #f5b800)',
      bgStart: '#fff5b8',
      bgEnd: '#ffd400',
      cardBg: '#ffffff',
      cardBorder: 'rgba(212, 168, 0, 0.25)',
      text: '#18181b',
      muted: '#71717a',
      accent: '#b48200',
      chipBg: 'rgba(255, 228, 17, 0.28)',
      chipText: '#7a5900',
      quoteBg: '#fafafa',
      quoteBorder: '#f5c800',
      divider: '#f1f1f4'
    },
    minimal: {
      name: '极简留白',
      swatch: 'linear-gradient(135deg, #f3f4f6, #d1d5db)',
      bgStart: '#f4f4f5',
      bgEnd: '#e4e4e7',
      cardBg: '#ffffff',
      cardBorder: 'rgba(15, 23, 42, 0.08)',
      text: '#111827',
      muted: '#6b7280',
      accent: '#374151',
      chipBg: '#f3f4f6',
      chipText: '#374151',
      quoteBg: '#f9fafb',
      quoteBorder: '#d1d5db',
      divider: '#eceef2'
    },
    dark: {
      name: '暗夜质感',
      swatch: 'linear-gradient(135deg, #27272a, #09090b)',
      bgStart: '#27272a',
      bgEnd: '#09090b',
      cardBg: '#1c1d21',
      cardBorder: 'rgba(255, 255, 255, 0.1)',
      text: '#f4f4f5',
      muted: '#a1a1aa',
      accent: '#fde047',
      chipBg: 'rgba(253, 224, 71, 0.14)',
      chipText: '#fde047',
      quoteBg: '#26282e',
      quoteBorder: '#fde047',
      divider: 'rgba(255, 255, 255, 0.09)'
    },
    aurora: {
      name: '晨雾蓝紫',
      swatch: 'linear-gradient(135deg, #93c5fd, #a78bfa)',
      bgStart: '#dbeafe',
      bgEnd: '#e9d5ff',
      cardBg: '#ffffff',
      cardBorder: 'rgba(99, 102, 241, 0.18)',
      text: '#1e1b4b',
      muted: '#64748b',
      accent: '#4f46e5',
      chipBg: 'rgba(99, 102, 241, 0.12)',
      chipText: '#4338ca',
      quoteBg: '#f8fafc',
      quoteBorder: '#818cf8',
      divider: '#eef2ff'
    }
  };

  constructor() {
    this.enabled = true;
    this.observer = null;
    this.debounceTimer = null;
    this.activeMenu = null;
    this.boundCloseMenu = this.closeMenu.bind(this);
  }

  init(enabled = true) {
    this.enabled = !!enabled;
    if (this.enabled) {
      this.startObserver();
      this.injectButtons();
    }
  }

  setEnabled(enabled) {
    this.enabled = !!enabled;
    if (this.enabled) {
      this.startObserver();
      this.injectButtons();
    } else {
      this.stopObserver();
      this.closeMenu();
      document.querySelectorAll('.jike-plus-clip-btn').forEach((el) => el.remove());
    }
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
            node.classList?.contains('jike-plus-clip-btn') ||
            node.classList?.contains('jike-plus-clip-menu') ||
            node.classList?.contains('jike-plus-modal-overlay')
          ) {
            continue;
          }
          if (
            node.matches?.('button[aria-label="评论"], [class*="_actions_"]') ||
            node.querySelector?.('button[aria-label="评论"]')
          ) {
            shouldRun = true;
            break;
          }
        }
        if (shouldRun) break;
      }
      if (shouldRun) {
        if (this.debounceTimer) clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => {
          this.debounceTimer = null;
          if (this.enabled) this.injectButtons();
        }, 250);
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

  findCardFromActionBar(actionBar) {
    let el = actionBar.parentElement;
    let depth = 0;
    let best = null;
    while (el && el !== document.body && depth < 8) {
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
    return best;
  }

  injectButtons() {
    if (!this.enabled) return;

    document.querySelectorAll('button[aria-label="评论"]').forEach((commentBtn) => {
      const actionBar =
        commentBtn.closest('[class*="_actions_"]') ||
        commentBtn.closest('.jk-7yjp5b') ||
        commentBtn.parentElement;
      if (!actionBar || actionBar.querySelector('.jike-plus-clip-btn')) return;

      const card = this.findCardFromActionBar(actionBar);
      if (!card) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'jike-plus-clip-btn';
      btn.title = 'jike plus：剪藏 / 生成分享卡片图';
      btn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="3"></rect>
          <path d="M8 10h8"></path>
          <path d="M8 14h5"></path>
        </svg>
      `;

      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.openMenu(btn, card);
      });

      const moreSection = actionBar.querySelector('[class*="_moreSection_"]');
      if (moreSection && moreSection.parentNode === actionBar) {
        actionBar.insertBefore(btn, moreSection);
      } else {
        actionBar.appendChild(btn);
      }
    });
  }

  closeMenu() {
    if (this.activeMenu) {
      this.activeMenu.remove();
      this.activeMenu = null;
    }
    document.removeEventListener('click', this.boundCloseMenu);
    window.removeEventListener('scroll', this.boundCloseMenu, true);
  }

  openMenu(anchorBtn, card) {
    const wasSame = this.activeMenu && this.activeMenu.__anchor === anchorBtn;
    this.closeMenu();
    if (wasSame) return;

    const postData = this.extractPostData(card);

    const menu = document.createElement('div');
    menu.className = 'jike-plus-clip-menu';
    menu.__anchor = anchorBtn;
    menu.innerHTML = `
      <button type="button" class="jike-plus-clip-menu-item" data-action="copy-md">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
        <span>复制为 Markdown</span>
      </button>
      <button type="button" class="jike-plus-clip-menu-item" data-action="share-card">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
        <span>生成分享卡片图</span>
      </button>
      <div class="jike-plus-clip-menu-divider"></div>
      <button type="button" class="jike-plus-clip-menu-item" data-action="remark-author">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>
        <span>备注此即友</span>
      </button>
      <button type="button" class="jike-plus-clip-menu-item danger" data-action="block-author">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg>
        <span>信息流屏蔽此人</span>
      </button>
    `;

    menu.addEventListener('click', (e) => e.stopPropagation());

    menu.querySelector('[data-action="copy-md"]').addEventListener('click', async () => {
      this.closeMenu();
      await this.copyAsMarkdown(postData);
    });

    menu.querySelector('[data-action="share-card"]').addEventListener('click', () => {
      this.closeMenu();
      this.openCardStudio(postData);
    });

    menu.querySelector('[data-action="remark-author"]').addEventListener('click', () => {
      this.closeMenu();
      if (postData.uid && window.UserRemarks) {
        UserRemarks.openEditor(postData.uid, postData.authorName);
      }
    });

    menu.querySelector('[data-action="block-author"]').addEventListener('click', async () => {
      this.closeMenu();
      if (postData.uid && window.FeedFilter) {
        await FeedFilter.blockUser(postData.uid, postData.authorName);
      }
    });

    document.body.appendChild(menu);
    this.activeMenu = menu;

    // 锚点定位
    const rect = anchorBtn.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    let left = rect.left;
    let top = rect.bottom + 6;
    if (left + menuRect.width > window.innerWidth - 10) {
      left = window.innerWidth - menuRect.width - 10;
    }
    if (top + menuRect.height > window.innerHeight - 10) {
      top = rect.top - menuRect.height - 6;
    }
    menu.style.left = `${Math.max(10, Math.round(left))}px`;
    menu.style.top = `${Math.max(10, Math.round(top))}px`;

    setTimeout(() => {
      document.addEventListener('click', this.boundCloseMenu);
      window.addEventListener('scroll', this.boundCloseMenu, true);
    }, 0);
  }

  // 从卡片 DOM 与拦截数据池提取完整帖子信息
  extractPostData(card) {
    const header = card.querySelector('header');
    const authorLink = header?.querySelector('a[href*="/u/"]') || card.querySelector('a[href*="/u/"]');
    const href = authorLink?.getAttribute('href') || '';
    const uidMatch = href.match(/\/u\/([^\/\?]+)/);
    const uid = uidMatch ? uidMatch[1] : '';

    const nameEl = header?.querySelector('span[class*="_username_"] a');
    const authorName = (nameEl?.textContent || '').trim() || '即友';

    // 先定位引用转发卡片，避免抓到转发原帖作者头像或正文字段
    const contentWrapper = card.querySelector('[class*="_contentWrapper_"]') || card;
    const quotedCard = contentWrapper.querySelector(
      '[data-anonymous-gated-interaction="true"], [class*="_root_1kp3y_"]'
    );

    // 即刻新版头像 a._avatar_* 与 <header> 是兄弟关系而非子元素，从整个 card 中精准提取主贴作者头像
    let avatarUrl = '';
    const avatarCandidates = card.querySelectorAll(
      'a[class*="_avatar_"] img, img.mantine-Avatar-image, img.jk-avatar, a[href*="/u/"] img'
    );
    for (const img of avatarCandidates) {
      if (quotedCard && quotedCard.contains(img)) continue;
      if (img.closest('.hot-comments-container')) continue;
      const src = img.currentSrc || img.src;
      if (src && !src.startsWith('data:')) {
        avatarUrl = src;
        break;
      }
    }

    // 提取纯净时间文本
    let timeText = '';
    const descContainer = header?.querySelector('[class*="_descContainer_"], [class*="_desc_"]');
    if (descContainer) {
      const clone = descContainer.cloneNode(true);
      clone.querySelectorAll('[class*="_locationContainer_"], svg').forEach((n) => n.remove());
      timeText = (clone.textContent || '').trim();
    }

    // 提取圈子
    const topicLink = card.querySelector('a[href*="/topic/"]');
    const topicName = (topicLink?.textContent || '').trim();

    // 提取正文与转发原帖

    let content = '';
    const contentNodes = contentWrapper.querySelectorAll('[class*="_content_"], .jk-1i93uyw, .jk-r803v3');
    for (const node of contentNodes) {
      if (quotedCard && quotedCard.contains(node)) continue;
      if (node.closest('header') || node.closest('[class*="_actions_"]') || node.closest('.hot-comments-container')) {
        continue;
      }
      const txt = (node.textContent || '').trim();
      if (txt) {
        content = txt;
        break;
      }
    }

    let repostAuthor = '';
    let repostContent = '';
    if (quotedCard) {
      const qAuthor = quotedCard.querySelector('a[href*="/u/"]');
      repostAuthor = (qAuthor?.textContent || '').trim();
      const qContent = quotedCard.querySelector('[class*="_content_"]');
      repostContent = (qContent?.textContent || '').trim();
    }

    // 提取正文图片（排除头像与热评图片）
    const images = [];
    contentWrapper.querySelectorAll('img').forEach((img) => {
      if (img.closest('header') || img.closest('.hot-comments-container') || img.classList.contains('jk-avatar')) {
        return;
      }
      const src = img.currentSrc || img.src;
      if (src && !src.startsWith('data:') && !images.includes(src)) {
        images.push(src);
      }
    });

    // 提取卡片内已渲染的热评
    const hotComments = [];
    card.querySelectorAll('.hot-comments-container .hot-comment-item').forEach((item) => {
      const user = (item.querySelector('.comment-username')?.textContent || '').trim();
      const text = (item.querySelector('.comment-content')?.textContent || '').trim();
      const likes = parseInt(item.querySelector('.comment-likes span')?.textContent || '0', 10) || 0;
      if (user || text) {
        hotComments.push({ user, text, likes });
      }
    });

    // 尝试匹配真实帖子 URL（详情页本身或热评模块已拦截的数据池）
    let postUrl = window.location.href;
    if (uid && !window.location.pathname.includes('/post/')) {
      postUrl = `https://web.okjike.com/u/${uid}`;
    }

    return {
      uid,
      authorName,
      avatarUrl,
      timeText,
      topicName,
      content,
      repostAuthor,
      repostContent,
      images: images.slice(0, 4),
      hotComments: hotComments.slice(0, 5),
      postUrl
    };
  }

  buildMarkdown(data) {
    const lines = [];
    const headerParts = [`**${data.authorName}**`];
    if (data.timeText) headerParts.push(data.timeText);
    if (data.topicName) headerParts.push(`#${data.topicName}`);
    lines.push(`> ${headerParts.join(' · ')}`);
    lines.push('');

    if (data.content) {
      lines.push(data.content);
      lines.push('');
    }

    if (data.repostContent) {
      const prefix = data.repostAuthor ? `**转发 @${data.repostAuthor}**：` : '**转发原帖**：';
      lines.push(`> ${prefix}${data.repostContent.replace(/\n/g, '\n> ')}`);
      lines.push('');
    }

    if (data.images.length > 0) {
      data.images.forEach((url, i) => {
        lines.push(`![图片${i + 1}](${url})`);
      });
      lines.push('');
    }

    if (data.hotComments.length > 0) {
      lines.push('---');
      lines.push('**精选热评：**');
      data.hotComments.forEach((c) => {
        lines.push(`- **${c.user}**（${c.likes} 赞）：${c.text}`);
      });
      lines.push('');
    }

    lines.push(`来源：[即刻](${data.postUrl})`);
    return lines.join('\n').trim();
  }

  async copyAsMarkdown(data) {
    const md = this.buildMarkdown(data);
    try {
      await navigator.clipboard.writeText(md);
      UserRemarks.showToast('已复制为 Markdown');
    } catch (err) {
      // 兼容降级复制
      const ta = document.createElement('textarea');
      ta.value = md;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      UserRemarks.showToast('已复制为 Markdown');
    }
  }

  // 安全加载跨域图片为 Canvas 可绘制对象（优先经后台 Service Worker 绕过 CDN CORS 限制）
  async loadImageForCanvas(url) {
    if (!url) return null;

    const loadFromSrc = (src) =>
      new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = src;
      });

    // 1. 优先通过后台扩展权限获取 DataURL，彻底解决 cdnv2.ruguoapp.com 跨域导致 Canvas 污染/加载失败
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      try {
        const resp = await new Promise((resolve) => {
          chrome.runtime.sendMessage({ action: 'fetchImageAsDataUrl', url }, (res) => {
            if (chrome.runtime.lastError) {
              resolve(null);
              return;
            }
            resolve(res);
          });
        });
        if (resp && resp.success && resp.dataUrl) {
          return await loadFromSrc(resp.dataUrl);
        }
      } catch (e) {
        // 回退到直接 fetch
      }
    }

    // 2. 兜底直接 CORS fetch
    try {
      const resp = await fetch(url, { mode: 'cors' });
      if (!resp.ok) return null;
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      try {
        return await loadFromSrc(objUrl);
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    } catch (e) {
      return null;
    }
  }

  // 自动中英文换行计算
  wrapText(ctx, text, maxWidth) {
    if (!text) return [];
    const lines = [];
    const paragraphs = String(text).split('\n');
    for (const para of paragraphs) {
      if (!para) {
        lines.push('');
        continue;
      }
      let current = '';
      for (const ch of para) {
        const test = current + ch;
        if (ctx.measureText(test).width > maxWidth && current) {
          lines.push(current);
          current = ch;
        } else {
          current = test;
        }
      }
      if (current) lines.push(current);
    }
    return lines;
  }

  drawRoundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  // 在 2x Retina Canvas 上绘制高颜值分享卡片
  async renderShareCard(canvas, data, options, preloaded) {
    const theme = PostClipper.THEMES[options.theme] || PostClipper.THEMES.jike;
    const dpr = 2;
    const outerWidth = 640;
    const outerPad = 36;
    const cardWidth = outerWidth - outerPad * 2;
    const innerPad = 30;
    const contentWidth = cardWidth - innerPad * 2;
    const fontFamily = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif';

    const ctx = canvas.getContext('2d');

    // 先做测量排版
    ctx.font = `400 17px ${fontFamily}`;
    const bodyLines = this.wrapText(ctx, data.content, contentWidth);

    ctx.font = `400 15px ${fontFamily}`;
    const repostLines = data.repostContent
      ? this.wrapText(
          ctx,
          (data.repostAuthor ? `@${data.repostAuthor}：` : '') + data.repostContent,
          contentWidth - 28
        )
      : [];

    const visibleComments =
      options.showComments && data.hotComments.length > 0 ? data.hotComments.slice(0, 3) : [];
    const measuredComments = visibleComments.map((c) => {
      ctx.font = `400 14px ${fontFamily}`;
      const lines = this.wrapText(ctx, c.text, contentWidth - 16);
      return { ...c, lines };
    });

    const visibleImages =
      options.showImages && preloaded.images.length > 0 ? preloaded.images.slice(0, 4) : [];

    // 计算总高度
    let y = outerPad + innerPad;
    // 头部（头像 + 名字 + 时间）
    y += 52;
    // 圈子标签
    if (data.topicName) y += 34;
    // 正文
    if (bodyLines.length > 0) {
      y += 12 + bodyLines.length * 29;
    }
    // 转发卡片
    let repostBoxH = 0;
    if (repostLines.length > 0) {
      repostBoxH = 26 + repostLines.length * 24;
      y += 16 + repostBoxH;
    }
    // 图片区域
    let imageBlockH = 0;
    if (visibleImages.length === 1) {
      const img = visibleImages[0];
      const ratio = img.height / Math.max(1, img.width);
      imageBlockH = Math.min(360, Math.max(180, Math.round(contentWidth * ratio)));
      y += 18 + imageBlockH;
    } else if (visibleImages.length > 1) {
      const rows = Math.ceil(visibleImages.length / 2);
      const cellH = 180;
      imageBlockH = rows * cellH + (rows - 1) * 10;
      y += 18 + imageBlockH;
    }
    // 热评区域
    if (measuredComments.length > 0) {
      y += 24 + 28; // 分割线 + 标题
      measuredComments.forEach((c) => {
        y += 24 + c.lines.length * 22 + 12;
      });
    }
    // 底部来源
    if (options.showFooter) {
      y += 24 + 22;
    }
    const cardBottom = y + innerPad;
    const totalHeight = cardBottom + outerPad;

    // 正式设置画布尺寸
    canvas.width = outerWidth * dpr;
    canvas.height = totalHeight * dpr;
    canvas.style.width = `${outerWidth}px`;
    canvas.style.height = `${totalHeight}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. 外层渐变背景
    const grad = ctx.createLinearGradient(0, 0, outerWidth, totalHeight);
    grad.addColorStop(0, theme.bgStart);
    grad.addColorStop(1, theme.bgEnd);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, outerWidth, totalHeight);

    // 2. 内层圆角白/暗卡片 + 阴影
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    this.drawRoundRect(ctx, outerPad, outerPad, cardWidth, cardBottom - outerPad, 20);
    ctx.fillStyle = theme.cardBg;
    ctx.fill();
    ctx.restore();

    this.drawRoundRect(ctx, outerPad, outerPad, cardWidth, cardBottom - outerPad, 20);
    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    // 3. 绘制头部（头像 + 昵称 + 时间）
    let curY = outerPad + innerPad;
    const leftX = outerPad + innerPad;
    const avatarSize = 44;

    ctx.save();
    ctx.beginPath();
    ctx.arc(leftX + avatarSize / 2, curY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    if (preloaded.avatar) {
      const av = preloaded.avatar;
      const scale = Math.max(avatarSize / av.width, avatarSize / av.height);
      const dw = av.width * scale;
      const dh = av.height * scale;
      ctx.drawImage(av, leftX + (avatarSize - dw) / 2, curY + (avatarSize - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = theme.chipBg;
      ctx.fillRect(leftX, curY, avatarSize, avatarSize);
      ctx.fillStyle = theme.chipText;
      ctx.font = `700 18px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((data.authorName || '即').slice(0, 1), leftX + avatarSize / 2, curY + avatarSize / 2 + 1);
    }
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = theme.text;
    ctx.font = `700 17px ${fontFamily}`;
    ctx.fillText(data.authorName, leftX + avatarSize + 14, curY + 20);

    ctx.fillStyle = theme.muted;
    ctx.font = `400 13px ${fontFamily}`;
    const subMeta = data.timeText || new Date().toLocaleDateString('zh-CN');
    ctx.fillText(subMeta, leftX + avatarSize + 14, curY + 40);

    curY += 52;

    // 4. 圈子胶囊
    if (data.topicName) {
      ctx.font = `600 12px ${fontFamily}`;
      const chipLabel = `# ${data.topicName}`;
      const chipW = Math.min(contentWidth, ctx.measureText(chipLabel).width + 22);
      this.drawRoundRect(ctx, leftX, curY + 4, chipW, 24, 12);
      ctx.fillStyle = theme.chipBg;
      ctx.fill();
      ctx.fillStyle = theme.chipText;
      ctx.fillText(chipLabel, leftX + 11, curY + 20, contentWidth - 22);
      curY += 34;
    }

    // 5. 正文
    if (bodyLines.length > 0) {
      curY += 12;
      ctx.fillStyle = theme.text;
      ctx.font = `400 17px ${fontFamily}`;
      bodyLines.forEach((line) => {
        curY += 29;
        if (line) {
          ctx.fillText(line, leftX, curY - 7);
        }
      });
    }

    // 6. 转发原帖
    if (repostLines.length > 0) {
      curY += 16;
      this.drawRoundRect(ctx, leftX, curY, contentWidth, repostBoxH, 12);
      ctx.fillStyle = theme.quoteBg;
      ctx.fill();

      this.drawRoundRect(ctx, leftX, curY, 4, repostBoxH, 2);
      ctx.fillStyle = theme.quoteBorder;
      ctx.fill();

      ctx.fillStyle = theme.muted;
      ctx.font = `400 15px ${fontFamily}`;
      let qY = curY + 13;
      repostLines.forEach((line) => {
        qY += 24;
        if (line) ctx.fillText(line, leftX + 16, qY - 5);
      });
      curY += repostBoxH;
    }

    // 7. 图片网格
    if (visibleImages.length > 0) {
      curY += 18;
      if (visibleImages.length === 1) {
        const img = visibleImages[0];
        this.drawCoverImage(ctx, img, leftX, curY, contentWidth, imageBlockH, 12);
      } else {
        const gap = 10;
        const cellW = (contentWidth - gap) / 2;
        const cellH = 180;
        visibleImages.forEach((img, idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const x = leftX + col * (cellW + gap);
          const iy = curY + row * (cellH + gap);
          this.drawCoverImage(ctx, img, x, iy, cellW, cellH, 10);
        });
      }
      curY += imageBlockH;
    }

    // 8. 精选热评
    if (measuredComments.length > 0) {
      curY += 24;
      ctx.strokeStyle = theme.divider;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(leftX, curY);
      ctx.lineTo(leftX + contentWidth, curY);
      ctx.stroke();

      curY += 24;
      ctx.fillStyle = theme.accent;
      ctx.font = `700 13px ${fontFamily}`;
      ctx.fillText('精选热评', leftX, curY);
      curY += 6;

      measuredComments.forEach((c) => {
        curY += 22;
        ctx.fillStyle = theme.text;
        ctx.font = `600 13px ${fontFamily}`;
        ctx.fillText(c.user, leftX, curY);

        ctx.fillStyle = theme.muted;
        ctx.font = `400 12px ${fontFamily}`;
        const likeText = `${c.likes} 赞`;
        const likeW = ctx.measureText(likeText).width;
        ctx.fillText(likeText, leftX + contentWidth - likeW, curY);

        ctx.fillStyle = theme.muted;
        ctx.font = `400 14px ${fontFamily}`;
        c.lines.forEach((line) => {
          curY += 22;
          ctx.fillText(line, leftX + 2, curY - 3);
        });
        curY += 12;
      });
    }

    // 9. 底部来源水印
    if (options.showFooter) {
      curY += 24;
      ctx.strokeStyle = theme.divider;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(leftX, curY - 12);
      ctx.lineTo(leftX + contentWidth, curY - 12);
      ctx.stroke();

      ctx.fillStyle = theme.muted;
      ctx.font = `500 12px ${fontFamily}`;
      ctx.fillText('来自即刻 · jike plus 卡片生成', leftX, curY + 8);
      const dateStr = new Date().toLocaleDateString('zh-CN');
      const dw = ctx.measureText(dateStr).width;
      ctx.fillText(dateStr, leftX + contentWidth - dw, curY + 8);
    }
  }

  drawCoverImage(ctx, img, x, y, w, h, r) {
    ctx.save();
    this.drawRoundRect(ctx, x, y, w, h, r);
    ctx.clip();
    const scale = Math.max(w / img.width, h / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const dx = x + (w - drawW) / 2;
    const dy = y + (h - drawH) / 2;
    ctx.drawImage(img, dx, dy, drawW, drawH);
    ctx.restore();
  }

  async openCardStudio(data) {
    document.querySelectorAll('.jike-plus-card-modal-overlay').forEach((el) => el.remove());

    const options = {
      theme: 'jike',
      showImages: data.images.length > 0,
      showComments: data.hotComments.length > 0,
      showFooter: true
    };

    const overlay = document.createElement('div');
    overlay.className = 'jike-plus-modal-overlay jike-plus-card-modal-overlay';
    overlay.innerHTML = `
      <div class="jike-plus-modal jike-plus-card-modal" role="dialog" aria-modal="true">
        <div class="jike-plus-modal-header">
          <div class="jike-plus-modal-title">
            <span>分享卡片图生成器</span>
          </div>
          <button class="jike-plus-modal-close" type="button" aria-label="关闭">&times;</button>
        </div>
        <div class="jike-plus-card-studio">
          <div class="jike-plus-card-preview-pane">
            <canvas id="jpShareCardCanvas"></canvas>
          </div>
          <div class="jike-plus-card-controls">
            <div>
              <span class="jike-plus-field-label">卡片主题</span>
              <div class="jike-plus-theme-grid">
                ${Object.entries(PostClipper.THEMES)
                  .map(
                    ([key, t]) => `
                  <button type="button" class="jike-plus-theme-btn ${key === options.theme ? 'active' : ''}" data-theme="${key}">
                    <span class="jike-plus-theme-swatch" style="background: ${t.swatch};"></span>
                    <span>${t.name}</span>
                  </button>
                `
                  )
                  .join('')}
              </div>
            </div>
            <div>
              <span class="jike-plus-field-label">显示内容</span>
              <label class="jike-plus-check-row">
                <span>包含配图（${data.images.length} 张）</span>
                <input type="checkbox" id="jpOptImages" ${options.showImages ? 'checked' : ''} ${data.images.length === 0 ? 'disabled' : ''}>
              </label>
              <label class="jike-plus-check-row">
                <span>附带精选热评（${data.hotComments.length} 条）</span>
                <input type="checkbox" id="jpOptComments" ${options.showComments ? 'checked' : ''} ${data.hotComments.length === 0 ? 'disabled' : ''}>
              </label>
              <label class="jike-plus-check-row">
                <span>显示底部来源水印</span>
                <input type="checkbox" id="jpOptFooter" checked>
              </label>
            </div>
            <div style="margin-top: auto; display: flex; flex-direction: column; gap: 8px;">
              <button type="button" class="jike-plus-btn primary" id="jpCopyPngBtn" style="justify-content: center;">复制高清图片</button>
              <button type="button" class="jike-plus-btn" id="jpDownloadPngBtn" style="justify-content: center;">下载 PNG</button>
              <button type="button" class="jike-plus-btn" id="jpCopyMdFromCardBtn" style="justify-content: center;">复制 Markdown</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const close = () => {
      document.removeEventListener('keydown', handleKey);
      overlay.remove();
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', handleKey);

    overlay.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.target === overlay) close();
    });
    overlay.querySelector('.jike-plus-modal-close').addEventListener('click', close);

    document.body.appendChild(overlay);

    const canvas = overlay.querySelector('#jpShareCardCanvas');
    const preloaded = { avatar: null, images: [] };

    // 先渲染一版文字卡片，图片异步加载完后无闪更新
    await this.renderShareCard(canvas, data, options, preloaded);

    Promise.all([
      this.loadImageForCanvas(data.avatarUrl),
      Promise.all(data.images.map((url) => this.loadImageForCanvas(url)))
    ]).then(([avatar, imgs]) => {
      preloaded.avatar = avatar;
      preloaded.images = imgs.filter(Boolean);
      if (document.body.contains(overlay)) {
        this.renderShareCard(canvas, data, options, preloaded);
      }
    });

    const rerender = () => this.renderShareCard(canvas, data, options, preloaded);

    overlay.querySelectorAll('.jike-plus-theme-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        options.theme = btn.dataset.theme;
        overlay.querySelectorAll('.jike-plus-theme-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.theme === options.theme);
        });
        rerender();
      });
    });

    overlay.querySelector('#jpOptImages').addEventListener('change', (e) => {
      options.showImages = e.target.checked;
      rerender();
    });
    overlay.querySelector('#jpOptComments').addEventListener('change', (e) => {
      options.showComments = e.target.checked;
      rerender();
    });
    overlay.querySelector('#jpOptFooter').addEventListener('change', (e) => {
      options.showFooter = e.target.checked;
      rerender();
    });

    overlay.querySelector('#jpCopyPngBtn').addEventListener('click', async () => {
      try {
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (!blob) throw new Error('生成图片失败');
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        UserRemarks.showToast('已复制高清卡片图到剪贴板');
      } catch (err) {
        console.error('复制图片失败:', err);
        UserRemarks.showToast('剪贴板写入失败，请使用“下载 PNG”');
      }
    });

    overlay.querySelector('#jpDownloadPngBtn').addEventListener('click', () => {
      const safeName = (data.authorName || 'jike').replace(/[^\w\u4e00-\u9fa5]/g, '_');
      const dateStr = new Date().toISOString().split('T')[0];
      const link = document.createElement('a');
      link.download = `${safeName}_即刻卡片_${dateStr}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      UserRemarks.showToast('卡片图已开始下载');
    });

    overlay.querySelector('#jpCopyMdFromCardBtn').addEventListener('click', async () => {
      await this.copyAsMarkdown(data);
    });
  }
}

window.PostClipper = PostClipper;
