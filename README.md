# BookmarkStart

A minimal, macOS Safari-inspired New Tab Chrome extension that turns your bookmarks into a clean, fast visual start page.

[GitHub Repository](https://github.com/AndreaKevinGuo/BookmarkStart-Chrome)

---

## Features

- **Safari-Inspired Minimalism**: Clean, distraction-free start page with frosted translucent tiles, balanced top-aligned grid layout, and a fixed header slot that prevents layout shifts when navigating folders.  
- **Automatic Light & Dark Mode**: Follows your system/Chrome appearance by default with zero white-flash pre-painting (`init-paint.js`), plus manual Light/Dark overrides and automatic text contrast adaptation over wallpapers.  
- **Solid Colors & Custom Wallpapers**: Choose from curated solid presets, pick any custom hex color, or drag-and-drop local images (stored locally as `Blob` in IndexedDB) with adjustable dimming and fill/fit scaling.  
- **2×2 Folder Previews & Multi-Level Navigation**: Folders display a 2×2 preview grid of their bookmarks. Click any folder to browse nested levels with breadcrumb navigation and `Esc` shortcut support.  
- **Native Drag & Drop**: Drag tiles to reorder bookmarks, drop onto the center of a folder to move items in, or drag onto the **Back** button / ancestor breadcrumbs to move items out—synced directly to Chrome's native Bookmarks API.  
- **Instant Favicon Caching & Preloading**: Fetches real site favicons (filtering out Chrome's default globe placeholder with automatic first-letter fallback), caches them persistently in IndexedDB, and pre-decodes folder icons in the background for instant navigation.  
- **Scroll-to-Reveal Bookmark Search**: Hidden by default to keep the canvas blank; scroll down to smoothly slide out the top search bar together with the grid and search across all bookmarks and folders in real time.  
- **Bilingual Interface**: Instant Chinese (`中文`) / English switching inside the bottom-right **Customize** panel.

## Installation (Load Unpacked)

1. Clone or download this repository:

```sh
git clone https://github.com/AndreaKevinGuo/BookmarkStart-Chrome.git
```

2. Open Chrome and navigate to `chrome://extensions/`.  
3. Enable **Developer mode** in the top-right corner.  
4. Click **Load unpacked** and select the `BookmarkStart` folder.  
5. *(Optional)* To show BookmarkStart every time Chrome launches, open `chrome://settings/onStartup` and select **Open the New Tab page**.

## Usage Tips

| Action | How to Do It |
| :---- | :---- |
| **Reveal Search Bar** | Scroll down anywhere on the start page (scroll back up at the top or press `Esc` to hide) |
| **Reorder Bookmarks** | Drag any tile to the left or right edge of another tile |
| **Move Into Folder** | Drag a tile onto the center of a folder tile |
| **Move Out of Folder** | Inside a folder, drag a tile onto the **Back** button or any parent breadcrumb |
| **Customize Appearance** | Click the **Customize** button in the bottom-right corner |

## Project Structure

```
BookmarkStart/
├── manifest.json     # Chrome Manifest V3 configuration
├── newtab.html       # New tab page markup
├── styles.css        # Frosted glass styling, themes, and drag-and-drop states
├── init-paint.js     # Synchronous pre-paint script to prevent white flash
├── db.js             # IndexedDB wrapper for wallpaper Blobs & batched favicon cache
├── app.js            # Bookmark tree, drag-and-drop, favicon preloader, search & i18n
└── icons/            # Transparent extension/tab icons (16, 48, 128px)
```

## Permissions & Privacy

BookmarkStart runs 100% locally in your browser with no analytics, tracking, or external backend servers.

| Permission | Purpose |
| :---- | :---- |
| `bookmarks` | Read your bookmarks/folders and persist drag-and-drop moves |
| `storage` | Save appearance, language, and display preferences locally |
| `favicon` | Read Chrome's built-in cached website icons |

---

## 中文说明

**BookmarkStart** 是一款模仿 macOS Safari 风格的极简 Chrome 新标签页扩展，以清爽的图标网格展示你的全部书签。

### 核心特性

- **极简 Safari 视觉**：半透明毛玻璃卡片、置顶对齐的书签网格、预留固定高度的顶部导航栏，进出文件夹不跳动。  
- **零白屏与深浅色自动适配**：首帧同步预着色消除白屏闪烁，默认跟随系统深浅色切换，并支持纯色预设、自由取色与本地壁纸上传（IndexedDB `Blob` 存储 \+ 背景压暗调节）。  
- **四宫格文件夹与原生拖拽**：文件夹以内部书签四宫格预览；支持拖拽排序、拖入文件夹以及拖至「返回」或上级面包屑移出文件夹，实时同步 Chrome 原生书签。  
- **全量图标持久化缓存与预加载**：自动拉取真实网站图标（无法获取时回退为书签首字母），持久化缓存至本地并在后台预解码文件夹内图标，打开与切换更流畅。  
- **隐藏式联动搜索栏 & 中英文切换**：静止时保持页面空白整洁，向下滚动时搜索栏随网格整体滑出；支持右下角面板一键切换中英文。

### 安装方式

1. 克隆或下载本仓库：[BookmarkStart-Chrome](https://github.com/AndreaKevinGuo/BookmarkStart-Chrome)。  
2. 在 Chrome 地址栏打开 `chrome://extensions/` 并开启右上角 **开发者模式**。  
3. 点击 **加载已解压的扩展程序**，选择`BookmarkStart`文件夹即可生效。  
4. 如希望每次启动 Chrome 时也直接进入起始页，可在 `chrome://settings/onStartup` 选择 **打开“新标签页”**。

## License

MIT