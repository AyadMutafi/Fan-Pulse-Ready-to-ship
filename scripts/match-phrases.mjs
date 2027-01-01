// Private review only. Match complete, language-specific statements about a
// named participant. No token-distance inference or fallback across languages.
const phrases = {
  en: ['what a performance by|what a performance from|i absolutely love|i love watching',
       'what a disaster from|what a miss by|i am so disappointed with',
       'played a blinder|was sensational today|has been absolutely unreal|is my motm|is a baller|is different class',
       'was a complete disaster|had an absolute shocker|was absolutely awful today'],
  es: ['que golazo de|golazo de|que partidazo de|partidazo de|que paradon de|me encanta como juega',
       'que desastre de|vaya fallo de|partido horrible de',
       'ha jugado de maravilla|jugo muy bien|fue el mejor del partido|es un jugadorazo',
       'jugo muy mal|fue el peor del partido'],
  fr: ['quel match de|quel arret de|magnifique but de|quelle prestation de|bravo a',
       'quelle erreur de|match catastrophique de',
       'a tres bien joue|a fait un super match|a ete le meilleur du match',
       'a tres mal joue|a fait un mauvais match'],
  pt: ['golaco de|que defesa de|que partida de|grande jogo de',
       'que falha de|jogo horrivel de',
       'jogou muito bem|jogou demais|foi o melhor em campo',
       'jogou muito mal|foi o pior em campo'],
  it: ['che gol di|che parata di|grande prestazione di|che partita di',
       'che errore di|pessima partita di',
       'ha giocato benissimo|ha fatto una grande partita|migliore in campo',
       'ha giocato malissimo|peggiore in campo'],
  ca: ['quina aturada de|quin golas de|quin partidas de',
       'quin error de|mal partit de',
       'ha jugat molt be|ha estat el millor del partit',
       'ha jugat molt malament|ha estat el pitjor del partit'],
  ro: ['ce gol superb de la|ce parada de la|meci excelent facut de',
       'ce greseala de la|meci slab facut de',
       'a jucat foarte bine|a fost omul meciului',
       'a jucat foarte slab|a jucat foarte prost'],
  ar: ['هدف رايع من|تصدي رايع من|يا سلام على|اداء ممتاز من',
       'خطا فادح من|اداء سيي من',
       'لعب بشكل ممتاز|قدم مباراة رايعة|كان افضل لاعب في المباراة',
       'لعب بشكل سيي|قدم مباراة كارثية']
}

export function matchPhrase(clause,language,owns) {
  if (!Object.hasOwn(phrases,language)) return
  for (const [index,group] of phrases[language].entries()) {
    for (const phrase of group.split('|')) {
      const alias = index < 2
        ? clause.startsWith(phrase+' ') && clause.slice(phrase.length+1)
        : clause.endsWith(' '+phrase) && clause.slice(0,-phrase.length-1)
      if (alias && owns(alias)) return index%2 ? 'negative' : 'positive'
    }
  }
}
