// 测试即刻API的脚本
// 在浏览器控制台中运行

async function testJikeAPI() {
  const uid = '986f0a12-b6af-478a-b81f-cce855f577ad';
  
  console.log('开始测试即刻API...');
  
  // 测试不同的API URL
  const apiUrls = [
    `https://api.ruguoapp.com/1.0/users/${uid}/profile`,
    `https://api.ruguoapp.com/1.0/users/profile?username=${uid}`,
    `https://api.ruguoapp.com/1.0/users/profile/${uid}`,
    `https://api.ruguoapp.com/1.0/users/${uid}`,
    `https://api.ruguoapp.com/1.0/user/profile?username=${uid}`
  ];
  
  for (const apiUrl of apiUrls) {
    try {
      console.log(`\n测试 API URL: ${apiUrl}`);
      
      const response = await fetch(apiUrl, {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          'Accept': 'application/json, text/plain, */*',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
          'Origin': 'https://web.okjike.com',
          'Referer': 'https://web.okjike.com/',
          'Sec-Fetch-Dest': 'empty',
          'Sec-Fetch-Mode': 'cors',
          'Sec-Fetch-Site': 'cross-site'
        }
      });
      
      console.log(`状态: ${response.status} ${response.statusText}`);
      console.log('响应头:', Object.fromEntries(response.headers.entries()));
      
      if (response.ok) {
        const data = await response.json();
        console.log('✅ 成功获取数据:', data);
        
        if (data.user) {
          console.log('用户信息:', {
            name: data.user.screenName,
            bio: data.user.bio,
            stats: data.user.statsCount,
            avatar: data.user.avatarImage?.smallPicUrl || data.user.avatarImage?.thumbnailUrl || data.user.avatarImage?.picUrl
          });
        }
        
        return data;
      } else {
        const errorText = await response.text();
        console.log(`❌ 错误响应: ${errorText}`);
      }
    } catch (error) {
      console.log(`❌ 请求失败: ${error.message}`);
    }
  }
  
  console.log('\n所有API URL都失败了');
}

// 运行测试
testJikeAPI(); 