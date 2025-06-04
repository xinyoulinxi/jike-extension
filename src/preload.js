const { contextBridge, ipcRenderer } = require('electron');

// 向渲染进程暴露安全的API
contextBridge.exposeInMainWorld('electronAPI', {
  // 获取用户UID
  getUserUID: () => ipcRenderer.invoke('get-user-uid'),
  
  // 切换显示模式
  toggleVerticalMode: () => ipcRenderer.invoke('toggle-vertical-mode'),
  toggleHorizontalMode: () => ipcRenderer.invoke('toggle-horizontal-mode'),
  
  // 平台信息
  platform: process.platform,
  
  // 版本信息
  versions: {
    node: process.versions.node,
    chrome: process.versions.chrome,
    electron: process.versions.electron
  }
});

// 页面加载完成后的增强功能
window.addEventListener('DOMContentLoaded', () => {
  console.log('即刻桌面端已加载');
  
  // 添加一些页面增强功能
  setTimeout(() => {
    // 添加桌面端标识
    const style = document.createElement('style');
    style.textContent = `
      /* 桌面端样式增强 */
      body::before {
        content: '';
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        height: 2px;
        background: linear-gradient(90deg, #ff6b6b, #4ecdc4, #45b7d1);
        z-index: 9999;
        pointer-events: none;
      }
      
      /* 优化滚动条样式 */
      ::-webkit-scrollbar {
        width: 8px;
      }
      
      ::-webkit-scrollbar-track {
        background: #f1f1f1;
        border-radius: 4px;
      }
      
      ::-webkit-scrollbar-thumb {
        background: #c1c1c1;
        border-radius: 4px;
      }
      
      ::-webkit-scrollbar-thumb:hover {
        background: #a8a8a8;
      }
    `;
    document.head.appendChild(style);
    
    // 添加键盘快捷键支持
    document.addEventListener('keydown', (event) => {
      // Cmd/Ctrl + R: 刷新页面
      if ((event.metaKey || event.ctrlKey) && event.key === 'r') {
        event.preventDefault();
        window.location.reload();
      }
      
      // Cmd/Ctrl + W: 隐藏窗口（由主进程处理）
      if ((event.metaKey || event.ctrlKey) && event.key === 'w') {
        event.preventDefault();
        // 这个快捷键由主进程处理
      }
    });
    
    // 确保右键菜单正常工作
    document.addEventListener('contextmenu', (event) => {
      // 不阻止右键菜单，让网页正常处理
      // 这里什么都不做，保持默认行为
      console.log('右键菜单事件被触发:', event);
    });
    
    // 尝试重新启用右键菜单（如果被禁用）
    setTimeout(() => {
      // 移除可能的右键菜单禁用
      document.oncontextmenu = null;
      document.onselectstart = null;
      document.ondragstart = null;
      
      // 移除所有可能阻止右键菜单的事件监听器
      const events = ['contextmenu', 'selectstart', 'dragstart'];
      events.forEach(eventType => {
        document.removeEventListener(eventType, function(e) {
          e.preventDefault();
          return false;
        });
      });
      
      console.log('已尝试重新启用右键菜单');
    }, 2000);
    
  }, 1000);
}); 