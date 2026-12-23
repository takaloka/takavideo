// The runner's loop with scripted models: planning, parallel workers, a
// handoff, a QC revise round, final acceptance, refusals and nudges.
import assert from 'node:assert/strict'
import {memoryBucket} from './bucket.mjs'
import {orchestra,toolCaller} from './orchestra.mjs'
import {plainSchema,anthropic,openai,gemini,provider} from './providers.mjs'

const env={BUCKET:memoryBucket(),STUDIO_LOCAL_USER:'orkestra'}
await toolCaller(env)('read_timeline')
const seen=[]
function scripted(){
 return {name:'skrip',start(system,tools){
  const role=/Peranmu: ([^.]+)\./.exec(system)[1],names=tools.map(t=>t.name)
  let turn=0,task,agent
  return {async send(input){
   turn++
   if(typeof input==='string'&&!/belum ditutup/.test(input)){task=/Tugasmu \(([^)]+)\)/.exec(input)?.[1]||/"id":"([^"]+)"/.exec(input)?.[1];agent=/agent:"([^"]+)"/.exec(input)?.[1]}
   seen.push({role,turn,task,tools:names})
   const say=(name,args)=>({text:'',calls:[{id:role+turn,name,args}]})
   if(role==='Orkestrator'&&typeof input==='string'&&/Nilai tugas/.test(input))return say('agent_review',{task,verdict:'pass',notes:'QC akhir meyakinkan.'})
   if(role==='Orkestrator'&&typeof input!=='string')return {text:'',calls:[]}
   if(role==='Orkestrator')return say('agent_plan',{tasks:[
    {id:'a',role:'analyst',title:'Analisis',instructions:'Baca footage.'},
    {id:'b',role:'graphics',title:'Subtitle',instructions:'Buat subtitle.'},
    {id:'e',role:'editor',title:'Rapikan',instructions:'Potong jeda.',needs:['a','b']}]})
   if(role==='Analis footage'){
    if(turn===1)return say('agent_plan',{tasks:[]})
    if(turn===2)return say('read_timeline',{})
    return say('agent_submit',{task,agent,summary:'Footage kosong, belum ada media.'})
   }
   if(role==='Teks dan grafis')return say('agent_submit',{task,agent,summary:'Subtitle belum bisa: transkrip kosong.'})
   if(role==='Editor'){
    if(turn===1)return {text:'Saya pikir dulu.',calls:[]}
    if(!seen.some(s=>s.role==='Suara'))return say('agent_handoff',{task,agent,role:'sound',question:'Apakah ada musik yang perlu dijaga?'})
    return say('agent_submit',{task,agent,summary:'Jeda dipotong.'})
   }
   if(role==='Suara')return say('agent_submit',{task,agent,summary:'Tidak ada musik.'})
   if(role==='Penilai QC'){
    if(typeof input!=='string')return {text:'selesai',calls:[]}
    if(task==='final'&&/Tugasmu/.test(input))return say('agent_submit',{task,agent,summary:'Kriteria terpenuhi.'})
    const round=+/"round":(\d+)/.exec(input)[1]
    if(task==='e'&&round===0)return say('agent_review',{task,verdict:'revise',notes:'Sambungan 12 detik terpotong di tengah kata.'})
    return say('agent_review',{task,verdict:'pass',notes:'Sesuai instruksi.'})
   }
   throw Error('peran tak terduga '+role)
  }}
 }}
}
const lines=[]
const view=await orchestra({env,models:{default:scripted()},goal:'Rapikan wawancara',criteria:['Tidak ada jeda panjang'],parallel:2,log:(...x)=>lines.push(x.join(' '))})
assert.equal(view.board.state,'done',lines.join('\n'))
assert.equal(view.next.do,'finish')
const byId=Object.fromEntries(view.board.tasks.map(t=>[t.id,t]))
assert.equal(byId.e.round,1,'QC sent the edit back once')
assert.ok(byId.e.notes.some(n=>/musik/.test(n.text)),'the handoff answer reached the editor')
assert.ok(lines.some(l=>/agent_plan galat/.test(l)),'a worker cannot replan')
assert.ok(seen.filter(s=>s.role==='Analis footage').every(s=>!s.tools.includes('agent_plan')),'workers do not even see planning tools')
assert.ok(seen.some(s=>s.role==='Editor'&&s.turn===2),'a worker that only talks is nudged')
// Parallel: analysis and subtitles ran in the same step.
assert.ok(lines.some(l=>/analyst-\d+-0/.test(l))&&lines.some(l=>/graphics-\d+-1/.test(l)),lines.join('\n'))
console.log('Orchestra: plan, parallel workers, handoff, revise round, final acceptance, tool limits and nudges passed')

// Adapters speak each vendor's format and read tool calls back.
const schema={type:'object',properties:{a:{type:'array',items:{type:'object',properties:{n:{type:'number',minimum:0}},additionalProperties:false}}},required:[],additionalProperties:false}
assert.deepEqual(plainSchema(schema),{type:'object',properties:{a:{type:'array',items:{type:'object',properties:{n:{type:'number'}}}}},required:[]})
const tools=[{name:'read_timeline',description:'baca',inputSchema:schema}]
function fake(reply){const sent=[];return {sent,fetcher:async(url,init)=>{sent.push({url,init,body:JSON.parse(init.body)});return new Response(JSON.stringify(reply(sent.length)),{status:200})}}}
const toolResult=[{id:'x',name:'read_timeline',content:[{type:'text',text:'{"ok":1}'},{type:'image',mimeType:'image/jpeg',data:'AAAA'}]}]
{
 const f=fake(n=>n===1?{content:[{type:'text',text:'baca dulu'},{type:'tool_use',id:'x',name:'read_timeline',input:{a:[]}}],stop_reason:'tool_use'}:{content:[{type:'text',text:'beres'}],stop_reason:'end_turn'})
 const s=anthropic({model:'m',key:'k',fetcher:f.fetcher}).start('sistem',tools)
 const r=await s.send('mulai')
 assert.deepEqual(r.calls,[{id:'x',name:'read_timeline',args:{a:[]}}])
 await s.send(toolResult)
 const b=f.sent[1].body
 assert.equal(f.sent[0].url,'https://api.anthropic.com/v1/messages');assert.equal(f.sent[0].init.headers['x-api-key'],'k')
 assert.equal(b.system,'sistem');assert.deepEqual(b.tools[0].input_schema,schema)
 assert.equal(b.messages[1].role,'assistant');assert.equal(b.messages[2].content[0].type,'tool_result')
 assert.equal(b.messages[2].content[0].content[1].type,'image','frames reach a model that can see them')
}
{
 const f=fake(n=>({choices:[{message:n===1?{role:'assistant',content:null,tool_calls:[{id:'x',type:'function',function:{name:'read_timeline',arguments:'{"a":[]}'}}]}:{role:'assistant',content:'beres'},finish_reason:'stop'}]}))
 const s=openai({model:'m',key:'k',base:'http://lokal:1234/v1/',fetcher:f.fetcher}).start('sistem',tools)
 assert.deepEqual((await s.send('mulai')).calls,[{id:'x',name:'read_timeline',args:{a:[]}}])
 assert.equal((await s.send(toolResult)).text,'beres')
 const b=f.sent[1].body
 assert.equal(f.sent[0].url,'http://lokal:1234/v1/chat/completions')
 assert.equal(b.messages[0].role,'system');assert.equal(b.messages[3].role,'tool');assert.equal(b.messages[3].tool_call_id,'x')
 assert.match(b.messages[3].content,/Gambar tidak diteruskan/)
 assert.equal(b.tools[0].function.parameters.additionalProperties,undefined)
}
{
 const f=fake(n=>({candidates:[{content:{role:'model',parts:n===1?[{functionCall:{name:'read_timeline',args:{}},thoughtSignature:'sig'}]:[{text:'beres'}]},finishReason:'STOP'}]}))
 const s=gemini({model:'g',key:'k',fetcher:f.fetcher}).start('sistem',tools)
 const r=await s.send('mulai')
 assert.equal(r.calls[0].name,'read_timeline')
 await s.send([{...toolResult[0],id:r.calls[0].id}])
 const b=f.sent[1].body
 assert.match(f.sent[0].url,/models\/g:generateContent$/);assert.equal(f.sent[0].init.headers['x-goog-api-key'],'k')
 assert.equal(b.contents[1].parts[0].thoughtSignature,'sig','the model turn is replayed as sent')
 assert.equal(b.contents[2].parts[0].functionResponse.name,'read_timeline')
 assert.equal(b.tools[0].functionDeclarations[0].parameters.additionalProperties,undefined)
}
assert.throws(()=>provider('tanpa-titik-dua'),/penyedia:nama/)
assert.throws(()=>provider('rahasia:m'),/tidak dikenal/)
assert.throws(()=>anthropic({model:'m',key:''}),/ANTHROPIC_API_KEY/)
// A refused request surfaces the vendor's reason without leaking the key.
{
 const s=anthropic({model:'m',key:'kunci-rahasia',wait:async()=>{},fetcher:async()=>new Response(JSON.stringify({error:{message:'overloaded'}}),{status:529})}).start('s',tools)
 await assert.rejects(s.send('x'),e=>/529/.test(e.message)&&/overloaded/.test(e.message)&&!/kunci-rahasia/.test(e.message))
}
console.log('Providers: Anthropic, OpenAI-compatible and Gemini formats, schema reduction, images and errors passed')
