// 即刻用户预览插件 - Popup 脚本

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
  // 侧边栏切换按钮
  const toggleSidebarBtn = document.getElementById('toggle-sidebar');
  if (toggleSidebarBtn) {
    toggleSidebarBtn.addEventListener('click', () => {
      console.log('用户点击侧边栏切换按钮');
      chrome.runtime.sendMessage({action: 'toggleSidebar'});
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
}); 