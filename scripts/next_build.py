"""Build the app without wrecking a dev server that happens to be running.

Named next_build rather than build because build.py is the data builder.

THE FAILURE THIS EXISTS TO STOP
-------------------------------
`next build` writes .next, which is the directory `next dev` serves from. Build
while a dev server is up and that server starts returning 404s for its own
chunks: the page shell still loads, nothing hydrates, and a Playwright check
then passes against an empty DOM -- or fails for a reason that has nothing to do
with the change being tested. Restarting it afterwards hits the port the old
process still holds, the new one exits on EADDRINUSE, and the broken server
keeps serving. That sequence cost three verification runs in one afternoon.

next.config.mjs already honours NEXT_DIST_DIR for exactly this, and .gitignore
already carries .next-verify. Neither was wired to anything, so the escape hatch
only worked for whoever remembered it was there.

So: look for a listener on the dev port and pick the output directory here. A
dev server is up -> build into .next-verify and leave it alone. Nothing running
-> build into .next as usual.

    python scripts/next_build.py              # port from VT_PORT, else 3205
    python scripts/next_build.py --port 3010
    python scripts/next_build.py -- --debug   # after -- goes to next build
"""
import os
import socket
import subprocess
import sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, ".."))
VERIFY_DIR = ".next-verify"


def listening(port, host="127.0.0.1"):
    """True when something already holds the port."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.6)
        return s.connect_ex((host, port)) == 0


def node_binary():
    """Node, which is not on PATH here but ships inside the Playwright driver."""
    try:
        import playwright
    except ImportError:
        return None
    d = os.path.join(os.path.dirname(playwright.__file__), "driver")
    for name in ("node.exe", "node"):
        p = os.path.join(d, name)
        if os.path.exists(p):
            return p
    return None


def main(argv):
    port = int(os.environ.get("VT_PORT", "3205"))
    passthru = []
    i = 0
    while i < len(argv):
        if argv[i] == "--port" and i + 1 < len(argv):
            port = int(argv[i + 1])
            i += 2
        elif argv[i] == "--":
            passthru = argv[i + 1:]
            break
        else:
            print("unknown argument %r -- see the docstring" % argv[i])
            return 2

    busy = listening(port)
    env = dict(os.environ)
    if busy:
        env["NEXT_DIST_DIR"] = VERIFY_DIR
        print("dev server up on %d -- building into %s so it keeps serving"
              % (port, VERIFY_DIR))
    else:
        env.pop("NEXT_DIST_DIR", None)
        print("nothing on %d -- building into .next" % port)

    node = node_binary()
    if not node:
        print("could not find node (it ships with the playwright package here)")
        return 2
    rc = subprocess.call(
        [node, os.path.join("node_modules", "next", "dist", "bin", "next"), "build"] + passthru,
        cwd=ROOT, env=env)

    print()
    if rc != 0:
        print("build FAILED (exit %d)" % rc)
    elif busy:
        print("build OK, in %s. The dev server on %d is untouched and still "
              "serving what you were testing." % (VERIFY_DIR, port))
    else:
        print("build OK, in .next.")
    return rc


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
