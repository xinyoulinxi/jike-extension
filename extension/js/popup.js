// jike plus - Popup Script
console.log('jike plus popup 脚本加载');

// 检查当前标签页状态
chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
  const currentTab = tabs[0];
  const statusElement = document.querySelector('.status');
  const statusText = document.querySelector('.status-text');
  
  if (currentTab.url && currentTab.url.includes('web.okjike.com')) {
    statusElement.classList.add('active');
    statusText.textContent = '✅ 在即刻网站，全功能可用';
  } else {
    statusElement.classList.remove('active');
    statusText.textContent = '📱 侧边栏功能可用，用户预览仅限即刻';
  }
});

// 等待DOM加载完成
document.addEventListener('DOMContentLoaded', function() {
  console.log('popup DOM 加载完成');
  
  const openSidebarBtn = document.getElementById('openSidebarBtn');
  
  if (openSidebarBtn) {
    openSidebarBtn.addEventListener('click', function() {
      console.log('点击打开侧边栏按钮');
      
      // 发送消息给background script
      chrome.runtime.sendMessage({
        action: 'toggleSidebar'
      }, function(response) {
        console.log('侧边栏切换响应:', response);
      });
      
      // 关闭popup
      window.close();
    });
  }
  
  // 打开即刻按钮
  const openJikeBtn = document.getElementById('open-jike');
  if (openJikeBtn) {
    openJikeBtn.addEventListener('click', () => {
      console.log('用户点击打开即刻按钮');
      chrome.tabs.create({url: 'https://web.okjike.com'});
      window.close();
    });
  }
  
  console.log('jike plus popup 初始化完成');
}); 