// 简化popup脚本

document.addEventListener('DOMContentLoaded', function() {
  // 侧边栏切换按钮
  const toggleSidebarBtn = document.getElementById('toggle-sidebar');
  if (toggleSidebarBtn) {
    toggleSidebarBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({action: 'toggleSidebar'});
      window.close();
    });
  }
  
  // 打开即刻按钮
  const openJikeBtn = document.getElementById('open-jike');
  if (openJikeBtn) {
    openJikeBtn.addEventListener('click', () => {
      chrome.tabs.create({url: 'https://web.okjike.com'});
      window.close();
    });
  }
}); 