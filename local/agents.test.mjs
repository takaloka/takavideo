// The agent loop through the same MCP tools every model uses.
import assert from 'node:assert/strict'
import {memoryBucket} from './bucket.mjs'
import {rpc} from './server.mjs'

const env={BUCKET:memoryBucket(),STUDIO_LOCAL_USER:'uji'}
let id=0
async function call(name,args={}){
 const r=await rpc(env,{jsonrpc:'2.0',id:++id,method:'tools/call',params:{name,arguments:args}})
 const body=JSON.parse(r.result.content[0].text)
 if(r.result.isError)throw Error(body)
 return body
}
const fails=async(p,re)=>assert.rejects(p,re)
const board=()=>call('agent_board')

let b=await board()
assert.equal(b.board,null);assert.equal(b.next.do,'define')
await fails(call('agent_plan',{tasks:[{role:'analyst',title:'x',instructions:'y'}]}),/agent_define/)
await fails(call('agent_define',{goal:'Reel',criteria:[]}),/kriteria/)
let r=await call('agent_define',{goal:'Reel 60 detik sorotan diskusi film',audience:'penonton Instagram',criteria:['Durasi 55-65 detik','Subtitle terbaca','Tidak ada potongan di tengah kalimat'],maxRounds:2})
assert.equal(r.next.do,'plan')
await fails(call('agent_define',{goal:'Lain',criteria:['a']}),/replace/)

// Plan: dependencies, roles and cycles are checked; a final acceptance task is kept last.
await fails(call('agent_plan',{tasks:[{role:'orchestrator',title:'x',instructions:'y'}]}),/Peran/)
await fails(call('agent_plan',{tasks:[{id:'a',role:'analyst',title:'x',instructions:'y',needs:['b']},{id:'b',role:'director',title:'x',instructions:'y',needs:['a']}]}),/berputar/)
await fails(call('agent_plan',{tasks:[{role:'analyst',title:'x',instructions:'y',needs:['hantu']}]}),/hantu/)
r=await call('agent_plan',{tasks:[
 {id:'analisis',role:'analyst',title:'Pahami footage',instructions:'Baca footage_index dan transkrip, tandai momen kuat.'},
 {id:'cerita',role:'director',title:'Susun cerita',instructions:'plan_sequence 3 babak.',needs:['analisis']},
 {id:'suara',role:'sound',title:'Musik dan SFX',instructions:'Tambah musik latar pelan.',needs:['cerita']}]})
assert.deepEqual(r.added,['analisis','cerita','suara'])
b=await board()
assert.equal(b.board.tasks.at(-1).id,'final')
assert.deepEqual(b.board.tasks.at(-1).needs,['analisis','cerita','suara'])
assert.deepEqual(b.next,{do:'work',role:'analyst',task:'analisis',say:b.next.say})

// Workers only get ready tasks; a claim carries the brief, tools and goal.
assert.equal((await call('agent_claim',{role:'director'})).task,null)
r=await call('agent_claim',{role:'analyst',agent:'gemini-analis'})
assert.equal(r.task.id,'analisis');assert.ok(r.role.tools.includes('footage_index'));assert.match(r.goal.goal,/Reel/)
assert.equal((await call('agent_claim',{role:'analyst'})).task,null,'a running task is not handed out twice')

// Handoff: the analyst asks sound for help, waits, and gets the answer back.
await fails(call('agent_handoff',{task:'analisis',role:'analyst',question:'?'}),/peran lain/)
r=await call('agent_handoff',{task:'analisis',role:'sound',question:'Apakah musik latar menutupi suara pembicara di 20-30 detik?',agent:'gemini-analis'})
const sub=r.subtask
assert.equal((await board()).board.tasks.find(t=>t.id==='analisis').state,'waiting')
assert.equal((await call('agent_claim',{role:'sound',agent:'claude-suara'})).task.id,sub)
await call('agent_submit',{task:sub,summary:'Musik -7 dB menutupi suara di 22-27 detik. Perlu ducking 6 dB.',agent:'claude-suara'})
await fails(call('agent_review',{task:sub,verdict:'pass',notes:'oke',agent:'claude-suara'}),/sendiri/)
await call('agent_review',{task:sub,verdict:'pass',notes:'Jawaban jelas dan berbasis listen.',agent:'gpt-qc'})
let t=(await board()).board.tasks.find(t=>t.id==='analisis')
assert.equal(t.state,'ready');assert.match(t.notes.at(-1).text,/ducking/)
r=await call('agent_claim',{role:'analyst',agent:'gemini-analis'})
assert.match(r.task.notes.at(-1).text,/ducking/)

// Review loop: revise with notes, work again, then pass. Failing checks cannot pass.
await call('agent_submit',{task:'analisis',summary:'Momen kuat di 4, 12, 36, 55 detik.',outputs:['m5110 4.2-6.4 keep'],agent:'gemini-analis'})
await fails(call('agent_review',{task:'analisis',verdict:'pass',notes:'x lengkap',checks:[{criterion:'Momen bertimestamp',ok:false}]}),/revise/)
r=await call('agent_review',{task:'analisis',verdict:'revise',notes:'Belum ada momen avoid untuk layar hitam 58-64 detik.',agent:'gpt-qc'})
assert.equal(r.state,'ready');assert.equal(r.round,1)
await call('agent_claim',{role:'analyst',agent:'gemini-analis'})
await call('agent_submit',{task:'analisis',summary:'Ditambah avoid 58-64 detik.',agent:'gemini-analis'})
await call('agent_review',{task:'analisis',verdict:'pass',notes:'Lengkap.',checks:[{criterion:'Momen bertimestamp',ok:true}],agent:'gpt-qc'})

// Follow-ups: QC sends the director back and adds a graphics task it must wait for.
await call('agent_claim',{role:'director',agent:'claude-sutradara'})
await call('agent_submit',{task:'cerita',summary:'Draf 3 babak, 61 detik.',revision:'v1',agent:'claude-sutradara'})
r=await call('agent_review',{task:'cerita',verdict:'revise',notes:'Judul pembuka belum ada.',followUps:[{id:'judul',role:'graphics',title:'Judul pembuka',instructions:'Teks judul 0-2 detik.'}],agent:'gpt-qc'})
t=(await board()).board.tasks.find(t=>t.id==='cerita')
assert.ok(t.needs.includes('judul'))
assert.equal((await call('agent_claim',{role:'director'})).task,null,'director waits for the follow-up')
await call('agent_claim',{role:'graphics',agent:'gpt-grafis'})
await call('agent_submit',{task:'judul',summary:'Judul c5201 0,1-1,95 detik.',agent:'gpt-grafis'})
await call('agent_review',{task:'judul',verdict:'pass',notes:'Terbaca, area aman.',agent:'claude-qc'})

// Round limit: a second revise escalates to the orchestrator, who retries once.
await call('agent_claim',{role:'director',agent:'claude-sutradara'})
await call('agent_submit',{task:'cerita',summary:'Draf dengan judul.',agent:'claude-sutradara'})
r=await call('agent_review',{task:'cerita',verdict:'revise',notes:'Babak 2 terlalu panjang.',agent:'gpt-qc'})
assert.equal(r.state,'escalated')
assert.equal(r.next.do,'resolve')
await fails(call('agent_claim',{role:'director'}).then(x=>{if(x.task==null)throw Error('kosong');return x}),/kosong/)
r=await call('agent_resolve',{task:'cerita',action:'retry',note:'Satu putaran lagi, pangkas babak 2 jadi 15 detik.'})
assert.equal(r.state,'ready')
r=await call('agent_claim',{role:'director',agent:'claude-sutradara'})
assert.match(r.task.notes.at(-1).text,/babak 2/i)
await call('agent_submit',{task:'cerita',summary:'Babak 2 dipangkas.',agent:'claude-sutradara'})
await call('agent_review',{task:'cerita',verdict:'pass',notes:'Pas.',agent:'gpt-qc'})

// Concurrency: two workers for one role never get the same task.
await call('agent_plan',{tasks:[{id:'sfx-a',role:'sound',title:'SFX a',instructions:'a',needs:['cerita']},{id:'sfx-b',role:'sound',title:'SFX b',instructions:'b',needs:['cerita']}]})
const pair=await Promise.all([call('agent_claim',{role:'sound',agent:'s1'}),call('agent_claim',{role:'sound',agent:'s2'})])
assert.equal(new Set(pair.map(x=>x.task.id)).size,2)
await call('agent_claim',{role:'sound',agent:'s0'})
assert.equal((await call('agent_claim',{role:'sound'})).task,null)
// An expired lease puts a task back on the queue.
const real=Date.now
Date.now=()=>real()+31*60000
try{
 r=await call('agent_claim',{role:'sound',agent:'s3'})
 assert.ok(r.task&&['suara','sfx-a','sfx-b'].includes(r.task.id))
}finally{Date.now=real}
for(const x of (await board()).board.tasks.filter(t=>t.role==='sound'&&t.state!=='done')){
 if(x.state!=='running')await call('agent_claim',{role:'sound',agent:'s9'})
}
for(const x of (await board()).board.tasks.filter(t=>t.role==='sound'&&t.state==='running')){
 await call('agent_submit',{task:x.id,summary:'Selesai '+x.id})
 await call('agent_review',{task:x.id,verdict:'pass',notes:'Terdengar seimbang.',agent:'qc'})
}

// Final acceptance: QC checks the whole goal, the orchestrator reviews QC.
b=await board()
assert.deepEqual(b.next,{do:'work',role:'qc',task:'final',say:b.next.say})
r=await call('agent_claim',{role:'qc',agent:'gpt-qc'})
assert.equal(r.inputs.length,7)
await call('agent_submit',{task:'final',summary:'Semua kriteria lolos.',agent:'gpt-qc'})
assert.equal((await board()).next.role,'orchestrator')
await call('agent_review',{task:'final',verdict:'pass',notes:'Diterima.',checks:[{criterion:'Durasi 55-65 detik',ok:true}],agent:'claude-orkestrator'})
b=await board()
assert.equal(b.board.state,'done');assert.equal(b.next.do,'finish')
await fails(call('agent_claim',{role:'qc'}),/selesai/)

// A new goal can start once the run is done, and the old board is replaced.
await call('agent_define',{goal:'Versi 30 detik',criteria:['30 detik']})
assert.equal((await board()).board.tasks.length,0)
console.log('Agents: define, plan checks, claim, handoff, review loop, follow-ups, escalation, leases, concurrency and final acceptance passed')
