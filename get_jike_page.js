const puppeteer = require('puppeteer');
const fs = require('fs');

async function getJikePage() {
  let browser;
  try {
    browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
    
    const page = await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');
    
    console.log('正在访问即刻用户页面...');
    await page.goto('https://web.okjike.com/u/986f0a12-b6af-478a-b81f-cce855f577ad', {
      waitUntil: 'networkidle2',
      timeout: 30000
    });
    
    // 等待页面加载完成
    await page.waitForTimeout(5000);
    
    // 获取渲染后的HTML
    const html = await page.content();
    
    // 保存到文件
    fs.writeFileSync('rendered_jike_page.html', html);
    console.log('页面HTML已保存到 rendered_jike_page.html');
    
    // 尝试获取用户信息元素
    const userInfo = await page.evaluate(() => {
      // 查找用户名
      const nameSelectors = [
        'h1', 'h2', 'h3',
        '[class*="name"]', '[class*="title"]', '[class*="user"]'
      ];
      
      let name = '';
      for (const selector of nameSelectors) {
        const element = document.querySelector(selector);
        if (element && element.textContent.trim()) {
          name = element.textContent.trim();
          break;
        }
      }
      
      // 查找统计数据
      const stats = {};
      const allElements = document.querySelectorAll('*');
      const numberPattern = /^\d+(\.\d+)?[kKwW万千百十]?$/;
      
      for (const element of allElements) {
        const text = element.textContent?.trim();
        if (text && numberPattern.test(text)) {
          const parent = element.parentElement;
          if (parent) {
            const parentText = parent.textContent;
            if (parentText.includes('关注') || parentText.includes('被关注') || 
                parentText.includes('夸夸') || parentText.includes('动态')) {
              stats[parentText.replace(text, '').trim()] = text;
            }
          }
        }
      }
      
      return { name, stats, html: document.documentElement.outerHTML.substring(0, 1000) };
    });
    
    console.log('提取的用户信息:', userInfo);
    
  } catch (error) {
    console.error('获取页面失败:', error.message);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

getJikePage(); 