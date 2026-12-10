console.log('jike plus 设置页面加载完成');

// 检查是否在扩展环境中
const isExtensionContext = typeof chrome !== 'undefined' && chrome.storage;
console.log('扩展环境检查:', isExtensionContext);

// Tab切换功能
document.addEventListener('DOMContentLoaded', function() {
  console.log('DOM加载完成，初始化设置页面');
  
  const tabs = document.querySelectorAll('.tab');
  const tabContents = document.querySelectorAll('.tab-content');
  
  console.log('找到tabs:', tabs.length, 'tabContents:', tabContents.length);
  
  tabs.forEach((tab, index) => {
    console.log(`绑定tab ${index}:`, tab.dataset.tab);
    tab.addEventListener('click', function(e) {
      e.preventDefault();
      console.log('Tab被点击:', this.dataset.tab);
      
      const targetTab = this.dataset.tab;
      
      // 移除所有active类
      tabs.forEach(t => t.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));
      
      // 添加active类到当前tab
      this.classList.add('active');
      const targetContent = document.getElementById(targetTab + '-tab');
      if (targetContent) {
        targetContent.classList.add('active');
        console.log('切换到tab:', targetTab);
      } else {
        console.error('未找到目标内容:', targetTab + '-tab');
      }
    });
  });
  
  // 只在扩展环境中加载设置和绑定保存功能
  if (isExtensionContext) {
    // 加载保存的设置
    loadSettings();
    
    // 绑定保存按钮事件
    const saveButton = document.getElementById('saveSettings');
    if (saveButton) {
      saveButton.addEventListener('click', handleSaveSettings);
      console.log('保存按钮事件已绑定');
    } else {
      console.error('未找到保存按钮');
    }
    
  } else {
    console.warn('非扩展环境，设置功能不可用');
    // 在非扩展环境中显示提示
    const settingItems = document.querySelectorAll('.setting-item');
    settingItems.forEach(item => {
      const control = item.querySelector('.setting-control');
      if (control) {
        control.style.opacity = '0.5';
        control.style.pointerEvents = 'none';
      }
    });
    
    // 禁用保存按钮
    const saveButton = document.getElementById('saveSettings');
    if (saveButton) {
      saveButton.disabled = true;
      saveButton.textContent = '非扩展环境';
    }
    
    // 添加提示信息
    const generalTab = document.getElementById('general-tab');
    if (generalTab) {
      const notice = document.createElement('div');
      notice.style.cssText = `
        background: #fff3cd;
        border: 1px solid #ffeaa7;
        border-radius: 8px;
        padding: 12px;
        margin-bottom: 20px;
        color: #856404;
        font-size: 14px;
      `;
      notice.innerHTML = '设置功能仅在 Chrome 扩展环境中可用';
      generalTab.querySelector('.section').insertBefore(notice, generalTab.querySelector('.setting-item'));
    }
  }
  
  // 页面加载动画
  const cards = document.querySelectorAll('.feature-card, .stat-card, .usage-step, .setting-item');
  cards.forEach((card, index) => {
    card.style.opacity = '0';
    card.style.transform = 'translateY(20px)';
    
    setTimeout(() => {
      card.style.transition = 'all 0.6s ease';
      card.style.opacity = '1';
      card.style.transform = 'translateY(0)';
    }, index * 100);
  });
});

// 加载设置
function loadSettings() {
  if (!isExtensionContext) {
    console.warn('非扩展环境，跳过设置加载');
    return;
  }
  
  console.log('开始加载设置...');
  chrome.storage.sync.get({
    postCount: 10,
    maxHotComments: 5,
    directSidePanel: false,
    showActionBar: true,
    downloadImages: true
  }, function(items) {
    console.log('设置加载完成:', items);
    
    const postCountInput = document.getElementById('postCount');
    const maxHotCommentsInput = document.getElementById('maxHotComments');
    const directSidePanelInput = document.getElementById('directSidePanel');
    const showActionBarInput = document.getElementById('showActionBar');
    const downloadImagesInput = document.getElementById('downloadImages');
    
    if (postCountInput) {
      postCountInput.value = items.postCount;
      console.log('设置帖子数量:', items.postCount);
    }

    if (maxHotCommentsInput) {
      maxHotCommentsInput.value = items.maxHotComments;
      console.log('设置热评最多展示数量:', items.maxHotComments);
    }
    
    if (directSidePanelInput) {
      directSidePanelInput.checked = items.directSidePanel;
      console.log('设置直接打开侧边栏:', items.directSidePanel);
    }
    
    if (showActionBarInput) {
      showActionBarInput.checked = items.showActionBar;
      console.log('设置显示操作栏:', items.showActionBar);
    }
    
    if (downloadImagesInput) {
      downloadImagesInput.checked = items.downloadImages;
      console.log('设置下载图片:', items.downloadImages);
    }
  });
}

// 处理保存设置
function handleSaveSettings() {
  if (!isExtensionContext) {
    showStatus('非扩展环境，无法保存设置', 'error');
    return;
  }
  
  const postCountInput = document.getElementById('postCount');
  const maxHotCommentsInput = document.getElementById('maxHotComments');
  const directSidePanelInput = document.getElementById('directSidePanel');
  const showActionBarInput = document.getElementById('showActionBar');
  const downloadImagesInput = document.getElementById('downloadImages');
  const saveButton = document.getElementById('saveSettings');
  
  if (!postCountInput || !maxHotCommentsInput || !directSidePanelInput || !showActionBarInput || !downloadImagesInput) {
    console.error('设置输入元素未找到');
    showStatus('输入元素未找到', 'error');
    return;
  }
  
  // 禁用保存按钮防重复点击
  saveButton.disabled = true;
  saveButton.textContent = '保存中...';
  
  const postCountRaw = postCountInput.value.trim();
  const maxHotCommentsRaw = maxHotCommentsInput.value.trim();
  const directSidePanel = directSidePanelInput.checked;
  const showActionBar = showActionBarInput.checked;
  const downloadImages = downloadImagesInput.checked;
  
  console.log('准备保存设置:', { 
    postCountRaw,
    maxHotCommentsRaw,
    directSidePanel,
    showActionBar,
    downloadImages
  });
  
  // 验证帖子数量
  const postCount = parseInt(postCountRaw, 10);
  
  if (!postCountRaw || isNaN(postCount)) {
    showStatus('请输入有效的帖子数量', 'error');
    resetSaveButton();
    return;
  }
  
  if (postCount < 5 || postCount > 20) {
    // 获取存储的值来恢复
    chrome.storage.sync.get(['postCount'], function(items) {
      const storedValue = items.postCount || 10;
      postCountInput.value = storedValue;
      showStatus(`帖子数量必须在5-20之间，已恢复为 ${storedValue}`, 'warning');
      resetSaveButton();
    });
    return;
  }

  // 验证热评最多展示数量
  const maxHotComments = parseInt(maxHotCommentsRaw, 10);

  if (!maxHotCommentsRaw || isNaN(maxHotComments)) {
    showStatus('请输入有效的热评展示数量', 'error');
    resetSaveButton();
    return;
  }

  if (maxHotComments < 1 || maxHotComments > 10) {
    chrome.storage.sync.get(['maxHotComments'], function(items) {
      const storedValue = items.maxHotComments || 5;
      maxHotCommentsInput.value = storedValue;
      showStatus(`热评最多展示数量必须在1-10之间，已恢复为 ${storedValue}`, 'warning');
      resetSaveButton();
    });
    return;
  }
  
  // 执行保存
  chrome.storage.sync.set({
    postCount: postCount,
    maxHotComments: maxHotComments,
    directSidePanel: directSidePanel,
    showActionBar: showActionBar,
    downloadImages: downloadImages
  }, function() {
    if (chrome.runtime.lastError) {
      console.error('设置保存失败:', chrome.runtime.lastError);
      showStatus('设置保存失败: ' + chrome.runtime.lastError.message, 'error');
      resetSaveButton();
    } else {
      console.log('设置保存成功:', { postCount, maxHotComments, directSidePanel, showActionBar, downloadImages });
      showStatus('设置保存成功！', 'success');
      
      // 重置按钮状态
      setTimeout(() => {
        resetSaveButton();
      }, 1500);
    }
  });
}

// 重置保存按钮状态
function resetSaveButton() {
  const saveButton = document.getElementById('saveSettings');
  if (saveButton) {
    saveButton.disabled = false;
    saveButton.textContent = '保存设置';
  }
}

// 显示状态信息
function showStatus(message, type = 'success') {
  const statusDiv = document.getElementById('saveStatus');
  if (!statusDiv) return;
  
  // 清除之前的状态类
  statusDiv.className = 'save-status';
  statusDiv.classList.add(type);
  statusDiv.textContent = message;
  
  // 自动清除状态信息
  if (type === 'success') {
    setTimeout(() => {
      statusDiv.textContent = '';
      statusDiv.className = 'save-status';
    }, 3000);
  }
  
  console.log(`状态显示 [${type}]:`, message);
}

document.addEventListener('DOMContentLoaded', () => {
    const loadCommentsSwitch = document.getElementById('load-comments-switch');
    const statusMessage = document.getElementById('status-message');
    if (!loadCommentsSwitch || !isExtensionContext) return;

    // Load saved settings from chrome.storage
    chrome.storage.local.get(['loadCommentsByDefault'], (result) => {
        // Default to true if not set
        loadCommentsSwitch.checked = result.loadCommentsByDefault !== false;
    });

    // Save settings on change
    loadCommentsSwitch.addEventListener('change', () => {
        const value = loadCommentsSwitch.checked;
        chrome.storage.local.set({ loadCommentsByDefault: value }, () => {
            if (statusMessage) {
                statusMessage.textContent = '设置已保存。';
                setTimeout(() => {
                    statusMessage.textContent = '';
                }, 1500);
            } else {
                showStatus('默认加载评论设置已保存！', 'success');
            }
        });
    });

    // 初始化信息流降噪 & 即友备注管理
    initFeedFilterOptions();
    initRemarksManager();
});

// === 信息流降噪规则管理 ===
let currentFilterConfig = {
  hideReposts: false,
  displayMode: 'collapse',
  keywords: [],
  topics: [],
  users: []
};

function initFeedFilterOptions() {
  if (!isExtensionContext) return;
  const hideRepostsEl = document.getElementById('filterHideReposts');
  const displayModeEl = document.getElementById('filterDisplayMode');
  const keywordsEl = document.getElementById('filterKeywords');
  const topicsEl = document.getElementById('filterTopics');
  const saveBtn = document.getElementById('saveFilterSettings');
  const statusEl = document.getElementById('filterSaveStatus');
  if (!hideRepostsEl || !saveBtn) return;

  const setFilterStatus = (msg, type = 'success') => {
    if (!statusEl) return;
    statusEl.className = `save-status ${type}`;
    statusEl.textContent = msg;
    if (type === 'success') {
      setTimeout(() => {
        statusEl.textContent = '';
        statusEl.className = 'save-status';
      }, 2500);
    }
  };

  const renderBlockedUsers = () => {
    const listEl = document.getElementById('blockedUsersList');
    if (!listEl) return;
    const users = Array.isArray(currentFilterConfig.users) ? currentFilterConfig.users : [];
    if (users.length === 0) {
      listEl.innerHTML = '<span style="font-size: 12px; color: #9ca3af;">暂无屏蔽用户</span>';
      return;
    }
    listEl.innerHTML = '';
    users.forEach((entry, idx) => {
      const uid = typeof entry === 'string' ? entry : entry.uid;
      const name = typeof entry === 'string' ? entry : entry.name || uid;
      const chip = document.createElement('span');
      chip.className = 'blocked-chip';
      const label = document.createElement('span');
      label.textContent = name;
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.title = '取消屏蔽';
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => {
        currentFilterConfig.users.splice(idx, 1);
        chrome.storage.sync.set({ feedFilterConfig: currentFilterConfig }, () => {
          renderBlockedUsers();
          setFilterStatus(`已取消屏蔽 ${name}`);
        });
      });
      chip.appendChild(label);
      chip.appendChild(removeBtn);
      listEl.appendChild(chip);
    });
  };

  chrome.storage.sync.get({ feedFilterConfig: currentFilterConfig }, (items) => {
    currentFilterConfig = {
      ...currentFilterConfig,
      ...(items.feedFilterConfig || {})
    };
    hideRepostsEl.checked = Boolean(currentFilterConfig.hideReposts);
    if (displayModeEl) displayModeEl.value = currentFilterConfig.displayMode || 'collapse';
    if (keywordsEl) keywordsEl.value = (currentFilterConfig.keywords || []).join('\n');
    if (topicsEl) topicsEl.value = (currentFilterConfig.topics || []).join('\n');
    renderBlockedUsers();
  });

  saveBtn.addEventListener('click', () => {
    const parseLines = (raw) => {
      const result = [];
      String(raw || '')
        .split(/\r?\n/)
        .forEach((line) => {
          const trimmed = line.trim();
          if (!trimmed) return;
          // 保留 /pattern/flags 正则整行不被 | 拆断
          if (/^\/.+\/[gimsuy]*$/.test(trimmed)) {
            result.push(trimmed);
          } else {
            trimmed
              .split(/[|｜]+/)
              .map((s) => s.trim())
              .filter(Boolean)
              .forEach((part) => result.push(part));
          }
        });
      return result;
    };

    currentFilterConfig = {
      ...currentFilterConfig,
      hideReposts: hideRepostsEl.checked,
      displayMode: displayModeEl ? displayModeEl.value : 'collapse',
      keywords: parseLines(keywordsEl ? keywordsEl.value : ''),
      topics: parseLines(topicsEl ? topicsEl.value : '')
    };

    chrome.storage.sync.set({ feedFilterConfig: currentFilterConfig }, () => {
      if (chrome.runtime.lastError) {
        setFilterStatus('保存失败: ' + chrome.runtime.lastError.message, 'error');
      } else {
        setFilterStatus('降噪规则已保存，已在所有即刻页面生效！', 'success');
      }
    });
  });
}

// === 即友备注管理 ===
function initRemarksManager() {
  if (!isExtensionContext) return;
  const listEl = document.getElementById('remarksList');
  const searchEl = document.getElementById('remarksSearchInput');
  const exportBtn = document.getElementById('exportRemarksBtn');
  const importBtn = document.getElementById('importRemarksBtn');
  const importFile = document.getElementById('importRemarksFile');
  const statusEl = document.getElementById('remarksStatus');
  if (!listEl) return;

  let allRemarks = {};

  const setRemarkStatus = (msg, type = 'success') => {
    if (!statusEl) return;
    statusEl.className = `save-status ${type}`;
    statusEl.textContent = msg;
    setTimeout(() => {
      statusEl.textContent = '';
      statusEl.className = 'save-status';
    }, 2500);
  };

  const renderList = () => {
    const keyword = (searchEl?.value || '').trim().toLowerCase();
    const entries = Object.entries(allRemarks)
      .filter(([uid, info]) => {
        if (!keyword) return true;
        const hay = `${uid} ${info.screenName || ''} ${info.remark || ''} ${(info.tags || []).join(' ')}`.toLowerCase();
        return hay.includes(keyword);
      })
      .sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));

    if (entries.length === 0) {
      listEl.innerHTML = `<div class="empty-hint">${keyword ? '没有匹配的即友备注' : '还没有添加即友备注。访问任意即友主页、悬浮预览卡片或点击帖子剪藏按钮即可添加。'}</div>`;
      return;
    }

    listEl.innerHTML = '';
    entries.forEach(([uid, info]) => {
      const row = document.createElement('div');
      row.className = 'remark-row';

      const main = document.createElement('div');
      main.className = 'remark-row-main';

      const top = document.createElement('div');
      top.className = 'remark-row-top';

      const link = document.createElement('a');
      link.className = 'remark-row-name';
      link.href = `https://web.okjike.com/u/${encodeURIComponent(uid)}`;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = info.screenName || uid.slice(0, 12);
      top.appendChild(link);

      if (info.remark) {
        const pill = document.createElement('span');
        pill.className = 'remark-pill';
        pill.textContent = info.remark;
        top.appendChild(pill);
      }

      if (Array.isArray(info.tags)) {
        info.tags.forEach((tag) => {
          const t = document.createElement('span');
          t.className = 'remark-tag';
          t.textContent = `#${tag}`;
          top.appendChild(t);
        });
      }

      main.appendChild(top);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'remarks-action-btn';
      delBtn.style.color = '#dc2626';
      delBtn.textContent = '删除';
      delBtn.addEventListener('click', () => {
        delete allRemarks[uid];
        chrome.storage.sync.set({ userRemarks: allRemarks }, () => {
          renderList();
          setRemarkStatus('已删除该条备注');
        });
      });

      row.appendChild(main);
      row.appendChild(delBtn);
      listEl.appendChild(row);
    });
  };

  chrome.storage.sync.get({ userRemarks: {} }, (items) => {
    allRemarks = items.userRemarks || {};
    renderList();
  });

  if (searchEl) {
    searchEl.addEventListener('input', renderList);
  }

  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(allRemarks, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `jike-plus-remarks-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setRemarkStatus('已导出备注备份 JSON');
    });
  }

  if (importBtn && importFile) {
    importBtn.addEventListener('click', () => importFile.click());
    importFile.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('JSON 格式不正确');
        }
        allRemarks = { ...allRemarks, ...parsed };
        chrome.storage.sync.set({ userRemarks: allRemarks }, () => {
          renderList();
          setRemarkStatus(`已成功导入 ${Object.keys(parsed).length} 条即友备注`);
        });
      } catch (err) {
        setRemarkStatus('导入失败: ' + err.message, 'error');
      } finally {
        importFile.value = '';
      }
    });
  }
} 