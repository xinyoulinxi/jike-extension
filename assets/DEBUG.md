# 调试指南 - 侧边栏不显示问题

## 🔍 问题诊断步骤

### 步骤 1: 检查插件是否正确安装
1. 打开 `chrome://extensions/`
2. 确认"jike plus"插件已启用
3. 确认"开发者模式"已开启

### 步骤 2: 检查控制台错误
1. 按 `F12` 打开开发者工具
2. 切换到 "Console" 标签
3. 点击插件图标，查看是否有错误信息

### 步骤 3: 手动测试
在控制台中运行测试脚本：
```javascript
// 复制粘贴 test-extension.js 的内容到控制台
// 或者直接运行：
testJikeExtension.runAllTests()
```

### 步骤 4: 手动创建侧边栏
如果自动创建失败，尝试手动创建：
```javascript
testJikeExtension.manualToggleSidebar()
```

## 🛠️ 常见问题解决

### 问题 1: 点击图标无反应
**可能原因：**
- 权限不足
- 脚本注入失败

**解决方案：**
1. 重新加载插件：
   - 在 `chrome://extensions/` 中点击刷新按钮
2. 重新加载页面：
   - 按 `Ctrl+R` 或 `Cmd+R`
3. 检查控制台错误信息

### 问题 2: 侧边栏创建但不显示
**可能原因：**
- CSS 样式冲突
- z-index 层级问题

**解决方案：**
```javascript
// 在控制台运行
const sidebar = document.getElementById('jike-extension-sidebar');
if (sidebar) {
  sidebar.style.display = 'flex';
  sidebar.style.zIndex = '2147483647';
  console.log('强制显示侧边栏');
}
```

### 问题 3: 权限错误
**错误信息：** `Cannot access contents of url`

**解决方案：**
1. 确认 manifest.json 中的权限配置
2. 重新安装插件
3. 尝试在不同网站测试

## 🔧 手动调试命令

### 检查函数是否注入
```javascript
console.log('createJikeSidebar:', typeof window.createJikeSidebar);
console.log('adjustPageLayout:', typeof window.adjustPageLayout);
console.log('bindSidebarEvents:', typeof window.bindSidebarEvents);
```

### 强制注入函数
```javascript
// 如果函数未注入，手动注入
if (!window.createJikeSidebar) {
  // 复制 background.js 中的 injectSidebarFunctions 函数内容
  console.log('手动注入侧边栏函数...');
  // ... 注入代码 ...
}
```

### 检查侧边栏状态
```javascript
const sidebar = document.getElementById('jike-extension-sidebar');
console.log('侧边栏存在:', !!sidebar);
if (sidebar) {
  console.log('显示状态:', sidebar.style.display);
  console.log('位置:', sidebar.style.right, sidebar.style.top);
  console.log('尺寸:', sidebar.style.width, sidebar.style.height);
}
```

## 📝 报告问题

如果以上步骤都无法解决问题，请提供以下信息：

1. **浏览器版本：** Chrome 版本号
2. **操作系统：** Windows/Mac/Linux
3. **错误信息：** 控制台中的完整错误信息
4. **测试结果：** `testJikeExtension.runAllTests()` 的输出
5. **网站URL：** 测试时访问的网站地址

## 🚀 快速修复

如果急需使用，可以尝试以下快速修复：

### 方法 1: 直接创建侧边栏
```javascript
// 在控制台运行
const sidebar = document.createElement('div');
sidebar.id = 'jike-extension-sidebar';
sidebar.style.cssText = `
  position: fixed; top: 0; right: 0; width: 420px; height: 100vh;
  background: white; border-left: 1px solid #ccc; z-index: 999999;
  display: flex; flex-direction: column;
`;
sidebar.innerHTML = `
  <div style="padding: 10px; background: #f5f5f5; border-bottom: 1px solid #ccc;">
    <span>即刻</span>
    <button onclick="this.parentElement.parentElement.remove()" style="float: right;">✕</button>
  </div>
  <iframe src="https://web.okjike.com" style="flex: 1; border: none;"></iframe>
`;
document.body.appendChild(sidebar);
document.body.style.marginRight = '420px';
```

### 方法 2: 新标签页打开
如果侧边栏功能完全无法使用，可以：
```javascript
window.open('https://web.okjike.com', '_blank');
``` 