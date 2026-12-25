"""Signed-in page load on make dev: does the session stay? argv[1] = keep|drop expected."""
import json, subprocess, sys, time
from playwright.sync_api import sync_playwright
cookies = json.loads(subprocess.run(["node", "../lab/.github/lab/login.mjs"], cwd="app", capture_output=True, text=True, check=True).stdout)
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context()
    c.add_cookies([{"name": k, "value": v, "domain": "localhost", "path": "/", "httpOnly": True, "secure": True, "sameSite": "Strict"} for k, v in cookies.items()])
    page = c.new_page(); t0 = time.time(); seen = []
    page.on("response", lambda r: "/api/" in r.url and r.request.method != "OPTIONS" and print(f"{time.time()-t0:6.2f}s {r.request.method} {r.url.split('/api/')[1]} -> {r.status}", flush=True))
    page.add_init_script("""setInterval(()=>{const s=document.querySelector('.online-badge')?'in':document.querySelector('.profile')?'out':null;
      window.__s=window.__s||[];if(s&&__s.at(-1)?.[0]!==s)__s.push([s,Math.round(performance.now())])},5)""")
    page.goto("http://localhost:4200/list"); page.wait_for_timeout(6000)
    states = page.evaluate("window.__s"); print("states:", states)
    page.screenshot(path=f"probe-{sys.argv[1]}.png")
    page.reload(); page.wait_for_timeout(6000); again = page.evaluate("window.__s"); print("after reload:", again)
ends = [states[-1][0], again[-1][0]]
want = {"keep": ["in", "in"], "drop": ["out", "out"]}[sys.argv[1]]
assert states[0][0] == "in" or sys.argv[1] == "drop", "never signed in"
print("RESULT", sys.argv[1], ends); sys.exit(ends != want)
