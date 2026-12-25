//go:build lab

package process

import (
	"encoding/json"
	"testing"
)

func TestLabNullUnits(t *testing.T) {
	got := refineRequisites(map[string][]RawRequisite{"FIT2115": {
		{Title: "Have not enrolled in a unit", Description: "You must enrol in another unit first"},
		{Title: "Missing corequisites", Description: "2 of: "},
	}})
	out, _ := json.Marshal(got)
	t.Logf("JSON: %s", out)
}

func TestLabMessageWithoutColon(t *testing.T) {
	defer func() { t.Logf("panic: %v", recover()) }()
	refineRequisites(map[string][]RawRequisite{"FIT2115": {{Title: "Missing corequisites", Description: "You must also take MAT1830"}}})
}
