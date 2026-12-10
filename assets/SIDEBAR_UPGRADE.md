# 侧边栏架构升级说明

## 🚀 新架构概述

参考了flomoplus的实现方式，我们将侧边栏从直接DOM注入改为独立HTML页面的iframe方式。

## 📁 文件结构

```
extension/
├── sidebar.html          # 独立的侧边栏页面
├── background.js         # 修改为使用iframe方式
├── manifest.json         # 添加sidebar.html到web_accessible_resources
└── test-sidebar.html     # 更新的测试页面
```

## 🔄 架构对比

### 旧架构（DOM注入）
- 直接在页面中创建DOM元素
- 每个页面都需要重新创建
- 样式可能被页面CSS影响
- 功能代码需要完整注入

### 新架构（iframe方式）
- 使用独立的HTML页面
- 跨页面保持同一实例
- 完全隔离的样式和脚本环境
- 通过postMessage进行通信

## 🌟 主要优势

### 1. 跨页面持久化
- 侧边栏在不同页面间保持同一实例
- 即刻的登录状态和浏览历史得以保持
- 用户体验更加连贯

### 2. 样式隔离
- 侧边栏样式不受页面CSS影响
- 避免样式冲突和覆盖问题
- 更稳定的视觉表现

### 3. 功能独立
- 侧边栏功能完全独立运行
- 不依赖页面的JavaScript环境
- 更好的错误隔离

### 4. 通信机制
- 使用标准的postMessage API
- 支持双向通信
- 类型安全的消息传递

## 📡 消息通信协议

### 父页面 → 侧边栏
```javascript
// 更新位置信息
{
  type: 'JIKE_SIDEBAR_UPDATE_POSITION',
  position: 'left' | 'right'
}
```

### 侧边栏 → 父页面
```javascript
// 位置切换请求
{
  type: 'JIKE_SIDEBAR_POSITION_CHANGE',
  position: 'left' | 'right'
}

// 关闭请求
{
  type: 'JIKE_SIDEBAR_CLOSE'
}
```

## 🎛️ 功能特性

### 位置切换
- 支持左右位置切换
- 自动保存用户偏好到localStorage
- 平滑的过渡动画

### 刷新功能
- 独立刷新侧边栏内容
- 保持父页面状态不变
- 旋转动画反馈

### 关闭功能
- 隐藏侧边栏并恢复页面布局
- 保持侧边栏实例（下次打开时恢复状态）

## 🔧 技术实现

### 1. iframe创建
```javascript
const sidebar = document.createElement('iframe');
sidebar.src = chrome.runtime.getURL('sidebar.html');
```

### 2. 消息监听
```javascript
window.addEventListener('message', (event) => {
  if (event.source !== sidebar.contentWindow) return;
  // 处理消息...
});
```

### 3. 位置切换
```javascript
// 动态更新样式和布局
sidebar.style.left = newIsLeft ? '0' : 'auto';
sidebar.style.right = newIsLeft ? 'auto' : '0';
```

## 📱 响应式设计

- 固定宽度：480px
- 全屏高度：100vh
- 自适应边框和阴影
- 平滑的过渡动画

## 🧪 测试方式

1. 打开 `test-sidebar.html`
2. 点击"测试侧边栏功能"按钮
3. 验证以下功能：
   - 侧边栏显示/隐藏
   - 位置左右切换
   - 刷新功能
   - 关闭功能
   - 页面布局自动调整

## 🔮 未来扩展

- 支持宽度调整（拖拽调整）
- 多标签页状态同步
- 更多自定义选项
- 主题切换支持 