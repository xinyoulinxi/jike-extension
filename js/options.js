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
      saveButton.textContent = '⚠️ 非扩展环境';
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
      notice.innerHTML = '⚠️ 设置功能仅在Chrome扩展环境中可用';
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
  saveButton.textContent = '⏳ 保存中...';
  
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
    saveButton.textContent = '💾 保存设置';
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
}); 