# Home and Ballon d'Or race refresh

The home view leads with one club-voting action, up to two transfers with
recorded votes, match context, and a three-player race preview. Stories,
recent-match archive, and duplicate transfer cards move behind Explore.
No seed-only transfer can be a lead card. This is deliberately a narrower
public surface while A2 reconciles the underlying transfer evidence.

The public Ballon d'Or API excludes contenders with no usable active source or
successful recomputation. It exposes `lastSuccessfulAt` from the persisted
computation, never from request time. No sourced candidates means Awaiting.
One minute cache bounds admin adjustment latency. Editorial priority requires a
public reason and future expiry. Expiry immediately invalidates the cached
ordering; measured scores never change. Clearing the priority restores computed
order. Admin edits are written to an append-only audit table. A weekly GitHub
Actions job recomputes curated source scores, reports updated and skipped rows,
and fails
if it cannot produce any sourced ranking. Set repository variable
`RACE_BASE_URL` to the verified deployment base URL and secret
`RACE_ADMIN_PASSWORD` to the deployed admin password to enable the schedule.
These values must not be committed. Run the workflow once manually before
trusting its Friday cadence. Source ingestion remains administered through the
existing `/admin/ballon-dor` dashboard; this workflow does not invent sources.

Publication requires an explicit `BALLON_DOR_ACTIVE_EDITION` year on the server
and a reviewed `editionYear` on each contender. Legacy rows are unassigned and
therefore remain unpublished. The Docker entrypoint applies the additive
SQLite schema migration on persistent volumes before starting Next.js; run it
against a copied database in staging before deploying. The shared admin
password records the role `admin`, not a person's identity. Independent verified
source ingestion, source expiry rules, and identified admin accounts remain
follow-up work. Until source ingestion and edition review are complete, show
Awaiting. The live deployment is not updated by this branch.
