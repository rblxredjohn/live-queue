#!/usr/bin/env bash
# Makes the vertical promo video: out/promo/Live Queue video.mp4
# Needs ffmpeg, Google Chrome, and Python with playwright, numpy and scipy.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p out/promo
QUEUE_DATA="$(mktemp -d)" QUEUE_NO_BROWSER=1 node src/server.mjs > out/promo/server.txt 2>&1 &
trap "kill $!" EXIT
sleep 1.5
python3 promo/film.py "${1:-full}"
[ "${1:-full}" = full ] || exit 0
cd out/promo
python3 ../../promo/sound.py
ffmpeg -y -loglevel error -i mix.wav -af loudnorm=I=-14:TP=-1.5:LRA=9 -ar 48000 loud.wav
ffmpeg -y -loglevel error -i silent.mp4 -i loud.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -movflags +faststart -shortest part.mp4
mv part.mp4 "Live Queue video.mp4"
