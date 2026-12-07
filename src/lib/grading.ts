import type {Item} from './types';
export const GRADING_VERSION='contextual-v2';
export type Verdict={status:'correct'|'incorrect'|'review_required';score:0|1|null;reason:string;targetConfirmed:boolean};
export const normalizeAnswer=(s:string)=>s.normalize('NFKC').trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'');
const alternatives:Record<string,string[]>={g10:['any','enough','a lot of','plenty of'],g11:['need to','are required to'],g12:['will','may','might','could'],g21:['our','their','my'],g36:['could be living','could live','might be living','might live'],g40:['tend'],g44:['has'],g14:['can start','could start','may start','might start'],g20:['already'],g23:['might finish'],g34:['could have cancelled','could have canceled','might have cancelled','might have canceled'],v2:['meet','hit','miss','set','extend','change','adjust'],v4:['really','in truth'],v5:['assign','direct','devote','commit','channel'],v9:['possible','achievable'],v12:['reduce','alleviate']};
// These judgements concern an actual submitted fragment in its full sentence, not a learner stereotype.
const auditedWrong:Record<string,Record<string,string>>={
 g23:{finished:'В гипотезе о настоящем результат требует would/could + finish. Finished без модального глагола не связывает результат с условием.', 'had finished':'Had finished описывает предшествующее прошлое; здесь нужен гипотетический результат would/could finish.'},
 g34:{'had canceled':'Had canceled подходит в условной части о прошлом, но в результате требуется would/could have canceled.'},
 g14:{'had started':'Завтра — возможное будущее. Had started обозначает действие до другого момента в прошлом и не подходит к этому условию.'},
 g13:{work:'Since 2020 связывает начало работы с настоящим. В данном предложении нужны have worked / have been working.'},
 g15:{'had inspected':'Оборудование не проводило осмотр само. Нужен пассив: was inspected; had inspected делает его исполнителем.'},
 g20:{out:'Out не используется с finish для вопроса о завершении. Здесь подходят yet или already с разными оттенками.'},
 v5:{have:'Have resources означает «иметь ресурсы», но have resources to the tasks не выражает распределение. Для распределения подходят allocate, assign, direct; для наличия понадобилось бы for, и смысл изменился бы.'},
 v6:{an:'В выражении rule out («исключить») нужна частица out. Артикль an не завершает эту конструкцию.'},
 l3:{sign:'В записи условием финансирования названо staff training. Sign относится к отдельной инструкции о подписании.'},
 l6:{no:'Вопрос просит назвать обсуждаемое условие, а не ответить да/нет. В записи это payment schedule.'},
};
export function acceptedAnswers(item:Item){return [...new Set([...item.answers,...(alternatives[item.id]??[])])];}
export function gradeAnswer(item:Item,answer:string):Verdict{
 const n=normalizeAnswer(answer);
 if(acceptedAnswers(item).some(a=>normalizeAnswer(a)===n))return {status:'correct',score:1,reason:item.id==='v4'&&n==='really'?'Really может означать «на самом деле». Без контекста такой перевод допустим; знание именно actually ещё не подтверждено.':item.explanation,targetConfirmed:item.answers.some(a=>normalizeAnswer(a)===n)};
 const explanation=auditedWrong[item.id]?.[n];
 if(explanation)return {status:'incorrect',score:0,reason:explanation,targetConfirmed:false};
 if(item.kind==='choice')return {status:'incorrect',score:0,reason:item.explanation,targetConfirmed:false};
 return {status:'review_required',score:null,reason:'Этот ответ отличается от предусмотренных вариантов. Нужна проверка смысла в контексте; пока он не считается языковой ошибкой. Проверим выражение на более точном примере.',targetConfirmed:false};
}
export function concreteTopic(item:Item){const mapping:Record<string,string>={g14:'Первое условное: реальное будущее',g23:'Второе условное: гипотеза о настоящем',g34:'Третье условное: нереальное прошлое',g13:'Present Perfect: действие с since',g20:'Yet и already в вопросах о завершении',g15:'Past Simple Passive',v2:'Выражения со словом deadline',v3:'Follow up: понимание значения',v4:'Actually / really: перевод с учётом контекста',v5:'Распределение ресурсов: allocate / assign / direct',v6:'Rule out: частица и значение',v7:'Drawback: значение слова'};return mapping[item.id]??item.topic.replaceAll('-',' ');}
