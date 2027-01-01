#!/usr/bin/env python3
"""
零依赖本地服务脚本（支持 Windows / macOS / Linux）：
用于在个人电脑上托管 www/ 静态页面，并为右侧硬件监控卡片提供 /cgi-bin/sysinfo 实时数据。
用法：python local-server.py [--port 18080] [--host 127.0.0.1]
"""

import argparse
import ctypes
import http.server
import json
import os
import platform
import socket
import subprocess
import time

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
WWW_DIR = os.path.join(ROOT_DIR, "www")


def get_windows_sysinfo():
    cpu = 0
    mem_total = 0
    mem_avail = 0
    swap_total = 0
    swap_free = 0
    uptime = 0

    class MEMORYSTATUSEX(ctypes.Structure):
        _fields_ = [
            ("dwLength", ctypes.c_ulong),
            ("dwMemoryLoad", ctypes.c_ulong),
            ("ullTotalPhys", ctypes.c_ulonglong),
            ("ullAvailPhys", ctypes.c_ulonglong),
            ("ullTotalPageFile", ctypes.c_ulonglong),
            ("ullAvailPageFile", ctypes.c_ulonglong),
            ("ullTotalVirtual", ctypes.c_ulonglong),
            ("ullAvailVirtual", ctypes.c_ulonglong),
            ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
        ]

    try:
        ms = MEMORYSTATUSEX()
        ms.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(ms)):
            mem_total = int(ms.ullTotalPhys // 1024)
            mem_avail = int(ms.ullAvailPhys // 1024)
            swap_total = max(0, int((ms.ullTotalPageFile - ms.ullTotalPhys) // 1024))
            swap_free = max(0, int((ms.ullAvailPageFile - ms.ullAvailPhys) // 1024))
        uptime = int(ctypes.windll.kernel32.GetTickCount64() // 1000)
    except Exception:
        pass

    try:
        out = subprocess.check_output(
            ["powershell", "-NoProfile", "-Command", "(Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average"],
            stderr=subprocess.DEVNULL,
            timeout=2,
        ).decode().strip()
        if out:
            cpu = int(float(out))
    except Exception:
        pass

    return {
        "memTotal": mem_total,
        "memAvail": mem_avail,
        "swapTotal": swap_total,
        "swapFree": swap_free,
        "load": f"{cpu}% CPU",
        "uptime": uptime,
        "cpu": cpu,
        "temp": 0,
        "kernel": f"Win {platform.release()}",
        "model": socket.gethostname() or "Windows PC",
        "err1m": 0,
        "err60m": 0,
        "err24h": 0,
    }


def get_unix_sysinfo():
    cpu = 0
    mem_total = 0
    mem_avail = 0
    swap_total = 0
    swap_free = 0
    uptime = 0
    load_str = "--"

    try:
        l1, l5, l15 = os.getloadavg()
        load_str = f"{l1:.2f} {l5:.2f} {l15:.2f}"
        cores = os.cpu_count() or 1
        cpu = min(100, int((l1 / cores) * 100))
    except Exception:
        pass

    if os.path.exists("/proc/meminfo"):
        try:
            with open("/proc/meminfo", "r", encoding="utf-8") as f:
                for line in f:
                    if line.startswith("MemTotal:"):
                        mem_total = int(line.split()[1])
                    elif line.startswith("MemAvailable:"):
                        mem_avail = int(line.split()[1])
                    elif line.startswith("SwapTotal:"):
                        swap_total = int(line.split()[1])
                    elif line.startswith("SwapFree:"):
                        swap_free = int(line.split()[1])
            with open("/proc/uptime", "r", encoding="utf-8") as f:
                uptime = int(float(f.read().split()[0]))
        except Exception:
            pass

    return {
        "memTotal": mem_total,
        "memAvail": mem_avail,
        "swapTotal": swap_total,
        "swapFree": swap_free,
        "load": load_str,
        "uptime": uptime,
        "cpu": cpu,
        "temp": 0,
        "kernel": platform.release(),
        "model": socket.gethostname() or platform.system(),
        "err1m": 0,
        "err60m": 0,
        "err24h": 0,
    }


def collect_sysinfo():
    if platform.system() == "Windows":
        return get_windows_sysinfo()
    return get_unix_sysinfo()


class DashboardHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=WWW_DIR, **kwargs)

    def do_GET(self):
        if self.path.split("?")[0] == "/cgi-bin/sysinfo":
            data = json.dumps(collect_sysinfo()).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        super().do_GET()

    def log_message(self, format, *args):
        pass


def main():
    parser = argparse.ArgumentParser(description="OpenWrt_Dashboard 本地桌面端服务")
    parser.add_argument("--host", default="127.0.0.1", help="监听地址（默认 127.0.0.1）")
    parser.add_argument("--port", type=int, default=18080, help="监听端口（默认 18080）")
    args = parser.parse_args()

    server = http.server.ThreadingHTTPServer((args.host, args.port), DashboardHandler)
    print(f">>> 始発駅 (Shihatsu_Dash) 已启动: http://{args.host}:{args.port}/")
    print(">>> 在右上角「设置 → 内核与设备」中选择 Mihomo / Sparkle / FlClash 即可连接本机代理客户端")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n>>> 服务已停止")


if __name__ == "__main__":
    main()
