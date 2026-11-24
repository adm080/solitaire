"""Desktop launcher for Solitaire Lounge (Windows).

Double-clicking the desktop shortcut runs this with pythonw, so no console
window appears. It serves the site from this checkout on http://localhost:8080
(reusing a server that is already running there) and opens it in a Chrome or
Edge app window, without tabs or an address bar.

The server stays running in the background after the window closes, so the
next launch is instant. It only listens on this computer (127.0.0.1) and
stops when you sign out or restart; to stop it sooner, end "pythonw" in
Task Manager.
"""

import ctypes
import http.server
import os
import socket
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
import webbrowser

if sys.stderr is None:  # pythonw: give stray prints somewhere to go
    sys.stdout = sys.stderr = open(os.devnull, "w")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PORTS = (8080, 8081, 8082, 8083)  # 8080 first: saved progress belongs to the origin

TYPES = {
    ".js": "text/javascript",
    ".mjs": "text/javascript",
    ".css": "text/css",
    ".html": "text/html",
    ".svg": "image/svg+xml",
    ".json": "application/json",
    ".webmanifest": "application/manifest+json",
}


class Handler(http.server.SimpleHTTPRequestHandler):
    # Windows can map .js to text/plain in the registry, which breaks ES modules.
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, **TYPES}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        # Without this, Chrome guesses how long to keep each file and can show an old
        # version of the game (or an old script next to a new one) for hours after an
        # update. "no-cache" still caches, but checks with this server every time, so
        # the window always shows the version that is in the folder.
        self.send_header("Cache-Control", "no-cache")
        # The launcher opens /?launch=<time>, a new address every time, so this request
        # always reaches the server even if Chrome still holds files it guessed it could
        # keep. It tells Chrome to drop every file it cached from this address. Only
        # the cache: coins, settings and saved games are kept.
        if "launch=" in urllib.parse.urlsplit(self.path).query:
            self.send_header("Clear-Site-Data", '"cache"')
        super().end_headers()

    def log_message(self, *args):
        pass  # pythonw has no console to write to


class Server(http.server.ThreadingHTTPServer):
    # On Windows SO_REUSEADDR lets a second server quietly share a busy port;
    # ask for the port exclusively so a taken port fails and we try the next.
    allow_reuse_address = False
    daemon_threads = True

    def server_bind(self):
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def serving_solitaire(port):
    try:
        url = f"http://127.0.0.1:{port}/manifest.webmanifest"
        with urllib.request.urlopen(url, timeout=1) as r:
            return b"Solitaire Lounge" in r.read()
    except Exception:
        return False


def find_browser():
    try:
        import winreg
    except ImportError:
        return None
    for exe in ("chrome.exe", "msedge.exe"):
        for hive in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
            try:
                key = rf"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\{exe}"
                with winreg.OpenKey(hive, key) as k:
                    path = winreg.QueryValue(k, None)
                if path and os.path.exists(path):
                    return path
            except OSError:
                pass
    return None


def open_window(url):
    browser = find_browser()
    if browser:
        subprocess.Popen([browser, f"--app={url}"], close_fds=True)
    else:
        webbrowser.open(url)


def start_url(port):
    # a fresh address each launch: the server answers it by clearing Chrome's cached copies
    return f"http://localhost:{port}/?launch={int(time.time())}"


def main():
    for port in PORTS:
        if serving_solitaire(port):
            open_window(start_url(port))
            return
        try:
            server = Server(("127.0.0.1", port), Handler)
        except OSError:
            continue  # port taken by something else
        threading.Timer(0.2, open_window, [start_url(port)]).start()
        server.serve_forever()
        return
    ports = ", ".join(map(str, PORTS))
    ctypes.windll.user32.MessageBoxW(
        None, f"Ports {ports} are all in use by other programs.", "Solitaire Lounge", 0x10
    )
    sys.exit(1)


if __name__ == "__main__":
    main()
