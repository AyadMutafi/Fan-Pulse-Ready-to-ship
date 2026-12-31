// Editorial links only. These cannot create voting records or qualify an X saga.
const sources = {
  'Gianluca Di Marzio': { tier: 1, origin: 'https://www.gianlucadimarzio.com' },
  'Sky Sports News': { tier: 2, origin: 'https://www.skysports.com' },
} as const

const articles = [
  {
    date: "2026-12-30",
    source: "Gianluca Di Marzio",
    title: "Gvidas Gineitis",
    summary: "Bologna contacted Torino about the midfielder. No formal bid was reported.",
    url: "https://www.gianlucadimarzio.com/calciomercato/gineitis-bologna-torino-richiesta-501335",
  },
  {
    date: "2026-12-30",
    source: "Gianluca Di Marzio",
    title: "Iannarilli or Cragno",
    summary: "Juve Stabia contacted Avellino about Iannarilli and also have Cragno on their shortlist.",
    url: "https://www.gianlucadimarzio.com/calciomercato/juve-stabia-iannarilli-cragno-acquisti-cessioni-30-dicembre-2026-501323",
  },
  {
    date: "2026-12-30",
    source: "Gianluca Di Marzio",
    title: "Morten Frendrup",
    summary: "Olympiacos made a fresh enquiry about the Genoa midfielder. Bologna are also interested.",
    url: "https://www.gianlucadimarzio.com/calciomercato/calciomercato-genoa-frendrup-olympiacos-bologna-501322",
  },
  {
    date: "2026-12-30",
    source: "Gianluca Di Marzio",
    title: "El Bilal Touré",
    summary: "Monza are a possible loan destination if the striker returns to Atalanta from Parma.",
    url: "https://www.gianlucadimarzio.com/calciomercato/calciomercato-parma-toure-news-30-dicembre-2026-501307",
  },
  {
    date: "2026-12-30",
    source: "Gianluca Di Marzio",
    title: "Artem Dovbyk",
    summary: "Valencia are checking with LaLiga whether they can pay Roma a loan fee.",
    url: "https://www.gianlucadimarzio.com/calciomercato/dovbyk-valencia-calciomercato-news-501306",
  },
  {
    date: "2026-12-30",
    source: "Gianluca Di Marzio",
    title: "Cretella",
    summary: "Catanzaro made an enquiry to Cerignola. Bari are also monitoring the player.",
    url: "https://www.gianlucadimarzio.com/calciomercato/calciomercato-live-notizie-giornata-501300",
  },
  {
    date: "2026-12-30",
    source: "Gianluca Di Marzio",
    title: "Martin Vitík",
    summary: "Bologna and Borussia Mönchengladbach are close to agreeing a loan for the defender.",
    url: "https://www.gianlucadimarzio.com/calciomercato/calciomercato-borussia-m-gladbach-vitik-news-30-dicembre-2026-501299",
  },
  {
    date: "2026-12-30",
    source: "Gianluca Di Marzio",
    title: "Vitinha",
    summary: "Parma are tracking the Genoa forward. Cagliari lead the race with interest in a permanent deal.",
    url: "https://www.gianlucadimarzio.com/calciomercato/calciomercato-parma-vitinha-30-dicembre-2026-news-501290",
  },
  {
    date: "2026-12-29",
    source: "Gianluca Di Marzio",
    title: "Kevin Carlos",
    summary: "Cagliari and Nice are discussing options for the forward after a difficult start in Sardinia.",
    url: "https://www.gianlucadimarzio.com/calciomercato/calciomercato-cagliari-cessioni-elenco-giocatori-29-dicembre-2026-501264",
  },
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
