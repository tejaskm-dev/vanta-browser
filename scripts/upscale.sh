#!/usr/bin/env bash
# Upscale a video plate locally with Real-ESRGAN (realesr-animevideov3 x2), then
# supersample down to the target height. Audio is dropped (plates are silent).
#
#   scripts/upscale.sh <in.mp4> <out.mp4> [target_height=1080] [--denoise]
#
# --denoise adds a light temporal denoise (hqdn3d) to calm frame-to-frame shimmer.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ESR="$ROOT/tools/realesrgan/realesrgan-ncnn-vulkan"
MODELS="$ROOT/tools/realesrgan/models"

IN="${1:?input video}"
OUT="${2:?output video}"
HEIGHT="${3:-1080}"
DENOISE="${4:-}"

[[ -x "$ESR" ]] || { echo "Real-ESRGAN not found at $ESR" >&2; exit 1; }

WORK="$(mktemp -d "${TMPDIR:-/tmp}/upscale.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/in" "$WORK/out"

FPS="$(ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate -of csv=p=0 "$IN")"
echo "› extracting frames ($FPS fps)"
ffmpeg -v error -i "$IN" -fps_mode passthrough "$WORK/in/%06d.png"

echo "› upscaling $(ls "$WORK/in" | wc -l | tr -d ' ') frames ×2 (realesr-animevideov3)"
"$ESR" -i "$WORK/in" -o "$WORK/out" -n realesr-animevideov3 -s 2 -m "$MODELS" -f png >/dev/null 2>&1

VF="scale=-2:${HEIGHT}:flags=lanczos"
[[ "$DENOISE" == "--denoise" ]] && VF="hqdn3d=1.5:1.5:3:3,${VF}"

echo "› encoding → $OUT (${HEIGHT}p)"
ffmpeg -v error -y -framerate "$FPS" -i "$WORK/out/%06d.png" -vf "$VF" \
  -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -movflags +faststart -an "$OUT"

ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate,nb_frames -of compact=p=0 "$OUT"
