// Answers the cases about requisites with the original's functions, which only their packages can call. compare.sh
// copies this into both packages, with the right package name and one of the two lists of functions.
package PACKAGE

import (
	"bufio"
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"testing"
)

// answer gives JSON. A panic is an answer too.
func answer(of func([]json.RawMessage) interface{}, args []json.RawMessage) (line string) {
	defer func() {
		if it := recover(); it != nil {
			text, _ := json.Marshal(map[string]string{"throws": fmt.Sprint(it)})
			line = string(text)
		}
	}()
	text, err := json.Marshal(of(args))
	if err != nil {
		panic(err)
	}
	return string(text)
}

func read(arg json.RawMessage, into interface{}) {
	if err := json.Unmarshal(arg, into); err != nil {
		panic(err)
	}
}

func TestCompare(t *testing.T) {
	cases, err := os.ReadFile(os.Getenv("COMPARE_CASES"))
	if err != nil {
		t.Fatal(err)
	}
	out, err := os.Create(os.Getenv("COMPARE_OUT"))
	if err != nil {
		t.Fatal(err)
	}
	defer out.Close()
	writer := bufio.NewWriter(out)
	defer writer.Flush()
	for _, line := range strings.Split(strings.TrimSuffix(string(cases), "\n"), "\n") {
		var all []json.RawMessage
		if err := json.Unmarshal([]byte(line), &all); err != nil {
			t.Fatal(err)
		}
		var name string
		read(all[0], &name)
		if of, ok := functions[name]; ok {
			writer.WriteString(answer(of, all[1:]))
		}
		writer.WriteByte('\n')
	}
}
