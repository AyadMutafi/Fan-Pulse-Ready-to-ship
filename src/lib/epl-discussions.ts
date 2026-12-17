// Editorial paraphrases with direct sources. Never use them as posts or scored sentiment.
// UTC kickoff date and ordered clubs survive replacement of local LeagueMatch IDs.
const discussions: Record<string, { source: string; url: string; summary: string }> = {
  "2026-12-13:ARS:BOU": {
    "source": "r/Gunners",
    "url": "https://www.reddit.com/r/Gunners/comments/1yjy2kr/postmatch_thread_arsenal_41_afc_bournemouth/",
    "summary": "One Arsenal supporter credited Ben White’s overlapping runs with opening up space and wanted Ødegaard on the pitch for the full game."
  },
  "2026-12-13:BHA:EVE": {
    "source": "r/Everton",
    "url": "https://www.reddit.com/r/Everton/comments/1yjudbm/match_thread_brighton_hove_albion_vs_everton/",
    "summary": "Everton supporters questioned Moyes’ first-half tactics and the decision to wave away a late penalty appeal."
  },
  "2026-12-13:SUN:NFO": {
    "source": "r/nffc",
    "url": "https://www.reddit.com/r/nffc/comments/1yjy4tb/postmatch_thread_sunderland_22_nottingham_forest/",
    "summary": "Some Forest fans felt fortunate to take a point. Others thought neither side had done enough to win."
  },
  "2026-12-12:MCI:CHE": {
    "source": "r/MCFC",
    "url": "https://www.reddit.com/r/MCFC/comments/1yjbu3i/post_match_thread_man_city_3_3_chelsea_premier/",
    "summary": "City supporters debated Haaland’s missed chance and how often his teammates got the ball to him."
  },
  "2026-12-13:COV:AVL": {
    "source": "r/avfc",
    "url": "https://www.reddit.com/r/avfc/comments/1yk1lv3/post_match_thread_coventry_06_aston_villa/",
    "summary": "A Villa supporter highlighted how Coventry’s push forward after half-time opened space for Villa’s wingers."
  },
  "2026-12-12:FUL:BRE": {
    "source": "r/Brentford",
    "url": "https://www.reddit.com/r/Brentford/comments/1yj8aml/postmatch_thread_fulham_02_brentford_premier/",
    "summary": "One Brentford supporter singled out the midfield for taking control of the derby."
  },
  "2026-12-12:IPS:NEW": {
    "source": "The Mag",
    "url": "https://www.themag.co.uk/2026/12/instant-newcastle-fan-writer-reaction-after-ipswich-town-0-newcastle-united-3/",
    "summary": "Newcastle supporter Nat Seaton said Fernández-Pardo’s second goal and all-round play made the trip worthwhile."
  },
  "2026-12-12:LIV:LEE": {
    "source": "r/LiverpoolFC",
    "url": "https://www.reddit.com/r/LiverpoolFC/comments/1yj86zu/ft_liv_0_0_lee/",
    "summary": "One Liverpool fan praised Wirtz and felt the chances were there to win. Another wanted more balance in midfield."
  },
  "2026-12-13:CRY:MUN": {
    "source": "r/reddevils",
    "url": "https://www.reddit.com/r/reddevils/comments/1yk1n8x/match_thread_crystal_palace_vs_manchester_united/",
    "summary": "United supporters voiced concern after seeing Lammens jog off gingerly."
  },
  "2026-12-06:NEW:SUN": {
    "source": "r/NUFC",
    "url": "https://www.reddit.com/r/NUFC/comments/1yedggx/post_match_thread_newcastle_united_0_1_sunderland/",
    "summary": "One Newcastle supporter was proud of the players’ effort despite the derby defeat."
  },
  "2026-12-06:TOT:ARS": {
    "source": "r/coys",
    "url": "https://www.reddit.com/r/coys/comments/1yegttt/postmatch_thread_tottenham_1_1_arsenal/",
    "summary": "Spurs supporters praised the performance but rued the chances to score a second, especially Porro hitting the woodwork."
  },
  "2026-12-06:EVE:FUL": {
    "source": "r/fulhamfc",
    "url": "https://www.reddit.com/r/fulhamfc/comments/1yedfe3/postmatch_thread_everton_vs_fulham_premier_league/",
    "summary": "One Fulham supporter credited Kenny Tete with rescuing the result and called for defensive reinforcements in January."
  }
}

export function matchDiscussion(kickoff: string, home: string, away: string) {
  return discussions[`${kickoff.slice(0, 10)}:${home}:${away}`]
}

/** Editorial excerpts are match context only. Never use them to score a player. */
export function reviewedDiscussions() {
  return Object.entries(discussions).map(([key, discussion]) => {
    const [date, home, away] = key.split(':')
    return { date, home, away, ...discussion }
  }).sort((a, b) => b.date.localeCompare(a.date))
}

export function clubDiscussions(fixtures: readonly {
  kickoffAt: Date; homeTeamCode: string; awayTeamCode: string
}[], club: string) {
  return fixtures.flatMap(({ kickoffAt, homeTeamCode: home, awayTeamCode: away }) => {
    if (club !== home && club !== away) return []
    const discussion = matchDiscussion(kickoffAt.toISOString(), home, away)
    return discussion ? [{ home, away, ...discussion }] : []
  })
}
