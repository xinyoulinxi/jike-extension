/**
 * 即友自定义备注与标签模块
 * 支持在信息流、热评区、个人主页和预览卡片中显示与编辑用户备注和彩色标签，
 * 数据持久化在 chrome.storage.sync 中跨设备同步。
 */

class UserRemarks {
  static STORAGE_KEY = 'userRemarks';
  static PRESET_TAGS = ['朋友', '大佬', '同行', '开发者', '设计师', '好物', '值得关注'];
  static COLORS = ['gold', 'blue', 'green', 'purple', 'coral'];
  static instance = null;

  constructor() {
    this.remarks = {};
    this.enabled = true;
    this.observer = null;
    this.debounceTimer = null;
    this.boundHandleStorageChange = this.handleStorageChange.bind(this);
    UserRemarks.instance = this;
  }

  static getInstance() {
    if (!UserRemarks.instance) {
      UserRemarks.instance = new UserRemarks();
    }
    return UserRemarks.instance;
  }

  static getRemark(uid) {
    const inst = UserRemarks.instance;
    if (!inst || !uid) return null;
    return inst.remarks[uid] || null;
  }

  static openEditor(uid, screenName = '') {
    const inst = UserRemarks.getInstance();
    inst.openRemarkModal(uid, screenName);
  }

  static showToast(message) {
    document.querySelectorAll('.jike-plus-toast').forEach((el) => el.remove());
    const toast = document.createElement('div');
    toast.className = 'jike-plus-toast';
    toast.textContent = message;
    document.body.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 220);
    }, 2200);
  }

  async init(enabled = true) {
    this.enabled = !!enabled;
    await this.loadRemarks();

    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.removeListener(this.boundHandleStorageChange);
      chrome.storage.onChanged.addListener(this.boundHandleStorageChange);
    }

    if (this.enabled) {
      this.startObserver();
      this.applyAllBadges();
    }
  }

  setEnabled(enabled) {
    this.enabled = !!enabled;
    if (this.enabled) {
      this.startObserver();
      this.applyAllBadges();
    } else {
      this.stopObserver();
      this.removeAllBadges();
    }
  }

  async loadRemarks() {
    return new Promise((resolve) => {
      if (typeof chrome === 'undefined' || !chrome.storage?.sync) {
        resolve();
        return;
      }
      chrome.storage.sync.get({ [UserRemarks.STORAGE_KEY]: {} }, (items) => {
        this.remarks = items[UserRemarks.STORAGE_KEY] || {};
        resolve();
      });
    });
  }

  async saveRemark(uid, data) {
    if (!uid) return;
    const next = { ...this.remarks };
    const remark = (data.remark || '').trim();
    const tags = Array.isArray(data.tags)
      ? data.tags.map((t) => t.trim()).filter(Boolean).slice(0, 6)
      : [];

    if (!remark && tags.length === 0) {
      delete next[uid];
    } else {
      next[uid] = {
        remark,
        tags,
        color: UserRemarks.COLORS.includes(data.color) ? data.color : 'gold',
        screenName: data.screenName || next[uid]?.screenName || '',
        updatedAt: Date.now()
      };
    }

    this.remarks = next;
    await new Promise((resolve) => {
      if (typeof chrome === 'undefined' || !chrome.storage?.sync) {
        resolve();
        return;
      }
      chrome.storage.sync.set({ [UserRemarks.STORAGE_KEY]: next }, () => resolve());
    });

    if (this.enabled) {
      this.applyAllBadges();
    }
    window.dispatchEvent(new CustomEvent('jike-plus-remarks-updated', { detail: { uid } }));
  }

  handleStorageChange(changes, namespace) {
    if (namespace === 'sync' && changes[UserRemarks.STORAGE_KEY]) {
      this.remarks = changes[UserRemarks.STORAGE_KEY].newValue || {};
      if (this.enabled) {
        this.applyAllBadges();
      }
      window.dispatchEvent(new CustomEvent('jike-plus-remarks-updated'));
    }
  }

  startObserver() {
    if (this.observer) return;
    this.observer = new MutationObserver((mutations) => {
      if (!this.enabled) return;
      let shouldScan = false;
      for (const m of mutations) {
        if (m.type !== 'childList' || m.addedNodes.length === 0) continue;
        for (const node of m.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          if (
            node.classList?.contains('jike-plus-remark-inline') ||
            node.classList?.contains('jike-plus-modal-overlay') ||
            node.classList?.contains('jike-plus-toast')
          ) {
            continue;
          }
          if (node.matches?.('a[href*="/u/"]') || node.querySelector?.('a[href*="/u/"]')) {
            shouldScan = true;
            break;
          }
        }
        if (shouldScan) break;
      }
      if (shouldScan) {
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
      if (this.enabled) this.applyAllBadges();
    }, 220);
  }

  removeAllBadges() {
    document.querySelectorAll('.jike-plus-remark-inline').forEach((el) => el.remove());
  }

  extractUid(href) {
    if (!href) return null;
    const match = href.match(/\/u\/([^\/\?]+)/);
    return match ? match[1] : null;
  }

  // 查找所有需要挂载备注徽章的昵称元素
  applyAllBadges() {
    if (!this.enabled) return;

    const selectors = [
      'header span[class*="_username_"] a[href*="/u/"]',
      'div[class*="_nameRow_"] span[class*="_username_"] a[href*="/u/"]',
      '.hot-comments-container a.comment-username[href*="/u/"]',
      '.user-preview-card .user-name'
    ];

    const targets = document.querySelectorAll(selectors.join(', '));
    targets.forEach((el) => {
      if (el.closest('.mantine-HoverCard-dropdown')) return;

      let uid = null;
      let screenName = (el.textContent || '').trim();
      let mountAfter = el;

      if (el.classList.contains('user-name')) {
        const card = el.closest('.user-preview-card');
        uid = card?.dataset?.currentUid || null;
      } else {
        uid = this.extractUid(el.getAttribute('href') || '');
        if (el.parentElement && el.parentElement.matches('span[class*="_username_"]')) {
          mountAfter = el.parentElement;
        }
      }

      if (!uid) return;

      // 清理紧邻的旧徽章容器
      const nextSibling = mountAfter.nextElementSibling;
      if (nextSibling && nextSibling.classList.contains('jike-plus-remark-inline')) {
        nextSibling.remove();
      }

      const info = this.remarks[uid];
      if (!info || (!info.remark && (!info.tags || info.tags.length === 0))) {
        return;
      }

      const wrapper = document.createElement('span');
      wrapper.className = 'jike-plus-remark-inline';
      wrapper.dataset.uid = uid;

      if (info.remark) {
        const badge = document.createElement('span');
        badge.className = `jike-plus-remark-badge color-${info.color || 'gold'}`;
        badge.textContent = info.remark;
        badge.title = `备注：${info.remark}（点击编辑）`;
        badge.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.openRemarkModal(uid, screenName || info.screenName || '');
        });
        wrapper.appendChild(badge);
      }

      if (Array.isArray(info.tags) && info.tags.length > 0) {
        info.tags.slice(0, 3).forEach((tag) => {
          const tagEl = document.createElement('span');
          tagEl.className = 'jike-plus-tag-pill';
          tagEl.textContent = `#${tag}`;
          tagEl.title = '点击编辑即友备注与标签';
          tagEl.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.openRemarkModal(uid, screenName || info.screenName || '');
          });
          wrapper.appendChild(tagEl);
        });
      }

      mountAfter.parentNode?.insertBefore(wrapper, mountAfter.nextSibling);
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

  openRemarkModal(uid, screenName = '') {
    if (!uid) return;
    document.querySelectorAll('.jike-plus-remark-modal-overlay').forEach((el) => el.remove());

    const existing = this.remarks[uid] || {
      remark: '',
      tags: [],
      color: 'gold',
      screenName
    };
    const displayName = screenName || existing.screenName || uid.slice(0, 8);
    let selectedColor = existing.color || 'gold';
    const currentTags = new Set(existing.tags || []);

    const overlay = document.createElement('div');
    overlay.className = 'jike-plus-modal-overlay jike-plus-remark-modal-overlay';
    overlay.innerHTML = `
      <div class="jike-plus-modal" role="dialog" aria-modal="true">
        <div class="jike-plus-modal-header">
          <div class="jike-plus-modal-title">
            <span>即友备注 · ${this.escapeHtml(displayName)}</span>
          </div>
          <button class="jike-plus-modal-close" type="button" aria-label="关闭">&times;</button>
        </div>
        <div class="jike-plus-modal-body">
          <div>
            <label class="jike-plus-field-label" for="jpRemarkInput">自定义备注名</label>
            <input
              id="jpRemarkInput"
              class="jike-plus-input"
              type="text"
              maxlength="24"
              placeholder="例如：独立开发者、前同事、设计大佬..."
              value="${this.escapeHtml(existing.remark || '')}"
            />
          </div>
          <div>
            <label class="jike-plus-field-label" for="jpTagsInput">标签（多个用空格或逗号分隔，最多 6 个）</label>
            <input
              id="jpTagsInput"
              class="jike-plus-input"
              type="text"
              placeholder="例如：开发者 AI 产品"
              value="${this.escapeHtml((existing.tags || []).join(' '))}"
            />
            <div class="jike-plus-preset-tags">
              ${UserRemarks.PRESET_TAGS.map(
                (t) =>
                  `<button type="button" class="jike-plus-preset-tag ${currentTags.has(t) ? 'active' : ''}" data-tag="${this.escapeHtml(t)}">+ ${this.escapeHtml(t)}</button>`
              ).join('')}
            </div>
          </div>
          <div>
            <span class="jike-plus-field-label">徽章主题色</span>
            <div class="jike-plus-color-row">
              ${UserRemarks.COLORS.map(
                (c) =>
                  `<button type="button" class="jike-plus-color-dot ${selectedColor === c ? 'active' : ''}" data-color="${c}" title="${c}"></button>`
              ).join('')}
            </div>
          </div>
        </div>
        <div class="jike-plus-modal-footer">
          ${
            existing.remark || (existing.tags && existing.tags.length > 0)
              ? `<button type="button" class="jike-plus-btn danger" id="jpClearRemarkBtn">清除备注</button>`
              : '<span></span>'
          }
          <div class="jike-plus-modal-footer-right">
            <button type="button" class="jike-plus-btn" id="jpCancelRemarkBtn">取消</button>
            <button type="button" class="jike-plus-btn primary" id="jpSaveRemarkBtn">保存</button>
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
    overlay.querySelector('#jpCancelRemarkBtn').addEventListener('click', close);

    const remarkInput = overlay.querySelector('#jpRemarkInput');
    const tagsInput = overlay.querySelector('#jpTagsInput');

    const parseTags = () =>
      tagsInput.value
        .split(/[\s,，、;；]+/)
        .map((s) => s.trim())
        .filter(Boolean);

    const syncPresetState = () => {
      const tagSet = new Set(parseTags());
      overlay.querySelectorAll('.jike-plus-preset-tag').forEach((btn) => {
        btn.classList.toggle('active', tagSet.has(btn.dataset.tag));
      });
    };

    tagsInput.addEventListener('input', syncPresetState);

    overlay.querySelectorAll('.jike-plus-preset-tag').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tag = btn.dataset.tag;
        const list = parseTags();
        const idx = list.indexOf(tag);
        if (idx >= 0) {
          list.splice(idx, 1);
        } else if (list.length < 6) {
          list.push(tag);
        }
        tagsInput.value = list.join(' ');
        syncPresetState();
      });
    });

    overlay.querySelectorAll('.jike-plus-color-dot').forEach((dot) => {
      dot.addEventListener('click', () => {
        selectedColor = dot.dataset.color;
        overlay.querySelectorAll('.jike-plus-color-dot').forEach((d) => {
          d.classList.toggle('active', d.dataset.color === selectedColor);
        });
      });
    });

    const clearBtn = overlay.querySelector('#jpClearRemarkBtn');
    if (clearBtn) {
      clearBtn.addEventListener('click', async () => {
        await this.saveRemark(uid, { remark: '', tags: [], color: selectedColor, screenName: displayName });
        close();
        UserRemarks.showToast('已清除该即友的备注');
      });
    }

    const doSave = async () => {
      await this.saveRemark(uid, {
        remark: remarkInput.value,
        tags: parseTags(),
        color: selectedColor,
        screenName: displayName
      });
      close();
      UserRemarks.showToast('备注已保存并同步');
    };

    overlay.querySelector('#jpSaveRemarkBtn').addEventListener('click', doSave);
    remarkInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') doSave();
    });

    document.body.appendChild(overlay);
    setTimeout(() => remarkInput.focus(), 50);
  }
}

window.UserRemarks = UserRemarks;
