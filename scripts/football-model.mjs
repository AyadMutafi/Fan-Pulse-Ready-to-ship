// Character n-gram nearest-neighbour classifier with per-language seed examples.
// No benchmark labels used in fitting. A weak match abstains.
import { lexicons, fold } from './local-sentiment.mjs'
const extra={
 fr:['bon bonne superbe génie talent monstrueux régulier solide magnifique masterclass meilleur formidable bravo efficace top énorme impressionnant régal patron fort classe magnifique','décevant catastrophe désastre ridicule fantôme insuffisant honte déception horrible faible loupé raté pire dégueulasse inutile gâché lent surcoté','correct correcte inconstant irrégulier bof'],
 es:['bueno buena buen buenísimo jugón golazo partidazo fenómeno mejor talento grande genialidad espectacular brutal máquina crack figura bestia maravilla imparable','mal malísimo malísima desastre paquete lamentable patético basura peor vergüenza tronco flojo lento inútil sobrevalorado fracaso decepción penoso','aceptable irregular normal'],
 pt:['bom boa melhor grande génio máquina craque golaço fera monstro brutal talentoso qualidade espetacular incrível magnífico fenomenal parabéns impecável brilhante fantástico','mau mal merda pior vergonha desastre lento cepo fraquinho porcaria inútil falhou horrendo treta fraco incapaz desilusão','razoável irregular aceitável'],
 it:['bravo grande campione fenomeno migliore buono fenomenale golazo fortissimo fuoriclasse meraviglioso talento immenso grandissimo','male peggio schifo bidone peggiore inutile vergogna ridicolo scarsissimo imbarazzante incapace disastro indecente lento penoso','discreto normale altalenante'],
 ro:['bun buna bravo minunat talentat frumos extraordinar fenomenal formidabil fantastic meserias geniu reusit super talent','prost rau varza petarda rusine dezastru zero praf dezastruos mizerabil pacat penibil','mediocru rezonabil'],
 ca:['bo bona bons millor millors gran geni crack partidàs golàs talent fenomenal meravellós espectacular brutal perfecte genial impressionant increïble magnífic enorme','malament mal dolenta desastre vergonya pitjor desastrós fluixíssim patètic inútil horrible lamentable pèssim','correcte acceptable normal'],
 en:['good best superb beast elite solid class legend talent amazing fantastic outstanding quality magical phenomenal unbelievable love perfect lovely beautiful better magnificent sharp impressive immense goalazo','bad worst rubbish garbage trash useless embarrassing shocking joke worse awful disaster selfish pathetic weak slow overrated frustrating disappointed shame liability sloppy ridiculous','decent inconsistent average okay'],
 ar:['ممتاز متميز بطل نجم رائع ابداع افضل ابدع فنان وحش خرافي اسطورة كفو رهيب اروع كبير جميل مبدع تألق احسن ممتازة شكرا مميز','سيئ اسوأ فاشل سيء ضعيف ضايع عالة كارثة صفر سيئة مخيب خسارة فشل تعبان فضيحة بطيء حرام','عادي متوسط مقبول']
}
const features=word=>{
  const text='^'+fold(word)+'$'
  const grams=new Set()
  for(const n of [2,3,4]) for(let i=0;i+n<=text.length;i++) grams.add(text.slice(i,i+n))
  return grams
}
const labels=['positive','negative','mixed']
const models=new Map(Object.entries(extra).map(([lang,groups])=>[lang,groups.map((words,i)=>
  [...new Set((words+' '+lexicons[lang][i]).split(' ').map(fold))].map(features))]))
function score(word,groups) {
  const f=features(word)
  return groups.map(examples=>Math.max(...examples.map(example=>{
    let common=0
    for(const gram of f) if(example.has(gram)) common++
    return common/Math.sqrt(example.size*f.size)
  })))
}
export function predict(text,lang) {
  const groups=models.get(lang)
  if(!groups||/[?¿؟]|\/s\b|https?:/i.test(text)) return 'review'
  const tokens=fold(text.replace(/[@#][\p{L}\p{N}_]+/gu,'')).match(/[\p{L}·]+/gu)??[]
  const votes=new Set()
  for(const token of tokens){
    if(/^(not|never|hardly|isnt|wasnt|non|no|nunca|nao|nem|pas|jamais|ne|ni|mai|nu|nici|لا|ليس|مش|مو|لم|غير)$/.test(token)) return 'review'
    if(token.length<2||token.length>28) continue
    const scores=score(token,groups)
    const best=Math.max(...scores)
    if(best>=0.74 && scores.filter(s=>s>best-0.12).length===1) votes.add(labels[scores.indexOf(best)])
  }
  return votes.size===1?[...votes][0]:'review'
}
