/**
 * MAIN-world 网络拦截器
 * 在即刻网页主环境中监听 fetch / XHR，无侵入收集信息流帖子元数据与认证头，
 * 通过 postMessage 同步给隔离世界的插件脚本，避免靠 DOM 模糊反查帖子 ID。
 */
(function () {
  if (window.__jikePlusInterceptorInstalled) return;
  window.__jikePlusInterceptorInstalled = true;

  const MESSAGE_SOURCE = 'jike-plus-interceptor';
  const CONTENT_SOURCE = 'jike-plus-content';
  const API_HOST = 'api.ruguoapp.com';
  const MAX_BUFFERED_POSTS = 300;
  let lastReportedToken = null;
  const bufferedPosts = new Map();

  function reportToken(token, force = false) {
    if (!token || typeof token !== 'string') return;
    if (!force && token === lastReportedToken) return;
    lastReportedToken = token;
    try {
      window.postMessage(
        {
          source: MESSAGE_SOURCE,
          type: 'AUTH_TOKEN',
          token
        },
        window.location.origin
      );
    } catch (e) {
      // 忽略 postMessage 异常
    }
  }

  function extractTokenFromHeaders(headers) {
    if (!headers) return null;
    try {
      if (headers instanceof Headers) {
        return (
          headers.get('x-jike-access-token') ||
          headers.get('X-Jike-Access-Token') ||
          null
        );
      }
      if (Array.isArray(headers)) {
        for (const [k, v] of headers) {
          if (String(k).toLowerCase() === 'x-jike-access-token' && v) {
            return v;
          }
        }
        return null;
      }
      if (typeof headers === 'object') {
        for (const key of Object.keys(headers)) {
          if (key.toLowerCase() === 'x-jike-access-token' && headers[key]) {
            return headers[key];
          }
        }
      }
    } catch (e) {
      return null;
    }
    return null;
  }

  function normalizePostItem(raw) {
    if (!raw || typeof raw !== 'object') return null;

    // 兼容嵌套包裹格式（如 recommendFeed / followingUpdates 中的 item）
    const post = raw.item && typeof raw.item === 'object' && raw.item.id ? raw.item : raw;
    if (!post.id) return null;

    const validTypes = ['ORIGINAL_POST', 'REPOST', 'QUESTION', 'ANSWER'];
    const postType = post.type || (post.target ? 'REPOST' : '');
    if (!validTypes.includes(postType)) return null;

    const username = post.user?.username || raw.user?.username || '';
    if (!username) return null;

    return {
      id: post.id,
      type: postType,
      username,
      content: post.content || '',
      repostContent: post.target?.content || '',
      repostUsername: post.target?.user?.username || '',
      createdAt: post.createdAt || post.actionTime || raw.actionTime || '',
      actionTime: post.actionTime || raw.actionTime || post.createdAt || '',
      commentCount: typeof post.commentCount === 'number' ? post.commentCount : null,
      likeCount: typeof post.likeCount === 'number' ? post.likeCount : null
    };
  }

  function extractPostsFromPayload(payload) {
    if (!payload || typeof payload !== 'object') return [];
    const candidates = [];

    if (Array.isArray(payload.data)) {
      candidates.push(...payload.data);
    } else if (payload.data && typeof payload.data === 'object') {
      if (Array.isArray(payload.data.data)) {
        candidates.push(...payload.data.data);
      }
      if (Array.isArray(payload.data.items)) {
        candidates.push(...payload.data.items);
      }
      if (payload.data.id) {
        candidates.push(payload.data);
      }
    }

    const posts = [];
    for (const item of candidates) {
      const normalized = normalizePostItem(item);
      if (normalized) {
        posts.push(normalized);
      }
    }
    return posts;
  }

  function reportPosts(posts) {
    if (!posts || posts.length === 0) return;
    for (const post of posts) {
      if (post && post.id) {
        bufferedPosts.set(post.id, post);
      }
    }
    while (bufferedPosts.size > MAX_BUFFERED_POSTS) {
      const oldestKey = bufferedPosts.keys().next().value;
      bufferedPosts.delete(oldestKey);
    }
    try {
      window.postMessage(
        {
          source: MESSAGE_SOURCE,
          type: 'FEED_POSTS',
          posts
        },
        window.location.origin
      );
    } catch (e) {
      // 忽略 postMessage 异常
    }
  }

  // 响应隔离世界脚本就绪后的回放请求，避免错过 document_start 阶段已收到的接口数据
  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    if (event.data?.source !== CONTENT_SOURCE || event.data?.type !== 'REQUEST_INTERCEPTED_DATA') {
      return;
    }
    if (lastReportedToken) {
      reportToken(lastReportedToken, true);
    }
    if (bufferedPosts.size > 0) {
      try {
        window.postMessage(
          {
            source: MESSAGE_SOURCE,
            type: 'FEED_POSTS',
            posts: Array.from(bufferedPosts.values())
          },
          window.location.origin
        );
      } catch (e) {
        // 忽略异常
      }
    }
  });

  function shouldInspectResponse(url) {
    if (!url || typeof url !== 'string') return false;
    if (!url.includes(API_HOST)) return false;
    return (
      url.includes('/personalUpdate/') ||
      url.includes('/recommendFeed/') ||
      url.includes('/topics/') ||
      url.includes('/originalPosts/') ||
      url.includes('/reposts/') ||
      url.includes('/collections/') ||
      url.includes('/search/')
    );
  }

  // 1. 拦截 fetch
  const originalFetch = window.fetch;
  if (typeof originalFetch === 'function') {
    window.fetch = async function (...args) {
      let url = '';
      try {
        const input = args[0];
        const init = args[1];
        url = typeof input === 'string' ? input : input?.url || '';

        if (url.includes(API_HOST)) {
          const token =
            extractTokenFromHeaders(init?.headers) ||
            extractTokenFromHeaders(input?.headers);
          if (token) reportToken(token);
        }
      } catch (e) {
        // 不影响原始请求
      }

      const response = await originalFetch.apply(this, args);

      try {
        if (response && response.ok && shouldInspectResponse(url)) {
          const cloned = response.clone();
          cloned
            .json()
            .then((json) => {
              const posts = extractPostsFromPayload(json);
              if (posts.length > 0) {
                reportPosts(posts);
              }
            })
            .catch(() => {});
        }
      } catch (e) {
        // 不影响原始响应
      }

      return response;
    };
  }

  // 2. 拦截 XMLHttpRequest
  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSetRequestHeader = XMLHttpRequest.prototype.setRequestHeader;
  const originalSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__jikePlusUrl = typeof url === 'string' ? url : String(url || '');
    return originalOpen.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
    try {
      if (
        this.__jikePlusUrl &&
        this.__jikePlusUrl.includes(API_HOST) &&
        String(name).toLowerCase() === 'x-jike-access-token' &&
        value
      ) {
        reportToken(value);
      }
    } catch (e) {
      // 忽略异常
    }
    return originalSetRequestHeader.call(this, name, value);
  };

  XMLHttpRequest.prototype.send = function (...args) {
    try {
      if (shouldInspectResponse(this.__jikePlusUrl)) {
        this.addEventListener('load', () => {
          try {
            if (this.status >= 200 && this.status < 300 && this.responseText) {
              const json = JSON.parse(this.responseText);
              const posts = extractPostsFromPayload(json);
              if (posts.length > 0) {
                reportPosts(posts);
              }
            }
          } catch (e) {
            // 忽略解析异常
          }
        });
      }
    } catch (e) {
      // 忽略异常
    }
    return originalSend.apply(this, args);
  };
})();
