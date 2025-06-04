// Chrome 插件完整性测试脚本
// 在浏览器控制台中运行此脚本来测试插件功能

console.log('🚀 开始测试即刻用户预览插件...');

// 测试1: 检查插件是否正确加载
function testPluginLoaded() {
  const previewCard = document.querySelector('.user-preview-card');
  if (previewCard) {
    console.log('✅ 插件已正确加载，预览卡片元素存在');
    return true;
  } else {
    console.log('❌ 插件未正确加载，预览卡片元素不存在');
    return false;
  }
}

// 测试2: 检查样式是否正确应用
function testStyles() {
  const previewCard = document.querySelector('.user-preview-card');
  if (previewCard) {
    const styles = window.getComputedStyle(previewCard);
    if (styles.position === 'fixed' && styles.zIndex === '10000') {
      console.log('✅ 样式正确应用');
      return true;
    }
  }
  console.log('❌ 样式未正确应用');
  return false;
}

// 测试3: 检查用户链接识别
function testUserLinkDetection() {
  const userLinks = document.querySelectorAll('a[href*="/u/"]');
  console.log(`🔍 找到 ${userLinks.length} 个用户链接`);
  
  if (userLinks.length > 0) {
    console.log('✅ 用户链接识别正常');
    return true;
  } else {
    console.log('❌ 未找到用户链接');
    return false;
  }
}

// 运行所有测试
function runAllTests() {
  console.log('=== 即刻用户预览插件测试报告 ===');
  
  const results = {
    pluginLoaded: testPluginLoaded(),
    stylesApplied: testStyles(),
    userLinksDetected: testUserLinkDetection()
  };
  
  const passedTests = Object.values(results).filter(Boolean).length;
  const totalTests = Object.keys(results).length;
  
  console.log(`\n📊 测试结果: ${passedTests}/${totalTests} 通过`);
  
  if (passedTests === totalTests) {
    console.log('🎉 所有测试通过！插件工作正常');
  } else {
    console.log('⚠️ 部分测试失败，请检查插件配置');
  }
  
  return results;
}

// 自动运行测试（延迟1秒确保插件完全加载）
setTimeout(runAllTests, 1000); 