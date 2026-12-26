// Small, deterministic polarity model. Hand-authored features, no external inference.
// A language hint is optional. Unknown or conflicting evidence is never neutral by default.
export const lexicons = {
  fr: ['excellent excellente génial géniale magnifique exceptionnel exceptionnelle incroyable brillant brillante parfait parfaite superbe monstrueux impeccable décisif décisive énorme', 'nul nulle mauvais mauvaise catastrophique lamentable horrible médiocre décevant décevante désastreux désastreuse invisible honteux honteuse affreux affreuse', 'moyen moyenne mitigé mitigée'],
  es: ['excelente espectacular fantástico fantástica increíble brillante genial impecable decisivo decisiva partidazo fenomenal magnífico crack', 'malo mala pésimo pésima horrible terrible decepcionante desastroso desastrosa lamentable nefasto flojo floja', 'regular normalito normalita'],
  pt: ['excelente fantástico fantástica incrível brilhante craque perfeito perfeita impecável sensacional decisivo decisiva ótimo ótima jogaço', 'péssimo péssima horrível fraco fraca ruim decepcionante terrível desastroso desastrosa vergonhoso', 'mediano mediana regular'],
  it: ['eccellente fantastico fantastica incredibile brillante bravissimo bravissima straordinario straordinaria ottimo ottima fenomenale perfetto decisivo', 'pessimo pessima terribile orribile deludente disastroso disastrosa scarso scarsa vergognoso', 'mediocre sufficiente'],
  ro: ['excelent excelentă fantastic fantastică incredibil strălucit genial genială superb impecabil decisiv', 'slab slabă groaznic teribil dezamăgitor dezastruos jalnic penibil oribil', 'mediu medie acceptabil'],
  ca: ['excel·lent fantàstic increïble brillant magnífic genial', 'dolent pèssim horrible decebedor fluix', 'regular'],
  en: ['brilliant excellent fantastic outstanding superb amazing great incredible', 'awful terrible dreadful poor woeful shocking disappointing useless horrible', 'mixed average mediocre'],
  ar: ['رائع ممتاز مبدع مذهل اسطوري عالمي', 'سيء سيئ كارثي مخيب فاشل ضعيف', 'متوسط عادي'],
}
export const fold = s => s.normalize('NFD').toLowerCase().replace(/[\u0300-\u036f\u064b-\u065f]/gu,'').replace(/[أإآ]/g,'ا')
const index = new Map()
for (const [lang, groups] of Object.entries(lexicons)) groups.forEach((words,i)=>{
  for (const word of words.split(' ')) {
    const key=fold(word)
    if (!index.has(key)) index.set(key,new Map())
    index.get(key).set(lang,['positive','negative','mixed'][i])
  }
})
const ambiguous = new Set('not never hardly isnt wasnt no non pas jamais rien guère sans ni nada nunca tampoco nao nem mai nu nici deloc fara ne nessun nessuna لكن لا ليس مش مو لم غير'.split(' ').map(fold))
export function classify(text, languages=[]) {
  if (/[?¿؟]|\/s\b|https?:|\b(?:isn|wasn|didn|don|can)['’]t\b/i.test(text)) return 'review'
  const tokens=fold(text.replace(/[@#][\p{L}\p{N}_]+/gu,'')).match(/[\p{L}·]+/gu)??[]
  if (tokens.some(t=>ambiguous.has(t))) return 'review'
  const hints=Array.isArray(languages)?languages.map(l=>String(l).toLowerCase().split('-')[0]):[]
  const labels=new Set()
  for (const token of tokens) {
    const entries=index.get(token)
    if (!entries) continue
    for (const [lang,label] of entries)
      if (!hints.length || hints.includes(lang)) labels.add(label)
  }
  return labels.size===1 ? [...labels][0] : 'review'
}
