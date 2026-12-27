// Swaps in the new files after the queue has downloaded and checked them.
package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"time"
)

const (
	fresh = "update-files" // the new version, unpacked by the queue
	older = "old-version"  // the replaced files, removed at the next start
)

var rename = os.Rename // replaced in the test

func exists(p string) bool { _, err := os.Lstat(p); return err == nil }

// move tries for a while, because virus scanners and open folders can hold a file for a moment.
func move(from, to string) (err error) {
	for i := 0; i < 25; i++ {
		if err = rename(from, to); err == nil {
			return nil
		}
		time.Sleep(200 * time.Millisecond)
	}
	return err
}

// putInPlace moves every replaced file aside before the new one goes in. If anything fails, it puts everything back.
// Windows lets a program move its own file while it runs, so this also works for the starter itself.
func putInPlace(here string) error {
	from, aside := filepath.Join(here, fresh), filepath.Join(here, older)
	items, err := os.ReadDir(from)
	if err != nil {
		return err
	}
	if os.RemoveAll(aside) != nil {
		aside = fmt.Sprintf("%s-%d", aside, time.Now().Unix())
	}
	if err := os.MkdirAll(aside, 0o755); err != nil {
		return err
	}
	var done [][2]string
	step := func(a, b string) error {
		err := move(a, b)
		if err == nil {
			done = append(done, [2]string{a, b})
		}
		return err
	}
	for _, it := range items {
		name := it.Name()
		if exists(filepath.Join(here, name)) {
			err = step(filepath.Join(here, name), filepath.Join(aside, name))
		}
		if err == nil {
			err = step(filepath.Join(from, name), filepath.Join(here, name))
		}
		if err != nil {
			for i := len(done) - 1; i >= 0; i-- {
				move(done[i][1], done[i][0])
			}
			return err
		}
	}
	// People can put their own node.exe in the app folder. Keep it.
	if own := filepath.Join(aside, "app", "node.exe"); exists(own) && !exists(filepath.Join(here, "app", "node.exe")) {
		move(own, filepath.Join(here, "app", "node.exe"))
	}
	os.RemoveAll(from)
	return nil
}

// update swaps the files and starts the app again. The window stays open and connects to the new version by itself.
func update(here string, win *os.Process) {
	if err := putInPlace(here); err != nil {
		os.RemoveAll(filepath.Join(here, fresh))
		message(fmt.Sprintf("The update could not be put in place, so nothing was changed. Live Queue opens again as it was.\n\n%v", err), false)
	}
	next := exec.Command(filepath.Join(here, appName+".exe"))
	if !exists(next.Path) { // the starter was given another name
		next = exec.Command(os.Args[0])
	}
	next.Dir, next.Env = here, os.Environ()
	if win != nil {
		next.Env = append(next.Env, "QUEUE_WINDOW="+strconv.Itoa(win.Pid))
	}
	if err := next.Start(); err != nil {
		message("Live Queue was updated, but it did not open again by itself. Please open it.", false)
	}
}

// keptWindow finds the window that stayed open during an update.
func keptWindow() *os.Process {
	pid, err := strconv.Atoi(os.Getenv("QUEUE_WINDOW"))
	os.Unsetenv("QUEUE_WINDOW")
	if err != nil || pid <= 0 {
		return nil
	}
	p, err := os.FindProcess(pid)
	if err != nil {
		return nil
	}
	return p
}

// comesBack waits for that window to connect to the new version.
func comesBack(ended chan struct{}) bool {
	for i := 0; i < 80; i++ {
		if p, ok := ask(); ok && p.Control > 0 {
			return true
		}
		select {
		case <-ended:
			return false
		case <-time.After(250 * time.Millisecond):
		}
	}
	return false
}

// tidy removes what the last update replaced, once the old program has really ended.
func tidy(here string) {
	for i := 0; i < 40; i++ {
		left, _ := filepath.Glob(filepath.Join(here, older+"*"))
		if len(left) == 0 {
			return
		}
		for _, p := range left {
			os.RemoveAll(p)
		}
		time.Sleep(500 * time.Millisecond)
	}
}
