from record import record

with record("http://localhost:4201/list", "app/.preview/demo/demo.mp4", width=390, height=844) as (page, mark):
    mark(".tiles", "Faculty tiles now show short codes")
    mark('.tile[aria-label="Information Technology"]', "FIT, no longer a cut-off name")
    page.click('.tile[aria-label="Information Technology"]')
    mark('.tile[aria-label="Information Technology"]', "A picked tile keeps its colour and tick")
