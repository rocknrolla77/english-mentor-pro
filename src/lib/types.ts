export const levels = ['A1','A2','B1','B2','C1','C2'] as const;
export type Level = typeof levels[number];
export const skills = ['grammar','vocabulary','reading','listening','writing','spokenProduction','spokenInteraction','pronunciation','fluency'] as const;
export type Skill = typeof skills[number];
export type Item = {id:string; skill:Skill; level:Level; topic:string; kind:'choice'|'gap'; prompt:string; options?:string[]; answers:string[]; explanation:string; passage?:string; audioText?:string; source:string; quality:string};
export type Evidence = {itemId:string;skill:Skill;level:Level;score:number;hinted:boolean;context:string;created:string;delayed:boolean};
export type Profile = {name:string;age:number;languages:string;education:string;profession:string;goals:string;interests:string;selfLevel:Level;targetLevel:Level;minutes:number;accent:string;program:string;onboarded:boolean;uiLanguage:'ru'|'en'};
