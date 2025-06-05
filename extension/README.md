# 即刻用户预览 Chrome 插件

一个为即刻网站提供用户预览功能的Chrome插件，支持悬停显示用户信息和关注操作。

## 项目结构

```
extension/
├── manifest.json           # 插件配置文件
├── README.md              # 项目说明文档
│
├── js/                    # JavaScript 模块
│   ├── content.js         # 主入口文件
│   ├── userPreview.js     # 用户预览核心功能
│   ├── userUtils.js       # 用户识别和工具函数
│   ├── apiService.js      # API服务模块
│   ├── uiRenderer.js      # UI渲染模块
│   ├── background.js      # 后台服务脚本
│   ├── popup.js           # 弹窗脚本
│   └── popup-simple.js    # 简化弹窗脚本
│
├── css/                   # 样式文件
│   └── userPreview.css    # 用户预览样式
│
├── html/                  # HTML 文件
│   ├── popup.html         # 插件弹窗页面
│   ├── popup-simple.html  # 简化弹窗页面
│   ├── options.html       # 选项设置页面
│   ├── sidepanel.html     # 侧边栏页面
│   ├── sidebar.html       # 侧边栏内容
│   └── test-*.html        # 测试页面
│
└── assets/                # 静态资源
    ├── icon-16.png        # 16x16 图标
    ├── icon-48.png        # 48x48 图标
    ├── icon-128.png       # 128x128 图标
    └── *.md               # 文档文件
```

## 模块说明

### 核心模块

- **content.js**: 主入口文件，负责整合所有功能模块
- **userPreview.js**: 用户预览功能的核心类，处理事件监听和状态管理
- **userUtils.js**: 用户链接识别、UID提取等工具函数
- **apiService.js**: 与即刻API交互，包括用户数据获取和关注操作
- **uiRenderer.js**: UI渲染和定位逻辑，负责预览卡片的显示

### 功能特性

1. **智能用户识别**: 支持多种用户链接格式的识别
2. **预览卡片**: 悬停显示用户详细信息
3. **关注功能**: 直接在预览卡片中进行关注/取消关注操作
4. **智能定位**: 根据屏幕空间自动调整预览卡片位置
5. **缓存机制**: 5分钟缓存用户数据，提升性能
6. **响应式设计**: 适配不同屏幕尺寸

### 开发指南

#### 添加新功能

1. 在对应的模块文件中添加功能
2. 如果需要新的模块，在 `js/` 目录下创建
3. 在 `manifest.json` 中更新 `content_scripts` 的 `js` 数组
4. 确保模块间的依赖关系正确

#### 样式修改

- 所有样式都在 `css/userPreview.css` 中
- 使用CSS变量来保持一致性
- 遵循响应式设计原则

#### 测试

- 使用 `html/test-*.html` 文件进行功能测试
- 在Chrome开发者工具中查看控制台日志
- 测试不同屏幕尺寸和用户链接格式

## 安装和使用

1. 在Chrome中打开 `chrome://extensions/`
2. 启用"开发者模式"
3. 点击"加载已解压的扩展程序"
4. 选择 `extension` 文件夹
5. 访问 https://web.okjike.com 开始使用

## 更新日志

### v1.0.0
- 重构代码为模块化架构
- 优化文件组织结构
- 改进代码可维护性
- 添加完整的项目文档 