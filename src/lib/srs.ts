import {createEmptyCard,fsrs,type Card} from 'ts-fsrs';
export function newCard(){return createEmptyCard(new Date());}
export function schedule(raw:Card,rating:number,hinted=false,retention=.9){const card={...raw,due:new Date(raw.due),last_review:raw.last_review?new Date(raw.last_review):undefined};const effective=hinted?Math.min(rating,2):rating;if(![1,2,3,4].includes(effective))throw Error('Invalid rating');const f=fsrs({request_retention:retention,enable_fuzz:false});return f.repeat(card,new Date())[effective as 1|2|3|4];}
