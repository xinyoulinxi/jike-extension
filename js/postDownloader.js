/**
 * 用户帖子下载器
 * 负责下载用户的帖子并生成markdown文件
 */

// 简化的ZIP实现，用于创建zip文件
class SimpleZip {
  constructor() {
    this.files = [];
  }

  file(name, content) {
    this.files.push({ name, content });
  }

  async generateAsync(options) {
    const entries = [];
    let offset = 0;
    const now = new Date();
    
    // 处理每个文件
    for (const file of this.files) {
      let fileData;
      if (typeof file.content === 'string') {
        fileData = new TextEncoder().encode(file.content);
      } else if (file.content instanceof Blob) {
        fileData = new Uint8Array(await file.content.arrayBuffer());
      } else {
        fileData = new Uint8Array(file.content);
      }
      
      const fileName = new TextEncoder().encode(file.name);
      const fileNameLength = fileName.length;
      
      // 生成DOS时间和日期
      const dosTime = this.toDosTime(now);
      const dosDate = this.toDosDate(now);
      
      // Local file header
      const localHeader = new Uint8Array(30 + fileNameLength);
      const view = new DataView(localHeader.buffer);
      
      // Local file header signature
      view.setUint32(0, 0x04034b50, true);
      // Version needed to extract
      view.setUint16(4, 20, true);
      // General purpose bit flag (Bit 11 / 0x0800 = UTF-8 filename encoding, 防止 Windows 解压中文文件名乱码)
      view.setUint16(6, 0x0800, true);
      // Compression method (0 = no compression)
      view.setUint16(8, 0, true);
      // Last mod file time
      view.setUint16(10, dosTime, true);
      // Last mod file date
      view.setUint16(12, dosDate, true);
      // CRC-32
      view.setUint32(14, this.crc32(fileData), true);
      // Compressed size
      view.setUint32(18, fileData.length, true);
      // Uncompressed size
      view.setUint32(22, fileData.length, true);
      // File name length
      view.setUint16(26, fileNameLength, true);
      // Extra field length
      view.setUint16(28, 0, true);
      
      // File name
      localHeader.set(fileName, 30);
      
      entries.push({
        localHeader,
        fileData,
        fileName,
        fileNameLength,
        compressedSize: fileData.length,
        uncompressedSize: fileData.length,
        crc32: this.crc32(fileData),
        offset,
        dosTime,
        dosDate
      });
      
      offset += localHeader.length + fileData.length;
    }
    
    // Central directory
    const centralDirEntries = [];
    let centralDirSize = 0;
    
    for (const entry of entries) {
      const centralHeader = new Uint8Array(46 + entry.fileNameLength);
      const view = new DataView(centralHeader.buffer);
      
      // Central directory file header signature
      view.setUint32(0, 0x02014b50, true);
      // Version made by
      view.setUint16(4, 20, true);
      // Version needed to extract
      view.setUint16(6, 20, true);
      // General purpose bit flag (Bit 11 / 0x0800 = UTF-8 filename encoding)
      view.setUint16(8, 0x0800, true);
      // Compression method
      view.setUint16(10, 0, true);
      // Last mod file time
      view.setUint16(12, entry.dosTime, true);
      // Last mod file date
      view.setUint16(14, entry.dosDate, true);
      // CRC-32
      view.setUint32(16, entry.crc32, true);
      // Compressed size
      view.setUint32(20, entry.compressedSize, true);
      // Uncompressed size
      view.setUint32(24, entry.uncompressedSize, true);
      // File name length
      view.setUint16(28, entry.fileNameLength, true);
      // Extra field length
      view.setUint16(30, 0, true);
      // File comment length
      view.setUint16(32, 0, true);
      // Disk number start
      view.setUint16(34, 0, true);
      // Internal file attributes
      view.setUint16(36, 0, true);
      // External file attributes
      view.setUint32(38, 0, true);
      // Relative offset of local header
      view.setUint32(42, entry.offset, true);
      
      // File name
      centralHeader.set(entry.fileName, 46);
      
      centralDirEntries.push(centralHeader);
      centralDirSize += centralHeader.length;
    }
    
    // End of central directory record
    const endOfCentralDir = new Uint8Array(22);
    const endView = new DataView(endOfCentralDir.buffer);
    
    // End of central dir signature
    endView.setUint32(0, 0x06054b50, true);
    // Number of this disk
    endView.setUint16(4, 0, true);
    // Number of the disk with start of central directory
    endView.setUint16(6, 0, true);
    // Total number of entries in central directory on this disk
    endView.setUint16(8, entries.length, true);
    // Total number of entries in central directory
    endView.setUint16(10, entries.length, true);
    // Size of central directory
    endView.setUint32(12, centralDirSize, true);
    // Offset of start of central directory
    endView.setUint32(16, offset, true);
    // ZIP file comment length
    endView.setUint16(20, 0, true);
    
    // Combine all parts
    const parts = [];
    
    // Add all local file headers and data
    for (const entry of entries) {
      parts.push(entry.localHeader);
      parts.push(entry.fileData);
    }
    
    // Add central directory
    for (const centralHeader of centralDirEntries) {
      parts.push(centralHeader);
    }
    
    // Add end of central directory
    parts.push(endOfCentralDir);
    
    return new Blob(parts, { type: 'application/zip' });
  }
  
  // 转换为DOS时间格式
  toDosTime(date) {
    const hours = date.getHours();
    const minutes = date.getMinutes();
    const seconds = Math.floor(date.getSeconds() / 2);
    return (hours << 11) | (minutes << 5) | seconds;
  }
  
  // 转换为DOS日期格式
  toDosDate(date) {
    const year = date.getFullYear() - 1980;
    const month = date.getMonth() + 1;
    const day = date.getDate();
    return (year << 9) | (month << 5) | day;
  }
  
  // CRC-32 计算
  crc32(data) {
    const table = this.makeCRCTable();
    let crc = 0 ^ (-1);
    
    for (let i = 0; i < data.length; i++) {
      crc = (crc >>> 8) ^ table[(crc ^ data[i]) & 0xFF];
    }
    
    return (crc ^ (-1)) >>> 0;
  }
  
  makeCRCTable() {
    if (this._crcTable) return this._crcTable;
    
    const table = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = ((c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1));
      }
      table[n] = c;
    }
    
    this._crcTable = table;
    return table;
  }
}

class PostDownloader {
  constructor() {
    this.apiService = new ApiService();
    this.isDownloading = false;
    this.progressCallback = null;
    this.downloadSettings = {
      downloadImages: true, // 默认下载图片，可以通过设置修改
      generateHTML: true // 是否生成HTML版本
    };
    
    // 下载会话管理
    this.currentDownloadId = null;
    this.downloadCancelled = false;
    this.activeTimeouts = new Set(); // 跟踪活跃的setTimeout
    this.activeRequests = new Set(); // 跟踪活跃的网络请求
    
    // 统计信息
    this.stats = {
      totalPosts: 0,
      totalLikes: 0,
      totalComments: 0,
      totalReposts: 0,
      totalShares: 0,
      totalImages: 0,
      originalPosts: 0,
      reposts: 0
    };
  }

  // 生成新的下载ID
  generateDownloadId() {
    return Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  // 取消当前下载
  cancelCurrentDownload() {
    if (this.currentDownloadId) {
      console.log(`🚫 取消下载任务: ${this.currentDownloadId}`);
      this.downloadCancelled = true;
      
      // 清理所有活跃的setTimeout
      this.activeTimeouts.forEach(timeoutId => {
        clearTimeout(timeoutId);
      });
      this.activeTimeouts.clear();
      
      // 可以在这里添加网络请求取消逻辑（如果有AbortController）
      this.activeRequests.clear();
      
      // 重置状态
      this.progressCallback = null;
      this.currentDownloadId = null;
    }
  }

  // 重置所有下载状态
  resetDownloadState() {
    console.log('🔄 重置下载状态');
    this.cancelCurrentDownload();
    this.isDownloading = false;
    this.downloadCancelled = false;
    this.progressCallback = null;
    this.currentDownloadId = null;
  }

  // 检查下载是否被取消
  isDownloadCancelled(downloadId) {
    return this.downloadCancelled || this.currentDownloadId !== downloadId;
  }

  // 安全的setTimeout，会自动跟踪和清理
  safeSetTimeout(callback, delay, downloadId) {
    const timeoutId = setTimeout(() => {
      this.activeTimeouts.delete(timeoutId);
      if (!this.isDownloadCancelled(downloadId)) {
        callback();
      }
    }, delay);
    this.activeTimeouts.add(timeoutId);
    return timeoutId;
  }

  // 重置统计信息
  resetStats() {
    this.stats = {
      totalPosts: 0,
      totalLikes: 0,
      totalComments: 0,
      totalReposts: 0,
      totalShares: 0,
      totalImages: 0,
      originalPosts: 0,
      reposts: 0
    };
  }

  // 更新统计信息
  updateStats(posts) {
    this.stats.totalPosts = posts.length;
    
    for (const post of posts) {
      this.stats.totalLikes += post.likeCount || 0;
      this.stats.totalComments += post.commentCount || 0;
      this.stats.totalReposts += post.repostCount || 0;
      this.stats.totalShares += post.shareCount || 0;
      this.stats.totalImages += (post.pictures?.length || 0);
      
      if (post.type === 'REPOST') {
        this.stats.reposts++;
      } else {
        this.stats.originalPosts++;
      }
    }
  }

  // 加载下载设置
  async loadSettings() {
    return new Promise((resolve) => {
      if (typeof chrome === 'undefined' || !chrome.runtime?.id || !chrome.storage?.sync) {
        this.downloadSettings.downloadImages = true;
        this.downloadSettings.generateHTML = true;
        resolve();
        return;
      }

      // 添加超时机制
      const timeout = setTimeout(() => {
        this.downloadSettings.downloadImages = true;
        this.downloadSettings.generateHTML = true;
        resolve();
      }, 1500);

      try {
        chrome.storage.sync.get(['downloadImages', 'generateHTML'], (result) => {
          clearTimeout(timeout);

          if (chrome.runtime?.lastError) {
            this.downloadSettings.downloadImages = true;
            this.downloadSettings.generateHTML = true;
            resolve();
            return;
          }

          this.downloadSettings.downloadImages = result?.downloadImages !== false;
          this.downloadSettings.generateHTML = result?.generateHTML !== false;
          resolve();
        });
      } catch (error) {
        clearTimeout(timeout);
        this.downloadSettings.downloadImages = true;
        this.downloadSettings.generateHTML = true;
        resolve();
      }
    });
  }

  // 创建自定义提示对话框
  showAlertDialog(message, title = '提示') {
    return new Promise((resolve) => {
      // 移除可能存在的旧提示对话框
      const existingAlert = document.querySelector('.custom-alert-dialog');
      if (existingAlert) {
        existingAlert.remove();
      }

      // 创建提示对话框
      const alertDialog = document.createElement('div');
      alertDialog.className = 'custom-alert-dialog';
      alertDialog.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0, 0, 0, 0.5);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 100005;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      `;

      alertDialog.innerHTML = `
        <div style="
          background: white;
          border-radius: 12px;
          padding: 24px;
          min-width: 300px;
          max-width: 400px;
          box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
          text-align: center;
        ">
          <h3 style="
            margin: 0 0 16px 0;
            color: #333;
            font-size: 18px;
            font-weight: 600;
          ">${title}</h3>
          <p style="
            margin: 0 0 24px 0;
            color: #666;
            line-height: 1.5;
            white-space: pre-line;
          ">${message}</p>
          <div style="
            display: flex;
            justify-content: center;
          ">
            <button class="alert-ok" style="
              background: #007bff;
              color: white;
              border: none;
              padding: 10px 20px;
              border-radius: 8px;
              cursor: pointer;
              font-size: 14px;
              font-weight: 500;
              transition: background-color 0.2s ease;
            ">确定</button>
          </div>
        </div>
      `;

      document.body.appendChild(alertDialog);

      // 绑定事件
      const okBtn = alertDialog.querySelector('.alert-ok');

      const cleanup = () => {
        alertDialog.remove();
      };

      okBtn.addEventListener('click', () => {
        cleanup();
        resolve();
      });

      // 点击外部关闭
      alertDialog.addEventListener('click', (e) => {
        if (e.target === alertDialog) {
          cleanup();
          resolve();
        }
      });

      // ESC键关闭
      const handleKeydown = (e) => {
        if (e.key === 'Escape') {
          cleanup();
          document.removeEventListener('keydown', handleKeydown);
          resolve();
        }
      };
      document.addEventListener('keydown', handleKeydown);

      // 样式增强
      okBtn.addEventListener('mouseenter', () => {
        okBtn.style.backgroundColor = '#0056b3';
      });
      okBtn.addEventListener('mouseleave', () => {
        okBtn.style.backgroundColor = '#007bff';
      });
    });
  }

  // 显示“导出我的收藏”选项弹窗
  showCollectionDownloadOptions(isInSidePanel = false) {
    if (this.isDownloading) {
      this.showAlertDialog('正在下载中，请稍候...', '提示');
      return;
    }

    this.loadSettings()
      .catch(() => {})
      .finally(() => {
        this.createCollectionDownloadModal(isInSidePanel);
      });
  }

  // 创建“导出我的收藏”弹窗
  createCollectionDownloadModal(isInSidePanel = false) {
    const existingModal = document.querySelector('.download-modal');
    if (existingModal) existingModal.remove();

    const modal = document.createElement('div');
    modal.className = 'download-modal';
    modal.innerHTML = `
      <div class="download-modal-content">
        <div class="download-modal-header">
          <h3>导出我的即刻收藏</h3>
          <button class="download-modal-close">&times;</button>
        </div>
        <div class="download-modal-body">
          <p>请选择导出收藏数量：</p>
          <div class="download-options">
            <button class="download-option-btn" data-count="20">最近 20 条</button>
            <button class="download-option-btn" data-count="50">最近 50 条</button>
            <button class="download-option-btn" data-count="all">全部收藏</button>
          </div>
          <div class="download-settings">
            <label class="download-setting-item">
              <input type="checkbox" id="downloadImagesCheck" ${this.downloadSettings.downloadImages ? 'checked' : ''}>
              <span>下载图片并打包为ZIP</span>
            </label>
            <label class="download-setting-item">
              <input type="checkbox" id="generateHTMLCheck" ${this.downloadSettings.generateHTML ? 'checked' : ''}>
              <span>同时生成交互式离线HTML（支持搜索与筛选）</span>
            </label>
          </div>
          <div class="download-note" style="margin-top: 15px; padding: 10px; background: #f8f9fa; border-radius: 4px; font-size: 12px; color: #666;">
            提示：导出后可在离线 HTML 中按关键字、圈子、年份和图片相册检索所有收藏
          </div>
        </div>
        <div class="download-progress" style="display: none;">
          <div class="progress-bar">
            <div class="progress-fill"></div>
          </div>
          <div class="progress-text">准备导出收藏...</div>
          <div class="stats-preview" style="margin-top: 10px; font-size: 12px; color: #666;"></div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    this.bindModalEvents(modal, '__collections__', { isCollection: true, isInSidePanel });
  }

  // 显示下载选项弹窗
  showDownloadOptions(username, isInSidePanel = false) {
    console.log('🚀 showDownloadOptions 被调用，用户名:', username, '侧边栏模式:', isInSidePanel);
    
    if (this.isDownloading) {
      console.log('⚠️ 正在下载中，显示警告');
      this.showAlertDialog('正在下载中，请稍候...', '提示');
      return;
    }

    console.log('📝 开始加载设置...');
    // 先加载设置
    this.loadSettings().then(() => {
      console.log('✅ 设置加载完成，创建弹窗');
      this.createDownloadModal(username, isInSidePanel);
    }).catch(error => {
      console.error('❌ 加载设置失败:', error);
      // 即使设置加载失败，也尝试创建弹窗
      this.createDownloadModal(username, isInSidePanel);
    });
  }

  // 创建下载弹窗
  createDownloadModal(username, isInSidePanel = false) {
    console.log('🎯 createDownloadModal 开始执行，用户名:', username);
    
    // 移除可能存在的旧弹窗
    const existingModal = document.querySelector('.download-modal');
    if (existingModal) {
      console.log('🗑️ 移除已存在的弹窗');
      existingModal.remove();
    }
    
    // 创建选项弹窗
    const modal = document.createElement('div');
    modal.className = 'download-modal';
    modal.innerHTML = `
      <div class="download-modal-content">
        <div class="download-modal-header">
          <h3>下载用户帖子</h3>
          <button class="download-modal-close">&times;</button>
        </div>
        <div class="download-modal-body">
          <p>请选择下载数量：</p>
          <div class="download-options">
            <button class="download-option-btn" data-count="10">最近 10 条</button>
            <button class="download-option-btn" data-count="50">最近 50 条</button>
            <button class="download-option-btn" data-count="all">所有帖子</button>
          </div>
          <div class="download-settings">
            <label class="download-setting-item">
              <input type="checkbox" id="downloadImagesCheck" ${this.downloadSettings.downloadImages ? 'checked' : ''}>
              <span>下载图片并打包为ZIP</span>
            </label>
            <label class="download-setting-item">
              <input type="checkbox" id="generateHTMLCheck" ${this.downloadSettings.generateHTML ? 'checked' : ''}>
              <span>同时生成HTML版本</span>
            </label>
          </div>
          <div class="download-note" style="margin-top: 15px; padding: 10px; background: #f8f9fa; border-radius: 4px; font-size: 12px; color: #666;">
            提示：下载可能需要一些时间，请耐心等待
          </div>
        </div>
        <div class="download-progress" style="display: none;">
          <div class="progress-bar">
            <div class="progress-fill"></div>
          </div>
          <div class="progress-text">准备下载...</div>
          <div class="stats-preview" style="margin-top: 10px; font-size: 12px; color: #666;"></div>
        </div>
      </div>
    `;

    console.log('📦 弹窗HTML已创建');
    document.body.appendChild(modal);
    console.log('✅ 弹窗已添加到DOM');

    // 绑定事件
    console.log('🔗 开始绑定弹窗事件');
    this.bindModalEvents(modal, username);
    console.log('🎉 弹窗创建完成!');
  }

  // 创建自定义确认对话框
  showConfirmDialog(message, title = '确认') {
    return new Promise((resolve) => {
      // 移除可能存在的旧确认对话框
      const existingConfirm = document.querySelector('.custom-confirm-dialog');
      if (existingConfirm) {
        existingConfirm.remove();
      }

      // 创建确认对话框
      const confirmDialog = document.createElement('div');
      confirmDialog.className = 'custom-confirm-dialog';
      confirmDialog.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0, 0, 0, 0.5);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 100005;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      `;

      confirmDialog.innerHTML = `
        <div style="
          background: white;
          border-radius: 12px;
          padding: 24px;
          min-width: 300px;
          max-width: 400px;
          box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
          text-align: center;
        ">
          <h3 style="
            margin: 0 0 16px 0;
            color: #333;
            font-size: 18px;
            font-weight: 600;
          ">${title}</h3>
          <p style="
            margin: 0 0 24px 0;
            color: #666;
            line-height: 1.5;
            white-space: pre-line;
          ">${message}</p>
          <div style="
            display: flex;
            gap: 12px;
            justify-content: center;
          ">
            <button class="confirm-cancel" style="
              background: #f5f5f5;
              color: #666;
              border: none;
              padding: 10px 20px;
              border-radius: 8px;
              cursor: pointer;
              font-size: 14px;
              font-weight: 500;
              transition: background-color 0.2s ease;
            ">取消</button>
            <button class="confirm-ok" style="
              background: #007bff;
              color: white;
              border: none;
              padding: 10px 20px;
              border-radius: 8px;
              cursor: pointer;
              font-size: 14px;
              font-weight: 500;
              transition: background-color 0.2s ease;
            ">确定</button>
          </div>
        </div>
      `;

      document.body.appendChild(confirmDialog);

      // 绑定事件
      const cancelBtn = confirmDialog.querySelector('.confirm-cancel');
      const okBtn = confirmDialog.querySelector('.confirm-ok');

      const cleanup = () => {
        confirmDialog.remove();
      };

      cancelBtn.addEventListener('click', () => {
        cleanup();
        resolve(false);
      });

      okBtn.addEventListener('click', () => {
        cleanup();
        resolve(true);
      });

      // 点击外部关闭（默认取消）
      confirmDialog.addEventListener('click', (e) => {
        if (e.target === confirmDialog) {
          cleanup();
          resolve(false);
        }
      });

      // ESC键关闭
      const handleKeydown = (e) => {
        if (e.key === 'Escape') {
          cleanup();
          document.removeEventListener('keydown', handleKeydown);
          resolve(false);
        }
      };
      document.addEventListener('keydown', handleKeydown);

      // 样式增强
      cancelBtn.addEventListener('mouseenter', () => {
        cancelBtn.style.backgroundColor = '#e9ecef';
      });
      cancelBtn.addEventListener('mouseleave', () => {
        cancelBtn.style.backgroundColor = '#f5f5f5';
      });

      okBtn.addEventListener('mouseenter', () => {
        okBtn.style.backgroundColor = '#0056b3';
      });
      okBtn.addEventListener('mouseleave', () => {
        okBtn.style.backgroundColor = '#007bff';
      });
    });
  }

  // 绑定弹窗事件
  bindModalEvents(modal, username, extra = {}) {
    const closeBtn = modal.querySelector('.download-modal-close');
    const optionBtns = modal.querySelectorAll('.download-option-btn');
    const downloadImagesCheck = modal.querySelector('#downloadImagesCheck');
    const generateHTMLCheck = modal.querySelector('#generateHTMLCheck');

    // 安全关闭弹窗的通用方法
    const safeCloseModal = async () => {
      if (this.isDownloading) {
        const confirmClose = await this.showConfirmDialog(
          '下载正在进行中，确定要关闭吗？\n关闭后下载将被取消。',
          '确认关闭'
        );
        if (confirmClose) {
          // 重置下载状态并取消后台任务
          this.resetDownloadState();
          modal.remove();
          return true;
        }
        return false;
      } else {
        modal.remove();
        return true;
      }
    };

    // 头部关闭按钮
    closeBtn.addEventListener('click', async () => {
      await safeCloseModal();
    });

    // 点击弹窗外部关闭
    modal.addEventListener('click', async (e) => {
      if (e.target === modal) {
        await safeCloseModal();
      }
    });

    // ESC键关闭
    const handleEscKey = async (e) => {
      if (e.key === 'Escape' && document.body.contains(modal)) {
        e.preventDefault();
        const closed = await safeCloseModal();
        if (closed) {
          document.removeEventListener('keydown', handleEscKey);
        }
      }
    };
    document.addEventListener('keydown', handleEscKey);

    // 弹窗被移除时清理ESC监听器
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.removedNodes.forEach((node) => {
          if (node === modal) {
            document.removeEventListener('keydown', handleEscKey);
            observer.disconnect();
          }
        });
      });
    });
    observer.observe(document.body, { childList: true });

    optionBtns.forEach(btn => {
      btn.addEventListener('click', async () => {
        const count = btn.dataset.count;
        this.downloadSettings.downloadImages = downloadImagesCheck.checked;
        this.downloadSettings.generateHTML = generateHTMLCheck.checked;
        
        // 保存设置
        chrome.storage.sync.set({ 
          downloadImages: this.downloadSettings.downloadImages,
          generateHTML: this.downloadSettings.generateHTML
        });
        
        console.log('开始下载，设置:', this.downloadSettings);
        if (extra.isCollection) {
          await this.startCollectionDownload(count, modal);
        } else {
          await this.startDownload(username, count, modal);
        }
      });
    });
  }

  // 导出我的收藏主流程（复用图片下载、Markdown/HTML 生成与 ZIP 打包引擎）
  async startCollectionDownload(count, modal) {
    this.resetDownloadState();
    const downloadId = this.generateDownloadId();
    this.currentDownloadId = downloadId;
    this.isDownloading = true;
    this.downloadCancelled = false;
    this.resetStats();

    const progressDiv = modal.querySelector('.download-progress');
    const progressFill = modal.querySelector('.progress-fill');
    const progressText = modal.querySelector('.progress-text');
    const modalBody = modal.querySelector('.download-modal-body');

    if (modalBody) modalBody.style.display = 'none';
    progressDiv.style.display = 'block';

    this.progressCallback = (progress, text) => {
      if (!this.isDownloadCancelled(downloadId)) {
        progressFill.style.width = `${progress}%`;
        progressText.textContent = text;
      }
    };

    try {
      this.progressCallback(10, '正在获取我的收藏列表...');
      const maxLimit = count === 'all' ? Infinity : parseInt(count, 10) || 20;
      const posts = await this.downloadCollections(maxLimit, downloadId);

      if (this.isDownloadCancelled(downloadId)) return;
      if (posts.length === 0) {
        throw new Error('未获取到任何收藏帖子，请确认已登录且收藏夹不为空');
      }

      this.updateStats(posts);

      const userInfo = {
        name: '我的即刻收藏',
        bio: '通过 jike plus 导出的个人收藏离线归档，支持关键字搜索、圈子筛选与离线相册浏览。',
        stats: { 收藏条数: String(posts.length) },
        location: []
      };
      const archiveKey = 'my_collections';

      let downloadedImages = [];
      if (this.downloadSettings.downloadImages) {
        this.progressCallback(40, '正在下载收藏配图...');
        downloadedImages = await this.processImages(posts, downloadId);
      }
      if (this.isDownloadCancelled(downloadId)) return;

      this.progressCallback(72, '生成 Markdown 收藏文档...');
      const markdown = await this.generateMarkdown(userInfo, posts, archiveKey);

      let htmlContent = '';
      if (this.downloadSettings.generateHTML) {
        this.progressCallback(82, '生成交互式 HTML 收藏归档...');
        htmlContent = await this.generateHTML(userInfo, posts, archiveKey);
      }
      if (this.isDownloadCancelled(downloadId)) return;

      this.progressCallback(92, '正在打包下载...');
      if (this.downloadSettings.downloadImages && downloadedImages.length > 0) {
        await this.downloadAsZip(markdown, htmlContent, archiveKey, downloadedImages, userInfo);
      } else {
        this.downloadMarkdownFile(markdown, archiveKey, userInfo);
        if (htmlContent && this.downloadSettings.generateHTML) {
          this.downloadHTMLFile(htmlContent, archiveKey, userInfo);
        }
      }
      if (this.isDownloadCancelled(downloadId)) return;

      this.progressCallback(100, '收藏导出完成！');
      this.safeSetTimeout(() => {
        if (!this.isDownloadCancelled(downloadId)) {
          this.showCompletionStats(modal);
        }
      }, 1000, downloadId);
    } catch (error) {
      if (this.isDownloadCancelled(downloadId)) return;
      console.error('导出收藏失败:', error);
      this.resetDownloadState();
      progressText.innerHTML = `
        <div style="color: #ff4444; text-align: center;">
          <div style="font-weight: bold; margin-bottom: 8px;">导出收藏失败</div>
          <div style="font-size: 14px; margin-bottom: 10px;">${error.message}</div>
        </div>
      `;
    }
  }

  async downloadCollections(maxLimit, downloadId) {
    const allPosts = [];
    let loadMoreKey = null;
    let hasMore = true;
    let iteration = 0;
    const pageSize = 20;

    while (hasMore && allPosts.length < maxLimit && iteration < 100) {
      if (this.isDownloadCancelled(downloadId)) return allPosts;
      this.progressCallback(
        Math.min(38, 12 + iteration * 2),
        `正在拉取收藏第 ${iteration + 1} 批（已获取 ${allPosts.length} 条）...`
      );

      const batchLimit = Math.min(pageSize, maxLimit - allPosts.length);
      const result = await this.apiService.fetchMyCollectionsWithPagination(batchLimit, loadMoreKey);
      if (this.isDownloadCancelled(downloadId)) return allPosts;

      if (!result.posts || result.posts.length === 0) {
        break;
      }

      const fresh = result.posts.filter((p) => !allPosts.some((e) => e.id === p.id));
      if (fresh.length === 0) break;

      allPosts.push(...fresh);
      this.updateStatsPreview(allPosts);

      hasMore = result.hasMore && Boolean(result.nextLoadMoreKey);
      loadMoreKey = result.nextLoadMoreKey;
      iteration++;

      if (hasMore && allPosts.length < maxLimit) {
        await new Promise((r) => setTimeout(r, 500));
      }
    }

    return allPosts.slice(0, maxLimit);
  }

  // 开始下载
  async startDownload(username, count, modal) {
    // 先取消之前的下载（如果有）
    this.resetDownloadState();
    
    // 生成新的下载ID
    const downloadId = this.generateDownloadId();
    this.currentDownloadId = downloadId;
    this.isDownloading = true;
    this.downloadCancelled = false;
    
    console.log(`🚀 开始新下载任务: ${downloadId}`);
    
    // 重置统计信息
    this.resetStats();
    
    const progressDiv = modal.querySelector('.download-progress');
    const progressFill = modal.querySelector('.progress-fill');
    const progressText = modal.querySelector('.progress-text');
    const modalBody = modal.querySelector('.download-modal-body');
    
    // 隐藏整个模态框主体，显示进度
    if (modalBody) modalBody.style.display = 'none';
    progressDiv.style.display = 'block';

    this.progressCallback = (progress, text) => {
      // 只有当前下载ID匹配时才更新进度
      if (!this.isDownloadCancelled(downloadId)) {
        progressFill.style.width = `${progress}%`;
        progressText.textContent = text;
      }
    };

    try {
      // 第一步：获取用户信息
      this.progressCallback(5, '获取用户信息...');
      if (this.isDownloadCancelled(downloadId)) {
        console.log(`⏹️ 下载已取消: ${downloadId} (获取用户信息前)`);
        return;
      }
      
      const userInfo = await this.apiService.fetchUserData(username);
      
      // 第二步：获取帖子
      this.progressCallback(10, '获取帖子列表...');
      if (this.isDownloadCancelled(downloadId)) {
        console.log(`⏹️ 下载已取消: ${downloadId} (获取帖子前)`);
        return;
      }
      
      let posts = [];
      
      if (count === 'all') {
        posts = await this.downloadAllPosts(username, downloadId);
      } else {
        posts = await this.apiService.fetchUserPosts(username, parseInt(count));
        console.log(`REST API成功获取${posts.length}条帖子`);
      }

      if (this.isDownloadCancelled(downloadId)) {
        console.log(`⏹️ 下载已取消: ${downloadId} (获取帖子后)`);
        return;
      }

      if (posts.length === 0) {
        throw new Error('未找到任何帖子，可能该用户没有公开的帖子内容');
      }

      console.log(`总共获取到${posts.length}条帖子，开始处理...`);

      // 更新最终统计信息
      this.updateStats(posts);

      // 第三步：处理图片（如果需要）
      let downloadedImages = [];
      if (this.downloadSettings.downloadImages) {
        this.progressCallback(40, '处理图片...');
        if (this.isDownloadCancelled(downloadId)) {
          console.log(`⏹️ 下载已取消: ${downloadId} (处理图片前)`);
          return;
        }
        downloadedImages = await this.processImages(posts, downloadId);
      }

      if (this.isDownloadCancelled(downloadId)) {
        console.log(`⏹️ 下载已取消: ${downloadId} (处理图片后)`);
        return;
      }

      // 第四步：生成markdown
      this.progressCallback(70, '生成Markdown文档...');
      if (this.isDownloadCancelled(downloadId)) {
        console.log(`⏹️ 下载已取消: ${downloadId} (生成Markdown前)`);
        return;
      }
      
      const markdown = await this.generateMarkdown(userInfo, posts, username);

      // 第五步：生成HTML（如果需要）
      let htmlContent = '';
      if (this.downloadSettings.generateHTML) {
        this.progressCallback(80, '生成HTML文档...');
        if (this.isDownloadCancelled(downloadId)) {
          console.log(`⏹️ 下载已取消: ${downloadId} (生成HTML前)`);
          return;
        }
        htmlContent = await this.generateHTML(userInfo, posts, username);
      }

      if (this.isDownloadCancelled(downloadId)) {
        console.log(`⏹️ 下载已取消: ${downloadId} (生成文档后)`);
        return;
      }

      // 第六步：创建并下载包
      this.progressCallback(90, '打包文件...');
      if (this.downloadSettings.downloadImages && downloadedImages.length > 0) {
        await this.downloadAsZip(markdown, htmlContent, username, downloadedImages, userInfo);
      } else {
        this.downloadMarkdownFile(markdown, username, userInfo);
        if (htmlContent && this.downloadSettings.generateHTML) {
          this.downloadHTMLFile(htmlContent, username, userInfo);
        }
      }

      if (this.isDownloadCancelled(downloadId)) {
        console.log(`⏹️ 下载已取消: ${downloadId} (下载完成后)`);
        return;
      }

      this.progressCallback(100, '下载完成！');
      
      // 显示统计信息
      this.safeSetTimeout(() => {
        if (!this.isDownloadCancelled(downloadId)) {
          this.showCompletionStats(modal);
        }
      }, 1000, downloadId);

    } catch (error) {
      console.error('下载失败:', error);
      
      // 如果下载被取消，不显示错误信息
      if (this.isDownloadCancelled(downloadId)) {
        console.log(`⏹️ 下载已取消: ${downloadId} (错误处理)`);
        return;
      }
      
      // 确保在错误情况下重置状态
      this.resetDownloadState();
      
      progressText.innerHTML = `
        <div style="color: #ff4444; text-align: center;">
          <div style="font-weight: bold; margin-bottom: 8px;">下载失败</div>
          <div style="font-size: 14px; margin-bottom: 10px;">${error.message}</div>
          <div style="font-size: 12px; color: #666;">
            建议：检查网络连接或稍后重试
          </div>
        </div>
      `;
      
      // 添加重试按钮
      const retryBtn = document.createElement('button');
      retryBtn.textContent = '重试';
      retryBtn.style.cssText = `
        background: #007bff; color: white; border: none; padding: 8px 16px; 
        border-radius: 4px; cursor: pointer; margin-top: 10px;
      `;
      retryBtn.onclick = () => {
        modal.remove();
        this.resetDownloadState();
        setTimeout(() => this.showDownloadOptions(username), 100);
      };
      
      const closeBtn = document.createElement('button');
      closeBtn.textContent = '关闭';
      closeBtn.style.cssText = `
        background: #6c757d; color: white; border: none; padding: 8px 16px; 
        border-radius: 4px; cursor: pointer; margin: 10px 0 0 10px;
      `;
      closeBtn.onclick = () => {
        modal.remove();
        this.resetDownloadState();
      };
      
      progressText.appendChild(retryBtn);
      progressText.appendChild(closeBtn);
    }
  }

  // 显示完成统计信息
  showCompletionStats(modal) {
    const progressText = modal.querySelector('.progress-text');
    const statsPreview = modal.querySelector('.stats-preview');
    
    if (progressText && statsPreview) {
      statsPreview.innerHTML = `
        <div style="background: #f8f9fa; border-radius: 8px; padding: 15px; text-align: left; font-size: 13px; line-height: 1.6;">
          <div style="font-weight: bold; margin-bottom: 10px; color: #333;">下载统计</div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
            <div>总帖子数: <strong>${this.stats.totalPosts}</strong></div>
            <div>原创帖子: <strong>${this.stats.originalPosts}</strong></div>
            <div>转发帖子: <strong>${this.stats.reposts}</strong></div>
            <div>总点赞数: <strong>${this.stats.totalLikes}</strong></div>
            <div>总评论数: <strong>${this.stats.totalComments}</strong></div>
            <div>总转发数: <strong>${this.stats.totalReposts}</strong></div>
            <div>总分享数: <strong>${this.stats.totalShares}</strong></div>
            <div>图片数量: <strong>${this.stats.totalImages}</strong></div>
          </div>
        </div>
      `;
    }
    
    // 5秒后关闭弹窗
    setTimeout(() => {
      this.resetDownloadState();
      modal.remove();
    }, 5000);
  }

  // 下载所有帖子（使用REST API）
  async downloadAllPosts(username, downloadId) {
    console.log('开始使用REST API下载所有帖子...');
    return await this.downloadAllPostsViaREST(username, downloadId);
  }

  // 使用REST API下载所有帖子（保持兼容性）
  async downloadAllPostsViaREST(username, downloadId) {
    const allPosts = [];
    let loadMoreKey = null;
    let hasMore = true;
    let iteration = 0;
    const limit = 100; // 增加每次请求数量
    let consecutiveErrors = 0;

    console.log('开始使用REST API下载所有帖子...');

    while (hasMore && iteration < 100 && consecutiveErrors < 3) { // 最多100次请求
      // 检查是否被取消
      if (downloadId && this.isDownloadCancelled(downloadId)) {
        console.log(`⏹️ 帖子获取被取消: ${downloadId} (第${iteration + 1}批)`);
        return allPosts; // 返回已获取的帖子
      }
      
      this.progressCallback(
        20 + (iteration * 0.5), 
        `获取帖子 ${allPosts.length + 1}-${allPosts.length + limit}... (第${iteration + 1}批) - REST`
      );
      
      try {
        const result = await this.apiService.fetchUserPostsWithPagination(username, limit, loadMoreKey);
        
        // 再次检查是否被取消（网络请求后）
        if (downloadId && this.isDownloadCancelled(downloadId)) {
          console.log(`⏹️ 帖子获取被取消: ${downloadId} (第${iteration + 1}批完成后)`);
          return allPosts;
        }
        
        if (!result || !result.posts || result.posts.length === 0) {
          console.log('REST: 没有更多帖子了');
          hasMore = false;
          break;
        }
        
        const newPosts = result.posts.filter(post => 
          !allPosts.some(existingPost => existingPost.id === post.id)
        );
        
        if (newPosts.length === 0) {
          console.log('REST: 所有帖子都是重复的，停止加载');
          hasMore = false;
          break;
        }
        
        allPosts.push(...newPosts);
        
        hasMore = result.hasMore;
        loadMoreKey = result.nextLoadMoreKey;
        
        console.log(`REST 第${iteration + 1}批：获取到${result.posts.length}条，新增${newPosts.length}条，总计${allPosts.length}条，hasMore: ${result.hasMore}, loadMoreKey: ${result.nextLoadMoreKey ? 'exists' : 'null'}`);
        
        // 更新统计预览
        this.updateStatsPreview(allPosts);
        
        // 重置错误计数
        consecutiveErrors = 0;
        
        // 如果API明确表示没有更多数据，停止循环
        if (!result.hasMore) {
          console.log('REST: API返回hasMore=false，停止加载');
          hasMore = false;
          break;
        }
        
        // 如果没有loadMoreKey，也停止加载
        if (!result.nextLoadMoreKey) {
          console.log('REST: 没有loadMoreKey，停止加载');
          hasMore = false;
          break;
        }
      } catch (error) {
        consecutiveErrors++;
        console.error(`REST 第${iteration + 1}批加载失败:`, error);
        if (consecutiveErrors >= 3) {
          throw new Error(`REST API连续失败${consecutiveErrors}次，请检查网络连接或稍后重试`);
        }
        // 短暂延迟后重试
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
      
      iteration++;
      await new Promise(resolve => setTimeout(resolve, 800));
    }

    if (allPosts.length === 0) {
      // 如果分页下载失败，尝试单次请求
      console.log('分页下载失败，尝试单次大量请求...');
      try {
        const posts = await this.apiService.fetchUserPosts(username, 100);
        if (posts && posts.length > 0) {
          console.log(`单次请求成功获取${posts.length}条帖子`);
          return posts;
        }
      } catch (error) {
        console.error('单次请求也失败:', error);
      }
      
      throw new Error('REST API未能获取任何帖子，可能该用户没有公开内容或网络连接有问题');
    }

    console.log(`REST 所有帖子加载完成，总计${allPosts.length}条，共${iteration}批次`);
    return allPosts;
  }

  // 更新统计预览
  updateStatsPreview(posts) {
    const tempStats = { ...this.stats };
    tempStats.totalPosts = posts.length;
    tempStats.totalLikes = posts.reduce((sum, post) => sum + (post.likeCount || 0), 0);
    tempStats.totalComments = posts.reduce((sum, post) => sum + (post.commentCount || 0), 0);
    tempStats.totalReposts = posts.reduce((sum, post) => sum + (post.repostCount || 0), 0);
    tempStats.totalShares = posts.reduce((sum, post) => sum + (post.shareCount || 0), 0);
    tempStats.totalImages = posts.reduce((sum, post) => sum + (post.pictures?.length || 0), 0);
    
    const modal = document.querySelector('.download-modal');
    if (modal) {
      const statsPreview = modal.querySelector('.stats-preview');
      if (statsPreview) {
        statsPreview.innerHTML = `
          ${tempStats.totalPosts}条帖子 | ${tempStats.totalLikes}点赞 | ${tempStats.totalComments}评论 | ${tempStats.totalReposts}转发 | ${tempStats.totalImages}张图片
        `;
      }
    }
  }

  // 并发处理图片下载（改进版）
  async processImages(posts, downloadId) {
    if (!this.downloadSettings.downloadImages) {
      return [];
    }

    const downloadedImages = [];
    const allImages = [];
    
    // 收集所有图片信息
    posts.forEach(post => {
      if (post.pictures && post.pictures.length > 0) {
        post.pictures.forEach((picture, index) => {
          allImages.push({
            post,
            picture,
            index,
            filename: `images/${post.id}_${index}.${this.getImageExtension(picture.picUrl)}`
          });
        });
      }
    });

    if (allImages.length === 0) {
      return [];
    }

    console.log(`开始下载 ${allImages.length} 张图片`);
    
    // 并发下载，每批处理5张图片
    const batchSize = 5;
    let processedCount = 0;
    
    for (let i = 0; i < allImages.length; i += batchSize) {
      // 检查是否被取消
      if (downloadId && this.isDownloadCancelled(downloadId)) {
        console.log(`⏹️ 图片下载被取消: ${downloadId} (已处理${processedCount}/${allImages.length})`);
        return downloadedImages; // 返回已下载的图片
      }
      
      const batch = allImages.slice(i, i + batchSize);
      
      this.progressCallback(
        30 + (processedCount / allImages.length) * 40,
        `下载图片 ${processedCount + 1}/${allImages.length}... (批处理)`
      );
      
      // 并发下载一批图片
      const downloadPromises = batch.map(async (imageInfo) => {
        try {
          const imageBlob = await this.downloadImage(imageInfo.picture.picUrl);
          imageInfo.picture.localPath = imageInfo.filename;
          
          return {
            filename: imageInfo.filename,
            blob: imageBlob
          };
        } catch (error) {
          console.error(`图片下载失败: ${imageInfo.filename}`, error);
          imageInfo.picture.localPath = null;
          return null;
        }
      });
      
      const results = await Promise.allSettled(downloadPromises);
      
      // 再次检查是否被取消（批次完成后）
      if (downloadId && this.isDownloadCancelled(downloadId)) {
        console.log(`⏹️ 图片下载被取消: ${downloadId} (批次${Math.floor(i/batchSize) + 1}完成后)`);
        return downloadedImages;
      }
      
      results.forEach(result => {
        if (result.status === 'fulfilled' && result.value) {
          downloadedImages.push(result.value);
        }
      });
      
      processedCount += batch.length;
      
      // 适当延迟，避免请求过于频繁
      if (i + batchSize < allImages.length) {
        await new Promise(resolve => setTimeout(resolve, 200));
      }
    }

    console.log(`图片下载完成：成功 ${downloadedImages.length}/${allImages.length} 张`);
    return downloadedImages;
  }

  // 获取图片扩展名
  getImageExtension(url) {
    const match = url.match(/\.(jpg|jpeg|png|gif|webp)(\?|$)/i);
    return match ? match[1].toLowerCase() : 'jpg';
  }

  // 下载单张图片
  async downloadImage(url) {
    const response = await fetch(url, {
      mode: 'cors',
      headers: {
        'Accept': 'image/*',
      }
    });
    
    if (!response.ok) {
      throw new Error(`图片下载失败: ${response.status} - ${url}`);
    }
    
    return await response.blob();
  }

  // 生成统一的导出文件基础名（避免“我的即刻收藏_即刻帖子”重复）
  buildArchiveFileNames(username, userInfo, dateStr) {
    const displayName = userInfo && userInfo.name ? userInfo.name : username;
    const safeDisplayName = displayName.replace(/[^\w\u4e00-\u9fa5]/g, '_');
    const isCollection = username === 'my_collections';
    const base = isCollection ? `${safeDisplayName}_${dateStr}` : `${safeDisplayName}_即刻帖子_${dateStr}`;
    const zipName = isCollection ? `${safeDisplayName}存档_${dateStr}.zip` : `${safeDisplayName}_即刻帖子存档_${dateStr}.zip`;
    return {
      markdownFileName: `${base}.md`,
      htmlFileName: `${base}.html`,
      zipFileName: zipName
    };
  }

  // 下载为ZIP包（支持HTML）
  async downloadAsZip(markdown, htmlContent, username, images, userInfo) {
    this.progressCallback(95, '创建ZIP文件...');
    
    const zip = new SimpleZip();
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const { markdownFileName, htmlFileName, zipFileName } = this.buildArchiveFileNames(username, userInfo, dateStr);
    
    // 添加markdown文件
    zip.file(markdownFileName, markdown);
    
    // 添加HTML文件（如果有）
    if (htmlContent && this.downloadSettings.generateHTML) {
      zip.file(htmlFileName, htmlContent);
    }
    
    // 添加所有图片
    for (const image of images) {
      zip.file(image.filename, image.blob);
    }
    
    // 添加统计信息JSON文件
    const statsData = {
      username,
      downloadDate: now.toISOString(),
      stats: this.stats,
      settings: this.downloadSettings,
      userInfo: userInfo
    };
    zip.file('stats.json', JSON.stringify(statsData, null, 2));
    
    // 生成ZIP文件
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    
    // 下载ZIP文件
    const fileName = zipFileName;
    const url = URL.createObjectURL(zipBlob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    console.log(`下载完成: ${fileName}，包含 ${images.length} 张图片`);
  }

  // 生成markdown文件（增强版）
  async generateMarkdown(userInfo, posts, username) {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    
    let markdown = `# ${userInfo.name || username} 的即刻帖子存档\n\n`;
    
    // 基本信息
    markdown += `> **下载时间**: ${now.toLocaleString('zh-CN')}\n`;
    markdown += `> **用户主页**: [查看原页面](https://web.okjike.com/u/${username})\n\n`;

    // 统计信息表格
    markdown += `## 📊 统计概览\n\n`;
    markdown += `| 项目 | 数量 | 项目 | 数量 |\n`;
    markdown += `|------|------|------|------|\n`;
    markdown += `| 📄 总帖子数 | **${this.stats.totalPosts}** | 📝 原创帖子 | **${this.stats.originalPosts}** |\n`;
    markdown += `| 🔄 转发帖子 | **${this.stats.reposts}** | 👍 总点赞数 | **${this.stats.totalLikes}** |\n`;
    markdown += `| 💬 总评论数 | **${this.stats.totalComments}** | 🔄 总转发数 | **${this.stats.totalReposts}** |\n`;
    markdown += `| 📤 总分享数 | **${this.stats.totalShares}** | 🖼️ 图片数量 | **${this.stats.totalImages}** |\n\n`;

    // 用户信息部分
    markdown += `## 👤 用户信息\n\n`;
    markdown += `- **用户名**: ${userInfo.name || username}\n`;
    markdown += `- **个人主页**: [${username}](https://web.okjike.com/u/${username})\n`;
    
    if (userInfo.bio) {
      const bioWithLinks = this.formatTextWithLinks(userInfo.bio);
      markdown += `- **个人简介**: ${bioWithLinks}\n`;
    }
    
    if (userInfo.location && userInfo.location.length > 0) {
      markdown += `- **位置**: ${userInfo.location.join(', ')}\n`;
    }

    // 统计信息
    if (userInfo.stats && Object.keys(userInfo.stats).length > 0) {
      markdown += `- **账号数据**:\n`;
      for (const [key, value] of Object.entries(userInfo.stats)) {
        markdown += `  - ${key}: ${value}\n`;
      }
    }

    // 个人信息
    if (userInfo.profileInfo) {
      const info = userInfo.profileInfo;
      const personalInfo = [];
      
      if (info.gender) personalInfo.push(`性别: ${info.gender}`);
      if (info.age) personalInfo.push(`年龄: ${info.age}`);
      if (info.school) personalInfo.push(`学校: ${info.school}`);
      if (info.company) personalInfo.push(`公司: ${info.company}`);
      if (info.occupation) personalInfo.push(`职业: ${info.occupation}`);
      
      if (personalInfo.length > 0) {
        markdown += `- **个人信息**: ${personalInfo.join(' | ')}\n`;
      }
      
      if (info.interests && info.interests.length > 0) {
        markdown += `- **兴趣爱好**: ${info.interests.join('、')}\n`;
      }
    }

    markdown += `\n---\n\n`;

    // 帖子部分
    markdown += `## 📝 帖子内容\n\n`;

    posts.forEach((post, index) => {
      const authorSuffix = post.user?.screenName ? ` · 作者：${post.user.screenName}` : '';
      markdown += `### ${index + 1}. ${this.formatDate(post.createdAt)}${authorSuffix}\n\n`;
      
      // 帖子类型和统计信息表格
      const postType = post.type === 'REPOST' ? '🔄 转发' : '📝 原创';
      markdown += `**类型**: ${postType}\n\n`;
      
      markdown += `| 👍 点赞 | 💬 评论 | 🔄 转发 | 📤 分享 |\n`;
      markdown += `|-------|-------|-------|-------|\n`;
      markdown += `| ${post.likeCount || 0} | ${post.commentCount || 0} | ${post.repostCount || 0} | ${post.shareCount || 0} |\n\n`;
      
      // 帖子内容
      if (post.content) {
        const contentWithLinks = this.formatTextWithLinks(post.content);
        markdown += `${contentWithLinks}\n\n`;
      }

      // 转发的原帖内容
      if (post.repostTarget && post.repostTarget.content) {
        markdown += `**原帖内容**:\n`;
        markdown += `> ${this.formatTextWithLinks(post.repostTarget.content)}\n\n`;
      }

      // 圈子信息
      if (post.topic) {
        markdown += `**🎯 圈子**: [${post.topic.content}](https://web.okjike.com/topic/${post.topic.id})\n\n`;
      }

      // 图片处理
      if (post.pictures && post.pictures.length > 0) {
        markdown += `**🖼️ 图片** (${post.pictures.length}张):\n\n`;
        
        if (post.pictures.length === 1) {
          // 单张图片居中显示
          const pic = post.pictures[0];
          if (this.downloadSettings.downloadImages && pic.localPath) {
            markdown += `<div align="center">\n\n![图片](${pic.localPath})\n\n</div>\n\n`;
          } else {
            markdown += `- [查看图片](${pic.picUrl})\n\n`;
          }
        } else if (post.pictures.length <= 3) {
          // 2-3张图片横排
          markdown += `<table><tr>\n`;
          post.pictures.forEach((pic, picIndex) => {
            if (this.downloadSettings.downloadImages && pic.localPath) {
              markdown += `<td><img src="${pic.localPath}" width="300"/></td>\n`;
            } else {
              markdown += `<td><a href="${pic.picUrl}">图片${picIndex + 1}</a></td>\n`;
            }
          });
          markdown += `</tr></table>\n\n`;
        } else {
          // 多张图片网格布局
          markdown += `<table>\n`;
          for (let i = 0; i < post.pictures.length; i += 3) {
            markdown += `<tr>\n`;
            for (let j = i; j < Math.min(i + 3, post.pictures.length); j++) {
              const pic = post.pictures[j];
              if (this.downloadSettings.downloadImages && pic.localPath) {
                markdown += `<td><img src="${pic.localPath}" width="200"/></td>\n`;
              } else {
                markdown += `<td><a href="${pic.picUrl}">图片${j + 1}</a></td>\n`;
              }
            }
            markdown += `</tr>\n`;
          }
          markdown += `</table>\n\n`;
        }
      }

      // 链接信息
      if (post.linkInfo) {
        const linkTitle = post.linkInfo.title || '外部链接';
        markdown += `**🔗 分享链接**: [${linkTitle}](${post.linkInfo.linkUrl})\n\n`;
      }

      // URL链接
      if (post.urlsInText && post.urlsInText.length > 0) {
        markdown += `**🌐 相关链接**:\n`;
        post.urlsInText.forEach((urlInfo, urlIndex) => {
          const title = urlInfo.title || `链接${urlIndex + 1}`;
          markdown += `- [${title}](${urlInfo.url})\n`;
        });
        markdown += `\n`;
      }

      // 原始链接
      markdown += `**📍 原文链接**: [查看原帖](https://web.okjike.com/originalPost/${post.id})\n\n`;
      
      markdown += `---\n\n`;
    });

    // 页脚信息
    markdown += `\n## 📋 下载信息\n\n`;
    markdown += `- **下载工具**: jike plus Chrome插件\n`;
    markdown += `- **下载时间**: ${now.toLocaleString('zh-CN')}\n`;
    markdown += `- **API类型**: REST\n`;
    markdown += `- **包含图片**: ${this.downloadSettings.downloadImages ? '是' : '否'}\n`;
    markdown += `\n---\n\n`;
    markdown += `*本文档由 [jike plus](https://github.com/xinyoulinxi/jike-extension) 自动生成*\n`;

    return markdown;
  }

  // 生成HTML文件
  async generateHTML(userInfo, posts, username) {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    
    // 为筛选功能收集数据
    const topics = new Set();
    const dates = { years: new Set(), months: new Set() };
    const allImages = []; // 收集所有图片
    
    posts.forEach((post, postIndex) => {
        if (post.topic && post.topic.content) {
            topics.add(post.topic.content);
        }
        if (post.createdAt) {
            try {
                const date = new Date(post.createdAt);
                const year = date.getFullYear();
                const month = (date.getMonth() + 1).toString().padStart(2, '0');
                if(!isNaN(year)) dates.years.add(year);
                if(!isNaN(year) && month) dates.months.add(`${year}-${month}`);
            } catch (e) {
                console.warn("无法解析的日期:", post.createdAt);
            }
        }
        
        // 收集图片
        if (post.pictures && post.pictures.length > 0) {
            post.pictures.forEach((pic, picIndex) => {
                const imgSrc = (this.downloadSettings.downloadImages && pic.localPath) ? pic.localPath : pic.picUrl;
                allImages.push({
                    src: imgSrc,
                    postIndex: postIndex,
                    picIndex: picIndex,
                    postDate: this.formatDate(post.createdAt),
                    // 限制帖子内容长度为30字符
                    postContent: post.content ? (post.content.length > 30 ? post.content.substring(0, 30) + '...' : post.content) : ''
                });
            });
        }
    });

    const sortedTopics = Array.from(topics).sort();
    const sortedYears = Array.from(dates.years).sort((a, b) => b - a);
    const sortedMonths = Array.from(dates.months).sort().reverse();
    
    const html = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${userInfo.name || username} 的即刻帖子存档</title>
    <style>
        :root {
            --primary-color: #6a5acd;
            --primary-color-light: #e9e7ff;
            --background-color: #f8f9fa;
            --card-background-color: #ffffff;
            --text-color: #333;
            --subtle-text-color: #666;
            --border-color: #eaeaea;
            --shadow: 0 4px 12px rgba(0,0,0,0.08);
        }
        
        * { box-sizing: border-box; }
        
        body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            line-height: 1.7;
            margin: 0;
            background: var(--background-color);
            color: var(--text-color);
        }
        
        .header {
            background: linear-gradient(135deg, var(--primary-color), #8a7bd6);
            color: white;
            padding: 40px 30px;
            margin-bottom: 20px;
        }
        
        .header-content {
            max-width: 1200px;
            margin: 0 auto;
            display: flex;
            align-items: center;
            gap: 30px;
            flex-wrap: wrap;
        }
        
        .user-avatar {
            width: 120px;
            height: 120px;
            border-radius: 50%;
            border: 4px solid rgba(255,255,255,0.3);
            object-fit: cover;
            flex-shrink: 0;
            box-shadow: 0 4px 20px rgba(0,0,0,0.2);
        }
        
        .user-info {
            flex: 1;
            min-width: 300px;
        }
        
        .user-info h1 {
            margin: 0 0 10px 0;
            font-size: 2.5em;
            font-weight: 700;
        }
        
        .user-meta {
            display: flex;
            flex-wrap: wrap;
            gap: 20px;
            margin-bottom: 15px;
            opacity: 0.9;
        }
        
        .user-meta span {
            display: flex;
            align-items: center;
            gap: 5px;
            font-size: 0.95em;
        }
        
        .user-bio {
            font-size: 1.1em;
            line-height: 1.6;
            opacity: 0.95;
            max-width: 600px;
        }
        
        .download-info {
            text-align: right;
            opacity: 0.8;
            font-size: 0.9em;
        }
        
        .stats-overview {
            background: var(--card-background-color);
            margin: 0 20px 20px;
            border-radius: 12px;
            padding: 30px;
            box-shadow: var(--shadow);
        }
        
        .stats-title {
            text-align: center;
            margin-bottom: 25px;
            font-size: 1.5em;
            font-weight: 600;
            color: var(--primary-color);
        }
        
        .stats-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
            gap: 15px;
            margin-bottom: 20px;
        }
        
        .stat-card {
            background: linear-gradient(135deg, var(--primary-color-light), rgba(255,255,255,0.8));
            border-radius: 8px;
            padding: 15px 12px;
            text-align: center;
            border: 2px solid transparent;
            transition: all 0.3s ease;
            position: relative;
            overflow: hidden;
            min-height: 80px;
            display: flex;
            flex-direction: column;
            justify-content: center;
        }
        
        .stat-card:hover {
            border-color: var(--primary-color);
            transform: translateY(-2px);
            box-shadow: 0 8px 25px rgba(106, 90, 205, 0.15);
        }
        
        .stat-card::before {
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            height: 3px;
            background: linear-gradient(90deg, var(--primary-color), #8a7bd6);
            border-radius: 8px 8px 0 0;
        }
        
        .stat-number {
            font-size: 1.8em;
            font-weight: 700;
            color: var(--primary-color);
            margin-bottom: 5px;
            display: block;
        }
        
        .stat-label {
            font-size: 0.85em;
            color: var(--subtle-text-color);
            font-weight: 500;
            line-height: 1.2;
        }
        
        .engagement-stats {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
            gap: 15px;
            margin-top: 20px;
            padding-top: 20px;
            border-top: 1px solid var(--border-color);
        }
        
        .engagement-item {
            text-align: center;
            padding: 15px;
            background: rgba(255,255,255,0.7);
            border-radius: 8px;
            border: 1px solid var(--border-color);
        }
        
        .engagement-item .number {
            font-size: 1.5em;
            font-weight: 600;
            color: var(--primary-color);
            display: block;
        }
        
        .engagement-item .label {
            font-size: 0.85em;
            color: var(--subtle-text-color);
            margin-top: 5px;
        }
        
        .main-tabs {
            display: flex;
            justify-content: center;
            margin: 0 20px 20px 20px;
            background: var(--card-background-color);
            border-radius: 12px;
            padding: 5px;
            box-shadow: var(--shadow);
        }
        
        .tab-button {
            padding: 12px 24px;
            border: none;
            background: none;
            cursor: pointer;
            border-radius: 8px;
            font-size: 16px;
            font-weight: 500;
            color: var(--subtle-text-color);
            transition: all 0.3s ease;
            flex: 1;
            max-width: 200px;
        }
        
        .tab-button.active {
            background: var(--primary-color);
            color: white;
        }
        
        .tab-button:hover:not(.active) {
            background: var(--primary-color-light);
            color: var(--primary-color);
        }
        
        .tab-content {
            display: none;
        }
        
        .tab-content.active {
            display: block;
        }
        
        .container {
            display: flex;
            max-width: 1300px;
            margin: 0 auto;
            gap: 20px;
            padding: 0 20px;
        }
        
        .sidebar {
            min-width: 280px;
            max-width: 400px;
            width: fit-content;
            flex-shrink: 0;
            background: var(--card-background-color);
            border-radius: 12px;
            padding: 20px;
            height: fit-content;
            max-height: 85vh;
            overflow-y: auto;
            position: sticky;
            top: 20px;
            box-shadow: var(--shadow);
        }
        
        .main-content {
            flex-grow: 1;
        }
        
        .post-type-tabs {
            display: flex;
            gap: 2px;
            background: var(--background-color);
            border-radius: 8px;
            padding: 4px;
            margin-bottom: 20px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.06);
        }
        
        .post-type-tab {
            padding: 12px 20px;
            border: none;
            background: none;
            cursor: pointer;
            border-radius: 6px;
            font-size: 14px;
            font-weight: 500;
            color: var(--subtle-text-color);
            transition: all 0.2s ease;
            flex: 1;
            text-align: center;
        }
        
        .post-type-tab.active {
            background: var(--card-background-color);
            color: var(--primary-color);
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        
        .post-type-tab:hover:not(.active) {
            background: rgba(255,255,255,0.5);
            color: var(--text-color);
        }
        
        .filter-group {
            margin-bottom: 20px;
        }
        
        .search-group {
            margin-bottom: 20px;
        }
        
        .search-box {
            position: relative;
            display: flex;
            align-items: center;
        }
        
        .search-input {
            width: 100%;
            padding: 12px 40px 12px 16px;
            border: 2px solid #e9ecef;
            border-radius: 8px;
            font-size: 14px;
            color: var(--text-color);
            background: linear-gradient(135deg, #ffffff, #f8f9ff);
            transition: all 0.3s ease;
            box-shadow: 0 2px 4px rgba(106, 90, 205, 0.1);
        }
        
        .search-input:focus {
            outline: none;
            border-color: var(--primary-color);
            box-shadow: 0 0 0 4px rgba(106, 90, 205, 0.15), 0 4px 12px rgba(106, 90, 205, 0.2);
            background: linear-gradient(135deg, #ffffff, #f0f0ff);
        }
        
        .search-input::placeholder {
            color: #999;
        }
        
        .search-clear {
            position: absolute;
            right: 12px;
            background: none;
            border: none;
            color: #999;
            font-size: 18px;
            cursor: pointer;
            padding: 4px;
            border-radius: 50%;
            width: 24px;
            height: 24px;
            display: none;
            align-items: center;
            justify-content: center;
            transition: all 0.2s ease;
        }
        
        .search-clear:hover {
            background: #f0f0f0;
            color: #666;
        }
        
        .search-clear.show {
            display: flex;
        }
        
        .filter-title {
            font-size: 1em;
            font-weight: 600;
            color: var(--text-color);
            margin: 0 0 12px 0;
            border-bottom: 1px solid var(--border-color);
            padding-bottom: 8px;
        }
        
        .filter-select {
            width: 100%;
            padding: 12px 16px;
            border: 2px solid #e9ecef;
            border-radius: 8px;
            font-size: 14px;
            color: var(--text-color);
            background: linear-gradient(135deg, #ffffff, #f8f9ff);
            cursor: pointer;
            transition: all 0.3s ease;
            appearance: none;
            background-image: url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236a5acd' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6,9 12,15 18,9'%3e%3c/polyline%3e%3c/svg%3e");
            background-repeat: no-repeat;
            background-position: right 12px center;
            background-size: 16px;
            padding-right: 40px;
            box-shadow: 0 2px 4px rgba(106, 90, 205, 0.1);
        }
        
        .filter-select:hover {
            border-color: var(--primary-color);
            box-shadow: 0 0 0 3px rgba(106, 90, 205, 0.1), 0 4px 12px rgba(106, 90, 205, 0.15);
            background: linear-gradient(135deg, #ffffff, #f0f0ff);
        }
        
        .filter-select:focus {
            outline: none;
            border-color: var(--primary-color);
            box-shadow: 0 0 0 4px rgba(106, 90, 205, 0.15), 0 4px 12px rgba(106, 90, 205, 0.2);
            background: linear-gradient(135deg, #ffffff, #f0f0ff);
        }
        
        .filter-select option {
            padding: 12px 16px;
            background: white;
            color: var(--text-color);
            font-size: 14px;
            border-bottom: 1px solid #f0f0f0;
            transition: background-color 0.2s ease;
        }
        
        .filter-select option:first-child {
            font-weight: 600;
            color: var(--primary-color);
        }
        
        .filter-select option:hover {
            background: var(--primary-color-light);
            color: var(--primary-color);
        }
        
        .filter-select option:checked {
            background: var(--primary-color);
            color: white;
            font-weight: 500;
        }
        
        .filter-actions {
            display: flex;
            gap: 8px;
            margin-top: 20px;
            padding-top: 20px;
            border-top: 1px solid var(--border-color);
        }
        
        .clear-filters-btn {
            flex: 1;
            padding: 10px 16px;
            background: linear-gradient(135deg, #ff6b6b, #ff5252);
            color: white;
            border: none;
            border-radius: 8px;
            font-size: 13px;
            font-weight: 500;
            cursor: pointer;
            transition: all 0.3s ease;
            box-shadow: 0 2px 8px rgba(255, 107, 107, 0.3);
        }
        
        .clear-filters-btn:hover {
            background: linear-gradient(135deg, #ff5252, #f44336);
            transform: translateY(-1px);
            box-shadow: 0 4px 12px rgba(255, 107, 107, 0.4);
        }
        
        .clear-filters-btn:active {
            transform: translateY(0);
            box-shadow: 0 2px 6px rgba(255, 107, 107, 0.3);
        }
        
        .filter-status {
            padding: 12px;
            background: rgba(106, 90, 205, 0.1);
            border-radius: 8px;
            font-size: 13px;
            color: var(--primary-color);
            text-align: left;
            margin-bottom: 15px;
            font-weight: 500;
            line-height: 1.4;
            border: 1px solid rgba(106, 90, 205, 0.2);
        }
        
        .filter-status strong {
            color: var(--primary-color);
            font-weight: 600;
        }
        
        .post {
            background: var(--card-background-color);
            margin-bottom: 25px;
            border-radius: 12px;
            overflow: hidden;
            box-shadow: var(--shadow);
            border: 1px solid var(--border-color);
            transition: transform 0.2s ease, box-shadow 0.2s ease;
        }
        
        .post:hover {
            transform: translateY(-2px);
            box-shadow: 0 8px 25px rgba(0,0,0,0.12);
        }
        
        .post-header {
            padding: 20px 20px 0;
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 15px;
        }
        
        .post-header h3 {
            margin: 0;
            color: var(--text-color);
            font-size: 1.1em;
            font-weight: 600;
        }
        
        .post-badges {
            display: flex;
            gap: 8px;
            flex-shrink: 0;
        }
        
        .type-badge {
            background: var(--primary-color);
            color: white;
            padding: 4px 8px;
            border-radius: 12px;
            font-size: 0.75em;
            font-weight: 500;
        }
        
        .topic-tag {
            background: var(--primary-color-light);
            color: var(--primary-color);
            padding: 4px 8px;
            border-radius: 12px;
            font-size: 0.75em;
            font-weight: 500;
        }
        
        .post-content {
            padding: 15px 20px;
            line-height: 1.6;
        }
        
        .post-content p {
            margin: 0 0 15px 0;
            color: var(--text-color);
        }
        
        .repost-content {
            margin-top: 15px;
            padding: 15px;
            background: var(--background-color);
            border-radius: 8px;
            border-left: 3px solid var(--primary-color);
        }
        
        .repost-content strong {
            color: var(--primary-color);
        }
        
        .post-stats {
            padding: 15px 20px;
            border-top: 1px solid var(--border-color);
            display: flex;
            align-items: center;
            gap: 20px;
            background: rgba(0,0,0,0.02);
        }
        
        .stat-item {
            display: flex;
            align-items: center;
            gap: 6px;
            color: var(--subtle-text-color);
            font-size: 0.9em;
        }
        
        .stat-icon {
            width: 16px;
            height: 16px;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        
        .stat-icon svg {
            width: 14px;
            height: 14px;
        }
        
        .stat-icon.like {
            color: #ff6b6b;
        }
        
        .stat-icon.comment {
            color: #4ecdc4;
        }
        
        .stat-icon.repost {
            color: #45b7d1;
        }
        
        .stat-icon.share {
            color: #96ceb4;
        }
        
        .original-post-link {
            margin-left: auto;
            color: var(--primary-color);
            text-decoration: none;
            font-size: 0.85em;
            font-weight: 500;
        }
        
        .original-post-link:hover {
            text-decoration: underline;
        }
        
        /* 回到顶部按钮 */
        .back-to-top {
            position: fixed;
            bottom: 80px;
            right: 30px;
            width: 50px;
            height: 50px;
            background: var(--primary-color);
            color: white;
            border: none;
            border-radius: 50%;
            cursor: pointer;
            opacity: 0;
            visibility: hidden;
            transition: all 0.3s ease;
            z-index: 1000;
            box-shadow: 0 4px 12px rgba(106, 90, 205, 0.3);
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 20px;
        }
        
        .back-to-top.show {
            opacity: 1;
            visibility: visible;
        }
        
        .back-to-top:hover {
            background: #5a4bc7;
            transform: translateY(-2px);
            box-shadow: 0 6px 16px rgba(106, 90, 205, 0.4);
        }
        
        /* 时间轴 */
        .timeline {
            position: fixed;
            right: 100px;
            top: 40%;
            transform: translateY(-50%);
            width: 200px;
            height: 60vh;
            background: var(--card-background-color);
            border-radius: 12px;
            padding: 20px;
            box-shadow: var(--shadow);
            z-index: 999;
            opacity: 0;
            visibility: hidden;
            transition: all 0.3s ease;
        }
        
        .timeline.show {
            opacity: 1;
            visibility: visible;
        }
        
        .timeline-header {
            text-align: center;
            margin-bottom: 15px;
            font-weight: 600;
            color: var(--primary-color);
            font-size: 14px;
        }
        
        .timeline-track {
            position: relative;
            height: calc(100% - 40px);
            width: 6px;
            background: #e0e0e0;
            border-radius: 3px;
            margin: 0 auto;
        }
        
        .timeline-progress {
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            background: linear-gradient(to bottom, var(--primary-color), #8a7bd6);
            border-radius: 3px;
            transition: height 0.3s ease;
        }
        
        .timeline-thumb {
            position: absolute;
            width: 16px;
            height: 16px;
            background: var(--primary-color);
            border: 3px solid white;
            border-radius: 50%;
            cursor: pointer;
            transform: translate(-50%, -50%);
            left: 50%;
            box-shadow: 0 2px 8px rgba(0,0,0,0.2);
            transition: all 0.2s ease;
        }
        
        .timeline-thumb:hover {
            background: #5a4bc7;
            transform: translate(-50%, -50%) scale(1.2);
        }
        
        .timeline-labels {
            position: absolute;
            left: 20px;
            top: 0;
            height: 100%;
            width: 80px;
            pointer-events: none;
        }
        
        .timeline-label {
            position: absolute;
            font-size: 11px;
            color: var(--subtle-text-color);
            white-space: nowrap;
            font-weight: 500;
        }
        
        .timeline-tooltip {
            position: absolute;
            right: 220px;
            top: 50%;
            transform: translateY(-50%);
            background: rgba(0,0,0,0.8);
            color: white;
            padding: 8px 12px;
            border-radius: 6px;
            font-size: 12px;
            white-space: nowrap;
            opacity: 0;
            visibility: hidden;
            transition: all 0.2s ease;
        }
        
        .timeline-tooltip.show {
            opacity: 1;
            visibility: visible;
        }
        
        .timeline-toggle {
            position: fixed;
            right: 30px;
            top: 40%;
            transform: translateY(-50%);
            width: 40px;
            height: 40px;
            background: var(--primary-color);
            color: white;
            border: none;
            border-radius: 50%;
            cursor: pointer;
            z-index: 1001;
            box-shadow: 0 4px 12px rgba(106, 90, 205, 0.3);
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 16px;
            transition: all 0.3s ease;
        }
        
        .timeline-toggle:hover {
            background: #5a4bc7;
            transform: translateY(-50%) scale(1.1);
        }
        
        .gallery-item:hover .gallery-item-info {
            transform: translateY(0);
        }
        
        .gallery-item-date {
            font-weight: 500;
            margin-bottom: 2px;
            font-size: 0.85em;
        }
        
        .gallery-item-content {
            opacity: 0.9;
            font-size: 0.75em;
            display: -webkit-box;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
            overflow: hidden;
        }
        
        /* Lightbox样式 */
        .lightbox {
            display: none;
            position: fixed;
            z-index: 10000;
            left: 0;
            top: 0;
            width: 100%;
            height: 100%;
            background-color: rgba(0,0,0,0.9);
            align-items: center;
            justify-content: center;
        }
        
        .lightbox.show {
            display: flex;
        }
        
        .lightbox-container {
            position: relative;
            max-width: calc(100vw - 370px); /* 减去侧边栏宽度 + 边距 */
            max-height: 90vh;
            display: flex;
            align-items: center;
            justify-content: center;
            margin-right: 350px; /* 为侧边栏留出空间 */
            flex: 1; /* 占用剩余空间 */
        }
        
        .lightbox-content {
            max-width: 100%;
            max-height: 80vh;
            object-fit: contain;
            border-radius: 8px;
            transition: transform 0.3s ease;
            cursor: grab;
        }
        
        .lightbox-content.grabbing {
            cursor: grabbing;
        }
        
        .lightbox-sidebar {
            position: fixed;
            right: 0;
            top: 0;
            width: 350px;
            height: 100vh;
            background: rgba(0,0,0,0.95);
            color: white;
            padding: 20px;
            overflow-y: auto;
            border-left: 1px solid rgba(255,255,255,0.1);
            z-index: 10002; /* 确保侧边栏在按钮上方 */
        }
        
        .lightbox-post-info {
            margin-bottom: 20px;
        }
        
        .lightbox-post-meta {
            font-size: 14px;
            color: #ccc;
            margin-bottom: 15px;
            padding-bottom: 15px;
            border-bottom: 1px solid rgba(255,255,255,0.1);
        }
        
        .lightbox-post-content {
            font-size: 15px;
            line-height: 1.6;
            color: #fff;
            word-wrap: break-word;
        }
        
        .lightbox-post-topic {
            display: inline-block;
            background: rgba(106, 90, 205, 0.8);
            color: white;
            padding: 4px 8px;
            border-radius: 12px;
            font-size: 12px;
            margin-bottom: 10px;
        }
        
        .lightbox-post-stats {
            display: flex;
            gap: 15px;
            margin-top: 15px;
            font-size: 13px;
            color: #ccc;
        }
        
        .lightbox-close {
            position: absolute;
            top: 20px;
            right: calc(350px + 30px); /* 调整到图片显示区域的右上角 */
            color: white;
            font-size: 40px;
            font-weight: bold;
            cursor: pointer;
            z-index: 10001;
            background: rgba(0,0,0,0.5);
            border-radius: 50%;
            width: 50px;
            height: 50px;
            display: flex;
            align-items: center;
            justify-content: center;
            transition: all 0.2s ease;
        }
        
        .lightbox-close:hover {
            background: rgba(0,0,0,0.8);
        }
        
        .lightbox-nav {
            position: absolute;
            top: 50%;
            transform: translateY(-50%);
            color: white;
            font-size: 30px;
            font-weight: bold;
            cursor: pointer;
            padding: 15px;
            background: rgba(0,0,0,0.5);
            border-radius: 50%;
            user-select: none;
            transition: all 0.2s ease;
            width: 60px;
            height: 60px;
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 10001;
        }
        
        .lightbox-nav:hover {
            background: rgba(0,0,0,0.8);
        }
        
        .lightbox-prev {
            left: 30px;
        }
        
        .lightbox-next {
            /* 相对于图片显示区域的右侧，确保不被侧边栏挡住 */
            right: calc(350px + 30px); /* 侧边栏宽度 + 边距 */
        }
        
        .lightbox-zoom-controls {
            position: absolute;
            bottom: 30px;
            left: calc((100vw - 350px) / 2); /* 图片显示区域的中心 */
            transform: translateX(-50%);
            display: flex;
            gap: 10px;
            background: rgba(0,0,0,0.7);
            padding: 10px 15px;
            border-radius: 25px;
        }
        
        .lightbox-zoom-btn {
            background: rgba(255,255,255,0.1);
            border: none;
            color: white;
            width: 40px;
            height: 40px;
            border-radius: 50%;
            cursor: pointer;
            font-size: 18px;
            display: flex;
            align-items: center;
            justify-content: center;
            transition: all 0.2s ease;
        }
        
        .lightbox-zoom-btn:hover {
            background: rgba(255,255,255,0.2);
        }
        
        .lightbox-zoom-info {
            color: white;
            font-size: 14px;
            margin: 0 10px;
            display: flex;
            align-items: center;
            min-width: 50px;
            justify-content: center;
        }
        
        .lightbox-info {
            position: absolute;
            bottom: 20px;
            left: 30px;
            color: white;
            background: rgba(0,0,0,0.7);
            padding: 10px 20px;
            border-radius: 20px;
            font-size: 14px;
        }
        
        #no-results {
            text-align: center;
            padding: 60px;
            color: #888;
            background: var(--card-background-color);
            border-radius: 12px;
            box-shadow: var(--shadow);
        }
        
        .hidden {
            display: none !important;
        }
        
        /* 滚动条美化 */
        .sidebar::-webkit-scrollbar,
        .filter-list::-webkit-scrollbar {
            width: 6px;
        }
        
        .sidebar::-webkit-scrollbar-track,
        .filter-list::-webkit-scrollbar-track {
            background: #f1f1f1;
            border-radius: 3px;
        }
        
        .sidebar::-webkit-scrollbar-thumb,
        .filter-list::-webkit-scrollbar-thumb {
            background: #c1c1c1;
            border-radius: 3px;
        }
        
        .sidebar::-webkit-scrollbar-thumb:hover,
        .filter-list::-webkit-scrollbar-thumb:hover {
            background: #a8a8a8;
        }
        
        @media (max-width: 768px) {
            .container {
                flex-direction: column;
                padding: 0 10px;
                gap: 15px;
            }
            
            .sidebar {
                width: 100%;
                position: static;
                max-height: none;
                order: 2;
            }
            
            .main-content {
                order: 1;
            }
            
            .post-type-tabs {
                gap: 1px;
                padding: 3px;
            }
            
            .post-type-tab {
                padding: 10px 16px;
                font-size: 13px;
            }
            
            .post-images {
                grid-template-columns: 1fr 1fr !important;
                gap: 6px;
            }
            
            .post-images.single-image {
                grid-template-columns: 1fr !important;
            }
            
            .post-image-item {
                height: 120px !important;
            }
            
            .post-images.single-image .post-image-item {
                height: 250px !important;
            }
            
            .gallery-grid {
                grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
                gap: 10px;
            }
            
            .gallery-item-info {
                padding: 10px 6px 6px;
                font-size: 0.7em;
            }
            
            .post-header {
                padding: 15px 20px;
                flex-direction: column;
                align-items: flex-start;
                gap: 10px;
            }
            
            .post-content {
                padding: 20px;
                font-size: 1em;
            }
            
            .post-stats {
                padding: 12px 20px;
                gap: 15px;
                flex-wrap: wrap;
            }
            
            .header {
                padding: 20px 15px;
            }
            
            .header h1 {
                font-size: 1.5em;
            }
            
            .main-tabs {
                margin: 0 10px 15px 10px;
                padding: 3px;
            }
            
            .tab-button {
                padding: 10px 16px;
                font-size: 14px;
            }
            
            .lightbox-nav {
                font-size: 24px;
                padding: 8px;
            }
            
            .lightbox-prev {
                left: 15px;
            }
            
            .lightbox-next {
                right: 15px;
            }
            
            .lightbox-close {
                font-size: 30px;
                top: 15px;
                right: 20px; /* 移动端关闭按钮位置正常 */
            }
            
            .back-to-top {
                bottom: 80px;
                right: 20px;
                width: 45px;
                height: 45px;
                font-size: 18px;
            }
            
            .timeline-toggle {
                right: 20px;
                top: 35%;
                width: 35px;
                height: 35px;
                font-size: 14px;
            }
            
            .timeline {
                right: 70px;
                top: 35%;
                width: 160px;
                height: 50vh;
                padding: 15px;
            }
            
            .timeline-header {
                font-size: 12px;
            }
            
            .timeline-tooltip {
                right: 180px;
                font-size: 11px;
            }
            
            .lightbox-sidebar {
                position: fixed;
                bottom: 0;
                right: 0;
                left: 0;
                top: auto;
                width: 100%;
                height: 40vh;
                border-left: none;
                border-top: 1px solid rgba(255,255,255,0.1);
                padding: 15px;
                font-size: 14px;
            }
            
            .lightbox-container {
                max-width: 100vw;
                margin-right: 0; /* 移动端取消右边距 */
                margin-bottom: 40vh; /* 为底部侧边栏留空间 */
            }
            
            .lightbox-content {
                max-width: 90vw;
                max-height: 50vh;
            }
            
            .lightbox-next {
                right: 15px; /* 移动端重置为正常位置 */
            }
            
            .lightbox-zoom-controls {
                bottom: 45vh;
                left: 50%; /* 移动端恢复正常居中 */
                transform: translateX(-50%) scale(0.9);
            }
            
            .lightbox-zoom-btn {
                width: 35px;
                height: 35px;
                font-size: 16px;
            }
            
            .lightbox-info {
                bottom: 42vh;
                left: 20px;
                font-size: 12px;
            }
        }
        
        /* 九宫格图片样式 */
        .post-images {
            margin: 20px 0;
            display: grid;
            gap: 8px;
            border-radius: 8px;
            overflow: hidden;
        }
        
        .post-images.single-image {
            grid-template-columns: 1fr;
            max-width: 500px;
        }
        
        .post-images.two-images {
            grid-template-columns: 1fr 1fr;
        }
        
        .post-images.three-images {
            grid-template-columns: 1fr 1fr 1fr;
        }
        
        .post-images.four-images {
            grid-template-columns: 1fr 1fr;
            grid-template-rows: 1fr 1fr;
        }
        
        .post-images.many-images {
            grid-template-columns: repeat(3, 1fr);
        }
        
        .post-image-item {
            width: 100%;
            cursor: pointer;
            transition: all 0.3s ease;
            border-radius: 4px;
            display: block;
            object-fit: cover;
        }
        
        /* 多张图片时显示为正方形 */
        .post-images:not(.single-image) .post-image-item {
            height: 0;
            padding-bottom: 100%; /* 1:1 aspect ratio */
            position: relative;
            background-size: cover;
            background-position: center;
            background-repeat: no-repeat;
        }
        
        /* 单张图片保持原图比例 */
        .post-images.single-image .post-image-item {
            height: auto;
            max-height: 400px;
            max-width: 100%;
            object-fit: contain;
            padding-bottom: 0;
        }
        
        .post-image-item:hover {
            transform: scale(1.02);
            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        }
        
        .post-image-item:active {
            transform: scale(0.98);
        }
        
        .gallery-grid {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
            gap: 15px;
            padding: 20px;
        }
        
        .gallery-item {
            position: relative;
            cursor: pointer;
            border-radius: 8px;
            overflow: hidden;
            transition: transform 0.2s ease;
            box-shadow: 0 2px 8px rgba(0,0,0,0.1);
        }
        
        .gallery-item:hover {
            transform: translateY(-2px);
            box-shadow: 0 4px 16px rgba(0,0,0,0.15);
        }
        
        .gallery-item img {
            width: 100%;
            height: 200px;
            object-fit: cover;
            display: block;
        }
        
        .gallery-item-info {
            position: absolute;
            bottom: 0;
            left: 0;
            right: 0;
            background: linear-gradient(transparent, rgba(0,0,0,0.7));
            color: white;
            padding: 20px 12px 12px;
            transform: translateY(100%);
            transition: transform 0.3s ease;
        }
        
        .gallery-container {
            max-width: 1200px;
            margin: 0 auto;
            padding: 20px;
        }
        
        .gallery-stats {
            text-align: center;
            margin-bottom: 30px;
            padding: 20px;
            background: var(--card-background-color);
            border-radius: 12px;
            box-shadow: var(--shadow);
        }
        
        .gallery-stats h3 {
            color: var(--primary-color);
            margin: 0 0 10px 0;
        }
        
        .gallery-stats p {
            color: var(--subtle-text-color);
            margin: 0;
        }
        
        .main-content {
            flex-grow: 1;
        }
        
        .stats-sidebar {
            min-width: 240px;
            width: 240px;
            flex-shrink: 0;
            background: var(--card-background-color);
            border-radius: 12px;
            padding: 20px;
            height: fit-content;
            max-height: 85vh;
            overflow-y: auto;
            position: sticky;
            top: 20px;
            box-shadow: var(--shadow);
        }
        
        .stats-sidebar h3 {
            margin: 0 0 20px 0;
            color: var(--primary-color);
            font-size: 1.1em;
            text-align: center;
            padding-bottom: 10px;
            border-bottom: 2px solid var(--border-color);
        }
        
        .dynamic-stats .stats-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 10px;
            margin-bottom: 20px;
        }
        
        .dynamic-stats .stat-card {
            background: linear-gradient(135deg, var(--primary-color-light), rgba(255,255,255,0.8));
            border-radius: 8px;
            padding: 12px 8px;
            text-align: center;
            border: 2px solid transparent;
            transition: all 0.3s ease;
            position: relative;
            overflow: hidden;
            min-height: 70px;
            display: flex;
            flex-direction: column;
            justify-content: center;
        }
        
        .dynamic-stats .stat-card:hover {
            border-color: var(--primary-color);
            transform: translateY(-2px);
            box-shadow: 0 6px 20px rgba(106, 90, 205, 0.15);
        }
        
        .dynamic-stats .stat-card::before {
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            height: 3px;
            background: linear-gradient(90deg, var(--primary-color), #8a7bd6);
            border-radius: 8px 8px 0 0;
        }
        
        .dynamic-stats .stat-number {
            font-size: 1.6em;
            font-weight: 700;
            color: var(--primary-color);
            margin-bottom: 4px;
            display: block;
        }
        
        .dynamic-stats .stat-label {
            font-size: 0.8em;
            color: var(--subtle-text-color);
            font-weight: 500;
            line-height: 1.2;
        }
        
        .dynamic-stats .engagement-stats {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 8px;
            margin-top: 15px;
            padding-top: 15px;
            border-top: 1px solid var(--border-color);
        }
        
        .dynamic-stats .engagement-item {
            text-align: center;
            padding: 10px 8px;
            background: rgba(255,255,255,0.7);
            border-radius: 6px;
            border: 1px solid var(--border-color);
            transition: all 0.2s ease;
        }
        
        .dynamic-stats .engagement-item:hover {
            background: rgba(255,255,255,0.9);
            border-color: var(--primary-color);
        }
        
        .dynamic-stats .engagement-item .number {
            font-size: 1.3em;
            font-weight: 600;
            color: var(--primary-color);
            display: block;
        }
        
        .dynamic-stats .engagement-item .label {
            font-size: 0.75em;
            color: var(--subtle-text-color);
            margin-top: 3px;
        }
    </style>
</head>
<body>
    <header class="header">
        <div class="header-content">
            ${userInfo.profileImageUrl || userInfo.avatarImage || userInfo.avatar ? `
                <img class="user-avatar" src="${userInfo.profileImageUrl || userInfo.avatarImage || userInfo.avatar}" alt="${userInfo.name || username}" onerror="this.style.display='none'">
            ` : ''}
            <div class="user-info">
                <h1>${userInfo.name || username}</h1>
                <div class="user-meta">
                    <span>📅 ${now.toLocaleDateString('zh-CN')}</span>
                    ${userInfo.location && userInfo.location.length > 0 ? `<span>📍 ${userInfo.location.join(', ')}</span>` : ''}
                    <span>🔗 <a href="https://web.okjike.com/u/${username}" target="_blank" style="color: white;">@${username}</a></span>
                </div>
                ${userInfo.bio ? `<div class="user-bio">${this.formatTextWithLinks(userInfo.bio).replace(/\n/g, '<br>')}</div>` : ''}
            </div>
            <div class="download-info">
                <p>下载时间</p>
                <p><strong>${now.toLocaleString('zh-CN')}</strong></p>
                <p style="margin-top: 10px;"><a href="https://web.okjike.com/u/${username}" target="_blank" style="color: white; text-decoration: none;">查看原页面 →</a></p>
            </div>
        </div>
    </header>

    <div class="main-tabs">
        <button class="tab-button active" data-tab="posts">帖子内容</button>
        <button class="tab-button" data-tab="gallery">图片相册 (${allImages.length})</button>
    </div>

    <!-- 帖子内容Tab -->
    <div id="posts-tab" class="tab-content active">
    <div class="container">
        <aside class="sidebar">
                <h3>筛选与导航</h3>
                
                <!-- 搜索功能 -->
                <div class="search-group">
                    <h4 class="filter-title">搜索</h4>
                    <div class="search-box">
                        <input type="text" id="search-input" class="search-input" placeholder="搜索帖子内容... (多个关键字用|或｜分隔)">
                        <button class="search-clear" id="search-clear" title="清除搜索">×</button>
            </div>
                </div>
                
                <div class="filter-status" id="filter-status">显示所有帖子</div>
            <div class="filter-group">
                    <h4 class="filter-title">年份</h4>
                    <select class="filter-select" id="year-filter">
                        <option value="all">所有年份</option>
                        ${sortedYears.map(year => `<option value="${year}">${year}年</option>`).join('')}
                    </select>
            </div>
            <div class="filter-group">
                    <h4 class="filter-title">月份</h4>
                    <select class="filter-select" id="month-filter">
                        <option value="all">所有月份</option>
                        ${sortedMonths.map(month => `<option value="${month}">${month}</option>`).join('')}
                    </select>
            </div>
            <div class="filter-group">
                    <h4 class="filter-title">圈子</h4>
                    <select class="filter-select" id="topic-filter">
                        <option value="all">所有圈子</option>
                        ${sortedTopics.map(topic => `<option value="${topic}" title="${topic}">${topic}</option>`).join('')}
                    </select>
                </div>
                <div class="filter-actions">
                    <button class="clear-filters-btn" id="clear-filters">清除筛选</button>
            </div>
        </aside>
            
            <main class="main-content">
                <div class="post-type-tabs">
                    <button class="post-type-tab active" data-type="all">所有帖子</button>
                    <button class="post-type-tab" data-type="ORIGINAL_POST">原创</button>
                    <button class="post-type-tab" data-type="REPOST">转发</button>
                </div>
            <div id="posts-container">
            ${posts.map((post, index) => {
                const date = new Date(post.createdAt);
                const year = date.getFullYear();
                const yearMonth = `${year}-${(date.getMonth() + 1).toString().padStart(2, '0')}`;
                    
                    // 图片网格类名
                    let imageGridClass = '';
                    if (post.pictures && post.pictures.length > 0) {
                        if (post.pictures.length === 1) imageGridClass = 'single-image';
                        else if (post.pictures.length === 2) imageGridClass = 'two-images';
                        else if (post.pictures.length === 3) imageGridClass = 'three-images';
                        else if (post.pictures.length === 4) imageGridClass = 'four-images';
                        else imageGridClass = 'many-images';
                    }

                return `
                <div class="post" 
                     data-post-type="${post.type === 'REPOST' ? 'REPOST' : 'ORIGINAL_POST'}" 
                     data-topic="${post.topic ? post.topic.content : ''}"
                     data-year="${year}"
                     data-year-month="${yearMonth}">
                    <div class="post-header">
                        <h3>${index + 1}. ${this.formatDate(post.createdAt)}${post.user?.screenName ? ` <span style="font-size: 13px; font-weight: 500; color: #666;">· ${post.user.screenName}</span>` : ''}</h3>
                            <div class="post-badges">
                                <span class="type-badge">
                                    ${post.type === 'REPOST' ? '转发' : '原创'}
                            </span>
                                ${post.topic ? `<span class="topic-tag">${post.topic.content}</span>` : ''}
                        </div>
                    </div>
                    <div class="post-content">
                            <p>${this.formatTextWithLinks(post.content || '').replace(/\n/g, '<br>')}</p>
                        
                        ${post.repostTarget && post.repostTarget.content ? `
                            <div class="repost-content">
                                <strong>原帖内容:</strong><br>
                                    ${this.formatTextWithLinks(post.repostTarget.content).replace(/\n/g, '<br>')}
                            </div>
                        ` : ''}
                        
                        ${post.pictures && post.pictures.length > 0 ? `
                                <div class="post-images ${imageGridClass}">
                                ${post.pictures.map((pic, picIndex) => {
                                    const imgSrc = (this.downloadSettings.downloadImages && pic.localPath) ? pic.localPath : pic.picUrl;
                                        
                                        if (post.pictures.length === 1) {
                                            // 单张图片使用img标签保持原比例
                                            return `<img src="${imgSrc}" alt="图片${picIndex + 1}" loading="lazy" class="post-image-item" onclick="showLightbox('${imgSrc}', ${index}, ${picIndex})">`;
                                        } else {
                                            // 多张图片使用div+背景图实现正方形
                                            return `<div class="post-image-item" style="background-image: url('${imgSrc}')" alt="图片${picIndex + 1}" onclick="showLightbox('${imgSrc}', ${index}, ${picIndex})" title="图片${picIndex + 1}"></div>`;
                                        }
                                }).join('')}
                            </div>
                        ` : ''}
                    </div>
                    <div class="post-stats">
                            <span class="stat-item">
                                <i class="stat-icon like">
                                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" fill="currentColor"/>
                                    </svg>
                                </i>
                                ${post.likeCount || 0}
                            </span>
                            <span class="stat-item">
                                <i class="stat-icon comment">
                                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M20.864 11.778a8.655 8.655 0 0 1-.93 3.925 8.777 8.777 0 0 1-7.849 4.853 8.654 8.654 0 0 1-3.924-.93L3.15 21l1.087-5.297a8.654 8.654 0 0 1-.93-3.925A8.778 8.778 0 0 1 8.161 3.93 8.654 8.654 0 0 1 12.086 3h.516a8.757 8.757 0 0 1 8.262 8.262v.516Z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                                    </svg>
                                </i>
                                ${post.commentCount || 0}
                            </span>
                            <span class="stat-item">
                                <i class="stat-icon repost">
                                    <svg fill="none" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
                                        <path d="m17.4 3 2.7 2.7-2.7 2.7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                                        <path d="M3.9 11.1V9.3a3.6 3.6 0 0 1 3.6-3.6h12.6M6.6 21l-2.7-2.7 2.7-2.7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                                        <path d="M20.1 12.9v1.8a3.6 3.6 0 0 1-3.6 3.6H3.9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                                    </svg>
                                </i>
                                ${post.repostCount || 0}
                            </span>
                            <span class="stat-item">
                                <i class="stat-icon share">
                                    <svg fill="none" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
                                        <path fill-rule="evenodd" clip-rule="evenodd" d="M4 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm8 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm8 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" fill="currentColor"/>
                                    </svg>
                                </i>
                                ${post.shareCount || 0}
                            </span>
                        <a href="https://web.okjike.com/originalPost/${post.id}" target="_blank" class="original-post-link">查看原帖</a>
                    </div>
                </div>
            `}).join('')}
            </div>
            <div id="no-results" class="hidden">
                <h3>没有找到符合条件的帖子</h3>
            </div>
        </main>
        
        <!-- 右侧统计栏 -->
        <aside class="stats-sidebar">
            <h3>📊 数据统计</h3>
            <div class="dynamic-stats">
                <div class="stats-grid">
                    <div class="stat-card">
                        <span class="stat-number" id="stat-total-posts">${this.stats.totalPosts}</span>
                        <span class="stat-label">总帖子数</span>
                    </div>
                    <div class="stat-card">
                        <span class="stat-number" id="stat-original-posts">${this.stats.originalPosts}</span>
                        <span class="stat-label">原创帖子</span>
                    </div>
                    <div class="stat-card">
                        <span class="stat-number" id="stat-reposts">${this.stats.reposts}</span>
                        <span class="stat-label">转发帖子</span>
                    </div>
                    <div class="stat-card">
                        <span class="stat-number" id="stat-total-images">${this.stats.totalImages}</span>
                        <span class="stat-label">图片数量</span>
                    </div>
                </div>
                
                <div class="engagement-stats">
                    <div class="engagement-item">
                        <span class="number" id="stat-total-likes">${this.stats.totalLikes}</span>
                        <div class="label">总点赞</div>
                    </div>
                    <div class="engagement-item">
                        <span class="number" id="stat-total-comments">${this.stats.totalComments}</span>
                        <div class="label">总评论</div>
                    </div>
                    <div class="engagement-item">
                        <span class="number" id="stat-total-reposts">${this.stats.totalReposts}</span>
                        <div class="label">总转发</div>
                    </div>
                    <div class="engagement-item">
                        <span class="number" id="stat-total-shares">${this.stats.totalShares}</span>
                        <div class="label">总分享</div>
                    </div>
                    <div class="engagement-item">
                        <span class="number" id="stat-avg-likes">0</span>
                        <div class="label">平均点赞</div>
                    </div>
                    <div class="engagement-item">
                        <span class="number" id="stat-image-rate">0%</span>
                        <div class="label">配图率</div>
                    </div>
                </div>
            </div>
        </aside>
        </div>
    </div>

    <!-- 图片相册Tab -->
    <div id="gallery-tab" class="tab-content">
        <div class="gallery-container">
            <div class="gallery-stats">
                <h3>图片相册</h3>
                <p>共收录 ${allImages.length} 张图片，来自 ${posts.filter(p => p.pictures && p.pictures.length > 0).length} 条帖子</p>
            </div>
            <div class="gallery-grid">
                ${allImages.map((img, index) => `
                    <div class="gallery-item" onclick="showGalleryLightbox(${index})">
                        <img src="${img.src}" alt="图片${index + 1}" loading="lazy">
                        <div class="gallery-item-info">
                            <div class="gallery-item-date">${img.postDate}</div>
                            <div class="gallery-item-content">${img.postContent}</div>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
    </div>

    <!-- Lightbox -->
    <div id="lightbox" class="lightbox">
        <span class="lightbox-close" onclick="closeLightbox()">&times;</span>
        <span class="lightbox-nav lightbox-prev" onclick="prevImage()">‹</span>
        <span class="lightbox-nav lightbox-next" onclick="nextImage()">›</span>
        <div class="lightbox-container">
        <img class="lightbox-content" id="lightbox-img">
        </div>
        <div class="lightbox-sidebar" id="lightbox-sidebar">
            <div class="lightbox-post-info" id="lightbox-post-info">
                <!-- 帖子信息将在这里动态填充 -->
            </div>
        </div>
        <div class="lightbox-zoom-controls">
            <button class="lightbox-zoom-btn" onclick="zoomOut()" title="缩小">−</button>
            <span class="lightbox-zoom-info" id="zoom-info">100%</span>
            <button class="lightbox-zoom-btn" onclick="zoomIn()" title="放大">+</button>
            <button class="lightbox-zoom-btn" onclick="resetZoom()" title="重置">⌂</button>
        </div>
        <div class="lightbox-info" id="lightbox-info"></div>
    </div>

    <!-- 回到顶部按钮 -->
    <button id="back-to-top" class="back-to-top" onclick="scrollToTop()">↑</button>

    <!-- 时间轴切换按钮 -->
    <button id="timeline-toggle" class="timeline-toggle" onclick="toggleTimeline()">📅</button>

    <!-- 时间轴 -->
    <div id="timeline" class="timeline">
        <div class="timeline-header">时间导航</div>
        <div class="timeline-track">
            <div class="timeline-progress" id="timeline-progress"></div>
            <div class="timeline-thumb" id="timeline-thumb"></div>
            <div class="timeline-labels" id="timeline-labels"></div>
        </div>
        <div class="timeline-tooltip" id="timeline-tooltip"></div>
    </div>

    <script>
        // 全局变量
        const allImages = ${JSON.stringify(allImages)};
        let currentImageIndex = 0;
        let currentTab = 'posts';
        let timelineData = [];
        let isTimelineVisible = false;
        let currentZoom = 1;
        let isDragging = false;
        let startX, startY, translateX = 0, translateY = 0;

        // 初始化时间轴数据
        function initTimelineData() {
            const posts = Array.from(document.querySelectorAll('.post'));
            timelineData = posts.map((post, index) => {
                const year = parseInt(post.dataset.year);
                const yearMonth = post.dataset.yearMonth;
                const element = post;
                return { year, yearMonth, element, index };
            }).sort((a, b) => b.year - a.year || b.yearMonth.localeCompare(a.yearMonth));
            
            setupTimeline();
        }

        // 设置时间轴
        function setupTimeline() {
            const timeline = document.getElementById('timeline');
            const labels = document.getElementById('timeline-labels');
            const thumb = document.getElementById('timeline-thumb');
            const tooltip = document.getElementById('timeline-tooltip');
            
            if (!timelineData.length) return;
            
            // 创建年份标签
            const years = [...new Set(timelineData.map(item => item.year))];
            const minYear = Math.min(...years);
            const maxYear = Math.max(...years);
            const yearRange = maxYear - minYear + 1;
            
            labels.innerHTML = '';
            years.forEach(year => {
                const label = document.createElement('div');
                label.className = 'timeline-label';
                label.textContent = year + '年';
                const position = ((maxYear - year) / (yearRange - 1)) * 100;
                label.style.top = position + '%';
                label.style.transform = 'translateY(-50%)';
                labels.appendChild(label);
            });
            
            // 时间轴拖动功能
            let isDragging = false;
            
            function updateTimelinePosition(clientY) {
                const rect = timeline.querySelector('.timeline-track').getBoundingClientRect();
                const relativeY = clientY - rect.top;
                const percentage = Math.max(0, Math.min(100, (relativeY / rect.height) * 100));
                
                // 根据百分比计算对应的年月
                const targetYear = maxYear - (percentage / 100) * (maxYear - minYear);
                const targetItem = timelineData.find(item => item.year <= targetYear) || timelineData[0];
                
                if (targetItem) {
                    thumb.style.top = percentage + '%';
                    tooltip.textContent = targetItem.yearMonth;
                    tooltip.classList.add('show');
                    
                    // 滚动到对应帖子
                    targetItem.element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
            }
            
            thumb.addEventListener('mousedown', (e) => {
                isDragging = true;
                document.addEventListener('mousemove', onMouseMove);
                document.addEventListener('mouseup', onMouseUp);
                e.preventDefault();
            });
            
            timeline.querySelector('.timeline-track').addEventListener('click', (e) => {
                updateTimelinePosition(e.clientY);
            });
            
            function onMouseMove(e) {
                if (isDragging) {
                    updateTimelinePosition(e.clientY);
                }
            }
            
            function onMouseUp() {
                isDragging = false;
                tooltip.classList.remove('show');
                document.removeEventListener('mousemove', onMouseMove);
                document.removeEventListener('mouseup', onMouseUp);
            }
        }

        // 回到顶部功能
        function scrollToTop() {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        // 切换时间轴显示
        function toggleTimeline() {
            const timeline = document.getElementById('timeline');
            isTimelineVisible = !isTimelineVisible;
            timeline.classList.toggle('show', isTimelineVisible);
        }

        // 滚动监听
        function handleScroll() {
            const backToTop = document.getElementById('back-to-top');
            const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
            
            // 显示/隐藏回到顶部按钮
            if (scrollTop > window.innerHeight) {
                backToTop.classList.add('show');
            } else {
                backToTop.classList.remove('show');
            }
            
            // 更新时间轴进度
            if (timelineData.length > 0) {
                const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
                const scrollPercentage = scrollTop / scrollHeight;
                const progress = document.getElementById('timeline-progress');
                if (progress) {
                    progress.style.height = (scrollPercentage * 100) + '%';
                }
            }
        }

        // 初始化
        document.addEventListener('DOMContentLoaded', () => {
            initTimelineData();
            window.addEventListener('scroll', handleScroll);
        });

        // 如果页面已经加载完成，立即初始化
        if (document.readyState === 'complete' || document.readyState === 'interactive') {
            setTimeout(() => {
                initTimelineData();
                window.addEventListener('scroll', handleScroll);
            }, 100);
        }

        // Tab切换
        document.querySelectorAll('.tab-button').forEach(button => {
            button.addEventListener('click', () => {
                const tabName = button.dataset.tab;
                
                // 更新按钮状态
                document.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active'));
                button.classList.add('active');
                
                // 更新内容显示
                document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
                document.getElementById(tabName + '-tab').classList.add('active');
                
                currentTab = tabName;
            });
        });

        // Lightbox功能
        function showLightbox(src, postIndex, picIndex) {
        const lightbox = document.getElementById('lightbox');
            const img = document.getElementById('lightbox-img');
            const info = document.getElementById('lightbox-info');
            const sidebar = document.getElementById('lightbox-sidebar');
            const postInfo = document.getElementById('lightbox-post-info');
            
            // 重置缩放
            resetZoom();
            
            img.src = src;
            info.textContent = \`图片 \${picIndex + 1}\`;
            
            // 直接使用原始帖子数据
            const postsData = ${JSON.stringify(posts)};
            const post = postsData[postIndex];
            
            if (post) {
                const postType = post.type === 'REPOST' ? '转发' : '原创';
                
                const formatDate = (dateString) => {
                    const date = new Date(dateString);
                    return date.toLocaleString('zh-CN', {
                        year: 'numeric',
                        month: '2-digit',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit'
                    });
                };
                
                const formatTextWithLinks = (text) => {
                    if (!text) return '';
                    const urlRegex = /(https?:\\/\\/[^\\s]+)/g;
                    return text.replace(urlRegex, (url) => {
                        const cleanUrl = url.replace(/[.,;!?)]$/, '');
                        const punctuation = url.slice(cleanUrl.length);
                        let displayText;
                        try {
                            const urlObj = new URL(cleanUrl);
                            displayText = urlObj.hostname;
                            const domainMap = {
                                'web.okjike.com': '即刻', 'weibo.com': '微博', 'm.weibo.cn': '微博',
                                'github.com': 'GitHub', 'twitter.com': 'Twitter', 'x.com': 'X',
                                'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'bilibili.com': 'B站', 'zhihu.com': '知乎'
                            };
                            for (const [domain, name] of Object.entries(domainMap)) {
                                if (urlObj.hostname.includes(domain)) { displayText = name; break; }
                            }
                        } catch (e) { displayText = '链接'; }
                        return \`<a href="\${cleanUrl}" target="_blank">\${displayText}</a>\${punctuation}\`;
                    });
                };
                
                let postContentHTML = \`<div class="lightbox-post-meta">
                    <div><strong>\${postIndex + 1}. \${formatDate(post.createdAt)}</strong></div>
                    <div>类型: \${postType}</div>
                    \${post.topic ? \`<div class="lightbox-post-topic">\${post.topic.content}</div>\` : ''}
                </div>\`;
                
                if (post.content) {
                    postContentHTML += \`<div class="lightbox-post-content">
                        <div style="margin-bottom: 15px;">\${formatTextWithLinks(post.content).replace(/\\n/g, '<br>')}</div>
                    </div>\`;
                }
                
                if (post.repostTarget && post.repostTarget.content) {
                    postContentHTML += \`<div class="lightbox-post-content">
                        <div style="margin-top: 15px; padding: 15px; background: rgba(255,255,255,0.1); border-radius: 8px; border-left: 3px solid #6a5acd;">
                            <strong style="color: #9d8df1;">原帖内容:</strong><br><br>
                            \${formatTextWithLinks(post.repostTarget.content).replace(/\\n/g, '<br>')}
                        </div>
                    </div>\`;
                }
                
                if (post.linkInfo) {
                    postContentHTML += \`<div class="lightbox-post-content">
                        <div style="margin-top: 15px; padding: 10px; background: rgba(255,255,255,0.05); border-radius: 6px;">
                            <strong>🔗 分享链接:</strong> <a href="\${post.linkInfo.linkUrl}" target="_blank" style="color: #9d8df1;">\${post.linkInfo.title || '外部链接'}</a>
                        </div>
                    </div>\`;
                }
                
                if (post.urlsInText && post.urlsInText.length > 0) {
                    postContentHTML += \`<div class="lightbox-post-content">
                        <div style="margin-top: 15px;">
                            <strong>🌐 相关链接:</strong><br>
                            \${post.urlsInText.map((urlInfo, urlIndex) => 
                                \`<div style="margin-top: 5px;">• <a href="\${urlInfo.url}" target="_blank" style="color: #9d8df1;">\${urlInfo.title || \`链接\${urlIndex + 1}\`}</a></div>\`
                            ).join('')}
                        </div>
                    </div>\`;
                }
                
                postContentHTML += \`<div class="lightbox-post-stats">
                    <div style="display: flex; gap: 20px; margin-top: 20px; padding-top: 15px; border-top: 1px solid rgba(255,255,255,0.1);">
                        <span>👍 \${post.likeCount || 0}</span>
                        <span>💬 \${post.commentCount || 0}</span>
                        <span>🔄 \${post.repostCount || 0}</span>
                        <span>📤 \${post.shareCount || 0}</span>
                    </div>
                    <div style="margin-top: 10px;">
                        <a href="https://web.okjike.com/originalPost/\${post.id}" target="_blank" style="color: #9d8df1; font-size: 13px;">查看原帖 →</a>
                    </div>
                </div>\`;
                
                postInfo.innerHTML = postContentHTML;
            }
            
            lightbox.classList.add('show');
            currentImageIndex = allImages.findIndex(imgData => imgData.src === src);
            setupImageDrag();
        }

        function showGalleryLightbox(index) {
            const img = allImages[index];
            const lightbox = document.getElementById('lightbox');
          const lightboxImg = document.getElementById('lightbox-img');
            const info = document.getElementById('lightbox-info');
            const postInfo = document.getElementById('lightbox-post-info');
            
            // 重置缩放
            resetZoom();
            
            lightboxImg.src = img.src;
            info.innerHTML = \`第 \${index + 1} / \${allImages.length} 张图片\`;
            
            // 尝试找到对应的帖子数据
            const postsData = ${JSON.stringify(posts)};
            const post = postsData[img.postIndex];
            
            if (post) {
                // 使用完整的帖子数据显示
                const postType = post.type === 'REPOST' ? '转发' : '原创';
                const formatDate = (dateString) => {
                    const date = new Date(dateString);
                    return date.toLocaleString('zh-CN', {
                        year: 'numeric',
                        month: '2-digit',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit'
                    });
                };
                
                const formatTextWithLinks = (text) => {
                    if (!text) return '';
                    const urlRegex = /(https?:\\/\\/[^\\s]+)/g;
                    return text.replace(urlRegex, (url) => {
                        const cleanUrl = url.replace(/[.,;!?)]$/, '');
                        const punctuation = url.slice(cleanUrl.length);
                        let displayText;
                        try {
                            const urlObj = new URL(cleanUrl);
                            displayText = urlObj.hostname;
                            const domainMap = {
                                'web.okjike.com': '即刻', 'weibo.com': '微博', 'm.weibo.cn': '微博',
                                'github.com': 'GitHub', 'twitter.com': 'Twitter', 'x.com': 'X',
                                'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'bilibili.com': 'B站', 'zhihu.com': '知乎'
                            };
                            for (const [domain, name] of Object.entries(domainMap)) {
                                if (urlObj.hostname.includes(domain)) { displayText = name; break; }
                            }
                        } catch (e) { displayText = '链接'; }
                        return \`<a href="\${cleanUrl}" target="_blank">\${displayText}</a>\${punctuation}\`;
                    });
                };
                
                let postContentHTML = \`<div class="lightbox-post-meta">
                    <div><strong>\${img.postIndex + 1}. \${formatDate(post.createdAt)}</strong></div>
                    <div>类型: \${postType}</div>
                    \${post.topic ? \`<div class="lightbox-post-topic">\${post.topic.content}</div>\` : ''}
                </div>\`;
                
                if (post.content) {
                    postContentHTML += \`<div class="lightbox-post-content">
                        <div style="margin-bottom: 15px;">\${formatTextWithLinks(post.content).replace(/\\n/g, '<br>')}</div>
                    </div>\`;
                }
                
                if (post.repostTarget && post.repostTarget.content) {
                    postContentHTML += \`<div class="lightbox-post-content">
                        <div style="margin-top: 15px; padding: 15px; background: rgba(255,255,255,0.1); border-radius: 8px; border-left: 3px solid #6a5acd;">
                            <strong style="color: #9d8df1;">原帖内容:</strong><br><br>
                            \${formatTextWithLinks(post.repostTarget.content).replace(/\\n/g, '<br>')}
                        </div>
                    </div>\`;
                }
                
                if (post.linkInfo) {
                    postContentHTML += \`<div class="lightbox-post-content">
                        <div style="margin-top: 15px; padding: 10px; background: rgba(255,255,255,0.05); border-radius: 6px;">
                            <strong>🔗 分享链接:</strong> <a href="\${post.linkInfo.linkUrl}" target="_blank" style="color: #9d8df1;">\${post.linkInfo.title || '外部链接'}</a>
                        </div>
                    </div>\`;
                }
                
                if (post.urlsInText && post.urlsInText.length > 0) {
                    postContentHTML += \`<div class="lightbox-post-content">
                        <div style="margin-top: 15px;">
                            <strong>🌐 相关链接:</strong><br>
                            \${post.urlsInText.map((urlInfo, urlIndex) => 
                                \`<div style="margin-top: 5px;">• <a href="\${urlInfo.url}" target="_blank" style="color: #9d8df1;">\${urlInfo.title || \`链接\${urlIndex + 1}\`}</a></div>\`
                            ).join('')}
                        </div>
                    </div>\`;
                }
                
                postContentHTML += \`<div class="lightbox-post-stats">
                    <div style="display: flex; gap: 20px; margin-top: 20px; padding-top: 15px; border-top: 1px solid rgba(255,255,255,0.1);">
                        <span>👍 \${post.likeCount || 0}</span>
                        <span>💬 \${post.commentCount || 0}</span>
                        <span>🔄 \${post.repostCount || 0}</span>
                        <span>📤 \${post.shareCount || 0}</span>
                    </div>
                    <div style="margin-top: 10px;">
                        <a href="https://web.okjike.com/originalPost/\${post.id}" target="_blank" style="color: #9d8df1; font-size: 13px;">查看原帖 →</a>
                    </div>
                </div>\`;
                
                postInfo.innerHTML = postContentHTML;
            } else {
                // 后备显示方式（如果找不到帖子数据）
                postInfo.innerHTML = \`
                    <div class="lightbox-post-meta">
                        <div><strong>\${img.postDate}</strong></div>
                        <div>来自图片相册</div>
                    </div>
                    <div class="lightbox-post-content">
                        \${img.postContent || '无文字内容'}
                    </div>
                \`;
            }
            
            lightbox.classList.add('show');
            currentImageIndex = index;
            
            // 绑定图片拖拽事件
            setupImageDrag();
        }

        function closeLightbox() {
            document.getElementById('lightbox').classList.remove('show');
            resetZoom();
        }

        function prevImage() {
            if (allImages.length === 0) return;
            currentImageIndex = (currentImageIndex - 1 + allImages.length) % allImages.length;
            updateLightboxImage();
        }

        function nextImage() {
            if (allImages.length === 0) return;
            currentImageIndex = (currentImageIndex + 1) % allImages.length;
            updateLightboxImage();
        }

        function updateLightboxImage() {
            const img = allImages[currentImageIndex];
            const lightboxImg = document.getElementById('lightbox-img');
            const info = document.getElementById('lightbox-info');
            const postInfo = document.getElementById('lightbox-post-info');
            
            // 重置缩放和位置
            resetZoom();
            
            lightboxImg.src = img.src;
            info.innerHTML = \`第 \${currentImageIndex + 1} / \${allImages.length} 张图片\`;
            
            // 尝试找到对应的帖子数据
            const postsData = ${JSON.stringify(posts)};
            const post = postsData[img.postIndex];
            
            if (post) {
                // 使用完整的帖子数据显示
                const postType = post.type === 'REPOST' ? '转发' : '原创';
                const formatDate = (dateString) => {
                    const date = new Date(dateString);
                    return date.toLocaleString('zh-CN', {
                        year: 'numeric',
                        month: '2-digit',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit'
                    });
                };
                
                const formatTextWithLinks = (text) => {
                    if (!text) return '';
                    const urlRegex = /(https?:\\/\\/[^\\s]+)/g;
                    return text.replace(urlRegex, (url) => {
                        const cleanUrl = url.replace(/[.,;!?)]$/, '');
                        const punctuation = url.slice(cleanUrl.length);
                        let displayText;
                        try {
                            const urlObj = new URL(cleanUrl);
                            displayText = urlObj.hostname;
                            const domainMap = {
                                'web.okjike.com': '即刻', 'weibo.com': '微博', 'm.weibo.cn': '微博',
                                'github.com': 'GitHub', 'twitter.com': 'Twitter', 'x.com': 'X',
                                'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'bilibili.com': 'B站', 'zhihu.com': '知乎'
                            };
                            for (const [domain, name] of Object.entries(domainMap)) {
                                if (urlObj.hostname.includes(domain)) { displayText = name; break; }
                            }
                        } catch (e) { displayText = '链接'; }
                        return \`<a href="\${cleanUrl}" target="_blank">\${displayText}</a>\${punctuation}\`;
                    });
                };
                
                let postContentHTML = \`<div class="lightbox-post-meta">
                    <div><strong>\${img.postIndex + 1}. \${formatDate(post.createdAt)}</strong></div>
                    <div>类型: \${postType}</div>
                    \${post.topic ? \`<div class="lightbox-post-topic">\${post.topic.content}</div>\` : ''}
                </div>\`;
                
                if (post.content) {
                    postContentHTML += \`<div class="lightbox-post-content">
                        <div style="margin-bottom: 15px;">\${formatTextWithLinks(post.content).replace(/\\n/g, '<br>')}</div>
                    </div>\`;
                }
                
                if (post.repostTarget && post.repostTarget.content) {
                    postContentHTML += \`<div class="lightbox-post-content">
                        <div style="margin-top: 15px; padding: 15px; background: rgba(255,255,255,0.1); border-radius: 8px; border-left: 3px solid #6a5acd;">
                            <strong style="color: #9d8df1;">原帖内容:</strong><br><br>
                            \${formatTextWithLinks(post.repostTarget.content).replace(/\\n/g, '<br>')}
                        </div>
                    </div>\`;
                }
                
                if (post.linkInfo) {
                    postContentHTML += \`<div class="lightbox-post-content">
                        <div style="margin-top: 15px; padding: 10px; background: rgba(255,255,255,0.05); border-radius: 6px;">
                            <strong>🔗 分享链接:</strong> <a href="\${post.linkInfo.linkUrl}" target="_blank" style="color: #9d8df1;">\${post.linkInfo.title || '外部链接'}</a>
                        </div>
                    </div>\`;
                }
                
                if (post.urlsInText && post.urlsInText.length > 0) {
                    postContentHTML += \`<div class="lightbox-post-content">
                        <div style="margin-top: 15px;">
                            <strong>🌐 相关链接:</strong><br>
                            \${post.urlsInText.map((urlInfo, urlIndex) => 
                                \`<div style="margin-top: 5px;">• <a href="\${urlInfo.url}" target="_blank" style="color: #9d8df1;">\${urlInfo.title || \`链接\${urlIndex + 1}\`}</a></div>\`
                            ).join('')}
                        </div>
                    </div>\`;
                }
                
                postContentHTML += \`<div class="lightbox-post-stats">
                    <div style="display: flex; gap: 20px; margin-top: 20px; padding-top: 15px; border-top: 1px solid rgba(255,255,255,0.1);">
                        <span>👍 \${post.likeCount || 0}</span>
                        <span>💬 \${post.commentCount || 0}</span>
                        <span>🔄 \${post.repostCount || 0}</span>
                        <span>📤 \${post.shareCount || 0}</span>
                    </div>
                    <div style="margin-top: 10px;">
                        <a href="https://web.okjike.com/originalPost/\${post.id}" target="_blank" style="color: #9d8df1; font-size: 13px;">查看原帖 →</a>
                    </div>
                </div>\`;
                
                postInfo.innerHTML = postContentHTML;
            } else {
                // 后备显示方式（如果找不到帖子数据）
                postInfo.innerHTML = \`
                    <div class="lightbox-post-meta">
                        <div><strong>\${img.postDate}</strong></div>
                        <div>来自图片相册</div>
                    </div>
                    <div class="lightbox-post-content">
                        \${img.postContent || '无文字内容'}
                    </div>
                \`;
            }
            
            // 重新绑定拖拽事件
            setupImageDrag();
        }

        // 图片缩放功能
        function zoomIn() {
            currentZoom = Math.min(currentZoom * 1.2, 5);
            updateImageTransform();
        }

        function zoomOut() {
            currentZoom = Math.max(currentZoom / 1.2, 0.2);
            updateImageTransform();
        }

        function resetZoom() {
            currentZoom = 1;
            translateX = 0;
            translateY = 0;
            updateImageTransform();
        }

        function updateImageTransform() {
            const img = document.getElementById('lightbox-img');
            const zoomInfo = document.getElementById('zoom-info');
            
            img.style.transform = \`scale(\${currentZoom}) translate(\${translateX}px, \${translateY}px)\`;
            zoomInfo.textContent = Math.round(currentZoom * 100) + '%';
        }

        // 图片拖拽功能
        function setupImageDrag() {
            const img = document.getElementById('lightbox-img');
            
            img.onmousedown = startDrag;
            img.ontouchstart = startDrag;
        }

        function startDrag(e) {
            if (currentZoom <= 1) return; // 只有放大时才能拖拽
            
            isDragging = true;
            const img = document.getElementById('lightbox-img');
            img.classList.add('grabbing');
            
            const clientX = e.clientX || (e.touches && e.touches[0].clientX);
            const clientY = e.clientY || (e.touches && e.touches[0].clientY);
            
            startX = clientX - translateX;
            startY = clientY - translateY;
            
            document.addEventListener('mousemove', drag);
            document.addEventListener('mouseup', endDrag);
            document.addEventListener('touchmove', drag);
            document.addEventListener('touchend', endDrag);
            
            e.preventDefault();
        }

        function drag(e) {
            if (!isDragging) return;
            
            const clientX = e.clientX || (e.touches && e.touches[0].clientX);
            const clientY = e.clientY || (e.touches && e.touches[0].clientY);
            
            translateX = clientX - startX;
            translateY = clientY - startY;
            
            updateImageTransform();
            e.preventDefault();
        }

        function endDrag() {
            isDragging = false;
            const img = document.getElementById('lightbox-img');
            img.classList.remove('grabbing');
            
            document.removeEventListener('mousemove', drag);
            document.removeEventListener('mouseup', endDrag);
            document.removeEventListener('touchmove', drag);
            document.removeEventListener('touchend', endDrag);
        }

        // 帖子筛选功能
        const filters = { type: 'all', year: 'all', month: 'all', topic: 'all', search: '' };
        const postsContainer = document.getElementById('posts-container');
        const allPosts = Array.from(postsContainer.children);
        const noResultsEl = document.getElementById('no-results');
        const filterStatusEl = document.getElementById('filter-status');
        const searchInput = document.getElementById('search-input');
        const searchClear = document.getElementById('search-clear');

        function updateFilterStatus(visibleCount = null, totalCount = null) {
            const activeFilters = [];
            
            if (filters.search) {
                const searchTerms = filters.search.toLowerCase().split(/[|｜]/).map(term => term.trim()).filter(term => term.length > 0);
                if (searchTerms.length > 1) {
                    activeFilters.push(\`搜索: \${searchTerms.length}个关键字\`);
                } else {
                    activeFilters.push(\`搜索: "\${filters.search}"\`);
                }
            }
            if (filters.type !== 'all') {
                const typeText = filters.type === 'ORIGINAL_POST' ? '原创' : '转发';
                activeFilters.push(typeText);
            }
            if (filters.year !== 'all') {
                activeFilters.push(filters.year + '年');
            }
            if (filters.month !== 'all') {
                activeFilters.push(filters.month);
            }
            if (filters.topic !== 'all') {
                activeFilters.push(filters.topic);
            }
            
            // 计算统计信息
            const currentVisibleCount = visibleCount !== null ? visibleCount : allPosts.length;
            const currentTotalCount = totalCount !== null ? totalCount : allPosts.length;
            
            let statusText = '';
            if (activeFilters.length === 0) {
                statusText = \`显示所有帖子 (<strong>\${currentTotalCount}</strong>条)\`;
                filterStatusEl.style.display = 'block';
            } else {
                const filterText = activeFilters.join(' | ');
                statusText = \`筛选条件: \${filterText}\\n显示 <strong>\${currentVisibleCount}</strong> / <strong>\${currentTotalCount}</strong> 条帖子\`;
                filterStatusEl.style.display = 'block';
            }
            
            filterStatusEl.innerHTML = statusText.replace(/\\n/g, '<br>');
        }

        // 动态更新统计数据
        function updateDynamicStats(visiblePosts) {
            const stats = {
                totalPosts: 0,
                originalPosts: 0,
                reposts: 0,
                totalLikes: 0,
                totalComments: 0,
                totalReposts: 0,
                totalShares: 0,
                totalImages: 0
            };
            
            visiblePosts.forEach(post => {
                stats.totalPosts++;
                
                // 从帖子数据属性中获取统计信息
                const postType = post.dataset.postType;
                if (postType === 'REPOST') {
                    stats.reposts++;
                } else {
                    stats.originalPosts++;
                }
                
                // 从帖子中提取互动数据
                const likeCount = parseInt(post.querySelector('.stat-item .like')?.parentElement?.textContent?.trim() || 0);
                const commentCount = parseInt(post.querySelector('.stat-item .comment')?.parentElement?.textContent?.trim() || 0);
                const repostCount = parseInt(post.querySelector('.stat-item .repost')?.parentElement?.textContent?.trim() || 0);
                const shareCount = parseInt(post.querySelector('.stat-item .share')?.parentElement?.textContent?.trim() || 0);
                
                stats.totalLikes += likeCount;
                stats.totalComments += commentCount;
                stats.totalReposts += repostCount;
                stats.totalShares += shareCount;
                
                // 计算图片数量
                const images = post.querySelectorAll('.post-image-item');
                stats.totalImages += images.length;
            });
            
            // 更新DOM元素
            document.getElementById('stat-total-posts').textContent = stats.totalPosts;
            document.getElementById('stat-original-posts').textContent = stats.originalPosts;
            document.getElementById('stat-reposts').textContent = stats.reposts;
            document.getElementById('stat-total-images').textContent = stats.totalImages;
            document.getElementById('stat-total-likes').textContent = stats.totalLikes;
            document.getElementById('stat-total-comments').textContent = stats.totalComments;
            document.getElementById('stat-total-reposts').textContent = stats.totalReposts;
            document.getElementById('stat-total-shares').textContent = stats.totalShares;
            
            // 计算平均值和百分比
            const avgLikes = stats.totalPosts > 0 ? Math.round(stats.totalLikes / stats.totalPosts) : 0;
            const imageRate = stats.totalPosts > 0 ? Math.round((stats.totalImages / stats.totalPosts) * 100) : 0;
            
            document.getElementById('stat-avg-likes').textContent = avgLikes;
            document.getElementById('stat-image-rate').textContent = imageRate + '%';
        }

        function applyFilters() {
            let visibleCount = 0;
            const totalCount = allPosts.length;
            const visiblePosts = [];
            
            allPosts.forEach(post => {
                const typeMatch = filters.type === 'all' || post.dataset.postType === filters.type;
                const yearMatch = filters.year === 'all' || post.dataset.year === filters.year;
                const monthMatch = filters.month === 'all' || post.dataset.yearMonth === filters.month;
                const topicMatch = filters.topic === 'all' || post.dataset.topic === filters.topic;

                // 搜索匹配 - 支持多个关键字用|或｜分隔
                let searchMatch = true;
                if (filters.search) {
                    const searchTerms = filters.search.toLowerCase().split(/[|｜]/).map(term => term.trim()).filter(term => term.length > 0);
                    const postContent = post.textContent.toLowerCase();
                    
                    // 只要有一个关键字匹配就算匹配成功
                    searchMatch = searchTerms.some(term => postContent.includes(term));
                }

                if (typeMatch && yearMatch && monthMatch && topicMatch && searchMatch) {
                    post.classList.remove('hidden');
                    visibleCount++;
                    visiblePosts.push(post);
                } else {
                    post.classList.add('hidden');
                }
            });
            
            noResultsEl.classList.toggle('hidden', visibleCount > 0);
            updateFilterStatus(visibleCount, totalCount);
            
            // 更新动态统计数据
            updateDynamicStats(visiblePosts);
        }

        function clearAllFilters() {
            // 重置所有筛选器
            filters.type = 'all';
            filters.year = 'all';
            filters.month = 'all';
            filters.topic = 'all';
            filters.search = '';
            
            // 重置搜索框
            searchInput.value = '';
            searchClear.classList.remove('show');
            
            // 重置帖子类型标签
            document.querySelectorAll('.post-type-tab').forEach(tab => {
                tab.classList.toggle('active', tab.dataset.type === 'all');
            });
            
            // 重置下拉选择器
            const yearSelect = document.getElementById('year-filter');
            const monthSelect = document.getElementById('month-filter');
            const topicSelect = document.getElementById('topic-filter');
            
            if (yearSelect) yearSelect.value = 'all';
            if (monthSelect) monthSelect.value = 'all';
            if (topicSelect) topicSelect.value = 'all';
            
            // 应用筛选
            applyFilters();
        }

        // 搜索功能
        if (searchInput && searchClear) {
            searchInput.addEventListener('input', (e) => {
                const searchTerm = e.target.value.trim();
                filters.search = searchTerm;
                
                // 显示/隐藏清除按钮
                searchClear.classList.toggle('show', searchTerm.length > 0);
                
                // 应用筛选
                applyFilters();
            });
            
            searchClear.addEventListener('click', () => {
                searchInput.value = '';
                filters.search = '';
                searchClear.classList.remove('show');
                applyFilters();
                searchInput.focus();
            });
        }

        function setupFilter(filterId) {
            const filterElement = document.getElementById(filterId);
            if (!filterElement) return;
            
            const filterType = filterId.split('-')[0];

            // 下拉选择器事件
            if (filterElement.tagName === 'SELECT') {
                filterElement.addEventListener('change', (e) => {
                    const filterValue = e.target.value;
                filters[filterType] = filterValue;

                if(filterType === 'month' && filterValue !== 'all') {
                        const yearSelect = document.getElementById('year-filter');
                        if (yearSelect) yearSelect.value = 'all';
                    filters.year = 'all';
                }
                if(filterType === 'year' && filterValue !== 'all') {
                        const monthSelect = document.getElementById('month-filter');
                        if (monthSelect) monthSelect.value = 'all';
                    filters.month = 'all';
                }

                applyFilters();
            });
            }
        }

        // 帖子类型标签页切换
        document.querySelectorAll('.post-type-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                const postType = tab.dataset.type;
                
                // 更新标签页状态
                document.querySelectorAll('.post-type-tab').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                
                // 更新筛选条件
                filters.type = postType;
                applyFilters();
            });
        });
        
        // 清除筛选按钮事件
        const clearFiltersBtn = document.getElementById('clear-filters');
        if (clearFiltersBtn) {
            clearFiltersBtn.addEventListener('click', clearAllFilters);
        }
        
        // 初始化筛选器
        setupFilter('year-filter');
        setupFilter('month-filter');
        setupFilter('topic-filter');

        // 初始化筛选状态
        updateFilterStatus(allPosts.length, allPosts.length);
        
        // 初始化动态统计数据
        updateDynamicStats(allPosts);

        // 键盘控制
        document.addEventListener('keydown', (e) => {
            const lightbox = document.getElementById('lightbox');
            if (!lightbox.classList.contains('show')) return;
            
            switch(e.key) {
                case 'Escape':
                    closeLightbox();
                    break;
                case 'ArrowLeft':
                    prevImage();
                    break;
                case 'ArrowRight':
                    nextImage();
                    break;
                case '+':
                case '=':
                    zoomIn();
                    e.preventDefault();
                    break;
                case '-':
                    zoomOut();
                    e.preventDefault();
                    break;
                case '0':
                    resetZoom();
                    e.preventDefault();
                    break;
            }
        });

        // 鼠标滚轮缩放
        document.addEventListener('wheel', (e) => {
            const lightbox = document.getElementById('lightbox');
            if (!lightbox.classList.contains('show')) return;
            
            if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                if (e.deltaY < 0) {
                    zoomIn();
                } else {
                    zoomOut();
                }
            }
        }, { passive: false });
    </script>
</body>
</html>`;

    return html;
  }

  // 下载HTML文件
  downloadHTMLFile(htmlContent, username, userInfo) {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const { htmlFileName: fileName } = this.buildArchiveFileNames(username, userInfo, dateStr);

    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    console.log(`HTML文件下载完成: ${fileName}`);
  }

  // 下载markdown文件（单独使用）
  downloadMarkdownFile(markdown, username, userInfo) {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const { markdownFileName: fileName } = this.buildArchiveFileNames(username, userInfo, dateStr);

    // 创建并下载markdown文件
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    console.log(`Markdown文件下载完成: ${fileName}`);
  }

  // 检测当前是否在个人主页（支持 /u/<uid> 及其动态/相册/收藏/圈子 Tab，排除帖子详情页）
  static isUserProfilePage() {
    const pathname = window.location.pathname || '';
    if (/^\/u\/[^/]+\/post\//.test(pathname)) return false;
    return /^\/u\/[^/]+(\/(gallery|collection|topic))?\/?$/.test(pathname);
  }

  // 检测当前是否在个人主页的“我的收藏” Tab
  static isCollectionPage() {
    return /^\/u\/[^/]+\/collection\/?$/.test(window.location.pathname || '');
  }

  // 从URL获取用户名
  static getUsernameFromUrl() {
    const match = window.location.pathname.match(/\/u\/([^\/]+)/);
    return match ? match[1] : null;
  }

  // 格式化文本中的链接
  formatTextWithLinks(text) {
    if (!text) return '';
    
    // 匹配HTTP(S)链接
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    
    return text.replace(urlRegex, (url) => {
      // 移除末尾的标点符号
      const cleanUrl = url.replace(/[.,;!?)]$/, '');
      const punctuation = url.slice(cleanUrl.length);
      
      // 生成链接显示文本（取域名）
      let displayText;
      try {
        const urlObj = new URL(cleanUrl);
        displayText = urlObj.hostname;
        
        // 特殊域名处理
        const domainMap = {
          'web.okjike.com': '即刻',
          'weibo.com': '微博',
          'm.weibo.cn': '微博',
          'github.com': 'GitHub',
          'twitter.com': 'Twitter',
          'x.com': 'X',
          'youtube.com': 'YouTube',
          'youtu.be': 'YouTube',
          'bilibili.com': 'B站',
          'zhihu.com': '知乎'
        };
        
        for (const [domain, name] of Object.entries(domainMap)) {
          if (urlObj.hostname.includes(domain)) {
            displayText = name;
            break;
          }
        }
      } catch (e) {
        displayText = '链接';
      }
      
      return `[${displayText}](${cleanUrl})${punctuation}`;
    });
  }

  // 格式化日期
  formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }
}

// 导出模块
window.PostDownloader = PostDownloader; 