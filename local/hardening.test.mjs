// Regressions from the December 2026 audit: identity, storage, cleanup, jobs,
// the agent board and the local tools.
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFile,spawn} from 'node:child_process'
import {promisify} from 'node:util'
import {cp,mkdir,mkdtemp,readFile,readdir,rm,symlink,utimes,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import app from '../worker/index.js'
import {memoryBucket,fileBucket} from './bucket.mjs'
import {exportArtifact,importArtifact} from './artifact.mjs'
import {options,refuse,rpc,serve} from './server.mjs'
import {orchestra,runAgent,toolCaller} from './orchestra.mjs'
import {anthropic,openai} from './providers.mjs'

const here=dirname(fileURLToPath(import.meta.url)),run=promisify(execFile)
const DAY=86400000,TOKEN='rahasia-panjang-0001'
const empty=()=>({ar:'16:9',tracks:[],media:{},markers:[],clips:[]})
const media=(n=1,extra={})=>({name:'v'+n+'.mp4',key:'k'+n,kind:'vid',dur:10,...extra})
const clip=(id,extra={})=>({type:'media',id,name:'v',src:'m1',start:0,dur:5,in:0,track:0,...extra})
const withClip=(clips=[clip('c5')],m={m1:media()})=>({...empty(),tracks:[{k:'video',m:false},{k:'text',m:false}],media:m,clips})
const scratch=async fn=>{const dir=await mkdtemp(join(tmpdir(),'studio-'));try{return await fn(dir)}finally{await rm(dir,{recursive:true,force:true})}}
// A signed-in caller against its own bucket.
function studio(user='uji',bucket=memoryBucket(),ctx){
 const env={BUCKET:bucket,STUDIO_LOCAL_USER:user},key='user/'+encodeURIComponent('local:'+user)+'/active'
 const post=(path,body)=>app.fetch(new Request('https://studio'+path,{method:'POST',headers:{'x-studio':'1'},body:JSON.stringify(body)}),env,ctx)
 const raw=toolCaller(env)
 const call=async(name,args)=>{const r=await raw(name,args),v=JSON.parse(r.content[0].text);if(r.isError)throw Error(v);return v}
 const save=async(project,revision)=>{const r=await post('/project',{project,revision:revision??(await bucket.head(key))?.etag??'0'});return {status:r.status,...await r.json()}}
 return {env,key,bucket,post,raw,call,save}
}
async function later(ms,fn){const real=Date.now;Date.now=()=>real()+ms;try{return await fn()}finally{Date.now=real}}

const project=(headers,env)=>app.fetch(new Request('https://studio/project',{headers}),{BUCKET:memoryBucket(),...env})
test('a deployment with tokens does not trust a client-supplied ChatGPT header',async()=>{
 const env={STUDIO_TOKENS:JSON.stringify({[TOKEN]:'bob'})}
 assert.equal((await project({'oai-authenticated-user-id':'siapa-saja'},env)).status,401)
 assert.equal((await project({authorization:'Bearer '+TOKEN},env)).status,200)
 assert.equal((await project({'oai-authenticated-user-id':'siapa-saja',authorization:'Bearer '+TOKEN},env)).status,200,'a stray header does not lock a token user out')
})
test('a deployment behind the ChatGPT edge can opt in to both',async()=>{
 const env={STUDIO_TOKENS:JSON.stringify({[TOKEN]:'bob'}),TRUST_OAI_HEADER:'1'}
 assert.equal((await project({'oai-authenticated-user-id':'gpt-user'},env)).status,200)
})
test('the ChatGPT header can never name a token or local user',async()=>{
 for(const id of ['token:bob','local:saya'])assert.equal((await project({'oai-authenticated-user-id':id},{})).status,401,id)
})

test('two processes sharing a data folder never lose a write',()=>scratch(async dir=>{
 const code=`import {fileBucket} from ${JSON.stringify(new URL('./bucket.mjs',import.meta.url).href)}
 const b=fileBucket(process.argv[1]);let n=0
 while(n<60){const r=await b.get('n'),v=await r.json();if(await b.put('n',JSON.stringify(v+1),{onlyIf:{etagMatches:r.etag}}))n++}`
 const b=fileBucket(dir);await b.put('n','0')
 await Promise.all([1,2,3].map(()=>run(process.execPath,['--input-type=module','-e',code,dir])))
 assert.equal(await (await b.get('n')).json(),180)
}))
test('a lock left by a crashed process does not block writes',()=>scratch(async dir=>{
 const b=fileBucket(dir);await b.put('n','0')
 await writeFile(join(dir,'n.obj.lock'),JSON.stringify({pid:2**30,id:'mati'}))
 assert.ok(await Promise.race([b.put('n','1'),new Promise(ok=>setTimeout(ok,4000,null))]))
}))

test('a lock file left empty by a crash does not block writes',()=>scratch(async dir=>{
 const b=fileBucket(dir),lock=join(dir,'n.obj.lock'),old=Date.now()/1000-60
 await writeFile(lock,'');await utimes(lock,old,old)
 assert.ok(await Promise.race([b.put('n','1'),new Promise(ok=>setTimeout(ok,2000,null))]))
}))

const local=options(['http'])
const ask=(url,headers={},o=local)=>refuse({url,headers:{host:'127.0.0.1:8787',...headers}},o)
test('the local server refuses a sandboxed page from another site',()=>{
 assert.equal(ask('/mcp',{origin:'null'}),'origin')
 assert.equal(ask('/mcp',{origin:'null','sec-fetch-site':'cross-site'}),'origin')
 assert.equal(ask('/project',{origin:'null','sec-fetch-site':'same-origin'}),null,'the editor itself')
 assert.equal(ask('/project',{origin:'http://127.0.0.1:8787'}),null)
})
test('the MCP token cannot be avoided with another spelling of the path',()=>{
 const o=options(['http','--token',TOKEN])
 for(const path of ['/mcp','/./mcp','/%2e/mcp','/x/../mcp','/mcp?x=1'])assert.equal(ask(path,{},o),'token',path)
 assert.equal(ask('/./mcp',{authorization:'Bearer '+TOKEN},o),null)
})
test('every loopback name checks the Host header',()=>{
 for(const host of ['localhost','::1','127.0.0.1'])assert.equal(refuse({url:'/',headers:{host:'evil.test:8787'}},options(['http','--host',host])),'host',host)
})
test('a server open to the network needs a token for everything',async()=>{
 assert.throws(()=>options(['http','--host','0.0.0.0']),/token/)
 const o=options(['http','--host','0.0.0.0','--token',TOKEN]),req=(url,headers={})=>refuse({url,headers:{host:'192.168.1.5:8787',...headers}},o)
 for(const path of ['/','/project','/browser','/sample','/mcp'])assert.equal(req(path),'token',path)
 assert.equal(req('/project',{authorization:'Bearer '+TOKEN}),null)
 assert.equal(req('/project',{authorization:'Basic '+Buffer.from('saya:'+TOKEN).toString('base64')}),null,'a browser can sign in')
 await scratch(async data=>{
  const server=await serve({...o,host:'127.0.0.1',open:true,port:0,data})
  try{
   const r=await fetch('http://127.0.0.1:'+server.address().port+'/')
   assert.equal(r.status,401);assert.match(r.headers.get('www-authenticate')||'',/^Basic/)
  }finally{server.close()}
 })
})
test('the local commands run from folders with spaces and through links',()=>scratch(async dir=>{
 const root=join(dir,'folder saya');await mkdir(join(root,'worker'),{recursive:true})
 await cp(here,join(root,'local'),{recursive:true});await cp(join(here,'../worker/index.js'),join(root,'worker/index.js'))
 await writeFile(join(root,'package.json'),'{"type":"module"}');await symlink(root,join(dir,'tautan'))
 for(const base of [root,join(dir,'tautan')]){
  const child=spawn(process.execPath,[join(base,'local/server.mjs'),'stdio','--data',join(dir,'data')])
  let out='';child.stdout.on('data',d=>out+=d)
  child.stdin.end('{"jsonrpc":"2.0","id":1,"method":"ping"}\n');await new Promise(ok=>child.on('close',ok))
  assert.equal(out.trim(),'{"id":1,"jsonrpc":"2.0","result":{}}',base)
 }
}))

test('analysis survives a day after its media is removed, however old it is',async()=>{
 const s=studio(),both={m1:media(1),m2:media(2)}
 await s.save(withClip(undefined,both));await s.bucket.put(s.key+'/sample/k2','{"moments":[1]}')
 await later(3*DAY,async()=>{
  await s.save(withClip(undefined,{m1:both.m1}))
  assert.ok(await s.bucket.get(s.key+'/sample/k2'),'undo still finds the notes')
 })
 await later(3*DAY+3600000,()=>s.save(withClip(undefined,both)))
 await later(5*DAY,async()=>{
  await s.save(withClip(undefined,{m1:both.m1}))
  assert.ok(await s.bucket.get(s.key+'/sample/k2'),'coming back restarts the day')
 })
 await later(6.1*DAY,()=>s.save(withClip([clip('c5',{dur:4})],{m1:both.m1})))
 assert.equal(await s.bucket.get(s.key+'/sample/k2'),null)
})
test('a late cleanup leaves the review of a newer revision alone',async()=>{
 const bucket=memoryBucket(),jobs=[],list=bucket.list
 let open;const gate=new Promise(ok=>open=ok)
 const s=studio('uji',bucket,{waitUntil:p=>jobs.push(p)})
 bucket.list=async o=>{await gate;return list(o)}
 await s.save(withClip())
 const b=await s.save(withClip([clip('c5',{dur:4})]))
 await s.bucket.put(s.key+'/editorial/2.0/'+b.revision,'{}')
 open();await jobs[0]
 assert.ok(await s.bucket.get(s.key+'/editorial/2.0/'+b.revision))
})
test('a save must name the revision it replaces',async()=>{
 const s=studio();await s.save(withClip())
 const r=await s.post('/project',{project:empty()})
 assert.equal(r.status,400)
 assert.equal((await s.call('read_timeline')).project.clips.length,1)
})
test('a long job nobody picked up gives way after two minutes',async()=>{
 const s=studio(),{revision}=await s.save(withClip())
 await s.call('control_studio',{revision,action:'transcribe'})
 await assert.rejects(s.call('control_studio',{revision,action:'frame',time:1}),/perintah aktif/)
 await later(130000,async()=>assert.equal((await s.call('control_studio',{revision,action:'frame',time:1})).state,'waiting'))
})
test('a running job is never replaced',async()=>{
 const s=studio(),{revision}=await s.save(withClip())
 await s.call('control_studio',{revision,action:'transcribe'})
 await s.post('/browser',{type:'poll',revision,hasMedia:true,available:['m1']})
 await later(100000,()=>assert.rejects(s.call('control_studio',{revision,action:'frame',time:1}),/perintah aktif/))
})
test('inspect_source sends no picture block when the picture is not stored',async()=>{
 const s=studio();await s.save(withClip())
 await s.bucket.put(s.key+'/sample/k1',JSON.stringify({frames:[{t:1,metrics:{}},{t:2,metrics:{},data:'AAAA'}]}))
 const pictures=(await s.raw('inspect_source',{src:'m1'})).content.filter(c=>c.type==='image')
 assert.deepEqual(pictures.map(c=>c.data),['AAAA'])
})
test('an MCP batch is refused aloud instead of dropped',async()=>{
 const s=studio(),r=await s.post('/mcp',[{jsonrpc:'2.0',id:1,method:'ping'}])
 assert.equal((await r.json()).error.code,-32600)
})
test('a graphic cannot name a behaviour that only exists on Object',async()=>{
 const s=studio(),g=kind=>({v:1,concept:'uji',place:'full',layers:[{id:'l1',shape:'ring',behave:[{kind,from:{s:0}}]}]})
 const save=kind=>s.save({...empty(),tracks:[{k:'video',m:false}],clips:[{type:'gen',id:'c1',name:'g',track:0,start:0,dur:2,in:0,g:g(kind)}]})
 assert.equal((await save('draw')).status,200)
 assert.equal((await save('constructor')).status,400)
})
test('splitting a kinetic caption keeps its words in time',async()=>{
 const s=studio(),text={type:'text',id:'c6',name:'satu dua tiga empat',track:1,start:1,dur:4,in:0,motion:'Punch',wordTimes:[0,1,2,3]}
 const {revision}=await s.save(withClip([clip('c5'),text]))
 await s.call('edit_clips',{revision,steps:[{op:'split',id:'c6',time:3}]})
 const right=(await s.call('read_timeline')).project.clips.find(c=>c.type==='text'&&c.start===3)
 assert.deepEqual(right.wordTimes,[0,0,0,1])
})
test('reading a long transcript stays quick with many clips',async()=>{
 const s=studio(),words=Array.from({length:20000},(_,i)=>[i*.4,i*.4+.3,'kata'])
 const clips=Array.from({length:1200},(_,i)=>clip('c'+(i+1),{start:i*4,in:i*6,dur:4}))
 await s.save({...withClip(clips,{m1:media(1,{dur:8000,words})})})
 const t=performance.now(),r=await s.call('read_dialogue')
 assert.ok(performance.now()-t<900,Math.round(performance.now()-t)+' ms')
 assert.ok(r.rows.length>=12000)
})

// The board: finishing, planning and giving work back.
async function board(tasks=[{id:'a',role:'editor',title:'A',instructions:'kerjakan a'}]){
 const s=studio();await s.call('agent_define',{goal:'uji',criteria:['rapi']});await s.call('agent_plan',{tasks})
 const pass=async(id,role)=>{await s.call('agent_claim',{role,agent:'p-'+id});await s.call('agent_submit',{task:id,agent:'p-'+id,summary:'beres'});return s.call('agent_review',{task:id,verdict:'pass',notes:'baik',agent:'nilai'})}
 return {...s,pass}
}
test('work added during final acceptance is done before the run ends',async()=>{
 const s=await board();await s.pass('a','editor')
 await s.call('agent_claim',{role:'qc',agent:'q'});await s.call('agent_submit',{task:'final',agent:'q',summary:'lolos'})
 await s.call('agent_plan',{tasks:[{id:'b',role:'sound',title:'B',instructions:'kerjakan b'}]})
 await assert.rejects(s.call('agent_review',{task:'final',verdict:'pass',notes:'ok',agent:'o'}),/berstatus ready/)
 assert.equal((await s.call('agent_board')).next.task,'b')
 await s.pass('b','sound');await s.pass('final','qc')
 assert.equal((await s.call('agent_board')).next.do,'finish')
})
test('a follow-up cannot depend on a task that does not exist',async()=>{
 const s=await board();await s.call('agent_claim',{role:'editor',agent:'e'});await s.call('agent_submit',{task:'a',agent:'e',summary:'x'})
 await assert.rejects(s.call('agent_review',{task:'a',verdict:'revise',notes:'kurang',agent:'q',followUps:[{id:'f',role:'sound',title:'F',instructions:'f',needs:['mix']}]}),/mix/)
 assert.ok((await s.call('agent_plan',{tasks:[{id:'c',role:'sound',title:'C',instructions:'c'}]})).added.includes('c'))
})
test('a worker can give a task back to the queue',async()=>{
 const s=await board();await s.call('agent_claim',{role:'editor',agent:'e'})
 await assert.rejects(s.call('agent_release',{task:'a',agent:'lain',reason:'x'}),/dipegang e/)
 await s.call('agent_release',{task:'a',agent:'e',reason:'Model tidak menjawab'})
 const b=await s.call('agent_board')
 assert.equal(b.next.do,'work');assert.equal(b.board.tasks[0].round,0);assert.match(b.board.tasks[0].notes.at(-1).text,/tidak menjawab/)
})

test('a busy model API is asked again',async()=>{
 let n=0;const waits=[]
 const fetcher=async()=>{n++;if(n===1)throw TypeError('fetch failed');return n<4?new Response('{"error":"penuh"}',{status:n===2?529:429,headers:n===3?{'retry-after':'2'}:{}}):Response.json({content:[{type:'text',text:'ya'}]})}
 const out=await anthropic({model:'m',key:'k',fetcher,wait:async ms=>waits.push(ms)}).start('s',[]).send('x')
 assert.equal(out.text,'ya');assert.equal(waits.length,3);assert.equal(waits[2],2000)
})
test('a request the model API rejects is not repeated',async()=>{
 let n=0;const s=anthropic({model:'m',key:'k',wait:async()=>{},fetcher:async()=>{n++;return new Response('{"error":"salah"}',{status:400})}}).start('s',[])
 await assert.rejects(s.send('x'),/400/);assert.equal(n,1)
})
test('unreadable tool arguments go back to the model as an error',async()=>{
 const replies=[{role:'assistant',tool_calls:[{id:'1',type:'function',function:{name:'edit_clips',arguments:'{"steps":['}}]},{role:'assistant',tool_calls:[{id:'2',type:'function',function:{name:'tutup',arguments:'{}'}}]}]
 const sent=[],fetcher=async(u,i)=>{sent.push(JSON.parse(i.body));return Response.json({choices:[{message:replies.shift()}]})}
 const called=[],tools=['edit_clips','tutup'].map(name=>({name,description:'',inputSchema:{type:'object'}}))
 await runAgent({model:openai({model:'m',key:'k',fetcher}),system:'s',tools,allowed:['edit_clips','tutup'],prompt:'p',ends:['tutup'],call:async(name,a)=>{called.push(name);return {content:[{type:'text',text:'{}'}]}}})
 assert.deepEqual(called,['tutup']);assert.match(sent[1].messages.at(-1).content,/GALAT.*JSON/)
})
test('one failing worker neither ends the run nor keeps its task',async()=>{
 const s=await board([{id:'a',role:'editor',title:'A',instructions:'a'},{id:'b',role:'sound',title:'B',instructions:'b'}])
 let broken=1
 const model={start(system){return {async send(input){
  if(/Peranmu: Editor/.test(system)&&broken){broken--;throw Error('Model menolak (529)')}
  const task=/Tugasmu \(([^)]+)\)/.exec(input)?.[1],agent=/agent:"([^"]+)"/.exec(input)?.[1]
  return {text:'',calls:[task?{id:'1',name:'agent_submit',args:{task,agent,summary:'beres'}}:{id:'1',name:'agent_review',args:{task:/"id":"([^"]+)"/.exec(input)[1],verdict:'pass',notes:'baik'}}]}
 }}}}
 const view=await orchestra({env:s.env,models:{default:model},parallel:2,log(){}})
 assert.equal(view.board.state,'done')
})
test('a model that keeps failing stops the run and leaves the task free',async()=>{
 const s=await board(),model={start:()=>({send:async()=>{throw Error('Model menolak (401)')}})}
 const view=await orchestra({env:s.env,models:{default:model},log(){}})
 assert.match(view.stopped,/401/);assert.equal(view.next.do,'work')
})

test('an artifact import refuses a broken project and a lost race',()=>scratch(async dir=>{
 const s=studio('saya');await s.save(withClip())
 const write=p=>writeFile(join(dir,'proyek.json'),JSON.stringify({revision:'1',project:p}))
 await write({clips:'rusak'});await assert.rejects(importArtifact(s.bucket,'saya',dir),/tidak valid/)
 assert.equal((await s.call('read_timeline')).project.clips.length,1)
 await write(empty())
 const put=s.bucket.put;s.bucket.put=async(k,...x)=>k===s.key?null:put(k,...x)
 await assert.rejects(importArtifact(s.bucket,'saya',dir),/Konflik/)
}))
test('an artifact project stored in parts goes in and out whole',()=>scratch(async dir=>{
 const s=studio('saya'),words=Array.from({length:20000},(_,i)=>[i,i+.5,'kata é '+i])
 const project=withClip(undefined,{m1:media(1,{dur:30000,words})}),text=JSON.stringify(project),half=text.length>>1
 await writeFile(join(dir,'proyek.json'),JSON.stringify({revision:'r1',project:null,parts:2}))
 await assert.rejects(importArtifact(s.bucket,'saya',dir),/bagian/)
 await mkdir(join(dir,'bagian'))
 for(const [i,t] of [text.slice(0,half),text.slice(half)].entries())await writeFile(join(dir,'bagian',i+'.json'),JSON.stringify({text:t}))
 await importArtifact(s.bucket,'saya',dir)
 assert.deepEqual((await s.call('read_timeline')).project,project)
 const out=join(dir,'keluar');await exportArtifact(s.bucket,'saya',out)
 const main=JSON.parse(await readFile(join(out,'proyek-baru.json'),'utf8')),names=await readdir(join(out,'bagian-baru'))
 assert.equal(main.project,null);assert.equal(main.parts,names.length)
 const parts=await Promise.all(names.map((_,i)=>readFile(join(out,'bagian-baru',i+'.json'),'utf8')))
 assert.ok(parts.every(p=>Buffer.byteLength(p)<=262144))
 assert.deepEqual(JSON.parse(parts.map(p=>JSON.parse(p).text).join('')),project)
}))
test('a tab without the footage leaves preview work to the tab that has it',async()=>{
 const s=studio(),{revision}=await s.save(withClip())
 const poll=async available=>(await (await s.post('/browser',{type:'poll',revision,hasMedia:!!available.length,available})).json()).job
 for(const [action,extra] of [['frame',{time:1}],['review_frames',{}],['browser_info',{}]]){
  await s.call('control_studio',{revision,action,...extra})
  assert.equal(await poll(['m9']),undefined,action)
  const job=await poll(['m1']);assert.equal(job?.action,action)
  assert.equal((await s.post('/browser',{token:job.token,state:'done',...(action==='browser_info'?{detail:'{}'}:{image:'AAAA'})})).status,200)
 }
 // With no such tab, someone still answers, so the AI hears what is missing.
 await s.call('control_studio',{revision,action:'frame',time:1})
 assert.equal(await poll(['m9']),undefined)
 await later(10000,async()=>assert.equal((await poll(['m9']))?.action,'frame'))
})
test('a tab in the background leaves the export to the one on screen',async()=>{
 const s=studio(),{revision}=await s.save(withClip())
 const poll=async hidden=>(await (await s.post('/browser',{type:'poll',revision,hasMedia:true,available:['m1'],hidden})).json()).job
 await s.call('control_studio',{revision,action:'export',format:'mp4',resolution:1080,fps:30})
 assert.equal(await poll(true),undefined)
 assert.equal((await poll(false))?.action,'export')
})
