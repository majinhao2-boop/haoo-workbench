# Haoo 工作台（Windows 桌面客户端）

基于 Electron 的桌面客户端，把 [hao0.ccwu.cc](https://hao0.ccwu.cc/app/) 的博客、Haoo AI 与学习角装进一个独立窗口。

## 功能

- 独立窗口加载 `https://hao0.ccwu.cc/app/`：单实例、外链走系统浏览器、断网显示本地离线页
- 记忆窗口大小与位置（`userData/window-state.json`，可在设置里关闭）
- 全屏模式：`F11`、「应用 → 全屏 / 退出全屏」或页面右侧的液态玻璃悬浮按钮
- 设置窗口：`Ctrl+,`、菜单「设置…」或悬浮齿轮按钮；中英切换、清除缓存并重新加载、恢复默认窗口大小、打开应用数据目录、启动独立卸载程序
- 浅色 / 深色随站点 `data-theme` 自动适配
- 打包：`electron-builder --win dir` + Inno Setup 6 安装程序（中英双语、打开安装程序自动导入自签名证书、独立卸载程序 `卸载 Haoo 工作台.exe`），安装包 / 主程序 / 卸载程序使用同一蓝紫超椭圆图标并以自签名代码签名证书签名

## 文件

| 文件 | 说明 |
| --- | --- |
| `main.js` | 主进程：窗口、菜单、全屏、设置窗口、IPC、窗口状态记忆 |
| `preload.js` | 预加载脚本：暴露 `window.haooDesktop`，并在工作台页面注入全屏 / 设置悬浮按钮 |
| `settings.html` | 客户端设置页（本地文件，中英双语） |
| `offline.html` | 断网离线页 |
| `installer.iss` | Inno Setup 安装脚本 |
| `build/` | 图标（`icon.ico` / `icon.png`）、独立卸载程序、中英语言文件、签名证书 |

## 构建

```powershell
npm install
npx electron-builder --win dir
.\tools\InnoSetup6\ISCC.exe installer.iss
```

## 下载

官网下载页：<https://hao0.ccwu.cc/download/>
