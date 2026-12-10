// 热评功能临时测试脚本
console.log('🧪 开始热评功能测试');

// 检查主实例
if (window.hotComments) {
  console.log('✅ hotComments 实例已存在');
  
  // 创建调试工具
  window.hotCommentsDebug = {
    analyze: () => window.hotComments.debugPageStructure(),
    testWithSampleData: () => window.hotComments.testWithSampleData(),
    checkPosts: () => window.hotComments.checkCurrentPosts(),
    showInfo: () => window.hotComments.showDebugInfo()
  };
  
  console.log('🛠️ 调试工具已创建，可以使用以下命令：');
  console.log('  hotCommentsDebug.showInfo()');
  console.log('  hotCommentsDebug.checkPosts()');
  console.log('  hotCommentsDebug.testWithSampleData()');
  
  // 自动运行基本检查
  console.log('\n📊 自动运行基本检查：');
  window.hotComments.showDebugInfo();
  
  console.log('\n🔍 检查页面帖子：');
  window.hotComments.checkCurrentPosts();
  
} else {
  console.log('❌ hotComments 实例不存在');
  console.log('请检查扩展是否正确加载');
  
  // 检查其他相关对象
  console.log('Chrome 扩展 API:', typeof chrome);
  console.log('当前页面 URL:', window.location.href);
  console.log('页面标题:', document.title);
}

// 手动创建测试热评显示的函数
window.testHotComments = function() {
  console.log('🔥 手动测试热评显示');
  
  // 查找第一个帖子容器
  const postContainer = document.querySelector('.jk-7fx8pr');
  if (!postContainer) {
    console.log('❌ 未找到帖子容器');
    return;
  }
  
  console.log('✅ 找到帖子容器');
  
  // 创建测试热评
  const hotCommentsContainer = document.createElement('div');
  hotCommentsContainer.className = 'hot-comments-container';
  hotCommentsContainer.style.cssText = `
    margin: 12px 0 8px 0;
    padding: 16px;
    background: linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%);
    border-radius: 12px;
    border: 1px solid #dee2e6;
    position: relative;
    overflow: hidden;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
  `;
  
  hotCommentsContainer.innerHTML = `
    <div style="font-weight: 600; color: #495057; margin-bottom: 12px; font-size: 14px;">
      🔥 热门评论 (测试)
    </div>
    <div style="padding: 12px; border-radius: 8px;">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;">
        <div style="flex: 1;">
          <span style="font-weight: 600; color: #495057; font-size: 13px;">测试用户</span>
          <div style="color: #495057; margin-top: 4px; line-height: 1.5;">这是一条测试热评，用于验证显示效果是否正常。</div>
        </div>
        <div style="background: rgba(255, 107, 107, 0.1); padding: 4px 8px; border-radius: 12px;">
          <span style="color: #ff6b6b; font-size: 12px;">❤️ 42</span>
        </div>
      </div>
    </div>
  `;
  
  // 查找插入位置
  const contentArea = postContainer.querySelector('.jk-1ul99ii');
  const actionArea = postContainer.querySelector('.jk-7yjp5b');
  
  if (contentArea && actionArea) {
    actionArea.parentNode.insertBefore(hotCommentsContainer, actionArea);
    console.log('✅ 测试热评已插入到帖子中');
  } else {
    postContainer.appendChild(hotCommentsContainer);
    console.log('✅ 测试热评已添加到帖子末尾');
  }
};

console.log('\n🎯 可以使用 testHotComments() 手动测试热评显示'); 