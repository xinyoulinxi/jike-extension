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
  
  // 只在扩展环境中加载和保存设置
  if (isExtensionContext) {
    // 加载保存的设置
    loadSettings();
    
    // 绑定设置变更事件
    const postCountInput = document.getElementById('postCount');
    const directSidePanelInput = document.getElementById('directSidePanel');
    
    if (postCountInput) {
      postCountInput.addEventListener('change', saveSettings);
      postCountInput.addEventListener('input', saveSettings);
    }
    
    if (directSidePanelInput) {
      directSidePanelInput.addEventListener('change', saveSettings);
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
    directSidePanel: false
  }, function(items) {
    console.log('设置加载完成:', items);
    
    const postCountInput = document.getElementById('postCount');
    const directSidePanelInput = document.getElementById('directSidePanel');
    
    if (postCountInput) {
      postCountInput.value = items.postCount;
      console.log('设置帖子数量:', items.postCount);
    }
    
    if (directSidePanelInput) {
      directSidePanelInput.checked = items.directSidePanel;
      console.log('设置直接打开侧边栏:', items.directSidePanel);
    }
  });
}

// 保存设置
function saveSettings() {
  if (!isExtensionContext) {
    console.warn('非扩展环境，跳过设置保存');
    return;
  }
  
  const postCountInput = document.getElementById('postCount');
  const directSidePanelInput = document.getElementById('directSidePanel');
  
  if (!postCountInput || !directSidePanelInput) {
    console.error('设置输入元素未找到', {
      postCountInput: !!postCountInput,
      directSidePanelInput: !!directSidePanelInput
    });
    return;
  }
  
  const postCount = parseInt(postCountInput.value);
  const directSidePanel = directSidePanelInput.checked;
  
  console.log('准备保存设置:', { 
    postCount, 
    directSidePanel,
    postCountRaw: postCountInput.value,
    directSidePanelRaw: directSidePanelInput.checked
  });
  
  // 验证帖子数量范围
  if (postCount < 5 || postCount > 20 || isNaN(postCount)) {
    console.warn('帖子数量超出范围，自动调整');
    const correctedValue = Math.max(5, Math.min(20, isNaN(postCount) ? 10 : postCount));
    postCountInput.value = correctedValue;
    
    // 修正后重新保存
    setTimeout(() => saveSettings(), 100);
    return;
  }
  
  // 首先读取当前存储的值进行对比
  chrome.storage.sync.get(['postCount', 'directSidePanel'], function(currentItems) {
    console.log('当前存储的设置:', currentItems);
    console.log('即将保存的设置:', { postCount, directSidePanel });
    
    // 检查是否真的有变化
    const hasChanges = currentItems.postCount !== postCount || currentItems.directSidePanel !== directSidePanel;
    console.log('设置是否有变化:', hasChanges);
    
    chrome.storage.sync.set({
      postCount: postCount,
      directSidePanel: directSidePanel
    }, function() {
      if (chrome.runtime.lastError) {
        console.error('设置保存失败:', chrome.runtime.lastError);
        showToast('❌ 设置保存失败');
      } else {
        console.log('设置保存成功:', { postCount, directSidePanel });
        
        // 立即验证保存结果
        chrome.storage.sync.get(['postCount', 'directSidePanel'], function(savedItems) {
          console.log('保存后验证设置:', savedItems);
          
          if (savedItems.directSidePanel === directSidePanel) {
            console.log('✅ directSidePanel保存验证成功');
          } else {
            console.error('❌ directSidePanel保存验证失败', {
              expected: directSidePanel,
              actual: savedItems.directSidePanel
            });
          }
        });
        
        // 显示保存成功提示
        showToast('✅ 设置已保存');
      }
    });
  });
}

// 显示提示
function showToast(message) {
  // 移除现有的toast
  const existingToast = document.querySelector('.settings-toast');
  if (existingToast) {
    existingToast.remove();
  }
  
  const toast = document.createElement('div');
  toast.className = 'settings-toast';
  toast.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background: #1da1f2;
    color: white;
    padding: 12px 20px;
    border-radius: 8px;
    font-size: 14px;
    font-weight: 500;
    box-shadow: 0 4px 12px rgba(29, 161, 242, 0.3);
    z-index: 10001;
    opacity: 0;
    transform: translateX(100%);
    transition: all 0.3s ease;
  `;
  toast.textContent = message;
  
  document.body.appendChild(toast);
  
  // 显示动画
  setTimeout(() => {
    toast.style.opacity = '1';
    toast.style.transform = 'translateX(0)';
  }, 100);
  
  // 自动隐藏
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 300);
  }, 2000);
} 