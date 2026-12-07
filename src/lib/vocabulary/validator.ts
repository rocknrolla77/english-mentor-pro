import type {Entry,Gap,Verdict} from './types';
import {normalize} from './store';
function distance(a:string,b:string){let prev=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));prev=next;}return prev[b.length];}
export function validateAnswer(answer:string,g:Gap,e:Entry,closed=false):Verdict{
 const n=normalize(answer);const accepted=g.answers.map(normalize);const base={source:'rule' as const,accepted:g.answers};
 if(!n||n==='не помню')return {...base,kind:'missing',correct:false,target:false,reason:'Пока не удалось вспомнить. Разберём выражение и вернёмся к нему в новом контексте.'};
 if(accepted.includes(n))return {...base,kind:n===normalize(g.answers[0])?'exact':'variant',correct:true,target:true,reason:'Целевое выражение воспроизведено в допустимой форме. '+g.explanation};
 const pronoun=(s:string)=>s.replace(/\bsomebody\b/g,'someone');if(accepted.some(a=>pronoun(a)===pronoun(n)))return {...base,kind:'variant',correct:true,target:true,reason:'Somebody и someone допустимы в этой конструкции. '+g.explanation};
 if(g.answers.some(a=>normalize(a)===normalize(e.term))&&g.alternatives.concat(e.alternatives).some(a=>normalize(a)===n))return {...base,kind:'meaning',correct:true,target:false,reason:'Смысл передан допустимым другим выражением. Это не грамматическая ошибка; для освоения текущего блока ещё нужно самостоятельно вспомнить целевую конструкцию.'};
 if(!closed&&n.length>5&&accepted.some(a=>distance(a,n)===1))return {...base,kind:'typo',correct:false,target:false,reason:'Похоже на небольшую опечатку. Проверьте написание; точное самостоятельное воспроизведение ещё не подтверждено.'};
 const knownWrong=/\b(?:do(?:es|ne)? decisions?|responsible of|contribute for|gain an experience|meet a dead line)\b/.test(n);
 if(closed||knownWrong)return {...base,kind:'incorrect',correct:false,target:false,reason:closed?'Выбранный вариант не передаёт указанное значение в данном предложении. '+g.explanation:'В этой конструкции нужна другая форма или предлог. '+e.grammar};
 return {...base,kind:'uncertain',correct:null,target:false,reason:'Вариант не входит в проверенный список. Нужна контекстная проверка; языковая ошибка пока не установлена.'};
}
export function containsTarget(text:string,e:Entry){
 const forms=[normalize(e.term),...e.variants.map(normalize)];
 const irregular:Record<string,string[]>={buy:['buys','bought','buying'],pay:['pays','paid','paying'],find:['finds','found','finding'],send:['sends','sent','sending'],say:['says','said','saying'],come:['comes','came','coming'],go:['goes','went','gone','going'],be:['am','is','are','was','were','been','being'],oversee:['oversees','oversaw','overseen','overseeing'],meet:['meets','met','meeting'],make:['makes','made','making'],take:['takes','took','taken','taking'],gain:['gains','gained','gaining'],deal:['deals','dealt','dealing'],set:['sets','setting'],keep:['keeps','kept','keeping'],give:['gives','gave','given','giving'],get:['gets','got','gotten','getting'],run:['runs','ran','running'],bring:['brings','brought','bringing'],build:['builds','built','building'],lead:['leads','led','leading'],hold:['holds','held','holding']};
 for(const form of [...forms]){const [first,...rest]=form.split(' ');const regular=/^[a-z]+$/.test(first)?[first+(/(?:s|sh|ch|x|z|o)$/.test(first)?'es':'s'),first.endsWith('e')?first+'d':first+'ed',first.replace(/e$/,'')+'ing',...(/[^aeiou]y$/.test(first)?[first.slice(0,-1)+'ies',first.slice(0,-1)+'ied']:[])]:[];for(const v of irregular[first]??regular)forms.push([v,...rest].join(' '));}
 const n=normalize(text),matches=new Set<string>();
 for(const f of new Set(forms)){let pattern=f.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');pattern=pattern.replace(/\ba team\b/g,'(?:(?:a|an|the|our|my|their) (?:[a-z]+ ){0,2}team|teams)').replace(/\ba deadline\b/g,'(?:(?:a|an|the|our|my|their) (?:[a-z]+ ){0,2}deadline|deadlines)').replace(/\bdecisions\b/g,'(?:(?:careful|important|informed|difficult|good|better) )?decisions?').replace(/\bobjectives\b/g,'(?:(?:its|the|our|their|my|these) )?(?:(?:main|shared|strategic) )?objectives?');for(const match of n.matchAll(new RegExp(`\\b${pattern}\\b`,'g')))matches.add(match[0]);}
 // Passive clauses preserve the lexical construction even when the object comes first.
 // These spans are candidates only; the contextual reviewer still checks grammar and meaning.
 const [verb,...objectWords]=normalize(e.term).split(' ');
 if(objectWords.length&&verb!=='be'&&!/^(?:to|for|with|of|in|on|at|from|by)$/.test(objectWords.at(-1)!)){
  const participles:Record<string,string>={take:'taken',make:'made',meet:'met',oversee:'overseen',buy:'bought',pay:'paid',find:'found',send:'sent',say:'said',give:'given',get:'gotten',run:'run',bring:'brought',build:'built',lead:'led',hold:'held',keep:'kept',set:'set',deal:'dealt'};
  const pp=participles[verb]??(/[^aeiou]y$/.test(verb)?verb.slice(0,-1)+'ied':verb.endsWith('e')?verb+'d':verb+'ed');
  let object=objectWords.join(' ').replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  object=object.replace(/^(?:a|an|the) /,'(?:(?:a|an|the|our|their|my) )?');
  const passive=new RegExp(`\\b${object}\\s+(?:(?:can|could|should|must|will|would|may|might|has|have|had)\\s+)?(?:be|been|being|is|are|was|were)\\s+(?:[a-z]+ly\\s+)?${pp}\\b`,'g');
  for(const match of n.matchAll(passive))matches.add(match[0]);
 }
 return [...matches];
}
