#!/usr/bin/env bash
# Regenerates the screenshots of the user guide (src/renderer/assets/guide/<lang>/<chapter>.jpg) from demo data.
# Usage: cd electron && ./scripts/guide-screenshots.sh [lang …]   (default: en de fr)
set -euo pipefail
cd "$(dirname "$0")/.."
LANGS=${*:-en de fr}
W=$(mktemp -d); D="$W/Event report demo/sorted_videos"; FF=$(node -p "require('ffmpeg-static')")
trap 'rm -rf "$W"' EXIT

# --- demo data: synthetic road videos (no customer data)
video() {
  "$FF" -loglevel error -f lavfi -i "color=c=0x50555c:s=640x360:d=4,drawbox=x=0:y=0:w=640:h=80:color=0x6f8a5a:t=fill,drawbox=x=0:y=290:w=640:h=70:color=0x6f8a5a:t=fill,drawbox=x=0:y=183:w=640:h=4:color=white@0.85:t=fill,drawbox=x=0:y=86:w=640:h=3:color=white@0.9:t=fill,drawbox=x=0:y=282:w=640:h=3:color=white@0.9:t=fill,drawbox=x='mod(t*$2\,720)-70':y=$3:w=74:h=36:color=$4:t=fill" -pix_fmt yuv420p "$1"
}
n=0
for t in Stopped_Vehicle:6 Wrong_Way:3 Pedestrian:4; do
  name=${t%%:*}; cnt=${t##*:}; mkdir -p "$D/$name/true alarm" "$D/$name/false alarm"
  for i in $(seq 1 "$cnt"); do n=$((n+1)); cam=$((100 + (n % 12) + 1))
    video "$D/$name/K${cam}_2026-11-2$((i % 7 + 1))_0${i}-1${i}-0${i}.mp4" $((60 + i * 25)) $((110 + (i % 3) * 70)) "0x$(printf '%02x' $((150 + i * 15)))4040"
  done
done
python3 - "$D" << 'PY'
import json, os, sys
d = sys.argv[1]; vids = {}
for t in os.listdir(d):
    for root, _, files in os.walk(os.path.join(d, t)):
        for f in files:
            if f.endswith('.mp4'): vids[f] = {"source": f.split('_')[0], "type": t}
json.dump({"zip": "Event report demo.zip", "format": "cascade", "events": len(vids), "sources": [f"K{100+i}" for i in range(1, 13)],
           "first": "2026-11-21T00:00:00Z", "last": "2026-11-28T00:00:00Z", "videos": vids}, open(os.path.join(d, "report_info.json"), "w"))
PY
SV="$D/Stopped_Vehicle"; f=($(cd "$SV" && ls *.mp4))
mv "$SV/${f[0]}" "$SV/${f[1]}" "$SV/false alarm/"; mv "$SV/${f[2]}" "$SV/true alarm/"
mv "$D/Wrong_Way/$(ls "$D/Wrong_Way" | grep mp4 | head -1)" "$D/Wrong_Way/true alarm/"
cat > "$D/video_flags.json" << JSON
{"badWeather": ["${f[1]}"], "comments": {"${f[0]}": {"cause": "Shadow of a truck on the hard shoulder", "action": "Detection zone adjusted"},
 "${f[1]}": {"cause": "Reflection on wet road", "action": ""}}}
JSON

shot() { # lang out selector width delay script
  local ud="$W/ud-$1"; mkdir -p "$ud"
  echo "{\"language\":\"$1\",\"appearance\":\"light\",\"letterhead\":\"flir\",\"reportAuthor\":\"Max Mustermann\",\"explorerRoot\":\"$D\"}" > "$ud/settings.json"
  FAA_SCREENSHOT="$2" FAA_SHOT_SELECTOR="$3" FAA_SHOT_WIDTH="$4" FAA_SHOT_PAD=6 FAA_DELAY="$5" FAA_SCRIPT="$6" \
    npx electron . --user-data-dir="$ud" > /dev/null 2>&1 || true
  [ -f "$2" ] && echo "  ✓ $(basename "$2")" || echo "  ✗ $(basename "$2")"
}
OPEN="await setExplorerRoot('$D'); S.explorer.expanded.add('$SV'); await reloadAll(); await reveal('$SV/${f[3]}'); await new Promise(r=>setTimeout(r,1500)); \$('video').pause(); \$('video').currentTime=1.6;"
REPORT="await setExplorerRoot('$D'); await openReport(); S.report.cameras=12; S.report.cameraName='Tunnel Demo'; renderReportSheet();"
for L in $LANGS; do
  echo "[$L]"; O="src/renderer/assets/guide/$L"; mkdir -p "$O"
  shot "$L" "$O/start.jpg" "" 1200 3500 "(async()=>{ $OPEN })()"
  shot "$L" "$O/analyze.jpg" "#sheet" 620 2000 "(async()=>{ $OPEN openSheet('sorter'); S.sorter.zip={path:'/Users/demo/Downloads/Event report demo.zip',size:183500000}; renderSheet(); })()"
  shot "$L" "$O/explorer.jpg" "#explorerTile|#classifyColumn" 760 3500 "(async()=>{ $OPEN })()"
  shot "$L" "$O/rate.jpg" "#validateBar|#commentBar" 900 3500 "(async()=>{ await setExplorerRoot('$D'); await reveal('$SV/false alarm/${f[0]}'); await new Promise(r=>setTimeout(r,1500)); \$('video').pause(); })()"
  shot "$L" "$O/player.jpg" "#playerTile" 900 3500 "(async()=>{ $OPEN })()"
  shot "$L" "$O/report.jpg" "#sheet" 1000 3000 "(async()=>{ $REPORT })()"
  shot "$L" "$O/targets.jpg" "#rpPopover" 520 3000 "(async()=>{ $REPORT toggleTargetEditor(); })()"
  shot "$L" "$O/export.jpg" ".export-foot" 1000 3000 "(async()=>{ $REPORT })()"
  shot "$L" "$O/project.jpg" ".r2-panel" 900 3500 "(async()=>{ $REPORT await openReport2(); Object.assign(S.r2.data.project,{name:'Tunnel Demo',orderNo:'4500000000',projectManager:'Max Mustermann',salesManager:'Erika Musterfrau'}); Object.assign(S.r2.data.document,{location:'Tunnel Demo',recipients:'Customer, FLIR'}); renderReport2(); })()"
  shot "$L" "$O/settings.jpg" "#sheet" 760 2000 "(async()=>{ await setExplorerRoot('$D'); openSheet('settings'); })()"
done
