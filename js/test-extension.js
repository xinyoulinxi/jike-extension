// Chrome 插件完整性测试脚本
// 在浏览器控制台中运行此脚本来测试插件功能

console.log('🚀 开始测试jike plus插件...');

// 测试1: 检查插件是否正确加载
function testPluginLoaded() {
  const previewCard = document.querySelector('.user-preview-card');
  if (previewCard) {
    console.log('✅ 用户预览功能已正确加载');
    return true;
  } else {
    console.log('❌ 用户预览功能未正确加载');
    return false;
  }
}

// 测试2: 检查侧边栏功能
function testSidebarFunctions() {
  const hasFunctions = window.createJikeSidebar && 
                      window.adjustPageLayout && 
                      window.bindSidebarEvents;
  
  if (hasFunctions) {
    console.log('✅ 侧边栏函数已注入');
    return true;
  } else {
    console.log('❌ 侧边栏函数未注入');
    return false;
  }
}

// 测试3: 检查侧边栏是否存在
function testSidebarExists() {
  const sidebar = document.getElementById('jike-extension-sidebar');
  if (sidebar) {
    console.log('✅ 侧边栏元素存在');
    return true;
  } else {
    console.log('❌ 侧边栏元素不存在');
    return false;
  }
}

// 测试4: 检查用户链接识别（仅在即刻网站）
function testUserLinkDetection() {
  if (!window.location.hostname.includes('okjike.com')) {
    console.log('ℹ️ 不在即刻网站，跳过用户链接测试');
    return true;
  }
  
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

// 测试5: 手动创建侧边栏
function testCreateSidebar() {
  try {
    if (window.createJikeSidebar) {
      window.createJikeSidebar();
      console.log('✅ 手动创建侧边栏成功');
      return true;
    } else {
      console.log('❌ createJikeSidebar 函数不存在');
      return false;
    }
  } catch (error) {
    console.log('❌ 创建侧边栏失败:', error);
    return false;
  }
}

// 运行所有测试
function runAllTests() {
  console.log('=== jike plus插件测试报告 ===');
  
  const results = {
    pluginLoaded: testPluginLoaded(),
    sidebarFunctions: testSidebarFunctions(),
    sidebarExists: testSidebarExists(),
    userLinksDetected: testUserLinkDetection()
  };
  
  const passedTests = Object.values(results).filter(Boolean).length;
  const totalTests = Object.keys(results).length;
  
  console.log(`\n📊 测试结果: ${passedTests}/${totalTests} 通过`);
  
  if (passedTests === totalTests) {
    console.log('🎉 所有测试通过！插件工作正常');
  } else {
    console.log('⚠️ 部分测试失败，尝试手动创建侧边栏...');
    testCreateSidebar();
  }
  
  return results;
}

// 手动切换侧边栏函数
function manualToggleSidebar() {
  console.log('🔧 手动切换侧边栏...');
  
  const sidebar = document.getElementById('jike-extension-sidebar');
  if (sidebar) {
    if (sidebar.style.display === 'none') {
      sidebar.style.display = 'flex';
      console.log('✅ 显示侧边栏');
    } else {
      sidebar.style.display = 'none';
      console.log('✅ 隐藏侧边栏');
    }
  } else {
    if (window.createJikeSidebar) {
      window.createJikeSidebar();
      console.log('✅ 创建新侧边栏');
    } else {
      console.log('❌ 无法创建侧边栏，函数不存在');
    }
  }
}

// 导出到全局，方便手动调用
window.testJikeExtension = {
  runAllTests,
  manualToggleSidebar,
  testCreateSidebar
};

// 自动运行测试（延迟1秒确保插件完全加载）
setTimeout(() => {
  runAllTests();
  
  console.log('\n🔧 手动测试命令:');
  console.log('- testJikeExtension.manualToggleSidebar() // 手动切换侧边栏');
  console.log('- testJikeExtension.testCreateSidebar() // 手动创建侧边栏');
  console.log('- testJikeExtension.runAllTests() // 重新运行所有测试');
}, 1000); 