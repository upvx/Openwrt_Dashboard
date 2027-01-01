#!/bin/sh
REPO="https://raw.githubusercontent.com/upvx/Openwrt_Dashboard/main"

echo ">>> 正在安装/更新 Openwrt_Dashboard..."
mkdir -p /www/nav /www/cgi-bin /etc/nginx/conf.d

for f in index.html favicon.svg bg.css extra.css extra.js ui.css ui.js settings.css settings.js weather-fx.js; do
  curl -fsSL "$REPO/www/$f" -o "/www/nav/$f"
done

curl -fsSL "$REPO/cgi-bin/sysinfo" -o /www/cgi-bin/sysinfo
chmod +x /www/cgi-bin/sysinfo

if [ ! -f /etc/nginx/conf.d/nav.conf ]; then
  curl -fsSL "$REPO/nginx/nav.conf" -o /etc/nginx/conf.d/nav.conf
  nginx -t && /etc/init.d/nginx restart
fi

echo ">>> 安装完成！访问地址: http://$(uci get network.lan.ipaddr 2>/dev/null || echo 192.168.8.1):18080/"