package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

var (
	user32        = syscall.NewLazyDLL("user32.dll")
	messageBox    = user32.NewProc("MessageBoxW")
	findWindow    = user32.NewProc("FindWindowW")
	showWindow    = user32.NewProc("ShowWindow")
	isIconic      = user32.NewProc("IsIconic")
	setForeground = user32.NewProc("SetForegroundWindow")
)

func text(s string) *uint16 { p, _ := syscall.UTF16PtrFromString(s); return p }

// message shows a normal Windows message. With cancel it returns false when Cancel is pressed.
func message(s string, cancel bool) bool {
	kind := uintptr(0x40 | 0x10000) // information, in front
	if cancel {
		kind |= 1
	}
	r, _, _ := messageBox.Call(0, uintptr(unsafe.Pointer(text(s))), uintptr(unsafe.Pointer(text(appName))), kind)
	return r == 1
}

func bringToFront(title string) bool {
	h, _, _ := findWindow.Call(0, uintptr(unsafe.Pointer(text(title))))
	if h == 0 {
		return false
	}
	if min, _, _ := isIconic.Call(h); min != 0 {
		showWindow.Call(h, 9)
	}
	setForeground.Call(h)
	return true
}

// hide starts the queue without the black window.
func hide(c *exec.Cmd) {
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000}
}

func findBrowser() string {
	a, b, l := os.Getenv("ProgramFiles(x86)"), os.Getenv("ProgramFiles"), os.Getenv("LOCALAPPDATA")
	edge, chrome, brave := filepath.Join("Microsoft", "Edge", "Application", "msedge.exe"), filepath.Join("Google", "Chrome", "Application", "chrome.exe"), filepath.Join("BraveSoftware", "Brave-Browser", "Application", "brave.exe")
	return firstFile(filepath.Join(a, edge), filepath.Join(b, edge), filepath.Join(l, edge), filepath.Join(b, chrome), filepath.Join(a, chrome), filepath.Join(l, chrome), filepath.Join(b, brave), filepath.Join(l, brave))
}

func extraFlags() []string { return nil }

func openNormally(url string) {
	c := exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	c.Start()
}
