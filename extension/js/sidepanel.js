console.log('jike plus 侧边栏加载完成');

// 尝试隐藏可能的固定按钮相关元素
function hidePinButton() {
  // 移除可能的拖拽区域
  document.body.style.webkitAppRegion = 'no-drag';
  
  // 尝试隐藏可能的按钮元素
  const possibleButtons = document.querySelectorAll('button, [role="button"]');
  possibleButtons.forEach(btn => {
    if (btn.title && (btn.title.includes('pin') || btn.title.includes('固定'))) {
      btn.style.display = 'none';
    }
  });
}

// 页面加载后执行
window.addEventListener('load', hidePinButton);

const iframe = document.getElementById('jikeIframe');

// 监听iframe导航事件
let lastUrl = '';
setInterval(() => {
  try {
    if (iframe.contentWindow && iframe.contentWindow.location.href !== lastUrl) {
      lastUrl = iframe.contentWindow.location.href;
      console.log('页面导航到:', lastUrl);
    }
  } catch (e) {
    // 跨域限制，忽略错误
  }
}, 1000);

// 页面可见性变化事件
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    console.log('侧边栏变为可见');
    // 再次尝试隐藏固定按钮
    setTimeout(hidePinButton, 100);
  } else {
    console.log('侧边栏变为隐藏');
  }
});

console.log('jike plus 侧边栏脚本初始化完成'); 