#!/usr/bin/env bash
# Astral Age Sprint — assembles video.mp4 and keyframes.jpg from the six
# AI-generated 10-second clips in clips/ (all original, generated for this
# entry) plus an original synth pad made with ffmpeg's own sine sources.
# Run from this directory: bash make-video.sh
set -euo pipefail
cd "$(dirname "$0")"

# 1. Concatenate the six clips in story order.
ls "$PWD"/clips/media-generation-clip*.mp4 | sort | sed "s/^/file '/; s/$/'/" > /tmp/astral-concat.txt

# 2. Original ambient synth pad: five layered sine voices, slow tremolo
# swell, gentle lowpass, fade in/out. No borrowed music, no network.
ffmpeg -y -v error \
  -f lavfi -i "sine=frequency=55:duration=60" \
  -f lavfi -i "sine=frequency=110:duration=60" \
  -f lavfi -i "sine=frequency=164.81:duration=60" \
  -f lavfi -i "sine=frequency=220:duration=60" \
  -f lavfi -i "sine=frequency=329.63:duration=60" \
  -filter_complex "[0:a][1:a][2:a][3:a][4:a]amix=inputs=5:normalize=0,volume=0.18,tremolo=f=0.1:d=0.4,lowpass=f=1200,afade=t=in:st=0:d=3,afade=t=out:st=57:d=3[aout]" \
  -map "[aout]" -t 60 /tmp/astral-pad.m4a

# 3. Stitch the clips, upscale to 1080x1920, attach the pad.
ffmpeg -y -v error -f concat -safe 0 -i /tmp/astral-concat.txt -i /tmp/astral-pad.m4a \
  -filter_complex "[0:v]scale=1080:1920,setsar=1,fps=24[vout]" \
  -map "[vout]" -map 1:a -c:v libx264 -crf 30 -preset medium -pix_fmt yuv420p \
  -c:a aac -b:a 96k -movflags +faststart -t 60 video.mp4

# 4. Stills sheet, exactly the kit's commands (stills in /tmp, never in the repo).
mkdir -p /tmp/astral-stills
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 video.mp4)
for i in 0 1 2 3 4 5 6 7; do
  T=$(awk -v i=$i -v d="$D" 'BEGIN { printf "%.3f", (i + 0.5) * d / 8 }')
  ffmpeg -v error -y -ss "$T" -i video.mp4 -frames:v 1 \
    -vf "scale=248:441:force_original_aspect_ratio=decrease,pad=248:441:(ow-iw)/2:(oh-ih)/2:black" /tmp/astral-stills/still-$i.png
done
ffmpeg -v error -y -i /tmp/astral-stills/still-%d.png -vf "tile=4x2:padding=4:color=black" -frames:v 1 -q:v 3 keyframes.jpg

echo "video.mp4: $(ffprobe -v error -show_entries format=duration,size -of csv=p=0 video.mp4)"
echo "keyframes.jpg: $(stat -c %s keyframes.jpg) bytes, $(ffprobe -v error -show_entries stream=width,height -of csv=p=0 keyframes.jpg)"
