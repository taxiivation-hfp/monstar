import sys
from record import record
with record("http://localhost:4201/list", "app/.preview/demo/bad.mp4") as (page, mark):
    mark(".tile" if sys.argv[1] == "many" else ".tiles", "x", seconds=2)
