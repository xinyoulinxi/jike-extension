const fs = require('fs');
const path = require('path');

// 创建简单的SVG图标
const iconSVG = `
<svg width="256" height="256" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="grad1" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#FFE066;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#FF6B6B;stop-opacity:1" />
    </linearGradient>
  </defs>
  <rect width="256" height="256" rx="32" fill="url(#grad1)"/>
  <circle cx="128" cy="100" r="40" fill="white" opacity="0.9"/>
  <rect x="88" y="140" width="80" height="8" rx="4" fill="white" opacity="0.8"/>
  <rect x="98" y="160" width="60" height="6" rx="3" fill="white" opacity="0.7"/>
  <rect x="108" y="180" width="40" height="6" rx="3" fill="white" opacity="0.6"/>
</svg>
`;

// 保存SVG文件
fs.writeFileSync(path.join(__dirname, 'icon.svg'), iconSVG);

console.log('图标文件已创建: assets/icon.svg');
console.log('请使用在线工具或设计软件将SVG转换为PNG、ICO、ICNS格式');
console.log('推荐尺寸:');
console.log('- icon.png: 512x512');
console.log('- tray-icon.png: 16x16 或 32x32');
console.log('- icon.ico: 包含多种尺寸 (16, 32, 48, 256)');
console.log('- icon.icns: macOS格式，包含多种尺寸'); 