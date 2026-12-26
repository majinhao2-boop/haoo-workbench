// 预加载脚本：暴露最小能力给页面，并在客户端页面里注入「全屏 / 设置」玻璃悬浮按钮
const { contextBridge, ipcRenderer } = require('electron');

const api = {
  isDesktop: true,
  platform: process.platform,
  getVersion: () => ipcRenderer.invoke('app:version'),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
  // 全屏
  isFullscreen: () => ipcRenderer.invoke('win:fullscreen-get'),
  setFullscreen: (v) => ipcRenderer.invoke('win:fullscreen-set', !!v),
  toggleFullscreen: () => ipcRenderer.invoke('win:fullscreen-toggle'),
  onFullscreenChange: (cb) => {
    const listener = (_e, v) => {
      try {
        cb(!!v);
      } catch {}
    };
    ipcRenderer.on('win:fullscreen', listener);
    return () => ipcRenderer.removeListener('win:fullscreen', listener);
  },
  // 窗口
  toggleMaximize: () => ipcRenderer.invoke('win:maximize-toggle'),
  resetWindow: () => ipcRenderer.invoke('win:reset'),
  getWindowState: () => ipcRenderer.invoke('win:state'),
  // 设置
  openSettings: () => ipcRenderer.invoke('app:open-settings'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  // 维护
  clearCache: () => ipcRenderer.invoke('app:clear-cache'),
  openDataDir: () => ipcRenderer.invoke('app:open-data-dir'),
  uninstall: () => ipcRenderer.invoke('app:uninstall'),
};

contextBridge.exposeInMainWorld('haooDesktop', api);

// ---------- 仅在远端工作台页面注入客户端悬浮控件（设置窗口是本地 file:// 页面，不注入） ----------
(function injectDock() {
  try {
    const proto = location.protocol;
    if (proto !== 'https:' && proto !== 'http:') return;
    if (window.top !== window) return;
  } catch {
    return;
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const ICON_EXPAND =
    '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
  const ICON_COMPRESS =
    '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
  const ICON_GEAR =
    '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.7"/>';

  let dock = null;
  let fsBtn = null;
  let fsIcon = null;
  let isFs = false;

  function svg(pathHtml) {
    const s = document.createElementNS(SVG_NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('width', '18');
    s.setAttribute('height', '18');
    s.style.display = 'block';
    s.innerHTML = pathHtml;
    return s;
  }

  function styleButton(btn) {
    btn.type = 'button';
    btn.style.cssText = [
      'width:36px',
      'height:36px',
      'padding:0',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'border-radius:13px',
      'cursor:pointer',
      'background:rgba(255,255,255,.55)',
      '-webkit-backdrop-filter:blur(18px) saturate(170%)',
      'backdrop-filter:blur(18px) saturate(170%)',
      'border:1px solid rgba(255,255,255,.7)',
      'box-shadow:0 6px 18px rgba(36,52,120,.18), inset 0 1px 0 rgba(255,255,255,.6)',
      'color:#31406a',
      'transition:transform .15s ease, background .15s ease',
      'opacity:.72',
    ].join(';');
    btn.addEventListener('mouseenter', () => {
      btn.style.opacity = '1';
      btn.style.transform = 'translateY(-1px)';
      btn.style.background = 'rgba(255,255,255,.78)';
    });
    btn.addEventListener('mouseleave', () => {
      btn.style.opacity = '.72';
      btn.style.transform = 'none';
      btn.style.background = 'rgba(255,255,255,.55)';
    });
  }

  function applyTheme() {
    if (!dock) return;
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    for (const b of dock.children) {
      b.style.color = dark ? '#e7ecff' : '#31406a';
      b.style.background = dark ? 'rgba(28,34,52,.55)' : 'rgba(255,255,255,.55)';
      b.style.borderColor = dark ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.7)';
      b.style.boxShadow = dark
        ? '0 6px 18px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.08)'
        : '0 6px 18px rgba(36,52,120,.18), inset 0 1px 0 rgba(255,255,255,.6)';
    }
  }

  function renderFsIcon() {
    if (!fsBtn || !fsIcon) return;
    fsIcon.innerHTML = isFs ? ICON_COMPRESS : ICON_EXPAND;
    const label = isFs ? '退出全屏 (F11)' : '全屏 (F11)';
    fsBtn.title = label;
    fsBtn.setAttribute('aria-label', label);
  }

  api.onFullscreenChange((v) => {
    isFs = v;
    renderFsIcon();
  });

  function mount() {
    if (document.getElementById('haoo-desktop-dock')) return;
    dock = document.createElement('div');
    dock.id = 'haoo-desktop-dock';
    dock.style.cssText = [
      'position:fixed',
      'right:12px',
      'top:50%',
      'transform:translateY(-50%)',
      'z-index:2147482000',
      'display:flex',
      'flex-direction:column',
      'gap:10px',
      'pointer-events:auto',
    ].join(';');

    // 全屏按钮
    fsBtn = document.createElement('button');
    styleButton(fsBtn);
    fsIcon = svg(ICON_EXPAND);
    fsBtn.appendChild(fsIcon);
    fsBtn.addEventListener('click', () => {
      api.toggleFullscreen();
    });
    dock.appendChild(fsBtn);

    // 设置按钮
    const gear = document.createElement('button');
    styleButton(gear);
    gear.title = '设置 (Ctrl+,)';
    gear.setAttribute('aria-label', '设置');
    gear.appendChild(svg(ICON_GEAR));
    gear.addEventListener('click', () => {
      api.openSettings();
    });
    dock.appendChild(gear);

    const host = document.body || document.documentElement;
    if (!host) return;
    host.appendChild(dock);

    api
      .isFullscreen()
      .then((v) => {
        isFs = !!v;
        renderFsIcon();
      })
      .catch(() => {});
    applyTheme();
    try {
      new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    } catch {}
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
