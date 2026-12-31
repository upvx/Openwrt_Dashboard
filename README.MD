# Openwrt_Dashboard

专为 OpenWrt / GL.iNet 路由器打造的**零常驻内存**个人导航与状态监控面板。采用 iOS 暗色毛玻璃风格，纯静态前端 + 轻量 Shell CGI 架构，适合内存紧张的硬路由及软路由长期部署。

![OpenWrt_Dash Preview](./preview.jpeg)

## ✨ 核心特性

- **零常驻内存**：纯 HTML/CSS/JS 静态页面，硬件状态通过轻量级 `/www/cgi-bin/sysinfo` CGI 按需采集，不运行任何后台常驻守护进程（无 Node.js / Docker / Python 依赖）。
- **iOS 暗色毛玻璃视觉**：自动拉取 Bing 每日高清壁纸并叠加暗色毛玻璃滤镜，内置自定义 SVG 角标、统一线条风格的矢量天气图标，以及替换原生 `prompt` 的毛玻璃交互弹窗。
- **时钟与跨时区世界时间**：主时钟等宽防抖跳秒；下方低调展示东京、洛杉矶、纽约、伦敦时间，自动处理夏令时并带 `+1` / `-1` 跨天角标。
- **本地与未来 7 天天气**：接入免费免 Key 的 Open-Meteo 接口，支持点击城市名一键切换（支持中英文城市搜索，自动持久化至浏览器本地）。
- **多引擎聚合搜索与常用站点**：内置 Google、Bing、百度、DuckDuckGo、GitHub 切换（支持快捷键），搭配高清站点图标书签栏。
- **路由器实时硬件监控**：实时展示 CPU 占用、温度、物理内存、Swap 交换区、系统负载（1/5/15m）以及 `dmesg` 内核报错统计（1m / 60m / 24h），支持一键直达管理后台与 LuCI。
- **OpenClash / Mihomo 深度控制**：
  - 实时展示上传/下载速率、活跃连接数与累计流量，支持一键跳转 Zashboard。
  - 策略组默认折叠，**首次展开时仅对当前活跃去重节点执行一次极低流量测速**，同时提供全局与单组手动测速按钮。
  - 自动修复 Windows 下国旗 Emoji 显示为字母代号的问题，下拉选择框采用与页面统一的圆角毛玻璃菜单。

## 📦 目录结构

```text

OpenWrt_Dash/

├── www/              # 静态前端文件 (index.html, bg.css, extra.*, ui.*, favicon.svg)

├── cgi-bin/          # 轻量硬件状态采集 CGI 脚本 (sysinfo)

├── nginx/            # Nginx 18080 端口站点配置 (nav.conf)

├── [install.sh](http://install.sh)        # 一键安装 / 更新脚本

└── [README.md](http://README.md)
```
