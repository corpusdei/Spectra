"""SPECTRA dev server — static files with HTTP caching disabled.

Plain `python -m http.server` lets Chrome cache JS modules; after an update
the browser can load a stale mix of old and new files (symptom: one-off
errors right after changes, fixed by hard-refresh). `no-cache` forces
revalidation of every file on every load, so a normal reload always runs
the current code.
"""
import http.server
import sys


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache, must-revalidate")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    print(f"SPECTRA running at http://localhost:{port}")
    http.server.ThreadingHTTPServer(("", port), NoCacheHandler).serve_forever()
