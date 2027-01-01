import {matchPhrase} from './match-phrases.mjs'
// Private analysis only. Never turn a sentence score into an award or vote.
import {eventUpdate,reviewLanguage,localSuggestion} from './epl-feeds.mjs'
import {reviewPost} from './football-ml/match-review.mjs'
import {plain} from './football-ml/context.mjs'
import {suggest} from './football-review.mjs'
import {normalize} from './player-coverage.mjs'

const cues={
  en:['class|immense|unreal|superb|outstanding|magnificent|brilliant|excellent|fantastic|sensational|incredible|phenomenal|quality|exceptional|amazing|unplayable|terrific|world class|a beast|a monster|our best player|motm|man of the match|a joy to watch|so good|rock solid|clinical|a baller|a legend|on fire|flawless|absolutely massive|a revelation|a masterclass|a different class|a cheat code|the goat|a level above|running the show|the real deal|a gem|a star|a magician|a delight to watch|our motm|the best player on the pitch|so underrated|a machine|a game changer|different gravy|the difference|so impressive|a class act|a genius|pure class|on another level|a breath of fresh air|unstoppable|a rock|a wall|in superb form|our best signing|a bargain|a hero|my hero|making the difference|my man of the match|a joy|underrated|on another planet|so dangerous|elite|magic|a superstar|very impressive|impressive|good|great|wonderful|out of this world|too good for us|solid|dominant|massive|a handful|too good|clutch|going to be a star|carrying us',
      'poor|awful|dreadful|shocking|terrible|woeful|useless|abysmal|a liability|a disaster|embarrassing|atrocious|anonymous|invisible|rubbish|disappointing|a passenger|a disgrace|hopeless|so bad|horrendous|a joke|pathetic|a calamity|dire|a fraud|a waste of money|a complete liability|a donkey|a clown|a mess|way off it|shite|shit|bad|crap|garbage|dogshit|dreadful|horrible|absolutely shocking|an absolute disaster|a mistake waiting to happen|a disappointment|getting cooked|out of his depth|so frustrating|a shadow of himself|a nightmare|off the pace'],
  fr:['excellent|magnifique|énorme|incroyable|exceptionnel|impérial|un monstre','nul|catastrophique|horrible|décevant|désastreux'],
  es:['excelente|increíble|brutal|un crack|espectacular|buenísimo|el mejor','malísimo|horrible|un desastre|pésimo|lamentable'],
  pt:['excelente|incrível|um craque|brilhante|o melhor|fantástico','péssimo|horrível|um desastre|fraco|decepcionante'],
  it:['bravissimo|straordinario|incredibile|fantastico|il migliore','pessimo|un disastro|deludente|scarso|inguardabile'],
  ca:['fantàstic|increïble|magnífic|el millor','dolent|pèssim|un desastre|decebedor'],
  ro:['excelent|incredibil|fantastic|genial|cel mai bun','slab|dezastruos|groaznic|jalnic'],
  ar:['رائع|ممتاز|مبدع|اسطوري|خرافي|مذهل|افضل لاعب|نجم المباراة','سيئ|سيء|كارثي|مخيب|فاشل|عالة']
}
const forms='was|is|has been|s been|s|looked|played|est|était|a été|es|fue|estuvo|ha sido|foi|é|è stato|era|este|a fost|كان|هو'
const degree='absolutely|really|simply|just|so|very|bloody|truly|proper|totally|fucking|vraiment|muy|muito|veramente|foarte'
const patterns=Object.entries(cues).flatMap(([language,both])=>both.map((words,i)=>({
  language,label:i?'negative':'positive',
  re:new RegExp('^(.{2,55}?) (?:(?:'+normalizeSet(forms)+') )?(?:(?:'+normalizeSet(degree)+') ){0,2}(?:'+normalizeSet(words)+')(?: (?:today|tonight|again|yesterday|this game|in goal|in midfield|at the back|ce soir|hoy|hoje|oggi|avui|azi|اليوم))?$','u')
})))
function normalizeSet(words){return words.split('|').map(normalize).join('|')}
const unsafe=/[?¿؟🙄🤡😂🤣😏🙃]|\/s\b|\b(?:sarcasm|yeah right|if|wish|would|could|should|not|never|hardly|but|despite|except|without|no|non|pas|jamais|mais|pero|sin embargo|però|mas|não|nici|dar|nunca|ni|nu|ne|geen|sarcastic|unless|hope|supposedly|allegedly|fpl|gw[0-9]+|transfer|rumour|rumor|fixture|betting|bonus points|predicted|gambling)\b|n['’]t\b|(?:^|\s)(?:لا|ليس|مش|لم|ما|لكن|غير)(?:\s|$)/iu
// Validate that the praise or criticism is syntactically attached to the
// player, including "great save from NAME" and "NAME made a howler".
function footballPhrase(s,owns){
  const praise=/(?:^| )(?:what a|fantastic|great|brilliant|unbelievable|stunning|excellent|superb|lovely|beautiful|incredible|world class|sensational|amazing|magnificent) (?:goal|assist|ball|finish|header|cross|pass|tackle|strike|save|game|performance|block|run|display|effort) (?:by|from) (.+?)$|^(?:i love watching|i love|love watching|take a bow|well played|well done|motm|man of the match) (.+)$/
  const criticism=/(?:^| )(?:woeful|terrible|awful|poor|shocking|dreadful|horrible|pathetic) (?:goalkeeping|tackle|pass|finish|defending|mistake|performance|game|challenge|miss|decision) (?:by|from) (.+)$/
  // First-person evaluations, superlatives and value judgements. Do not use
  // a generic sentence-level polarity for a fixture or an action description.
  const opinion=s.match(/^(?:i |i am |i m |we |we are |we re )?(?:very |really |so |absolutely )?(happy with|impressed by|impressed with|delighted with|proud of|in awe of|grateful for|thank god for|disappointed with|fed up with|frustrated with|sick of|tired of|lost patience with) (.{2,55}?)(?: today| tonight| again| thank you(?: very much)?)?$/)
  if(opinion&&owns(opinion[2]))return /disappointed|fed up|frustrated|sick|tired|lost patience/.test(opinion[1])?'negative':'positive'
  const grade=s.match(/(?:^| )(?:this was |that was |by far |by far and away )?(.{2,55}?) s (best|worst) (?:game|performance|match|day|display|showing)(?: in .+| for .+| of .+| so far| yet)?$/)
  if(grade&&owns(grade[1]))return grade[2]==='best'?'positive':'negative'
  const value=s.match(/^(.{2,55}?) (?:is |was |has been )?(worth every penny|worth his weight in gold|an absolute bargain|a steal|a waste of money|a waste of space|overrated|a flop)$/)
  if(value&&owns(value[1]))return /waste|overrated|flop/.test(value[2])?'negative':'positive'
  const linked=s.match(/(?:^| )(?:goal|pass|block|defending|defence|header|cross|finish|save|assist|effort|tackle|shot|display|strike) (?:by|from) (.{2,55}?) (?:was|is|has been|looked) (?:absolutely |just |really )?(brilliant|amazing|unbelievable|excellent|world class|incredible|great|superb|phenomenal|sensational|stunning|outstanding|terrible|awful|poor|shocking|dreadful)$/)
  if(linked&&owns(linked[1]))return /^(?:terrible|awful|poor|shocking|dreadful)$/.test(linked[2])?'negative':'positive'
  const imperative=s.match(/^(?:please |we need to |we have to |we must |time to |i would )?(?:take (.+?) off|bench (.+?)|drop (.+?)|get (.+?) off the pitch|sub (.+?) off|sell (.+?))(?: please| now| immediately| asap)?$/)
  if(imperative&&owns(imperative.slice(1).find(Boolean)))return 'negative'
  const performance=s.match(/(?:^| )(.{2,55}?) (?:had|has had|is having|s had|is|was) (?:an? |the |our )?(?:absolute |complete |total |real |just )?(game to forget|stinker|shocker|mare|nightmare|disasterclass|liability|passenger|disgrace|waste of space|embarrassment|clown|donkey|let down|class act|revelation|masterclass|blinder|brightest spark|best player|hero|star man)(?: |$)/)
  if(performance&&owns(performance[1]))return /^(?:class act|revelation|masterclass|blinder|brightest spark|best player|hero|star man)$/.test(performance[2])?'positive':'negative'
  const chance=s.match(/^(?:that s |that was |absolutely |really )?(?:great|amazing|wonderful|beautiful|terrific|excellent|incredible|stunning|brilliant|superb) (?:play|save|defending|finish|work|tackle|run|move|block|pass|cross) (?:from|by) (.{2,55}?)(?: to .+| in .+| for .+| today| again)?$/)
  if(chance&&owns(chance[1]))return 'positive'
  const action=s.match(/^(?:that is |that s |that was |what |it was )?(?:(?:absolutely|really|very|what an|what a|an|a) )?(?:amazing|unbelievable|brilliant|great|excellent|outstanding|superb|wonderful|class|lovely|nice|good|incredible|unreal|fantastic|stunning|sensational|beautiful)(?: (?:defensive|last ditch|sliding|match winning))?(?: (?:save|pass|stop|strike|finish|shot|run|goal|tackle|header|defending|block|hands|goalkeeping|assist|ball|delivery|performance|saves))? (?:from |by )?(.+?)(?: there| today| again| tonight| to keep us in the game)?$/)
  if(action&&owns(action[1]))return 'positive'
  const error=s.match(/^(?:absolute |a )?(?:nightmare|howler|disaster|mistake|awful|shocking|terrible|poor|dreadful|embarrassing|horrendous)(?: (?:pass|tackle|shot|goalkeeping|marking|defending|miss|finish|decision|error))? (?:from|by) (.+?)(?: there| today| again| tonight)?$/)
  if(error&&owns(error[1]))return 'negative'
  const pos=s.match(praise), neg=s.match(criticism)
  if(pos&&owns(pos[1]??pos[2]))return 'positive'
  if(neg&&owns(neg[1]))return 'negative'
  const subject=s.match(/^(.{2,55}?) (?:take a bow|made a brilliant save|saved us|saved the day|ran the show|played brilliantly|deserves motm|deserves more credit|was our best player|bossed the midfield|put in a shift|scored a screamer|was outstanding today|played so well|played really well)$/)
  if(subject&&owns(subject[1]))return 'positive'
  const loss=s.match(/^(.{2,55}?) (?:missed a sitter|cost us the game|let us down|had a shocker|had a nightmare|made a howler|has been a liability|was at fault|played badly)$/)
  if(loss&&owns(loss[1]))return 'negative'
}
const skip=reason=>({suggestion:'review',reason})

// Only accept a direct predicate when its complete subject is an unambiguous
// alias. "Saka's teammate was great" must not transfer the praise to Saka.
export async function targetOpinion(text,item,w,infer){
  if(!text||text.length>1400||eventUpdate(text)||/\b(?:wrong (?:box|net|end|goal)|own goal|sarcasm|yeah right|as if|rt|fpl|fantasy|betting|booking|gambling|transfer|gw\d+|follow live|press conference|christmas present)\b|[🙄🤡😂🤣😏🙃]|\/s\b|\d\s*[-–:]\s*\d/iu.test(text)||/["“”]|^>|\b(?:reports|says|according to|breaking|full time|fresh from the football desk)\b/iu.test(text))return skip('context')
  const clean=text.replace(/https?:\/\/\S+|@[\p{L}\p{N}._-]+/gu,' ').replace(/#[\p{L}\p{N}_]+/gu,t=>w.match(t)===item.player?t.slice(1):' ')
  if (/[?¿؟]/u.test(clean)) return skip('question')
  const parts=clean.split(/[.!;。！\n]+/u).map(s=>s.trim()).filter(s=>s&&w.match(s)===item.player)
  if(!parts.length||parts.length>3||parts.some(s=>unsafe.test(s))||/\b(?:poor|awful|terrible|horrible) (?:lad|guy|man|boy|bloke)\b/iu.test(clean))return skip('target unclear')
  const labels=new Map()
  for(const part of parts){
    const clause=normalize(part)
    if(!clause||clause.split(' ').length>18)continue
    const owns=subject=>w.aliases[item.player]?.includes(subject)&&w.match(subject)===item.player
    if(/^(?:oh |that )?poor (?!pass |finish |tackle |defending |performance |from )|\b(?:hard done|feel for|feel sorry for|post match analysis|and .+ (?:are|were) the|shame about|in the wrong box|on the wrong side)\b/.test(clause))return skip('sympathy or ambiguous target')
    const subjectClause=clause.replace(/^(?:(?:i|we) )?(?:thought|think|reckon|honestly|for me|got to say|gotta say|have to say|has to be said) (?:that )?/,'')
    const direct=matchPhrase(subjectClause,item.language,owns)
    if(direct){labels.set(direct,"named match expression");continue}
    const phrase=footballPhrase(subjectClause,owns)
    if(phrase&&item.language==='en'){labels.set(phrase,'football phrase');continue}
    if(phrase&&item.language==='unknown'&&infer){
      const scores=(await infer(part,{top_k:3})).sort((a,b)=>b.score-a.score)
      if(plain(scores)===phrase)labels.set(phrase,'football phrase with model agreement')
      continue
    }
    const hits=patterns.filter(p=>{
      const subject=p.re.exec(subjectClause)?.[1]
      return subject&&owns(subject)
    })
    if(hits.length&&new Set(hits.map(p=>p.label)).size===1){
      const label=hits[0].label
      const languages=new Set(hits.map(p=>p.language))
      const hint=reviewLanguage(part)
      const lang=item.language==='unknown'?(hint==='unknown'&&languages.size===1?hits[0].language:hint):item.language
      if(languages.has(lang)){
        if(item.language!=='unknown'){labels.set(label,'direct predicate');continue}
        if(infer){
          const scores=(await infer(part,{top_k:3})).sort((a,b)=>b.score-a.score)
          if(plain(scores)===label)labels.set(label,'direct predicate with model agreement')
        }
        continue
      }
    }
    // Strongly evaluative wording near the named subject can carry an
    // opinion even when the full sentence has extra qualifiers or punctuation.
    // Require the offline model to corroborate it. Event reports alone abstain.
    if(/\b(?:pressure on|against|despite|teammate|coach|manager|referee|team mates|defended by|defending against|love child|interview|in the wrong|post match analysis|on the bench|suspended|offside|fans)\b/iu.test(part))continue
    if(infer&&(item.language==='en'||item.language==='unknown')){
      const subject=subjectClause.match(/^(.{2,55}?) (?:is|was|s been|s|has been|looks|looked|plays|played|seems|seemed|did|does|had|having|with|has|made|got|gets|keeps) (.+)$/)
      if(subject&&owns(subject[1])){
        const good=/\b(?:fantastic|brilliant|unbelievable|incredible|amazing|world class|outstanding|very good|too good|really good|well|great|superb|excellent|sensational|beautiful|a joy|a gem|a star|magnificent|unreal|phenomenal|best player|a baller|class act|flawless|a masterclass)\b/.test(subject[2])
        const bad=/\b(?:terrible|poor|awful|dreadful|useless|wasteful|shocking|shite|shit|pathetic|abysmal|atrocious|a disaster|a howler|a shocker|a nightmare|horrendous|the worst|a liability|horrible|disappointing|embarrassing|so bad)\b/.test(subject[2])
        if(good&&bad)return skip('conflicting clauses')
        if(good||bad){
          const scores=(await infer(part,{top_k:3})).sort((a,b)=>b.score-a.score)
          const label=good?'positive':'negative'
          if(plain(scores)===label)labels.set(label,'named subject with model agreement')
          continue
        }
      }
    }
    if(/\b(?:team|club|referee|ref|teammate|fans|opponents|manager|coach|team mates|stadium)\b|['’]s\s+\p{L}+/iu.test(part))continue
    const result=infer?await localSuggestion(part,item.language,infer,reviewPost):
      {suggestion:suggest(part,item.language),reason:'local rules'}
    if(result.reason==='conflict')return skip('conflicting signals')
    if(['positive','negative'].includes(result.suggestion))labels.set(result.suggestion,result.reason)
  }
  if(labels.size!==1)return skip(labels.size?'conflicting clauses':'insufficient signal')
  const [[suggestion,reason]]=labels
  return {suggestion,reason}
}
