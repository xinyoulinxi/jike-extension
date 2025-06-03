# 即刻桌面端构建指南

## 环境要求

### 系统要求
- **macOS**: 10.14 或更高版本
- **Windows**: Windows 10 或更高版本  
- **Linux**: Ubuntu 18.04 或其他现代Linux发行版

### 开发环境
- **Node.js**: 16.0.0 或更高版本
- **npm**: 8.0.0 或更高版本
- **Git**: 用于版本控制

## 快速开始

### 1. 克隆项目
```bash
git clone <项目地址>
cd jike_client
```

### 2. 安装依赖
```bash
npm install
```

### 3. 开发模式运行
```bash
npm run dev
```

### 4. 生产模式运行
```bash
npm start
```

## 构建发布版本

### 构建所有平台
```bash
npm run build
```

### 构建特定平台
```bash
# macOS
npm run build:mac

# Windows
npm run build:win

# Linux
npm run build:linux
```

### 仅打包（不创建安装程序）
```bash
npm run pack
```

## 项目结构

```
jike_client/
├── src/                    # 源代码目录
│   ├── main.js            # Electron主进程
│   └── preload.js         # 预加载脚本
├── assets/                # 资源文件
│   ├── icon.svg           # 应用图标（SVG格式）
│   ├── icon.png           # 应用图标（PNG格式）
│   ├── icon.ico           # Windows图标
│   ├── icon.icns          # macOS图标
│   ├── tray-icon.png      # 托盘图标
│   └── create-icons.js    # 图标生成脚本
├── dist/                  # 构建输出目录
├── package.json           # 项目配置
├── README.md             # 项目说明
├── USAGE.md              # 使用说明
├── BUILD.md              # 构建说明（本文件）
└── .gitignore            # Git忽略文件
```

## 开发指南

### 主要技术栈
- **Electron**: 跨平台桌面应用框架
- **Node.js**: JavaScript运行时
- **electron-store**: 配置存储
- **electron-builder**: 应用打包工具

### 核心功能模块

#### 主进程 (src/main.js)
- 窗口管理
- 系统托盘
- 菜单处理
- 应用生命周期
- IPC通信

#### 预加载脚本 (src/preload.js)
- 安全的渲染进程API
- 页面增强功能
- 快捷键处理
- 样式优化

### 开发模式特性
```bash
npm run dev
```
- 自动打开开发者工具
- 详细错误日志
- 实时调试支持

### 调试技巧
1. **主进程调试**: 使用 `console.log` 输出到终端
2. **渲染进程调试**: 使用开发者工具
3. **IPC调试**: 监听IPC事件和响应

## 图标制作

### 图标要求
- **应用图标**: 512x512 PNG格式，支持透明背景
- **托盘图标**: 16x16 或 32x32 PNG格式，黑白或单色
- **Windows图标**: ICO格式，包含多种尺寸
- **macOS图标**: ICNS格式，包含多种尺寸

### 生成图标
1. 运行图标生成脚本：
```bash
node assets/create-icons.js
```

2. 使用在线工具转换格式：
   - [CloudConvert](https://cloudconvert.com/) - 格式转换
   - [ICO Convert](https://icoconvert.com/) - 生成ICO文件
   - [ICNS Generator](https://iconverticons.com/online/) - 生成ICNS文件

### 图标规范
- **macOS**: 1024x1024, 512x512, 256x256, 128x128, 64x64, 32x32, 16x16
- **Windows**: 256x256, 48x48, 32x32, 16x16
- **Linux**: 512x512, 256x256, 128x128, 64x64, 32x32, 16x16

## 构建配置

### electron-builder配置
在 `package.json` 中的 `build` 字段配置：

```json
{
  "build": {
    "appId": "com.jike.desktop",
    "productName": "即刻桌面端",
    "directories": {
      "output": "dist"
    },
    "files": [
      "src/**/*",
      "assets/**/*",
      "node_modules/**/*"
    ]
  }
}
```

### 平台特定配置
- **macOS**: DMG安装包，支持x64和arm64架构
- **Windows**: NSIS安装程序，支持x64架构
- **Linux**: AppImage便携应用，支持x64架构

## 发布流程

### 1. 版本管理
```bash
# 更新版本号
npm version patch  # 补丁版本
npm version minor  # 次要版本
npm version major  # 主要版本
```

### 2. 构建发布版本
```bash
npm run build
```

### 3. 测试构建结果
- 在 `dist/` 目录中找到构建的应用
- 在不同平台上测试安装和运行

### 4. 发布
- 上传到GitHub Releases
- 提供下载链接和更新说明

## 常见问题

### 构建失败
1. **依赖问题**: 删除 `node_modules` 重新安装
```bash
rm -rf node_modules package-lock.json
npm install
```

2. **权限问题**: 确保有足够的磁盘空间和写入权限

3. **平台问题**: 某些平台需要特定的构建环境

### 图标不显示
1. 检查图标文件路径是否正确
2. 确保图标文件格式和尺寸符合要求
3. 重新构建应用

### 应用签名（macOS）
```bash
# 需要Apple开发者账号
export CSC_LINK="path/to/certificate.p12"
export CSC_KEY_PASSWORD="certificate_password"
npm run build:mac
```

### 应用公证（macOS）
```bash
# 需要Apple开发者账号
export APPLE_ID="your@apple.id"
export APPLE_ID_PASSWORD="app-specific-password"
npm run build:mac
```

## 性能优化

### 减小应用体积
1. 移除不必要的依赖
2. 使用 `files` 字段指定需要打包的文件
3. 启用压缩选项

### 提升启动速度
1. 延迟加载非关键模块
2. 优化预加载脚本
3. 减少初始化操作

### 内存优化
1. 及时清理事件监听器
2. 避免内存泄漏
3. 合理使用缓存

## 贡献指南

### 开发流程
1. Fork项目
2. 创建功能分支
3. 提交更改
4. 创建Pull Request

### 代码规范
- 使用2空格缩进
- 使用分号结尾
- 遵循ESLint规则
- 添加必要的注释

### 测试
- 在多个平台测试
- 验证所有功能正常
- 检查性能影响

## 技术支持

### 文档资源
- [Electron官方文档](https://www.electronjs.org/docs)
- [electron-builder文档](https://www.electron.build/)
- [Node.js文档](https://nodejs.org/docs/)

### 社区支持
- GitHub Issues
- Electron社区论坛
- Stack Overflow 