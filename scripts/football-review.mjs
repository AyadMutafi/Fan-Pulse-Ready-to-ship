// Local suggestions only. Never treat a cue as verified player sentiment.
import {classify,fold} from './local-sentiment.mjs'
import {predict} from './football-model.mjs'

const phrases={
  en:['well played|well done|take a bow|what a strike|what a ball|great tackle|great pass|great finish|great performance|great to see|great work|great from|beautiful pass|class finish|world class|what a save|what a finish|what a player|great goal|great save|brilliant pass|goal of the season|man of the match|motm|unreal|superb|outstanding|excellent|fantastic|brilliant|sensational|on fire|masterclass',
      'waste of money|absolute disaster|scam of the decade|shocking pass|missed a sitter|absolute howler|cost us the game|shocking defending|awful|dreadful|terrible|woeful|useless|disasterclass'],
  fr:['très fort|bien joué|un régal|quel arrêt|quel joueur|quelle passe|quel but|très bon match|homme du match|magnifique|excellent|incroyable|exceptionnel|masterclass|bravo',
      'match raté|passe ratée|catastrophique|nul à chier|lamentable|décevant|horrible|désastreux'],
  es:['qué partidazo|bien jugado|qué gol|qué jugador|partidazo|golazo|paradón|jugadón|espectacular|excelente|fantástico|fenomenal|qué crack',
      'mal partido|vaya paquete|falló el penalti|pésimo|horrible|lamentable|decepcionante|nefasto'],
  pt:['jogou demais|jogou bem|golaço|que craque|grande defesa|joga muito|jogaço|defesaça|brilhante|excelente|sensacional|espetacular|fantástico',
      'jogou mal|que cepo|péssimo jogo|falhou o penalti|péssimo|horrível|decepcionante|vergonhoso'],
  it:['gran gol|che parata|che giocatore|partitone|paratona|fantastico|bravissimo|eccellente|straordinario',
      'che bidone|partita pessima|ha giocato male|pessimo|terribile|deludente|vergognoso'],
  ca:['golàs|partidàs|quina parada|quin gol|gran partit|fantàstic|magnífic|brillant|increïble',
      'quin desastre|mal partit|ha jugat malament|pèssim|horrible|decebedor'],
  ro:['ce gol|meci excelent|ce paradă|a jucat bine|excelent|fantastic|genial|superb|impecabil',
      'meci slab|a jucat prost|meci dezastruos|groaznic|jalnic|oribil|dezastruos'],
  ar:['هدف عالمي|هدف رائع|تصدي رائع|تمريرة رائعة|نجم المباراة|يا سلام|مبدع|ممتاز|أسطوري|خرافي|رائع',
      'أهدر فرصة|أضاع ركلة الجزاء|مباراة سيئة|دفاع كارثي|كارثي|فاشل|مخيب|سيئ']
}
const words=s=>new RegExp('(?:^|[^\\p{L}\\p{N}])(?:'+fold(s)+')(?![\\p{L}\\p{N}])','u')
const patterns=Object.fromEntries(Object.entries(phrases).map(([lang,p])=>[lang,p.map(words)]))
// Conflicting expressions and common negation idioms override isolated adjectives.
const contrast=words("loin d etre|loin de|reproche|sauf|sauf que|malgre|pourtant|quand meme|ridicule|pena|merda|patetic|ghinion|neputinta|din pacate|purtroppo|peccato|infelizmente|apesar|sin embargo|aunque|despite|except|unfortunately|even though|يا ليت|رغم")
const unsafe=words("not|never|hardly|isnt|wasnt|dont|didnt|cant|without|yeah right|as if|non|no|pas|jamais|sans|ne|ni|nunca|não|nem|mai|nu|nici|fara|لا|ليس|مش|مو|لم|غير|ما|but|mais|pero|però|mas|ma|dar|لكن|would|could|should|if|wish|hope|hopefully|si|se|daca|لو")
export function suggest(text,language,corroborated=false){
  if(!Object.hasOwn(patterns,language)||typeof text!=='string'||text.length>320||
     /[?¿؟]|https?:|\/s\b|🙄|🤡|😂|🤣|😏|🙃|\bsarcasm\b|n['’]t\b|\bn['’]/iu.test(text)) return 'review'
  const clean=fold(text.replace(/#\s+[\p{L}\p{N}_]+/gu,' ').replace(/[’'‘]/g," ").replace(/[@#][\p{L}\p{N}_]+/gu,' ').replace(/\s+/g,' '))
  if(unsafe.test(clean)||contrast.test(clean)||/\b(?:ha){2,}|(?:ja){2,}|ههه/iu.test(clean)) return 'review'
  const [positive,negative]=patterns[language].map(r=>r.test(clean))
  // Multiple sentences can target different people. Require a short, self-contained opinion.
  if(clean.trim().split(' ').length>16) return 'review'
  const a=classify(text,[language]),b=predict(text,language)
  const signals=new Set([a,b].filter(s=>s!=='review'))
  if(positive||/👏|🤩|🔥|🐐/u.test(text)) signals.add('positive')
  if(negative||/👎|🤢|😡/u.test(text)) signals.add('negative')
  // Explicit supporter appreciation, including relief at a player's return.
  // Only count these weaker cues with independent model support.
  const appreciation={en:'(?:happy|glad|delighted|thrilled)(?: i am)? to (?:have|see|watch)|love watching',
    fr:'heureux de revoir|quel plaisir de voir',es:'me encanta ver|feliz de ver',
    pt:'feliz por ver|adoro ver',it:'felice di vedere|che piacere vedere',
    ca:'content de veure|quina alegria veure',ro:'ma bucur sa|imi place sa',
    ar:'سعيد بعودة|احب مشاهدة'}
  if(corroborated&&words(appreciation[language]).test(clean)) signals.add('positive')
  if(signals.size!==1) return 'review'
  // Specific phrases can stand alone. Emoji alone cannot label a post.
  if(corroborated||positive||negative||a===b&&a!=='review') return [...signals][0]
  return 'review'
}
