/**
 * 用户预览功能初始化脚本
 * 在页面加载完成后自动启动用户预览卡片功能
 */

(function() {
  'use strict';
  
  let userPreviewInstance = null;
  
  // 等待页面和脚本加载完成
  function initUserPreview() {
    // 检查是否已经初始化
    if (userPreviewInstance) {
      console.log('用户预览功能已经初始化');
      return;
    }
    
    // 检查必要的类是否存在
    if (typeof window.UserPreviewCard === 'undefined') {
      console.log('UserPreviewCard 类未找到，等待加载...');
      setTimeout(initUserPreview, 500);
      return;
    }
    
    // 检查页面是否是即刻网站
    if (!window.location.hostname.includes('okjike.com')) {
      console.log('当前页面不是即刻网站，跳过用户预览功能');
      return;
    }
    
    try {
      // 创建用户预览实例
      userPreviewInstance = new window.UserPreviewCard();
      console.log('✅ 用户预览功能已启动');
    } catch (error) {
      console.error('❌ 用户预览功能启动失败:', error);
    }
  }
  
  // 页面加载完成后初始化
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initUserPreview);
  } else {
    // 如果页面已经加载完成，延迟一点时间再初始化
    setTimeout(initUserPreview, 1000);
  }
  
  // 监听页面变化（SPA 应用）
  let lastUrl = location.href;
  new MutationObserver(() => {
    const url = location.href;
    if (url !== lastUrl) {
      lastUrl = url;
      console.log('页面URL发生变化，重新初始化用户预览功能');
      
      // 销毁旧实例
      if (userPreviewInstance) {
        userPreviewInstance = null;
      }
      
      // 延迟重新初始化
      setTimeout(initUserPreview, 1000);
    }
  }).observe(document, { subtree: true, childList: true });
  
})(); 