# 始発駅 · Shihatsu_Dash

> **始発駅（しはつえき）**，意为列车的起点站。  
> 每一次点亮屏幕、打开浏览器，都是一次通往数字世界的出发。希望这片安静、克制、触手可及的毛玻璃站台，能成为你每天检视网络、连接远方的第一站。

专为 OpenWrt / GL.iNet / 软路由以及本机代理客户端（Mihomo / Sparkle / FlClash）打造的**零常驻内存**个人导航与状态监控面板。采用 iOS 暗色毛玻璃风格，纯静态前端 + 轻量 Shell CGI 架构，支持桌面端与 iPhone / iPad 移动端自适应，适合内存紧张的硬路由及软路由长期部署。

> 🌐 **在线 Demo 预览**：[https://upvx.github.io/Shihatsu_Dash/](https://upvx.github.io/Shihatsu_Dash/)（硬件监控与代理内核采用本地模拟数据，支持完整体验交互与外观设置）

![OpenWrt_Dash Preview](./preview.png)

## ✨ 核心特性

- **零常驻内存**：纯 HTML/CSS/JS 静态页面，硬件状态通过轻量级 `/www/cgi-bin/sysinfo` CGI 按需采集，不运行任何后台常驻守护进程（无 Node.js / Docker / Python 依赖）。
- **iOS 暗色毛玻璃视觉与柔和动态天气特效**：
  - 支持默认 **Bing 每日壁纸**、Bing 随机壁纸、Picsum 随机风景、自定义图片网址 / 壁纸 API、纯暗黑渐变，以及**本地上传高清壁纸**（IndexedDB 本地持久化），并可实时调节模糊度与亮度。
  - 内置轻量 Canvas **动态天气背景特效**（下雪、下雨、毛毛雨、雷雨、薄雾、多云、晴朗微光），位于卡片后方不喧宾夺主，默认自动跟随实时天气，也可手动预览或关闭。
  - 优雅的 GPU 加速过渡动画（下拉菜单、弹窗、卡片交互）与 iPhone / iPad 移动端友好适配（安全区适配、底部抽屉弹窗、7 天天气横向滑动）。
- **时钟与跨时区世界时间**：主时钟自带秒数；下方展示东京、洛杉矶、纽约、伦敦时间，自动处理夏令时并带 `+1` / `-1` 跨天角标。
- **本地与未来 7 天天气**：接入免费免 Key 的 Open-Meteo 接口，支持点击城市名一键切换（中英文搜索，自动持久化）。
- **高度可自定义（右上角圆形设置中心）**：
  - **搜索引擎与快捷键**：自由增删、编辑、排序搜索引擎，支持直接按键录制自定义切换快捷键（如 `Alt+1`、`Alt+G` 等）。
  - **常用站点**：自由增删、编辑、排序常用网站，自动拉取高清 Favicon 或使用自定义图标。
  - **配置导入 / 导出**：一键导出所有自定义设置为 JSON 备份，方便跨设备迁移。
- **多路由器实时硬件监控**：
  - `/cgi-bin/sysinfo` 自动识别路由器型号（兼容 GL.iNet、小米、NanoPi、x86 软路由、iStoreOS 等），也支持在设置中切换预设或自定义型号、端口与管理入口。
  - 实时展示 CPU 占用、温度（兼容多种 thermal / hwmon 传感器）、物理内存、Swap 交换区、系统负载（1/5/15m）以及 `dmesg` 内核报错统计（1m / 60m / 24h）。
- **OpenClash / Mihomo 深度控制**：
  - 点击运行模式徽章一键切换 **RULE / GLOBAL / DIRECT**。
  - 内置迷你实时上传/下载速率趋势折线图（Sparkline），小卡片支持在 8 项指标中自由增删排序并自动铺满面板。
  - 策略组默认折叠，首次展开仅对活跃去重节点轻量测速；支持所有策略组（`Selector` / `URLTest` / `Fallback` / `LoadBalance`）下拉查看与手动切换节点，自动修复 Windows 下国旗 Emoji 显示问题。

## 📦 目录结构

```text
Shihatsu_Dash/
├── www/
│   ├── index.html       # 主页面结构与样式
│   ├── app.js           # 核心状态逻辑（外置脚本，兼容 Manifest V3）
│   ├── manifest.json    # Chrome / Edge / Chromium 新标签页扩展配置
│   ├── bg.css           # 壁纸变量与背景画布层级
│   ├── extra.css/js     # 时钟、世界时间与 7 天天气
│   ├── ui.css/js        # 毛玻璃策略组下拉、测速与弹窗
│   ├── settings.css/js  # 自定义设置中心、壁纸管理与配置备份
│   ├── weather-fx.js    # 动态天气背景特效引擎
│   └── favicon.svg      # 站点图标
├── cgi-bin/
│   └── sysinfo          # 轻量 OpenWrt 硬件与型号采集 CGI 脚本
├── nginx/
│   └── nav.conf         # Nginx 18080 端口站点配置
├── local-server.py      # 零依赖桌面端本地服务（支持 Windows / macOS / Linux）
├── install.sh           # OpenWrt 一键安装 / 更新脚本（支持原子替换）
└── README.MD
```

## 🚀 部署方式

### 方式一：OpenWrt / GL.iNet 路由器一键安装 / 更新

SSH 登录路由器后执行：

```sh
curl -fsSL https://raw.githubusercontent.com/upvx/Shihatsu_Dash/main/install.sh | sh
```

安装完成后访问 `http://<路由器IP>:18080/` 即可使用。

### 方式二：个人电脑本机部署（Mihomo / Clash Verge / Sparkle / FlClash）

无需安装任何第三方依赖，克隆或下载本仓库后，在项目根目录运行内置 Python 3 本地服务：

```sh
python local-server.py
```

1. 浏览器访问 `http://127.0.0.1:18080/`（支持 `--port` 自定义端口），右侧设备监控卡片会自动读取本机电脑的 CPU、内存与运行时间。
2. 在 **Mihomo / Clash Verge / Sparkle / FlClash** 客户端中开启 **外部控制（External Controller）**（如 `127.0.0.1:9090` 或 `127.0.0.1:9097`）。
3. 点击页面右上角圆形设置图标 → **「内核与设备」**，一键选择 `Mihomo / Clash Verge`、`Sparkle` 或 `FlClash` 预设（或手动填写外部控制 API 地址与密钥），左侧卡片名称、实时速率、节点行情条与策略组即可立即生效；如果不需要右侧本机硬件卡片，也可在此处一键隐藏。

### 方式三：Chrome / Edge / Chromium 浏览器新标签页扩展（Manifest V3）

无需启动任何后台服务，直接将 `www/` 目录加载为浏览器新标签页插件：

1. 下载并解压本仓库，打开 Chrome / Edge 扩展管理页（`chrome://extensions` 或 `edge://extensions`）。
2. 打开右上角 **「开发者模式」**，点击 **「加载已解压的扩展程序」**，选择本仓库中的 `www` 文件夹即可。
3. 新开标签页（`Ctrl+T`）即秒开「始発駅」，点击右上角设置 → **「内核与设备」** 配置本机 Mihomo / Sparkle / FlClash 或局域网 OpenClash 地址即可使用。

## 🔒 安全提示（局域网与远程访问）

- 本项目默认面向**家庭局域网 / 本机环境**设计，**切勿**将路由器的 `18080`（面板）、`8080`（uhttpd / LuCI）或 `9090`（OpenClash / Mihomo API）端口直接端口转发到公网。
- 如需出门在外远程访问，推荐使用 **Tailscale / WireGuard / ZeroTier** 等加密组网方式，或通过带有身份鉴权（Basic Auth / Access）的 HTTPS 反向代理访问。
- 前端已内置 URL 协议白名单校验（仅允许 `http://` 与 `https://`），导入第三方配置备份时可避免恶意脚本链接。

## 📄 开源协议与署名说明

本项目采用 [MIT License](./LICENSE) 开源，欢迎个人自用、学习与二次开发。

若你在自己的项目、主题或文章中复用本项目的代码或特色设计（包括但不限于**股票行情条风格的节点延迟涨跌与折线趋势展示**、**双栏对称实时趋势监控卡片**、**动态天气背景特效**等），请遵守开源协议并**在显著位置保留原作者署名及本仓库链接**，例如：

```markdown
部分设计/代码参考自 [Shihatsu_Dash](https://github.com/upvx/Shihatsu_Dash) by upvx
```
