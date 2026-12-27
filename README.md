# Live Queue

A viewer queue for TikTok LIVE, made for streamers who review or play Roblox games. Viewers type `!join` and a game name in your chat and appear in a list on your stream. Gifts are optional and let people skip spots.

![The app, with a live preview of the stream graphics](docs/app.png)

![The slim banner](docs/banner.png)

![The Christmas theme, with snow, lights and a sleigh](docs/christmas.png)

> Live Queue is an unofficial fan project. It is not made, approved or supported by TikTok or Roblox.

## What it does

* Reads your TikTok LIVE chat and gifts. It never asks for your TikTok password.
* Coin levels you choose, for example 10 coins for 1 spot and 1,000 coins for the whole queue. Coins add up.
* Animated graphics for your stream: a queue list, a banner and a slim banner.
* A Stop button that shows viewers the queue is done.
* Tells you when there is a new version and updates itself with one click.
* Change every color, font, shape, word, rule and sound, with a live preview.
* Ready made themes, and effects you can mix: snow, snowflakes, stars, candy canes, a string of lights, presents, a snowstorm, and a sleigh when someone skips the whole queue.

## Use it on Windows

You need Windows 10 or 11, [Node.js](https://nodejs.org) 20 or newer, and Microsoft Edge, which comes with Windows.

1. Download the app zip from the Releases page of this repository.
2. Right click the zip, choose **Extract All**, and open **Live Queue** inside the folder.
3. Windows may warn you, because the app is not signed. Click **More info**, then **Run anyway**. If you prefer, build it yourself with the steps below.
4. Type your TikTok username and press **Connect**.
5. In the **Setup** tab, copy the links and add them to TikTok LIVE Studio as a Link source, or to OBS as a Browser source.

## Updates

When the app opens, and every 6 hours after that, it asks GitHub if there is a newer release. If there is, you see a bar with **Update now**. It downloads the release from this repository, checks it against the fingerprint GitHub lists, swaps the files and opens again. Nothing is installed without your click, and never while you are live. You can switch it off in the **Setup** tab. If you share your own version, change `REPO` in `src/update.mjs`.

## Run it from the code

This works on Windows, Mac and Linux, and opens in your browser.

```
npm install
npm start
```

Run the tests with `npm test`.

## Build the Windows app

You also need [Go](https://go.dev/dl/) 1.24 or newer. The finished folder appears in `out`.

```
npm install
npm run build
```

## Good to know

* TikTok has no official way to read live chat. This project uses [TikTok Live Connector](https://github.com/zerodytrash/TikTok-Live-Connector), which can stop working when TikTok changes something. That library connects with help from [Euler Stream](https://www.eulerstream.com), which has limits on free use.
* Everything runs on your own computer. Your list, settings and viewer names are saved in `%LOCALAPPDATA%\TikTok Roblox Queue` on Windows and in `.tiktok-roblox-queue` in your home folder elsewhere. Please do not upload that folder.
* TikTok LIVE Studio does not accept links to `localhost`, so the app uses `localtest.me`, a public name that points back to your own computer.
* Follow the TikTok rules for gifts, and keep the free queue moving.

## License

[GNU Affero General Public License 3.0](LICENSE). You can use, change and share it, and versions you share must stay open source too. The fonts use the SIL Open Font License, listed in [public/FONTS.txt](public/FONTS.txt).
