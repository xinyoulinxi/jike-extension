/**
 * 用户识别和工具函数模块
 * 负责用户链接识别、UID提取等工具函数
 */

class UserUtils {
  // 判断是否是头像链接或用户链接
  static isAvatarLink(link) {
    if (!link) return false;

    // 避免在即刻原生悬停卡片或插件自身预览卡片内部重复触发套娃弹窗
    if (
      link.closest('.mantine-HoverCard-dropdown') ||
      link.closest('.user-preview-card')
    ) {
      return false;
    }

    const img = link.querySelector('img');
    const href = link.href || '';
    
    const isUserLink = href.includes('/u/');
    
    if (!isUserLink) {
      return false;
    }

    // 优先支持插件热评列表中的评论者头像和昵称链接
    if (link.closest('.hot-comments-container')) {
      return true;
    }

    // 支持即刻新版 CSS Modules 用户名链接（span._username_* > a）
    if (link.closest('[class*="_username_"]')) {
      return true;
    }
    
    // 检查是否是传统头像链接
    const hasTraditionalAvatar = img && (
      img.classList.contains('jk-avatar') || 
      img.alt === 'avatar' ||
      img.src.includes('avatar') ||
      img.src.includes('ruguoapp.com') ||
      link.classList.contains('jk-169spd9') ||
      img.className.includes('avatar') ||
      img.className.includes('profile')
    );
    
    // 检查是否是帖子中的用户链接（包含小头像和用户名）
    const hasInlineUserElement = link.querySelector('div') && 
                                img && 
                                link.querySelector('span') &&
                                img.src.includes('ruguoapp.com');
    
    // 检查是否是用户名链接（可能包含类似 jk-1knk2fd 的类名）
    const hasUserNameElement = link.querySelector('div[class*="jk-"]') &&
                              link.querySelector('span[class*="jk-"]');
    
    // 检查是否是@用户链接（帖子详情中的@用户）
    const hasAtUserElement = link.textContent.includes('@') || 
                            link.querySelector('span') && link.textContent.trim().startsWith('@');
    
    // 检查是否是纯文本用户链接（没有头像但有用户名）
    const hasTextUserElement = !img && link.textContent.trim() && 
                              (link.querySelector('span') || link.querySelector('div'));
    
    // 检查是否是即刻实际的用户链接结构（基于你提供的HTML）
    const hasJikeUserStructure = link.querySelector('div[class*="jk-"]') && 
                                 link.querySelector('img[class*="jk-"]') && 
                                 link.querySelector('span[class*="jk-"]') &&
                                 img && img.src.includes('ruguoapp.com');
    
    // 检查是否有tabindex属性（即刻用户链接的特征）
    const hasTabIndex = link.querySelector('div[tabindex]') || 
                       link.querySelector('[tabindex="0"]');
    
    const result = isUserLink && (hasTraditionalAvatar || hasInlineUserElement || hasUserNameElement || hasAtUserElement || hasTextUserElement || hasJikeUserStructure || hasTabIndex);
    
    if (isUserLink) {
      console.log('检测到用户链接:', {
        href,
        hasTraditionalAvatar,
        hasInlineUserElement,
        hasUserNameElement,
        hasAtUserElement,
        hasTextUserElement,
        hasJikeUserStructure,
        hasTabIndex,
        imgSrc: img?.src,
        imgClass: img?.className,
        imgAlt: img?.alt,
        linkClass: link.className,
        linkText: link.textContent.trim(),
        linkHTML: link.innerHTML.substring(0, 300),
        result
      });
    }
    
    return result;
  }

  // 提取用户 UID
  static extractUID(href) {
    // 匹配完整的UUID格式
    const uuidMatch = href.match(/\/u\/([A-Fa-f0-9]{8}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{12})/);
    if (uuidMatch) {
      return uuidMatch[1];
    }
    
    // 备用匹配：32位十六进制
    const hexMatch = href.match(/\/u\/([A-Fa-f0-9]{32})/);
    if (hexMatch) {
      return hexMatch[1];
    }
    
    // 最后尝试：任何字母数字组合
    const generalMatch = href.match(/\/u\/([a-zA-Z0-9-]+)/);
    return generalMatch ? generalMatch[1] : null;
  }

  // 检查是否应该显示预览
  static shouldShowPreview(targetUid) {
    const currentUrl = window.location.href;
    const pathname = window.location.pathname;
    
    // 如果不在个人页面，总是显示预览
    const isUserPage = pathname.match(/^\/u\/[^\/]+\/?$/) || 
                      currentUrl.includes('/u/') && !pathname.includes('/post/') && !pathname.includes('/topic/');
    
    if (!isUserPage) {
      return true;
    }
    
    // 如果在个人页面，提取当前页面的用户ID
    const currentUserIdMatch = pathname.match(/\/u\/([^\/]+)/);
    const currentUserId = currentUserIdMatch ? currentUserIdMatch[1] : null;
    
    // 如果目标用户ID与当前页面用户ID不同，显示预览
    const shouldShow = currentUserId !== targetUid;
    
    console.log('预览显示检查:', {
      isUserPage,
      currentUserId,
      targetUid,
      shouldShow
    });
    
    return shouldShow;
  }

  // 判断是否在个人页面
  static isOnUserProfilePage() {
    const currentUrl = window.location.href;
    const pathname = window.location.pathname;
    
    // 检查URL是否匹配个人页面模式
    const isUserPage = pathname.match(/^\/u\/[^\/]+\/?$/) || 
                      currentUrl.includes('/u/') && !pathname.includes('/post/') && !pathname.includes('/topic/');
    
    console.log('页面检测:', {
      currentUrl,
      pathname,
      isUserPage
    });
    
    return isUserPage;
  }
}

// 导出模块
window.UserUtils = UserUtils; 