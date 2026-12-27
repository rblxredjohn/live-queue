//go:build !windows

package main

// Only used to test the same program on Linux.
import (
	"fmt"
	"os"
	"os/exec"
	"strings"
)

func message(s string, cancel bool) bool {
	fmt.Println("MESSAGE:", strings.ReplaceAll(s, "\n", " "))
	return os.Getenv("TEST_CANCEL") == ""
}
func bringToFront(title string) bool { fmt.Println("FRONT", title); return true }
func hide(c *exec.Cmd)               {}
func findBrowser() string            { return "/usr/bin/google-chrome" }
func extraFlags() []string           { return []string{"--no-sandbox", "--remote-debugging-port=9333"} }
func openNormally(url string)        { fmt.Println("NORMAL BROWSER", url) }
