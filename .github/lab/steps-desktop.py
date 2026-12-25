import sys
from record import record
with record("http://localhost:4201/", f"app/.preview/demo/{sys.argv[1]}.mp4") as (page, mark):
    mark(".navbar-brand", "Box at the very top edge")
    mark("app-root", "Bigger than the screen")
    mark("footer a >> nth=-1", "Far down the page, a rather long label that has to wrap onto a second line to stay inside the frame, because nobody wants a label that runs off the screen")
    page.goto("http://localhost:4201/unit/fit2004"); page.wait_for_load_state("networkidle")
    try: mark("app-unit-review-header h1", "After a page change")
    except Exception as e:
        print("LABNOTE", str(e)[:200]); page.screenshot(path="app/.preview/demo/unit-fail.png"); print(page.url)
