//go:build lab && go1.25

package scrape

import (
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"strings"
	"testing"
	"testing/synctest"
	"time"
)

// Every item page answers 502; only the build id page works.
func TestLabScrapeWithEverythingFailing(t *testing.T) {
	for _, category := range []string{"units", "aos", "courses"} {
		if os.Getenv("LAB") == category {
			synctest.Test(t, func(t *testing.T) {
				http.DefaultClient.Transport = transport(func(r *http.Request) (*http.Response, error) {
					if strings.HasPrefix(r.URL.Path, "/current/units/") {
						return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(`<script id="__NEXT_DATA__" type="application/json">{"buildId":"b","props":{"pageProps":{"pageContent":{"implementation_year":"2027"}}}}</script>`))}, nil
					}
					return &http.Response{StatusCode: 502, Body: io.NopCloser(strings.NewReader(`<html>`))}, nil
				})
				start := time.Now()
				HandbookScrape(category, true)
				fmt.Println("returned normally after fake", time.Since(start))
			})
			os.Exit(0)
		}
	}
	for _, category := range []string{"units", "aos", "courses"} {
		dir := t.TempDir()
		os.Mkdir(dir+"/data", 0755)
		os.WriteFile(dir+"/data/content_splits.json", []byte(`{"units":["FIT2115"],"aos":["ALGSFTWR01"],"courses":["C2001"]}`), 0644)
		command := exec.Command(os.Args[0], "-test.run=TestLabScrapeWithEverythingFailing")
		command.Dir = dir
		command.Env = append(os.Environ(), "LAB="+category)
		out, err := command.CombinedOutput()
		t.Logf("%s: err=%v\n%s", category, err, out)
		if err == nil {
			t.Errorf("%s: the run succeeded although every item failed", category)
		}
	}
}
