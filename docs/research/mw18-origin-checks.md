# MW18 public reaction checks

This is a private evidence audit. No database or publishing client is involved. No API key, paid lookup or LLM is required. A source match establishes continuity of the public post and a match to a participating player. It does not establish supporter identity, intent or ranking eligibility.

## 31 December 2026 run

At 03:46 UTC the isolated local run used the saved MW18 checkpoint, fresh fixture and appearance data, and direct origin reads. No confirmed final cutoff was available. Of 487 discovery items, 41 were other sources outside this two-platform check.

|Result|Bluesky|Mastodon|
|---|---:|---:|
|Player-specific positive leads|9|0|
|Negative leads|0|0|
|Matched, insufficient or ambiguous sentiment|334|3|
|Restricted or record mismatch|91|0|
|Timestamp or author identity mismatch|0|5|
|Quoted record|1|0|
|Unavailable|3|0|
|Total|438|8|

Nine distinct players have leads. Reading all nine originals found praise alongside possible humour and chants. No one should infer nine verified fans. No negative lead means no negative signal met these checks in this sample. It cannot establish public consensus. All 446 URLs fail the current publication allowlist. Zero promotions. Replaying the same checkpoint reproduced the counts.

## Windows update

Use the existing default-profile fanpulse-free job. Use PowerShell in the checkout that fanpulse.json points to. No new agent, schedule, Python install or provider change is necessary. Check for local edits and Node 24 or later first.

```powershell
Set-Location "$HOME\FanPulse-Hermes"
git status --short
node --version
Get-Content "$env:LOCALAPPDATA\hermes\scripts\fanpulse.json" | ConvertFrom-Json | Select-Object worker,node,private
```

If the tree is clean and this is the configured checkout, run one line at a time. Stop on errors. Keep any local edits.

```powershell
git fetch origin
git switch main
git pull --ff-only origin main
Test-Path .\scripts\public-reactions.mjs
hermes cron run 55fc998ae023
```

After merge the file check should return True. The launcher starts a child process. Confirm a new finished timestamp and exitCode in health.json. An incomplete platform scan can return a nonzero code. Review the per-source status in that case.

```powershell
Get-Content "$HOME\.fanpulse-review\health.json"
Get-Content "$HOME\.fanpulse-review\mw18-origin-summary.json"
Start-Process "$HOME\.fanpulse-review\summary.html"
```

The live scanner must save 2026-18.json first. The origin worker reads the previous checkpoint in parallel with live discovery. Allow another scheduled tick if it has just been created. Up to six requests per tick, 25 Bluesky records per request, one Mastodon status per request. If pending remains, let the next ticks run. Keep Hermes running and the PC awake. Results can differ across machines.

For an isolated replay, set FP_PRIVATE_DIR to a separate private folder containing a copy of 2026-18.json. Run `node scripts/public-reactions.mjs` there from the checkout with that environment variable set. This allows up to 40 requests per invocation. Avoid concurrent runs on the same directory. Use `node scripts/free-monitor.mjs --offline` to regenerate the private dashboard without new network reads.

Never upload mw18-origin-review.json, the checkpoint, index.html or the cache. The review file contains source URLs for local inspection. Only the summary contains aggregate counts alone. A sample with a null cutoff remains provisional. A changed roster, match signature or final window triggers a new pass. Normal checkpoint expiry removes derived audit files on a subsequent tick. The existing independent closed-round audit and X/Reddit evidence gate remain unchanged.
