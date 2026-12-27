#!/usr/bin/env bash
set -euo pipefail
umask 077
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
ml=scripts/football-ml
python3 scripts/fan-corpus.py "$1" > "$work/original"
python3 scripts/fan-corpus.py "$1" --holdout > "$work/holdout"
python3 - "$work" <<'PY' | node "$ml/blind.mjs" "$3" > "$work/blind"
import json,sys,pathlib
rows=[(h,t) for f in ['original','holdout'] for _,h,_,t in json.loads((pathlib.Path(sys.argv[1])/f).read_text())]
if len(set(h for h,_ in rows))!=848:sys.exit('Duplicate or missing samples')
print(json.dumps(rows))
PY
node "$ml/run.mjs" "$2" 100 "$work/blind" < "$work/original" > "$work/results"
node "$ml/run.mjs" "$2" 6 "$work/blind" < "$work/holdout" > "$work/extra"
python3 - "$work" <<'PY'
import json,sys,pathlib
print(json.dumps({f:json.loads((pathlib.Path(sys.argv[1])/f).read_text()) for f in ['results','extra']},indent=2))
PY
