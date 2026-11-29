#!/bin/bash
# Cut the advert from the filmed frames: one segment a scene with its caption, then joined.
#   tools/advert/edit.sh [frames dir] [out.mp4]      from the repository's root, after film.cjs has filmed every scene
set -euo pipefail
F=${1:-clips/advert/frames} OUT=${2:-clips/advert.mp4} W=clips/advert/work; rm -rf $W; mkdir -p $W
BOLD=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf SANS=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf
ENC="-c:v libx264 -pix_fmt yuv420p -crf 17 -preset slow -r 30"
n=0
# seg <scene> <first frame> <frames> <caption> [extra filter]
seg() { local scene=$1 from=$2 count=$3 cap=$4 extra=${5:-null}; n=$((n + 1)); local o=$(printf '%s/%02d-%s.mp4' $W $n $scene)
  printf '%s' "$cap" > $W/cap$n.txt
  local text="drawtext=fontfile=$BOLD:textfile=$W/cap$n.txt:fontsize=30:fontcolor=white:x=(w-text_w)/2:y=h-86:box=1:boxcolor=black@0.45:boxborderw=14:alpha='min(1,max(0,(t-0.2)/0.3))'"
  [ -z "$cap" ] && text=null
  ffmpeg -v error -y -framerate 30 -start_number $from -i $F/$scene/f%05d.jpg -frames:v $count -vf "$extra,$text" $ENC $o
  echo "file '$(basename $o)'" >> $W/list.txt; }

printf 'B A T T L E   R O O M' > $W/title.txt; printf 'ZERO-GRAVITY TEAM BATTLES' > $W/sub.txt; printf 'Play in the browser, or on Windows, macOS and Linux' > $W/where.txt
A="alpha='min(1,max(0,(2.1-t)/0.4))'"
TITLE="fade=t=in:st=0:d=0.5,drawtext=fontfile=$BOLD:textfile=$W/title.txt:fontsize=84:fontcolor=white:x=(w-text_w)/2:y=h/2-80:shadowcolor=black@0.8:shadowx=0:shadowy=3:$A,drawtext=fontfile=$SANS:textfile=$W/sub.txt:fontsize=26:fontcolor=0x9fdcff:x=(w-text_w)/2:y=h/2+30:shadowcolor=black@0.8:shadowx=0:shadowy=2:$A"

seg open      0 66 ''                                              "$TITLE"
seg open     66 66 'No floor. No ceiling. Push off and fly.'
seg gunfreeze 0 87 'A shot freezes what it hits.'
seg rope      0 105 'Rope a star. Reel in. Let go.'
seg melee     0 132 'Or carry the blade in.'
seg fp        0 126 'Raise it just as the shot comes, and it goes back.'
seg ret       0 141 'Late, the guard only blocks. On time, it returns the shot.'
seg parry     6 111 'Parry the cut. Throw the blade.'
seg clash     0 111 'Two cuts that meet send both of you drifting.' 'fade=t=out:st=3.3:d=0.4'

# the end card
n=$((n + 1)); ffmpeg -v error -y -f lavfi -i "color=c=0x05070c:s=1280x720:r=30:d=2.8" -vf "drawtext=fontfile=$BOLD:textfile=$W/title.txt:fontsize=84:fontcolor=white:x=(w-text_w)/2:y=h/2-110,drawtext=fontfile=$SANS:textfile=$W/sub.txt:fontsize=26:fontcolor=0x9fdcff:x=(w-text_w)/2:y=h/2,drawtext=fontfile=$SANS:textfile=$W/where.txt:fontsize=24:fontcolor=0xcfd6e4:x=(w-text_w)/2:y=h/2+70,fade=t=in:st=0:d=0.5" $ENC $W/$(printf '%02d' $n)-end.mp4
echo "file '$(printf '%02d' $n)-end.mp4'" >> $W/list.txt

ffmpeg -v error -y -f concat -safe 0 -i $W/list.txt -c copy -movflags +faststart "$OUT"
ffprobe -v error -show_entries format=duration,size -of default=nw=1 "$OUT"
