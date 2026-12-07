// Test server preload only. Exercise the real SDK/route/storage while replacing
// Google's HTTP response. No real credential or Google access is allowed here.
const originalFetch=globalThis.fetch;
globalThis.fetch=async(input,init)=>{
 const request=new Request(input,init),url=new URL(request.url);
 if(url.hostname==='api.x.ai'){
  if(request.headers.get('authorization')!=='Bearer fixture-e2e-text-provider'||url.pathname!=='/v1/responses')throw Error('Unexpected xAI request in browser fixture');
  const body=await request.json();
  if(body.model==='grok-unavailable')return new Response(null,{status:503});
  const format=body.text?.format;
  const user=body.input.findLast(message=>message.role==='user')?.content??'';
  let text='Hello! What would you like to practise today?';
  if(format){
   const context=JSON.parse(user);
   const properties=format.schema.properties;
   let result;
   if(properties.uses){
    result={taskAchieved:true,coherent:true,feedback:'Synthetic fixture evaluated the terms in this test.',uses:context.entries.map(e=>{
     const quote=e.observedForms.map(form=>context.learnerText.match(new RegExp(form.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i'))?.[0]).find(Boolean)??'';
     return {entryId:e.id,quote,grammar:quote?'correct':'uncertain',appropriate:!!quote,reason:'Synthetic QA fixture',confidence:1};
    })};
   }else if(properties.reply){
    result={reply:'Thank you for describing your team.',question:'How do you share priorities with new staff?'};
   }else if(properties.situation){
    result={situation:'Two neighbours are planning a shared garden.',prompt:'Explain what you would do if it rained tomorrow.',reflection:'What would change if the budget doubled?'};
   }else throw Error('Unexpected structured xAI browser fixture');
   text=JSON.stringify(result);
  }
  return Response.json({status:'completed',model:'grok-e2e-fixture',output:[{type:'message',content:[{type:'output_text',text}]}],usage:{input_tokens:15,output_tokens:20,total_tokens:35}});
 }
 if(url.hostname!=='generativelanguage.googleapis.com')return originalFetch(input,init);
 const key=request.headers.get('x-goog-api-key')||'';
 const fixture=key.startsWith('AQ.synthetic_ui_')||key.startsWith('AIzaSynthetic_ui_');
 if(!fixture||url.pathname!=='/v1beta/models'||request.method!=='GET'||url.searchParams.has('key'))throw Error('Unexpected Google request in isolated key test');
 if(key.includes('rejected'))return Response.json({error:{code:400,message:'API key not valid',status:'INVALID_ARGUMENT'}},{status:400});
 return Response.json({models:[{name:'models/gemini-3.8-flash',displayName:'Gemini 3.8 Flash',supportedGenerationMethods:['generateContent']}]});
};
