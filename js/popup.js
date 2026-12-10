// jike plus - Popup Script
console.log('🚀 jike plus popup 脚本开始加载');

// 检查当前标签页状态
function checkCurrentTabStatus() {
  console.log('📋 检查当前标签页状态...');
  chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
    console.log('🔍 查询到的标签页:', tabs);
    const currentTab = tabs[0];
    const statusElement = document.querySelector('.status');
    const statusText = document.querySelector('.status-text');
    
    console.log('📍 状态元素:', statusElement, statusText);
    
    if (statusElement && statusText) {
      if (currentTab && currentTab.url && currentTab.url.includes('web.okjike.com')) {
        console.log('✅ 在即刻网站');
        statusElement.classList.add('active');
        statusText.textContent = '✅ 在即刻网站，全功能可用';
      } else {
        console.log('📱 非即刻网站');
        statusElement.classList.remove('active');
        statusText.textContent = '📱 侧边栏功能可用，用户预览仅限即刻';
      }
    } else {
      console.error('❌ 未找到状态显示元素');
    }
  });
}

// 打开侧边栏功能
function openSidePanel() {
  console.log('🎯 开始打开侧边栏...');
  
  const openSidebarBtn = document.getElementById('openSidebarBtn');
  if (!openSidebarBtn) {
    console.error('❌ 未找到按钮元素');
    return;
  }
  
  // 显示加载状态
  const originalText = openSidebarBtn.textContent;
  openSidebarBtn.textContent = '打开中...';
  openSidebarBtn.disabled = true;
  console.log('🔄 按钮状态已更新为加载中');
  
  // 检查chrome.runtime是否可用
  if (!chrome.runtime) {
    console.error('❌ chrome.runtime 不可用');
    openSidebarBtn.textContent = '错误：runtime不可用';
    openSidebarBtn.disabled = false;
    return;
  }
  
  console.log('📨 发送消息给background script');
  // 发送消息给background script
  chrome.runtime.sendMessage({
    action: 'openSidePanel'
  }, function(response) {
    console.log('📬 收到侧边栏打开响应:', response);
    
    // 检查是否有runtime错误
    if (chrome.runtime.lastError) {
      console.error('❌ Runtime错误:', chrome.runtime.lastError);
      openSidebarBtn.textContent = '错误：' + chrome.runtime.lastError.message;
      openSidebarBtn.disabled = false;
      return;
    }
    
    // 恢复按钮状态
    openSidebarBtn.textContent = originalText;
    openSidebarBtn.disabled = false;
    
    if (response && response.success) {
      console.log('✅ 侧边栏打开成功');
      // 关闭popup
      window.close();
    } else {
      console.error('❌ 侧边栏打开失败:', response?.error);
      // 显示错误提示
      openSidebarBtn.textContent = '重试';
      setTimeout(() => {
        openSidebarBtn.textContent = originalText;
      }, 2000);
    }
  });
}

// 打开插件设置页面
function openOptions() {
  console.log('⚙️ 打开插件设置页面...');
  chrome.runtime.openOptionsPage();
  window.close();
}

// DOM加载完成后初始化
document.addEventListener('DOMContentLoaded', function() {
  console.log('📄 popup DOM 加载完成，开始初始化...');
  
  // 检查当前标签页状态
  checkCurrentTabStatus();
  
  // 绑定打开侧边栏按钮
  const openSidebarBtn = document.getElementById('openSidebarBtn');
  console.log('🔍 查找按钮元素:', openSidebarBtn);
  
  if (openSidebarBtn) {
    console.log('✅ 找到侧边栏按钮，绑定点击事件');
    openSidebarBtn.addEventListener('click', function(event) {
      console.log('🖱️ 用户点击打开侧边栏按钮', event);
      openSidePanel();
    });
  } else {
    console.error('❌ 未找到openSidebarBtn按钮');
  }
  
  // 绑定设置按钮
  const openOptionsBtn = document.getElementById('open-options');
  console.log('🔍 查找设置按钮:', openOptionsBtn);
  if (openOptionsBtn) {
    console.log('✅ 找到设置按钮，绑定点击事件');
    openOptionsBtn.addEventListener('click', function(event) {
      console.log('🖱️ 用户点击打开设置按钮', event);
      openOptions();
    });
  } else {
    console.error('❌ 未找到open-options按钮');
  }
  
  console.log('🎉 jike plus popup 初始化完成');
});

// 页面加载时也执行一次检查
window.addEventListener('load', function() {
  console.log('🌟 popup 页面完全加载完成');
}); 