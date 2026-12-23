// One small adapter per model family. Each keeps its own native history so a
// model's own reply (tool calls, Gemini thought signatures) is replayed exactly.
// session.send(input) takes a user text or tool results and returns
// {text, calls:[{id,name,args}], stop}.

// Gemini and some OpenAI-compatible servers reject JSON-schema keywords they do
// not know, so schemas are reduced to the shared subset.
export function plainSchema(s){
 if(Array.isArray(s))return s.map(plainSchema)
 if(!s||typeof s!=='object')return s
 const out={}
 for(const [k,v] of Object.entries(s)){
  if(['additionalProperties','$schema','minimum','maximum'].includes(k))continue
  out[k]=k==='properties'?Object.fromEntries(Object.entries(v).map(([n,x])=>[n,plainSchema(x)])):plainSchema(v)
 }
 if(out.type==='object'&&!out.properties)out.properties={}
 if(out.type==='array'&&!out.items)out.items={type:'string'}
 if(out.items&&typeof out.items==='object'&&!out.items.type&&!out.items.enum)out.items={...out.items,type:'object'}
 return out
}
const textOf=r=>r.content.filter(c=>c.type==='text').map(c=>c.text).join('\n')
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms))
// Busy, rate-limited and unreachable servers get three more tries, spaced out
// or as long as retry-after asks (at most a minute). Other refusals are final.
async function post(url,headers,body,fetcher,wait=sleep){
 for(let tries=0;;tries++){
  let res,error
  try{res=await fetcher(url,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)})}
  catch(e){error=e}
  if(res?.ok)return res.json().catch(()=>({}))
  if(res){
   const data=await res.json().catch(()=>({}))
   error=Error(`Model menolak (${res.status}): ${JSON.stringify(data.error||data).slice(0,300)}`)
  }
  if(tries===3||res&&res.status!==429&&res.status<500)throw error
  const asked=+res?.headers.get('retry-after')
  await wait(asked>0?Math.min(60,asked)*1000:1000*2**tries)
 }
}

export function anthropic({model,key=process.env.ANTHROPIC_API_KEY,fetcher=fetch,wait,maxTokens=4096}){
 if(!key)throw Error('ANTHROPIC_API_KEY belum diisi')
 return {name:'anthropic:'+model,start(system,tools){
  const messages=[]
  const spec=tools.map(t=>({name:t.name,description:t.description,input_schema:t.inputSchema}))
  return {async send(input){
   if(typeof input==='string')messages.push({role:'user',content:input})
   else messages.push({role:'user',content:input.map(r=>({type:'tool_result',tool_use_id:r.id,is_error:r.isError||undefined,
    content:[{type:'text',text:textOf(r)||'(kosong)'},...r.content.filter(c=>c.type==='image').map(c=>({type:'image',source:{type:'base64',media_type:c.mimeType,data:c.data}}))]}))})
   const out=await post('https://api.anthropic.com/v1/messages',{'x-api-key':key,'anthropic-version':'2023-06-01'},{model,max_tokens:maxTokens,system,tools:spec,messages},fetcher,wait)
   messages.push({role:'assistant',content:out.content})
   return {text:out.content.filter(c=>c.type==='text').map(c=>c.text).join('\n'),calls:out.content.filter(c=>c.type==='tool_use').map(c=>({id:c.id,name:c.name,args:c.input||{}})),stop:out.stop_reason}
  }}
 }}
}

// OpenAI chat completions; also any compatible server (OpenRouter, Ollama, vLLM, LM Studio).
export function openai({model,key=process.env.OPENAI_API_KEY,base=process.env.OPENAI_BASE_URL||'https://api.openai.com/v1',fetcher=fetch,wait,maxTokens=4096}){
 if(!key&&base.startsWith('https://api.openai.com'))throw Error('OPENAI_API_KEY belum diisi')
 return {name:'openai:'+model,start(system,tools){
  const messages=[{role:'system',content:system}]
  const spec=tools.map(t=>({type:'function',function:{name:t.name,description:t.description,parameters:plainSchema(t.inputSchema)}}))
  return {async send(input){
   if(typeof input==='string')messages.push({role:'user',content:input})
   else for(const r of input)messages.push({role:'tool',tool_call_id:r.id,content:(r.isError?'GALAT: ':'')+(textOf(r)||'(kosong)')+(r.content.some(c=>c.type==='image')?'\n(Gambar tidak diteruskan ke model ini.)':'')})
   const out=await post(base.replace(/\/$/,'')+'/chat/completions',key?{authorization:'Bearer '+key}:{},{model,max_completion_tokens:maxTokens,messages,tools:spec},fetcher,wait)
   const m=out.choices?.[0]?.message||{}
   messages.push(m)
   return {text:m.content||'',calls:(m.tool_calls||[]).map(c=>{const call={id:c.id,name:c.function.name,args:{}};try{call.args=JSON.parse(c.function.arguments||'{}')}catch{call.unreadable=true};return call}),stop:out.choices?.[0]?.finish_reason}
  }}
 }}
}

export function gemini({model,key=process.env.GEMINI_API_KEY||process.env.GOOGLE_API_KEY,fetcher=fetch,wait,maxTokens=4096}){
 if(!key)throw Error('GEMINI_API_KEY belum diisi')
 return {name:'gemini:'+model,start(system,tools){
  const contents=[]
  const spec=[{functionDeclarations:tools.map(t=>({name:t.name,description:t.description,parameters:plainSchema(t.inputSchema)}))}]
  let pending=[]
  return {async send(input){
   if(typeof input==='string')contents.push({role:'user',parts:[{text:input}]})
   else contents.push({role:'user',parts:input.map(r=>({functionResponse:{name:pending.find(p=>p.id===r.id)?.name||r.name,response:{result:(r.isError?'GALAT: ':'')+(textOf(r)||'(kosong)')}}}))})
   const out=await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,{'x-goog-api-key':key},
    {systemInstruction:{parts:[{text:system}]},contents,tools:spec,generationConfig:{maxOutputTokens:maxTokens}},fetcher,wait)
   const c=out.candidates?.[0]?.content||{role:'model',parts:[]}
   contents.push({role:'model',parts:c.parts||[]})
   pending=(c.parts||[]).filter(p=>p.functionCall).map((p,i)=>({id:'g'+contents.length+'-'+i,name:p.functionCall.name,args:p.functionCall.args||{}}))
   return {text:(c.parts||[]).filter(p=>p.text).map(p=>p.text).join('\n'),calls:pending,stop:out.candidates?.[0]?.finishReason}
  }}
 }}
}

// "anthropic:MODEL", "openai:MODEL", "gemini:MODEL", "compat:MODEL" (server OpenAI-compatible di OPENAI_BASE_URL).
export function provider(spec,extra={}){
 const i=spec.indexOf(':')
 if(i<1)throw Error('Model ditulis penyedia:nama, misalnya anthropic:NAMA-MODEL atau gemini:NAMA-MODEL')
 const kind=spec.slice(0,i),model=spec.slice(i+1)
 if(kind==='anthropic')return anthropic({model,...extra})
 if(kind==='openai')return openai({model,...extra})
 if(kind==='compat')return openai({model,base:process.env.OPENAI_BASE_URL||'http://127.0.0.1:11434/v1',key:process.env.OPENAI_API_KEY,...extra})
 if(kind==='gemini')return gemini({model,...extra})
 throw Error('Penyedia tidak dikenal: '+kind)
}
