/**
 * MAIN-world 网络拦截器
 * 在即刻网页主环境中监听 fetch / XHR，无侵入收集信息流帖子元数据与认证头，
 * 通过 postMessage 同步给隔离世界的插件脚本，避免靠 DOM 模糊反查帖子 ID。
 * 注意：绝不调用 xhr.getResponseHeader('x-jike-access-token')，因为跨域 CORS 未暴露该响应头，
 * 调用会触发浏览器底层 "Refused to get unsafe header" 报错。
 */
(function () {
  if (window.__jikePlusInterceptorInstalled) return;
  window.__jikePlusInterceptorInstalled = true;

  const MESSAGE_SOURCE = 'jike-plus-interceptor';
  const CONTENT_SOURCE = 'jike-plus-content';
  const MAX_BUFFERED_POSTS = 500;
  let lastReportedToken = null;
  let lastReportedRefreshToken = null;
  const bufferedPosts = new Map();

  function reportToken(token, force = false) {
    if (!token || typeof token !== 'string') return;
    const cleaned = token.trim();
    if (!cleaned) return;
    if (!force && cleaned === lastReportedToken) return;
    lastReportedToken = cleaned;
    try {
      window.postMessage(
        {
          source: MESSAGE_SOURCE,
          type: 'AUTH_TOKEN',
          token: cleaned
        },
        window.location.origin
      );
    } catch (e) {
      // 忽略 postMessage 异常
    }
  }

  function reportRefreshToken(token, force = false) {
    if (!token || typeof token !== 'string') return;
    const cleaned = token.trim();
    if (!cleaned) return;
    if (!force && cleaned === lastReportedRefreshToken) return;
    lastReportedRefreshToken = cleaned;
    try {
      window.postMessage(
        {
          source: MESSAGE_SOURCE,
          type: 'REFRESH_TOKEN',
          token: cleaned
        },
        window.location.origin
      );
    } catch (e) {
      // 忽略 postMessage 异常
    }
  }

  function extractHeaderCaseInsensitive(headers, targetLowerName) {
    if (!headers) return null;
    try {
      if (typeof Headers !== 'undefined' && headers instanceof Headers) {
        return headers.get(targetLowerName) || null;
      }
      if (Array.isArray(headers)) {
        for (const entry of headers) {
          if (Array.isArray(entry) && String(entry[0]).toLowerCase() === targetLowerName && entry[1]) {
            return entry[1];
          }
        }
        return null;
      }
      if (typeof headers === 'object') {
        for (const key of Object.keys(headers)) {
          if (key.toLowerCase() === targetLowerName && headers[key]) {
            return headers[key];
          }
        }
      }
    } catch (e) {
      return null;
    }
    return null;
  }

  function captureOutgoingHeaders(headers) {
    const access = extractHeaderCaseInsensitive(headers, 'x-jike-access-token');
    if (access) reportToken(access);
    const refresh = extractHeaderCaseInsensitive(headers, 'x-jike-refresh-token');
    if (refresh) reportRefreshToken(refresh);
  }

  function extractTokensFromJson(json) {
    if (!json || typeof json !== 'object') return;
    const access =
      json['x-jike-access-token'] ||
      json['X-Jike-Access-Token'] ||
      json.data?.['x-jike-access-token'] ||
      json.accessToken ||
      json.data?.accessToken;
    const refresh =
      json['x-jike-refresh-token'] ||
      json['X-Jike-Refresh-Token'] ||
      json.data?.['x-jike-refresh-token'] ||
      json.refreshToken ||
      json.data?.refreshToken;
    if (typeof access === 'string' && access) reportToken(access);
    if (typeof refresh === 'string' && refresh) reportRefreshToken(refresh);
  }

  function normalizeUserBrief(u) {
    if (!u || typeof u !== 'object') return null;
    const avatar =
      u.avatarImage?.smallPicUrl ||
      u.avatarImage?.thumbnailUrl ||
      u.avatarImage?.picUrl ||
      u.profileImageUrl ||
      '';
    return {
      username: u.username || '',
      screenName: u.screenName || u.username || '',
      briefIntro: u.briefIntro || u.bio || '',
      avatar,
      isVerified: Boolean(u.isVerified),
      verifyMessage: u.verifyMessage || ''
    };
  }

  function normalizePictures(pics) {
    if (!Array.isArray(pics) || pics.length === 0) return [];
    return pics
      .filter((p) => p && (p.picUrl || p.thumbnailUrl || p.middlePicUrl || p.smallPicUrl))
      .slice(0, 9)
      .map((p) => ({
        picUrl: p.picUrl || p.middlePicUrl || p.thumbnailUrl || p.smallPicUrl || '',
        thumbnailUrl: p.thumbnailUrl || p.smallPicUrl || p.middlePicUrl || p.picUrl || '',
        middlePicUrl: p.middlePicUrl || p.picUrl || p.thumbnailUrl || '',
        width: p.width || 0,
        height: p.height || 0
      }));
  }

  function normalizeLinkInfo(info) {
    if (!info || typeof info !== 'object') return null;
    if (!info.title && !info.linkUrl && !info.originalLinkUrl) return null;
    return {
      title: info.title || '',
      linkUrl: info.linkUrl || info.originalLinkUrl || '',
      originalLinkUrl: info.originalLinkUrl || info.linkUrl || '',
      pictureUrl: info.pictureUrl || '',
      source: info.source || '',
      abstract: info.abstract || info.description || ''
    };
  }

  function normalizePostItem(raw, depth = 0) {
    if (!raw || typeof raw !== 'object') return null;

    // 兼容嵌套包裹格式（如 recommendFeed / followingUpdates / collections 中的 item）
    const post = raw.item && typeof raw.item === 'object' && raw.item.id ? raw.item : raw;
    if (!post.id) return null;

    const validTypes = ['ORIGINAL_POST', 'REPOST', 'QUESTION', 'ANSWER'];
    let postType = post.type || '';
    if (!postType && typeof post.__typename === 'string') {
      if (post.__typename === 'OriginalPost') postType = 'ORIGINAL_POST';
      else if (post.__typename === 'Repost') postType = 'REPOST';
      else if (post.__typename === 'Question') postType = 'QUESTION';
      else if (post.__typename === 'Answer') postType = 'ANSWER';
    }
    if (!postType && post.target) {
      postType = 'REPOST';
    }
    if (!validTypes.includes(postType)) return null;

    const rawUser = post.user || raw.user || null;
    const username = rawUser?.username || '';
    if (!username && depth === 0) return null;

    const repostTarget =
      depth < 2 && post.target && typeof post.target === 'object'
        ? normalizePostItem(post.target, depth + 1)
        : null;

    return {
      id: post.id,
      type: postType,
      username,
      user: normalizeUserBrief(rawUser),
      content: post.content || '',
      pictures: normalizePictures(post.pictures),
      topic: post.topic
        ? {
            id: post.topic.id || '',
            content: post.topic.content || ''
          }
        : null,
      linkInfo: normalizeLinkInfo(post.linkInfo),
      video: post.video
        ? {
            title: post.video.title || '',
            type: post.video.type || '',
            picUrl: post.video.image?.picUrl || post.video.image?.thumbnailUrl || ''
          }
        : null,
      audio: post.audio
        ? {
            title: post.audio.title || '',
            author: post.audio.author || '',
            picUrl: post.audio.image?.picUrl || post.audio.image?.thumbnailUrl || ''
          }
        : null,
      urlsInText: Array.isArray(post.urlsInText)
        ? post.urlsInText.slice(0, 10).map((u) => ({
            title: u.title || '',
            url: u.url || u.originalUrl || '',
            originalUrl: u.originalUrl || u.url || ''
          }))
        : [],
      repostTarget,
      repostContent: post.target?.content || '',
      repostUsername: post.target?.user?.username || '',
      createdAt: post.createdAt || post.actionTime || raw.actionTime || '',
      actionTime: post.actionTime || raw.actionTime || post.createdAt || '',
      commentCount: typeof post.commentCount === 'number' ? post.commentCount : null,
      likeCount: typeof post.likeCount === 'number' ? post.likeCount : null,
      repostCount: typeof post.repostCount === 'number' ? post.repostCount : null,
      shareCount: typeof post.shareCount === 'number' ? post.shareCount : null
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
      if (Array.isArray(payload.data.nodes)) {
        candidates.push(...payload.data.nodes);
      }
      if (Array.isArray(payload.data.userProfile?.feeds?.nodes)) {
        candidates.push(...payload.data.userProfile.feeds.nodes);
      }
      if (payload.data.id) {
        candidates.push(payload.data);
      }
    }

    const posts = [];
    const seen = new Set();
    const visit = (item) => {
      if (!item || typeof item !== 'object') return;
      if (Array.isArray(item.items)) {
        item.items.forEach(visit);
      }
      if (Array.isArray(item.messages)) {
        item.messages.forEach(visit);
      }
      const normalized = normalizePostItem(item);
      if (normalized && !seen.has(normalized.id)) {
        seen.add(normalized.id);
        posts.push(normalized);
      }
    };
    for (const item of candidates) {
      visit(item);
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
    if (lastReportedRefreshToken) {
      reportRefreshToken(lastReportedRefreshToken, true);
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

  function isJikeApiUrl(url) {
    if (!url || typeof url !== 'string') return false;
    return url.includes('ruguoapp.com') || url.includes('okjike.com/api');
  }

  function shouldInspectPostPayload(url) {
    if (!isJikeApiUrl(url)) return false;
    return (
      url.includes('/personalUpdate/') ||
      url.includes('/recommendFeed/') ||
      url.includes('/topics/') ||
      url.includes('/originalPosts/') ||
      url.includes('/reposts/') ||
      url.includes('/collections/') ||
      url.includes('/search/') ||
      url.includes('/graphql')
    );
  }

  function isAuthTokenUrl(url) {
    if (!isJikeApiUrl(url)) return false;
    return url.includes('app_auth_tokens') || url.includes('/users/profile');
  }

  // 安全读取 XHR JSON 响应（避免 responseType === 'json' 时访问 responseText 抛出 InvalidStateError）
  function readXhrJson(xhr) {
    try {
      if (xhr.responseType === 'json') {
        return xhr.response && typeof xhr.response === 'object' ? xhr.response : null;
      }
      if (!xhr.responseType || xhr.responseType === 'text') {
        const text = xhr.responseText;
        return text ? JSON.parse(text) : null;
      }
    } catch (e) {
      return null;
    }
    return null;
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

        captureOutgoingHeaders(init?.headers);
        captureOutgoingHeaders(input?.headers);
      } catch (e) {
        // 不影响原始请求
      }

      const response = await originalFetch.apply(this, args);

      try {
        const inspectPosts = shouldInspectPostPayload(url);
        const inspectAuth = isAuthTokenUrl(url);
        if (response && response.ok && (inspectPosts || inspectAuth)) {
          const cloned = response.clone();
          cloned
            .json()
            .then((json) => {
              extractTokensFromJson(json);
              if (inspectPosts) {
                const posts = extractPostsFromPayload(json);
                if (posts.length > 0) {
                  reportPosts(posts);
                }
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
      const lower = String(name).toLowerCase();
      if (lower === 'x-jike-access-token' && value) {
        reportToken(String(value));
      } else if (lower === 'x-jike-refresh-token' && value) {
        reportRefreshToken(String(value));
      }
    } catch (e) {
      // 忽略异常
    }
    return originalSetRequestHeader.call(this, name, value);
  };

  XMLHttpRequest.prototype.send = function (...args) {
    try {
      const reqUrl = this.__jikePlusUrl || '';
      const inspectPosts = shouldInspectPostPayload(reqUrl);
      const inspectAuth = isAuthTokenUrl(reqUrl);
      if (inspectPosts || inspectAuth) {
        this.addEventListener('load', () => {
          try {
            if (this.status >= 200 && this.status < 300) {
              const json = readXhrJson(this);
              if (json) {
                extractTokensFromJson(json);
                if (inspectPosts) {
                  const posts = extractPostsFromPayload(json);
                  if (posts.length > 0) {
                    reportPosts(posts);
                  }
                }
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
