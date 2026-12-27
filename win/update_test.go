package main

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func write(t *testing.T, here string, files map[string]string) {
	for name, text := range files {
		p := filepath.Join(here, name)
		os.MkdirAll(filepath.Dir(p), 0o755)
		if err := os.WriteFile(p, []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
}
func read(here, name string) string { b, _ := os.ReadFile(filepath.Join(here, name)); return string(b) }
func setup(t *testing.T) string {
	here := t.TempDir()
	write(t, here, map[string]string{"Live Queue.exe": "old", "app/server.mjs": "old", "app/node.exe": "mine", "notes.txt": "mine",
		fresh + "/Live Queue.exe": "new", fresh + "/app/server.mjs": "new", fresh + "/source/README.md": "new"})
	return here
}

func TestPutInPlace(t *testing.T) {
	here := setup(t)
	if err := putInPlace(here); err != nil {
		t.Fatal(err)
	}
	if read(here, "Live Queue.exe") != "new" || read(here, "app/server.mjs") != "new" || read(here, "source/README.md") != "new" || read(here, "notes.txt") != "mine" || read(here, "app/node.exe") != "mine" || exists(filepath.Join(here, fresh)) {
		t.Fatal("files are not in place")
	}
	tidy(here)
	if exists(filepath.Join(here, older)) {
		t.Fatal("the old version was not removed")
	}
}

func TestBlockedFilePutsEverythingBack(t *testing.T) {
	here := setup(t)
	rename = func(a, b string) error {
		if strings.Contains(a, fresh) && strings.HasSuffix(b, "app") {
			return errors.New("in use")
		}
		return os.Rename(a, b)
	}
	defer func() { rename = os.Rename }()
	if putInPlace(here) == nil {
		t.Fatal("should fail")
	}
	if read(here, "Live Queue.exe") != "old" || read(here, "app/server.mjs") != "old" || read(here, "app/node.exe") != "mine" {
		t.Fatal("the old version did not come back")
	}
}
