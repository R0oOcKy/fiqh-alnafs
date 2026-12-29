#!/bin/bash
# The nightly copy of the lecture videos to our cloud (owner, 2026-12-08 «schedule this to run at 10pm»;
# 2026-12-09 «slower over nights. Set it for 10pm again today»).
#
#   scripts/host-videos-overnight.sh [START HH:MM] [END HH:MM]      (default 22:00 08:00)
#
# Every night from START to END it copies the three courses one after the other with scripts/host-videos.mjs,
# which skips lectures already in the cloud, waits 3 minutes between lectures, waits out a YouTube block, and
# starts no lecture after END. After each course, and when a night ends, the list of copied lectures
# (src/content/hostedVideos.json) is committed on dev and pushed; nothing goes to main. The next night goes on
# where the last one stopped, until nothing is left. It ends for good when every lecture is copied, when YouTube
# still blocks after waiting, or when a whole night copies nothing (lectures that keep failing need a look).
# Clocks are read every minute, so a Mac asleep (lid closed) before START only delays nothing.
# Report: ~/claudecode/lecture-videos/REPORT.txt; full log: ~/claudecode/lecture-videos/overnight.log.
# Run it under `caffeinate -i -s` so the Mac does not sleep while open.
set -u
REPO="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$HOME/claudecode/lecture-videos"
LOG="$OUT/overnight.log"
REPORT="$OUT/REPORT.txt"
# HOST_VIDEOS_MAPS and HOST_VIDEOS_LIMIT narrow a run, for a test
MAPS=(${HOST_VIDEOS_MAPS:-alif-ba-zawaj alif-ba-tarbiya fiqh-nafs})
START="${1:-22:00}"
END="${2:-08:00}"
mkdir -p "$OUT"
cd "$REPO" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

log() { echo "$(date '+%F %T') $*" >> "$LOG"; }
say() { echo "$*" >> "$REPORT"; }
# the next time HH:MM comes round (today if still ahead, else tomorrow), in seconds since 1970
next_at() {
  local t
  t=$(date -j -f "%Y-%m-%d %H:%M:%S" "$(date +%Y-%m-%d) $1:00" +%s)
  [ "$t" -le "$(date +%s)" ] && t=$((t + 86400))
  echo "$t"
}
left() {
  python3 - "${MAPS[@]}" <<'PY'
import glob, json, re, sys
done = set(json.load(open("src/content/hostedVideos.json")))
n = 0
for m in sys.argv[1:]:
    for f in glob.glob(f"content/maps/{m}/pages/*.md"):
        t = open(f, encoding="utf8").read().split("---")[1]
        if not re.search(r"^type: lecture", t, re.M):
            continue
        v = re.search(r"(?:v=|youtu\.be/|embed/)([\w-]{11})", t)
        if v and v.group(1) not in done:
            n += 1
print(n)
PY
}
commit() {
  if [ "$(git rev-parse --abbrev-ref HEAD)" != "dev" ]; then
    say "  not committed: the repository is not on dev"
    return
  fi
  git diff --quiet -- src/content/hostedVideos.json && return
  if git commit -q -m "$1

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- src/content/hostedVideos.json >> "$LOG" 2>&1; then
    git push -q origin dev >> "$LOG" 2>&1 && say "  on dev: $(git rev-parse --short HEAD)" || say "  committed on dev, but the push failed"
  else
    say "  the commit failed (see the log)"
  fi
}

say "Lecture videos, copied by night ($START to $END). Set up $(date '+%F %T'); $(left) lectures left."
night=0
while :; do
  start=$(next_at "$START")
  log "waiting until $(date -r "$start" '+%F %H:%M')"
  while [ "$(date +%s)" -lt "$start" ]; do sleep 60; done
  night=$((night + 1))
  end=$(next_at "$END")
  before=$(left)
  say ""
  say "Night $night: started $(date '+%F %T'), $before lectures left."
  log "night $night started; until $(date -r "$end" '+%F %H:%M')"
  verdict=""
  for map in "${MAPS[@]}"; do
    log "night $night: $map"
    node scripts/host-videos.mjs --map "$map" --until "$((end * 1000))" ${HOST_VIDEOS_LIMIT:+--limit "$HOST_VIDEOS_LIMIT"} >> "$LOG" 2>&1
    code=$?
    say "  $map: $(grep -E '^copied ' "$LOG" | tail -1)"
    commit "Videos: $map lectures copied to the cloud (night $night)"
    if [ "$code" -eq 4 ]; then verdict="morning"; break; fi
    if [ "$code" -ne 0 ]; then verdict="stopped"; break; fi
  done
  after=$(left)
  say "Night $night: ended $(date '+%F %T'), copied $((before - after)), $after left."
  if [ "$verdict" = "stopped" ]; then
    say "STOPPED for good: $(grep -E '^STOPPED' "$LOG" | tail -1). Nothing more will run until it is started again."
    break
  fi
  if [ "$after" -eq 0 ] || [ -n "${HOST_VIDEOS_LIMIT:-}" ]; then
    say "Finished: every lecture is in the cloud$([ -n "${HOST_VIDEOS_LIMIT:-}" ] && echo ' (test run: only a few)')."
    break
  fi
  if [ "$before" -eq "$after" ]; then
    say "STOPPED: a whole night copied nothing; the lectures left need a look (see the log)."
    break
  fi
done
log "finished"
