#!/bin/sh
set -eu

REPO="${REPO:-https://raw.githubusercontent.com/upvx/Openwrt_Dashboard/main}"
WWW_DIR="/www/nav"
CGI_DIR="/www/cgi-bin"
NGINX_CONF="/etc/nginx/conf.d/nav.conf"

download_file() {
  src="$1"
  dst="$2"
  tmp="${dst}.tmp"
  curl -fsSL --retry 2 --connect-timeout 10 "$src" -o "$tmp"
  mv -f "$tmp" "$dst"
}

echo ">>> 正在安装/更新 Openwrt_Dashboard..."
mkdir -p "$WWW_DIR" "$CGI_DIR" /etc/nginx/conf.d

for f in index.html favicon.svg bg.css extra.css extra.js ui.css ui.js settings.css settings.js weather-fx.js; do
  echo "  - 下载 www/$f"
  download_file "$REPO/www/$f" "$WWW_DIR/$f"
done

echo "  - 下载 cgi-bin/sysinfo"
download_file "$REPO/cgi-bin/sysinfo" "$CGI_DIR/sysinfo"
chmod +x "$CGI_DIR/sysinfo"

if [ ! -f "$NGINX_CONF" ]; then
  echo "  - 写入 Nginx 配置 $NGINX_CONF"
  download_file "$REPO/nginx/nav.conf" "$NGINX_CONF"
  if command -v nginx >/dev/null 2>&1 && nginx -t; then
    /etc/init.d/nginx restart
  fi
fi

LAN_IP="$(uci get network.lan.ipaddr 2>/dev/null || echo 192.168.8.1)"
echo ">>> 安装完成！访问地址: http://${LAN_IP}:18080/"
