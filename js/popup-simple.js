// 简化popup脚本

document.addEventListener('DOMContentLoaded', function() {
  // 侧边栏切换按钮
  const toggleSidebarBtn = document.getElementById('toggle-sidebar');
  if (toggleSidebarBtn) {
    toggleSidebarBtn.addEventListener('click', () => {
      console.log('点击打开侧边栏按钮');
      
      // 显示加载状态
      const originalText = toggleSidebarBtn.textContent;
      toggleSidebarBtn.textContent = '打开中...';
      toggleSidebarBtn.disabled = true;
      
      chrome.runtime.sendMessage({action: 'openSidePanel'}, function(response) {
        console.log('侧边栏打开响应:', response);
        
        // 恢复按钮状态
        toggleSidebarBtn.textContent = originalText;
        toggleSidebarBtn.disabled = false;
        
        if (response && response.success) {
          console.log('侧边栏打开成功');
          window.close();
        } else {
          console.error('侧边栏打开失败:', response?.error);
          toggleSidebarBtn.textContent = '重试';
          setTimeout(() => {
            toggleSidebarBtn.textContent = originalText;
          }, 2000);
        }
      });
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