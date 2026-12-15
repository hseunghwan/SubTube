<p align="center">
  <a href="https://subtube.cycle1223.com">
    <img src="public/icons/logo-mark.svg" alt="SubTube 标志" width="120">
  </a>
</p>

<h1 align="center">SubTube</h1>

<p align="center">
  <b>只显示你挑选的频道的 YouTube 订阅信息流。</b><br>
  订阅保持不变，去掉干扰，无需另开账号。<br>
  源码可用(source-available)，可自行托管。
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-PolyForm%20Noncommercial%201.0.0-blue" alt="License: PolyForm Noncommercial 1.0.0"></a>
  <a href="https://github.com/hseunghwan/subtube/stargazers"><img src="https://img.shields.io/github/stars/hseunghwan/subtube?style=flat" alt="GitHub stars"></a>
</p>

<p align="center">
  <a href="https://subtube.cycle1223.com"><b>网站</b></a> ·
  <a href="docs/self-hosting.md"><b>文档</b></a> ·
  <a href="https://subtube.cycle1223.com"><b>在线演示</b></a> ·
  <a href="android/README.md"><b>Android 应用</b></a> ·
  <a href="https://github.com/hseunghwan/subtube/issues"><b>Issues</b></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.ko.md">한국어</a> · <a href="README.ja.md">日本語</a> · <b>简体中文</b>
</p>

<p align="center">
  <img src="docs/screenshots/feed-dark.png" alt="SubTube 信息流(深色主题)" width="900">
</p>

## 为什么做 SubTube

YouTube 的订阅信息流会把你订阅过的所有频道混在一起。有时你只想看真正用来学习的那几个频道，
但又不想退订其他频道，也不想为此专门再注册一个 Google 账号。

SubTube 使用你的 Google 账号登录，读取订阅列表，让你勾选要放进信息流的频道。
所选频道的最新视频会以熟悉的 YouTube 风格网格呈现，而你真正的订阅完全不受影响。

界面根据实测的 YouTube 网页版布局(间距、尺寸、颜色)还原，用起来和平时一样顺手。
界面语言为韩语。

## 功能

- **从订阅中挑选频道。** 导入订阅列表(`subscriptions.list mine=true`，每页 50 个)，支持搜索、只看已选、全选和全部取消。
  也可以通过频道 ID、URL 或 `@handle` 添加未订阅的频道。
- **专注的信息流。** 按时间顺序显示所选频道的最新视频，包含缩略图、标题、频道、发布时间、时长和观看次数。
  支持无限滚动、筛选标签、从侧边栏按频道查看、信息流内搜索、直播标记，以及**隐藏 Shorts**(默认开启)。
- **类似 YouTube 的观看页。** 在 `/watch?v=` 页面用官方嵌入式播放器播放，并显示简介、置顶评论和接下来播放的列表。
  信息流中可静音预览，返回时由迷你播放器继续播放。还有"在 YouTube 中打开"按钮，以及始终在新标签页播放的选项。
- **只在你点击时才执行的操作。** 顶、踩，保存到自己的播放列表，稍后观看(YouTube 自带的"稍后观看"无法通过 API 写入，
  因此使用一个私享播放列表)，分享。
- **在各种设备上都好看。** 深色、浅色或跟随系统主题，带抽屉菜单的移动端布局，最近搜索记录。
- **可安装的 PWA。** 包含 manifest、图标，以及缓存应用外壳和离线页面的 service worker。
- **Android 应用。** 封装网站，离开应用后以画中画(PiP)继续播放。
- **模拟模式。** 没有 Google 密钥时使用虚拟频道和视频运行，一分钟内即可体验界面。
- **多用户，注重隐私。** 每个用户单独的数据文件、签名会话 Cookie、允许登录的账号列表、按用户的请求限制，
  以及一键"断开连接并删除数据"。

| 观看页 | 选择频道 | 浅色主题，移动端 |
| --- | --- | --- |
| ![观看页](docs/screenshots/watch-dark.png) | ![选择频道](docs/screenshots/channels-dark.png) | ![移动端，浅色主题](docs/screenshots/feed-mobile-light.png) |

与 youtube.com 并排对比的截图在 [docs/compare](docs/compare)，实测数值在 [docs/design-notes.md](docs/design-notes.md)。

## 快速开始(自托管)

需要 **Node.js 20 及以上**。

### 1. 运行

```bash
git clone https://github.com/hseunghwan/subtube.git
cd subtube
npm install
cp .env.example .env.local
npm run dev        # http://localhost:3417
```

Google 密钥为空时以模拟模式启动。请用 **`http://localhost:3417`** 打开(而不是 `127.0.0.1`)：
OAuth 重定向 URI 与页面主机必须一致，登录 Cookie 才能匹配。服务器只监听 `127.0.0.1`。

### 2. 创建 Google Cloud OAuth 客户端

1. 在 [Google Cloud Console](https://console.cloud.google.com/) 中创建项目。
2. 启用 **YouTube Data API v3**(API 和服务 → 库)。
3. 配置 **OAuth 同意屏幕**：用户类型选"外部"，添加范围 `https://www.googleapis.com/auth/youtube.force-ssl`，
   并把自己的 Google 账号加为测试用户。
4. 创建类型为 **Web 应用**的 **OAuth 客户端 ID**，重定向 URI 填 `http://localhost:3417/api/auth/callback`。

### 3. 配置并登录

```bash
# .env.local
GOOGLE_CLIENT_ID=...apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=...
SUBTUBE_ALLOWED_EMAILS=you@gmail.com   # 允许任何人使用则填 *
```

重启 `npm run dev`，点击 **使用 Google 登录**，然后选择频道即可。
生产构建使用 `npm run build && npm start`。

所有环境变量、在反向代理后通过 HTTPS 部署、macOS 上的 launchd、测试模式应用 7 天后过期的令牌以及故障排查，
请参阅 **[docs/self-hosting.md](docs/self-hosting.md)**(英文)。

## Android 应用

[`android/`](android/README.md) 用 WebView 封装网站，并补上网页本身做不到的功能：

- **画中画**：播放时离开应用，会在带播放/暂停按钮的 PiP 窗口中继续播放。
- **通过 Custom Tab 登录 Google**：Google 禁止在 WebView 内进行 OAuth，因此在 Custom Tab 中登录，
  再用一次性代码和 PKCE 式 verifier 交回应用。
- 横屏全屏播放，返回时收起为迷你播放器，外部链接在浏览器中打开。

使用 `./gradlew assembleDebug` 或 `assembleRelease` 构建。环境准备、签名和登录流程见 [android/README.md](android/README.md)。

## 工作原理

```
浏览器 / PWA / Android WebView
        │
        ▼
Next.js 应用 (App Router, 127.0.0.1:3417)
  ├─ 页面: 信息流 · /watch · /channels · /privacy · /terms
  └─ /api/*: auth, channels, feed, selection, settings, rating, playlists, watch-later, account …
        │
        ├─ YouTube Data API v3   订阅、频道、视频、播放列表、评分、评论
        ├─ YouTube RSS           各频道最新上传(节省 API 配额)
        └─ data/users/<id>.json  令牌、所选频道、设置(每个用户一个文件)
```

信息流先读取各频道的 RSS，继续向下滚动时再从频道的上传播放列表接着读取。
隐藏 Shorts 时，不逐个检查视频，而是读取频道的普通视频播放列表。

### 技术栈

| 领域 | 技术 |
| --- | --- |
| Web | [Next.js](https://nextjs.org/) 16 (App Router)、React 19、TypeScript、原生 CSS |
| 数据 | YouTube Data API v3、YouTube RSS([fast-xml-parser](https://github.com/NaturalIntelligence/fast-xml-parser)) |
| 认证 | Google OAuth 2.0(`openid email youtube.force-ssl`)、HMAC 签名会话 Cookie |
| 存储 | 磁盘上的 JSON 文件，每个用户一个 |
| PWA | Web App Manifest、service worker |
| Android | Kotlin、WebView、Custom Tabs、画中画(minSdk 26) |
| 托管(公开实例) | Mac mini + launchd + Cloudflare Tunnel |

### 目录结构

```
src/app/          页面和 API 路由
src/components/   界面(信息流、观看页、迷你播放器、频道选择 …)
src/lib/          Google OAuth、YouTube API 与 RSS、会话、按用户存储
public/           图标、service worker
android/          Android WebView 应用
deploy/           launchd 模板和部署脚本
docs/             自托管指南、设计笔记、截图
```

## 隐私

SubTube 只把订阅列表、所选频道和设置按用户保存在你登录的服务器上，绝不会修改你的订阅。
顶、踩和保存到播放列表只会在你点击按钮时执行。你可以随时在 Google 账号中撤销访问权限，
点击"断开连接并删除数据"会立即删除已保存的文件。
另请参阅公开实例的[隐私政策](https://subtube.cycle1223.com/privacy)。

SubTube 与 YouTube 和 Google 无关，也未获得其认可。

## 参与贡献

欢迎提交 Issue 和 Pull Request。开发环境的搭建请参阅 [CONTRIBUTING.md](CONTRIBUTING.md)。
安全问题请按照 [SECURITY.md](SECURITY.md) 私下报告。

## 许可证

SubTube 不是开源软件，而是<b>源码可用(source-available)</b>软件，采用
[PolyForm Noncommercial License 1.0.0](LICENSE) 许可。在非商业用途下(包括个人使用、研究，以及慈善机构、学校和公共机构的使用)，
你可以自由使用、修改和分享。

如需商业使用，请联系 **hyunsh.cycle@gmail.com**。
