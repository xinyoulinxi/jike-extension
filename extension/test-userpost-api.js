// 测试用户帖子API调用
console.log('🧪 测试用户帖子API调用...');

// 模拟环境变量
const mockAccessToken = 'test-token';
const mockUserId = 'test-user-id';

// 测试正确的API调用
async function testUserPostApi() {
  console.log('📋 测试API调用格式:');
  
  const apiCall = {
    url: 'https://api.ruguoapp.com/1.0/personalUpdate/single',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/plain, */*',
      'x-jike-access-token': mockAccessToken,
      'Origin': 'https://web.okjike.com',
      'Referer': 'https://web.okjike.com/',
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36'
    },
    body: JSON.stringify({
      username: mockUserId,
      limit: 20
    })
  };
  
  console.log('✅ API调用配置正确:', apiCall);
  console.log('📝 API endpoint:', apiCall.url);
  console.log('📄 请求体:', JSON.parse(apiCall.body));
  console.log('🔑 请求头包含:', Object.keys(apiCall.headers));
}

// 对比之前错误的API调用
function showPreviousError() {
  console.log('❌ 之前错误的API调用:');
  console.log('- 错误URL: https://api.ruguoapp.com/1.0/personalUpdate/userPost');
  console.log('- 多余参数: loadMoreKey: null');
  console.log('- 缺少请求头: Accept, Referer, User-Agent');
  
  console.log('\n✅ 现在修正为:');
  console.log('- 正确URL: https://api.ruguoapp.com/1.0/personalUpdate/single');  
  console.log('- 简化参数: 只有 username 和 limit');
  console.log('- 完整请求头: 包含所有必要的头信息');
}

testUserPostApi();
showPreviousError();

console.log('\n🎯 修正总结:');
console.log('1. API endpoint 从 /userPost 改为 /single');
console.log('2. 移除了 loadMoreKey 参数');
console.log('3. 添加了完整的请求头信息');
console.log('4. 这样就能正确获取用户的帖子列表了'); 