import os
import record as r
r.SCALE = int(os.environ["S"])
with r.record("http://localhost:4201/", f"app/.preview/demo/desk{r.SCALE}.mp4") as (page, mark):
    mark(".navbar-brand", "Box at the very top edge")
    mark("app-root", "Bigger than the screen")
    mark("footer a >> nth=-1", "Far down the page, a rather long label that has to wrap onto a second line to stay inside the frame")
    page.goto("http://localhost:4201/unit/fit2004"); page.wait_for_load_state("networkidle")
    mark("h1 >> nth=0", "After a page change")
