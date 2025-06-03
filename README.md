# 即刻桌面端

基于Electron架构的即刻桌面客户端，为即刻用户提供更好的桌面体验。

## ✨ 功能特性

### 🖥️ 桌面客户端功能
- **持久登录**: 自动保存登录状态和Cookie，无需重复登录
- **系统托盘**: 在macOS右上角显示小图标，方便快速访问
- **窗口管理**: 支持横屏和竖屏两种显示模式
- **快捷导航**: 右键菜单提供快速访问各个页面的功能

### 📱 显示模式
- **横屏模式**: 1200x800像素，适合桌面使用
- **竖屏模式**: 320x800像素，模拟手机体验

### 🎯 快速访问功能
通过系统托盘右键菜单可以快速访问：
- 查看主页：https://web.okjike.com
- 关注页面：https://web.okjike.com/following
- 消息页面：https://web.okjike.com/notification
- 查看个人页：https://web.okjike.com/u/${UID}，自动获取当前用户的UID
- 探索页：https://web.okjike.com/explore
- 发送新的内容：一键触发创建动态功能

## 🚀 快速开始

### 环境要求
- Node.js 16.0.0 或更高版本
- npm 8.0.0 或更高版本

### 安装依赖
```bash
npm install
```

### 运行应用
```bash
# 直接启动
electron .

# 或使用npm脚本
npm start

# 开发模式（打开开发者工具）
npm run dev
```

## 📖 使用说明

### 基本操作
1. **启动应用**: 在项目目录运行 `electron .`
2. **显示/隐藏窗口**: 左键点击托盘图标
3. **快速导航**: 右键点击托盘图标选择功能
4. **切换显示模式**: 托盘右键菜单 → 切换显示模式

### 快捷键
- `Cmd/Ctrl + R`: 刷新页面
- `Cmd/Ctrl + W`: 隐藏窗口
- `Cmd/Ctrl + Shift + I`: 开发者工具（开发模式）

### 高级功能
- **个人主页访问**: 自动检测用户UID并跳转
- **一键发布动态**: 自动触发即刻网页的创建功能
- **数据持久化**: 自动保存窗口状态和用户偏好，登录状态持久保存

详细使用说明请参考 [USAGE.md](USAGE.md)

## 🔧 开发指南

### 项目结构
```
jike_client/
├── src/                    # 源代码目录
│   ├── main.js            # Electron主进程
│   └── preload.js         # 预加载脚本
├── assets/                # 资源文件
│   ├── icon.png           # 应用图标
│   ├── icon.svg           # 应用图标(SVG)
│   ├── tray-icon.png      # 托盘图标
│   └── create-icons.js    # 图标生成脚本
├── node_modules/          # 依赖包
├── package.json           # 项目配置
├── README.md             # 项目说明
├── USAGE.md              # 使用说明
├── BUILD.md              # 构建说明
└── .gitignore            # Git忽略文件
```

### 技术栈
- **Electron**: 跨平台桌面应用框架
- **Node.js**: JavaScript运行时
- **内置配置存储**: 简单的JSON配置文件存储

### 数据存储
- **用户数据目录**: `~/.jike-desktop/`
- **配置文件**: `~/.jike-desktop/config.json`
- **缓存和Cookie**: 自动保存在用户数据目录

详细开发指南请参考 [BUILD.md](BUILD.md)

## 🎨 图标制作

### 生成图标
```bash
node assets/create-icons.js
```

### 图标要求
- **应用图标**: 512x512 PNG格式
- **托盘图标**: 16x16 或 32x32 PNG格式
- **Windows图标**: ICO格式，包含多种尺寸
- **macOS图标**: ICNS格式，包含多种尺寸

## 🔒 隐私和安全

- 应用使用内置配置存储系统安全存储配置信息
- 登录信息通过Chromium的安全机制保存在本地
- 不会收集或上传任何个人数据
- 所有网络请求直接发送到即刻官方服务器

## 🐛 故障排除

### 常见问题
1. **应用无法启动**: 检查Node.js版本和依赖安装
2. **托盘图标不显示**: 检查系统权限设置和图标文件
3. **网页加载失败**: 检查网络连接
4. **无法获取个人UID**: 确保已登录即刻账号
5. **登录状态丢失**: 检查用户数据目录权限

更多故障排除信息请参考 [USAGE.md](USAGE.md)

## 📝 更新日志

### v1.0.0
- 初始版本发布
- 支持基本的桌面客户端功能
- 系统托盘和快捷菜单
- 横屏/竖屏模式切换
- 自动获取用户UID功能
- 持久化登录状态和配置

## 🤝 贡献

欢迎提交Issue和Pull Request来帮助改进这个项目。

### 开发流程
1. Fork项目
2. 创建功能分支
3. 提交更改
4. 创建Pull Request

## 📄 许可证

MIT License

## 🙏 致谢

- [Electron](https://www.electronjs.org/) - 跨平台桌面应用框架
- [即刻](https://web.okjike.com/) - 提供优秀的社交平台

