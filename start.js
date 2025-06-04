#!/usr/bin/env node

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

// 解析命令行参数
const args = process.argv.slice(2);
const isDev = args.includes('--dev') || args.includes('-d');
const isHelp = args.includes('--help') || args.includes('-h');

// 显示帮助信息
if (isHelp) {
  console.log(`
即刻桌面客户端启动脚本

使用方法:
  npx . [选项]

选项:
  --dev, -d     以开发模式启动
  --help, -h    显示帮助信息

示例:
  npx .         # 正常模式启动
  npx . --dev   # 开发模式启动
  `);
  process.exit(0);
}

// 检查是否安装了依赖
const packageJsonPath = path.join(__dirname, 'package.json');
const nodeModulesPath = path.join(__dirname, 'node_modules');

if (!fs.existsSync(nodeModulesPath)) {
  console.log('📦 检测到依赖未安装，正在安装依赖...');
  const installProcess = spawn('npm', ['install'], {
    stdio: 'inherit',
    cwd: __dirname
  });
  
  installProcess.on('close', (code) => {
    if (code === 0) {
      console.log('✅ 依赖安装完成');
      startApp();
    } else {
      console.error('❌ 依赖安装失败');
      process.exit(1);
    }
  });
} else {
  startApp();
}

function startApp() {
  console.log(`🚀 启动即刻桌面客户端 ${isDev ? '(开发模式)' : ''}`);
  
  const command = isDev ? 'dev' : 'start';
  const electronProcess = spawn('npm', ['run', command], {
    stdio: 'inherit',
    cwd: __dirname
  });
  
  electronProcess.on('close', (code) => {
    console.log(`应用已退出，退出码: ${code}`);
  });
  
  electronProcess.on('error', (error) => {
    console.error('启动失败:', error.message);
    process.exit(1);
  });
  
  // 处理进程终止信号
  process.on('SIGINT', () => {
    console.log('\n正在关闭应用...');
    electronProcess.kill('SIGINT');
  });
  
  process.on('SIGTERM', () => {
    electronProcess.kill('SIGTERM');
  });
} 