# Home and Ballon d'Or race refresh

The home view leads with one club-voting action, up to two transfers with
recorded votes, match context, and a three-player race preview. Stories,
recent-match archive, and duplicate transfer cards move behind Explore.
No seed-only transfer can be a lead card. This is deliberately a narrower
public surface while A2 reconciles the underlying transfer evidence.

The public Ballon d'Or API excludes contenders with no usable active source or
successful recomputation. It exposes `lastSuccessfulAt` from the persisted
computation, never from request time. No sourced candidates means Awaiting.
One minute cache bounds admin adjustment latency. Existing `manualBuzzScore`
acts only as a labelled editorial sorting priority with a required public
reason; it cannot rewrite the measured score. Clearing it restores computed
order. A weekly GitHub Actions job recomputes curated source scores and fails
if it cannot produce any sourced ranking. Set repository variable
`RACE_BASE_URL` to the verified deployment base URL and secret
`RACE_ADMIN_PASSWORD` to the deployed admin password to enable the schedule.
These values must not be committed. Run the workflow once manually before
trusting its Friday cadence. Source ingestion remains administered through the
existing `/admin/ballon-dor` dashboard; this workflow does not invent sources.

The edition rollover, temporary overrides with expiry, full audit history, and
independent verified source ingestion remain follow-up work. The current
legacy seeded contender scores, source default values, and World Cup-era
text require a data migration before publishing a new award cycle. Keep the
public race in Awaiting if that migration has not run. The live deployment is
not updated by this branch.
