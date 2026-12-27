#!/usr/bin/env bash
set -euo pipefail
umask 077
ml=scripts/football-ml
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
python3 scripts/fan-corpus.py "$1" >"$work/original"
python3 scripts/fan-corpus.py "$1" --holdout >"$work/holdout"
python3 - "$work" <<'PY'
import json,sys,pathlib
d=pathlib.Path(sys.argv[1])
original=json.loads((d/'original').read_text())
all_rows=original+json.loads((d/'holdout').read_text())
(d/'review').write_text(json.dumps([[h,t] for _,h,_,t in original]))
(d/'inference').write_text(json.dumps([[l,h,t] for l,h,_,t in all_rows]))
PY
node "$ml/blind.mjs" "$3" <"$work/review" >"$work/decisions" &
pid=$!
node "$ml/signals.mjs" "$2" <"$work/inference" >"$work/signals"
wait "$pid"
python3 "$ml/train.py" "$work" "$4"
