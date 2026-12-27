// Discussion-level sentiment only. Never infer who deserves a rating from these cues.
const cues={
 en:['what a save|world class|great finish|what a goal|brilliant pass','missed a sitter|absolute howler|shocking defending|awful pass|cost us the game'],
 fr:['quel arrêt|quel but|quelle passe|superbe match|très bon match','match raté|match catastrophique|passe ratée|vendange|nul à chier'],
 es:['golazo|paradón|partidazo|jugadón|qué gol','vaya paquete|partido pésimo|falló el penalti|mal partido'],
 pt:['golaço|defesaça|grande defesa|joga muito|que craque','que cepo|falhou o penalti|péssimo jogo|jogou mal'],
 it:['che gol|gran gol|paratona|che parata|partitone','che bidone|partita pessima|rigore sbagliato|ha giocato male'],
 ca:['golàs|partidàs|quina parada|quin gol|gran partit','quin desastre|mal partit|penal fallat|ha jugat malament'],
 ro:['ce gol|super gol|meci excelent|a jucat bine|ce paradă','meci slab|a jucat prost|a ratat penalty|meci dezastruos'],
 ar:['هدف عالمي|يا له من هدف|تصدي رائع|هدف رائع|تمريرة رائعة','أضاع ركلة الجزاء|أهدر فرصة|دفاع كارثي|مباراة سيئة|حارس فاشل']
}
const words=s=>new RegExp('(?:^|[^\\p{L}])(?:'+s+')(?!\\p{L})','iu')
const negated=words("not|never|no|non|pas|jamais|não|nao|nu|لم|ليس|مش|ما|لا|wasn't|isn't")
export function plain(scores){
 const [a,b]=scores
 return a.label!=='neutral'&&a.score>=0.75&&a.score-b.score>=0.3?a.label:'review'
}
export function contextual(t,lang,scores){
 if(!Object.hasOwn(cues,lang)||/[?¿؟]|https?:|\/s\b|🙄|🤡/iu.test(t))return 'review'
 const [pos,neg]=cues[lang].map(s=>words(s).test(t.normalize('NFC')))
 if((pos||neg)&&negated.test(t))return 'review'
 if(pos&&neg)return 'mixed'
 const guess=plain(scores)
 if(!pos&&!neg)return guess
 const direction=pos?'positive':'negative'
 return guess==='review'||guess===direction?direction:'review'
}
