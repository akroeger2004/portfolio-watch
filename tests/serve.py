"""A static file server for the browser test, with a deeper connection queue than `python -m http.server`
(the Desk asks for many files at once, and the default queue of 5 can refuse some of them)."""
import functools
import http.server
import sys


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    folder = sys.argv[2] if len(sys.argv) > 2 else "site"
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=folder)
    Server(("127.0.0.1", port), handler).serve_forever()
