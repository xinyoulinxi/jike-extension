# 预览卡片智能定位优化

## 问题描述
原有的预览卡片定位逻辑过于简单，只考虑右侧和左侧显示，在窄屏幕或特定位置时容易出现显示不全的问题。

## 解决方案

### 1. 智能定位算法
实现了基于空间计算的智能定位算法，按以下优先级选择最佳显示位置：

1. **下方优先** - 如果下方有足够空间（400px + 10px边距）
2. **上方备选** - 如果上方有足够空间
3. **右侧传统** - 如果右侧有足够空间
4. **左侧备选** - 如果左侧有足够空间
5. **覆盖模式** - 所有方向空间都不够时，居中覆盖显示

### 2. 响应式宽度调整
- **大屏幕（≥1024px）**: 320px 宽度
- **中等屏幕（768px-1024px）**: 300px 宽度，最大不超过 `viewportWidth - 100px`
- **小屏幕（<768px）**: 280px 宽度，最大不超过 `viewportWidth - 40px`

### 3. 覆盖模式特性
当所有方向都没有足够空间时：
- 自动缩小卡片尺寸适应屏幕
- 居中显示，确保完全可见
- 添加特殊样式（蓝色边框、增强阴影）
- 设置最大高度并支持滚动

### 4. 动画优化
为不同位置添加了专门的动画效果：
- **下方/上方**: 垂直缩放动画
- **左侧/右侧**: 水平缩放动画
- **覆盖模式**: 中心缩放动画

## 技术实现

### 核心函数：`positionCard(event)`
```javascript
// 计算各方向可用空间
const spaceBelow = viewportHeight - rect.bottom;
const spaceAbove = rect.top;
const spaceRight = viewportWidth - rect.right;
const spaceLeft = rect.left;

// 按优先级选择位置
if (spaceBelow >= cardHeight + 10) {
  position = 'bottom';
} else if (spaceAbove >= cardHeight + 10) {
  position = 'top';
} // ... 其他位置判断
```

### CSS 响应式支持
```css
@media (max-width: 768px) {
  .user-preview-card {
    width: 280px !important;
    max-width: calc(100vw - 40px);
  }
}
```

## 测试页面
- `test-positioning.html` - 全面的定位测试页面
- `test-real-structure.html` - 基于真实即刻HTML结构的测试

## 使用效果
1. **智能适应** - 自动选择最佳显示位置
2. **完全可见** - 确保预览卡片不会被截断
3. **响应式** - 适配各种屏幕尺寸
4. **流畅动画** - 不同位置有对应的动画效果
5. **优雅降级** - 极端情况下使用覆盖模式

## 调试信息
在控制台中可以看到详细的定位计算过程：
- 各方向可用空间
- 最终选择的位置
- 卡片尺寸调整
- 动画类名应用

这次优化彻底解决了预览弹窗在窄屏幕下显示不全的问题，提供了更好的用户体验。 