// Live Queue: starts the queue in the background and shows it in its own window.
package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

const (
	appName = "Live Queue"
	base    = "http://localhost:3131"
	version = 5
	restart = 42 // the queue ends with this number when new files are waiting
)

var release = "dev" // the build fills this in

type ping struct {
	App     string `json:"app"`
	Version int    `json:"version"`
	Release string `json:"release"`
	Live    bool   `json:"live"`
	Control int    `json:"control"`
}

var client = &http.Client{Timeout: 1500 * time.Millisecond}

func ask() (p ping, ok bool) {
	r, err := client.Get("http://127.0.0.1:3131/ping")
	if err != nil {
		return p, false
	}
	defer r.Body.Close()
	ok = json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&p) == nil && p.App == "tiktok-roblox-queue"
	return p, ok
}

func dataDir() string {
	if d := os.Getenv("QUEUE_DATA"); d != "" {
		return d
	}
	if d := os.Getenv("LOCALAPPDATA"); d != "" {
		return filepath.Join(d, "TikTok Roblox Queue")
	}
	h, _ := os.UserHomeDir()
	return filepath.Join(h, ".tiktok-roblox-queue")
}

func firstFile(paths ...string) string {
	for _, p := range paths {
		if st, err := os.Stat(p); err == nil && !st.IsDir() {
			return p
		}
	}
	return ""
}

func findNode(here string) string {
	if p := firstFile(filepath.Join(here, "app", "node.exe"), filepath.Join(os.Getenv("ProgramFiles"), "nodejs", "node.exe")); p != "" {
		return p
	}
	p, _ := exec.LookPath("node")
	return p
}

// openWindow shows the app in a window of its own, without tabs or an address bar.
// It returns the browser process, or nil when the page went to the normal browser instead.
func openWindow(data string) *os.Process {
	b := findBrowser()
	if b == "" {
		openNormally(base)
		return nil
	}
	cmd := exec.Command(b, "--app="+base, "--user-data-dir="+filepath.Join(data, "window"), "--window-size=1380,920",
		"--no-first-run", "--no-default-browser-check", "--disable-background-mode", "--disable-sync", "--autoplay-policy=no-user-gesture-required")
	cmd.Args = append(cmd.Args, extraFlags()...)
	if cmd.Start() != nil {
		openNormally(base)
		return nil
	}
	return cmd.Process
}

func main() {
	exe, _ := os.Executable()
	here := filepath.Dir(exe)
	data := dataDir()
	os.MkdirAll(data, 0o755)
	kept := keptWindow() // set when this is the first start after an update
	go tidy(here)

	// Already open: bring that window to the front instead of starting a second one.
	if p, ok := ask(); ok && p.Release == release {
		if !bringToFront(appName) {
			if c := openWindow(data); c != nil {
				c.Wait()
			}
		}
		return
	}

	server := filepath.Join(here, "app", "server.mjs")
	if firstFile(server) == "" {
		message("The app folder is missing its files.\n\nUnzip the whole folder first, then open "+appName+" from inside it.", false)
		return
	}
	node := findNode(here)
	if node == "" {
		message("This app needs Node.js, and it was not found on this computer.\n\nInstall it from https://nodejs.org and open "+appName+" again.", false)
		return
	}

	logPath := filepath.Join(data, "log.txt")
	logFile, _ := os.Create(logPath)
	srv := exec.Command(node, server)
	srv.Env = append(os.Environ(), "QUEUE_APP=1")
	srv.Stdout, srv.Stderr = logFile, logFile
	hide(srv)
	stdin, err := srv.StdinPipe() // when this app ends for any reason, the pipe closes and the queue saves and stops
	if err == nil {
		err = srv.Start()
	}
	if err != nil {
		message(fmt.Sprintf("The queue could not start.\n\n%v", err), false)
		return
	}
	ended := make(chan struct{})
	go func() { srv.Wait(); close(ended) }()
	stop := func() {
		stdin.Close()
		select {
		case <-ended:
		case <-time.After(4 * time.Second):
			srv.Process.Kill()
		}
	}
	failed := func() {
		text, _ := os.ReadFile(logPath)
		t := strings.TrimSpace(string(text))
		if len(t) > 600 {
			t = t[len(t)-600:]
		}
		message("The queue stopped.\n\n"+t, false)
	}

	for tries := 0; ; tries++ {
		p, ok := ask()
		if ok && p.Release == release {
			break
		}
		select {
		case <-ended:
			failed()
			return
		case <-time.After(150 * time.Millisecond):
		}
		if ok && p.Release != release && !message("An older Live Queue is still open.\n\nClose its window, then press OK. Your list and settings come along.", true) {
			stop()
			return
		}
		if tries > 150 {
			stop()
			failed()
			return
		}
	}

	win := kept
	if win != nil && !comesBack(ended) { // the window is gone, so open a new one
		win = nil
	}
	if win == nil {
		win = openWindow(data)
	}
	closed := make(chan struct{})
	if win != nil {
		go func() { win.Wait(); close(closed) }()
	}
	// The window counts as closed when its page is gone and its browser has ended. While you are live,
	// the queue keeps going if only the page is gone, for example after your PC wakes up.
	seen, gone, waited := false, 0, 0
	for {
		select {
		case <-ended:
			if srv.ProcessState.ExitCode() == restart {
				update(here, win)
				return
			}
			failed()
			return
		case <-time.After(time.Second):
		}
		p, ok := ask()
		if !ok {
			continue
		}
		over := win == nil
		select {
		case <-closed:
			over = true
		default:
		}
		if p.Control > 0 {
			seen, gone = true, 0
			continue
		}
		gone++
		waited++
		switch {
		case seen && win != nil && over && gone >= 2:
			stop()
			return
		case seen && gone >= 30 && !p.Live:
			stop()
			return
		case !seen && waited == 25: // the window never came up
			openNormally(base)
			win = nil
		case !seen && waited > 180:
			stop()
			return
		}
	}
}
