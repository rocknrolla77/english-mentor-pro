// Native transcription is incremental. Never deduplicate by text: repeated
// words may be genuine learner speech. Identity/sequence handles retries.
export type Turn={id:string;role:'user'|'assistant';text:string;status:'streaming'|'complete'|'interrupted'|'incomplete'};
export type TranscriptState={turns:Turn[];user?:string;assistant?:string;next:number};
export const emptyTranscript=():TranscriptState=>({turns:[],next:0});
export function transcriptChunk(state:TranscriptState,role:Turn['role'],text:string):TranscriptState{
 if(!text)return state;const turns=state.turns.map(t=>({...t}));let key=state[role];let turn=turns.find(t=>t.id===key);
 if(!turn){key=String(state.next);turn={id:key,role,text:'',status:'streaming'};turns.push(turn);}
 turn.text+=text;return {...state,turns,[role]:key,next:turn.id===String(state.next)?state.next+1:state.next};
}
export function transcriptBoundary(state:TranscriptState,kind:'complete'|'interrupted'|'incomplete'):TranscriptState{
 return {...state,user:kind==='interrupted'?state.user:undefined,assistant:undefined,turns:state.turns.map(t=>t.status==='streaming'?{...t,status:t.role==='assistant'?kind:kind==='interrupted'?'streaming':kind==='incomplete'?'incomplete':'complete'}:t)};
}
export function historyTurns(rows:Partial<Turn>[]):Turn[]{const result:Turn[]=[];for(const [i,row] of rows.entries()){if(!row.text||!['user','assistant'].includes(row.role||''))continue;if(row.id){result.push(row as Turn);continue;}const last=result.at(-1);if(last&&last.role===row.role&&last.id.startsWith('legacy-'))last.text+=row.text;else result.push({id:'legacy-'+i,role:row.role!,text:row.text,status:'complete'});}return result;}
export function applyUserEdits(turns:Turn[],edits:Record<string,string>){if(Object.keys(edits).some(id=>!turns.some(t=>t.id===id&&t.role==='user')))throw Error('Можно исправлять только собственные реплики');return turns.map(t=>({...t,text:t.role==='user'?(edits[t.id]??t.text):t.text}));}

export function finishInput(state:TranscriptState):TranscriptState{return {...state,user:undefined,turns:state.turns.map(t=>t.id===state.user?{...t,status:'complete'}:t)};}
