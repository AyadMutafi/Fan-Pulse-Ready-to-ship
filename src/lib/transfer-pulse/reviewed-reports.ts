// Editorial links only. These cannot create voting records or qualify an X saga.
const sources = {
  'Gianluca Di Marzio': { tier: 1, origin: 'https://www.gianlucadimarzio.com' },
  'Sky Sports News': { tier: 2, origin: 'https://www.skysports.com' },
} as const

const articles = [
  {
    date: '2026-12-17',
    source: 'Sky Sports News',
    title: 'Antonio Nusa',
    summary: 'Arsenal have stepped up their interest in the winger. RB Leipzig are reluctant to sell.',
    url: 'https://www.skysports.com/football/news/13622626/arsenal-transfer-news-antonio-nusa-interest-intensifying-ahead-of-january-transfer-window',
  },
  {
    date: '2026-12-16',
    source: 'Sky Sports News',
    title: 'Lewis Hall or Antonee Robinson',
    summary: 'Manchester United are considering left-back options at Newcastle and Fulham.',
    url: 'https://www.skysports.com/football/news/13624476/man-utd-transfer-news-lewis-hall-and-antonee-robinson-among-january-targets-but-not-florin-balogun',
  },
  {
    date: '2026-12-16',
    source: 'Sky Sports News',
    title: 'Lamine Camara',
    summary: 'Liverpool are considering the Monaco midfielder. A January move may depend on a sale.',
    url: 'https://www.skysports.com/football/news/13624483/liverpool-transfer-news-reds-interested-in-monaco-midfielder-lamine-camara-ahead-of-january-window',
  },
  {
    date: '2026-12-15',
    source: 'Sky Sports News',
    title: 'Jarell Quansah',
    summary:
      'Chelsea and Manchester United are monitoring the defender. Bayer Leverkusen have rebuffed approaches.',
    url: 'https://www.skysports.com/football/news/13624231/jarell-quansah-chelsea-and-man-utd-monitor-bayer-leverkusen-centreback',
  },
  {
    date: '2026-12-14',
    source: 'Sky Sports News',
    title: 'John Stones',
    summary: 'Inter are open to a January exit. The defender has been offered to Premier League clubs.',
    url: 'https://www.skysports.com/football/news/13623724/john-stones-transfer-news-inter-milan-willing-to-let-former-man-city-defender-leave-in-january-after-just-six-months',
  },
  {
    date: '2026-12-11',
    source: 'Sky Sports News',
    title: 'Will Lankshear',
    summary: 'Middlesbrough say the striker is unavailable despite interest from Everton and Newcastle.',
    url: 'https://www.skysports.com/football/news/13622323/will-lankshear-transfer-news-middlesbrough-insist-striker-not-for-sale-amid-interest-from-everton-and-newcastle',
  },
  {
    date: '2026-12-11',
    source: 'Gianluca Di Marzio',
    title: 'Marlon Gomes and Alisson Santana',
    summary:
      'Juventus, Inter, Fiorentina and Como have watched the Shakhtar pair. A January move looks unlikely.',
    url: 'https://www.gianlucadimarzio.com/calciomercato/serie-a-calciomercato-marlon-alisson-juventus-inter-shakhtar-500586',
  },
] as const

export function recentReports(status: string, now: number) {
  if (status !== 'active' && status !== 'all') return []
  return articles
    .flatMap((article) => {
      const { origin, tier } = sources[article.source]
      const age = now - Date.parse(article.date)
      if (!article.url.startsWith(origin + '/') || !(age >= 0 && age < 21 * 86400000)) return []
      return [{ ...article, tier }]
    })
    .sort((a, b) => b.date.localeCompare(a.date))
}
