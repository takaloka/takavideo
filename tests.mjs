import app from './worker/index.js'
import assert from 'node:assert/strict'
const map=new Map()
let seq=0
const env={BUCKET:{get:k=>map.get(k),head:k=>map.get(k),put(k,v,o){if(o&&(o.onlyIf.etagMatches?o.onlyIf.etagMatches!==map.get(k)?.etag:map.has(k)))return null
const row={etag:String(++seq),json:()=>JSON.parse(v),uploaded:new Date()};map.set(k,row);return row},
list({prefix='',cursor,limit=1000}={}){const all=[...map.keys()].filter(k=>k.startsWith(prefix)).sort()
 const from=cursor?all.indexOf(cursor)+1:0,page=all.slice(from,from+limit)
 return {objects:page.map(k=>({key:k,uploaded:map.get(k).uploaded})),truncated:from+limit<all.length,cursor:page[page.length-1]}},
delete(keys){for(const k of [].concat(keys))map.delete(k)}}}
// Pretend an object predates the sample grace period.
const age=(k,ms)=>{const row=map.get(k);row.uploaded=new Date(Date.now()-ms)}
const req=(path,data,user='u')=>app.fetch(new Request('https://studio'+path,{headers:{'oai-authenticated-user-id':user,'x-studio':'1'},method:data?'POST':'GET',body:data?JSON.stringify(data):undefined}),env)
const call=async(name,args)=> (await (await req('/mcp',{id:1,method:'tools/call',params:{name,arguments:args}})).json()).result
let project={ar:'16:9',tracks:[{k:'video',m:false}],media:{m1:{name:'demo',key:'a',kind:'vid',dur:5}},markers:[],clips:[{type:'media',name:'demo',id:'c2',src:'m1',start:0,dur:5,track:0}]}
assert.equal((await req('/project',{project,revision:'0'})).status,200)
assert.equal((await req('/project',{project,revision:'0'})).status,409)
assert.equal((await(await req('/project',null,'u2')).json()).project,null)
let r=JSON.parse((await call('read_timeline')).content[0].text)
assert.equal(r.project.clips.length,1)
assert.equal((await call('edit_timeline',{revision:r.revision,clips:[{...project.clips[0],dur:7}]})).isError,true)
assert.ok(!(await call('edit_timeline',{revision:r.revision,clips:[{...project.clips[0],dur:3,flt:'film'}]})).isError)
assert.equal((await call('edit_timeline',{revision:r.revision,ar:'9:16'})).isError,true)
assert.equal((await(await req('/project')).json()).project.clips[0].dur,3)
await req('/sample',{key:'a',frames:[{t:1,data:'AAAA'}]})
assert.equal((await call('inspect_source',{src:'m1'})).content[2].type,'image')
console.log('Passed revision, user isolation, source bounds, timeline read/write and sampled frame checks')
const current=async()=>JSON.parse((await call('read_timeline')).content[0].text)
const latest=await current()
const effects=['Cahaya bocor','Kilau'].map((name,i)=>({id:'c'+(i+20),type:'fx',name,track:0,start:i,dur:1,in:0}))
const edits=[{...latest.project.clips[0],track:1,nr:.5,mask:'circle',mf:.3,bl:'screen',ck:{c:'#00b140',t:.42},zm:.38},...effects]
assert.ok(!(await call('edit_timeline',{revision:latest.revision,clips:edits})).isError)
const reread=await current()
assert.deepEqual(reread.project.clips,edits)
assert.ok((await call('edit_timeline',{revision:reread.revision,clips:[{...edits[0],ck:{c:'invalid',t:.1}}]})).isError)
console.log('New effect settings round trip and invalid key rejection passed')
{
 const before=await current()
 const zoom={id:'c30',type:'fx',name:'Zoom',track:0,start:0,dur:2,in:0,tune:{amt:42,peak:30}}
 assert.ok(!(await call('edit_timeline',{revision:before.revision,clips:[...before.project.clips,zoom]})).isError)
 assert.deepEqual((await current()).project.clips.find(c=>c.id==='c30').tune,{amt:42,peak:30})
 const saved=await current()
 assert.ok((await call('edit_timeline',{revision:saved.revision,clips:saved.project.clips.map(c=>c.id==='c30'?{...c,tune:{amt:200}}:c)})).isError)
 assert.ok((await call('edit_timeline',{revision:saved.revision,clips:saved.project.clips.map(c=>c.id==='c2'?{...c,tune:{amt:20}}:c)})).isError)
 assert.ok(!(await call('edit_timeline',{revision:saved.revision,clips:saved.project.clips.filter(c=>c.id!=='c30')})).isError)
 console.log('Effect tune values persist and reject foreign or out-of-range settings')
}
for(const n of ['Cross Dissolve','Dip hitam','Wipe','Whip','Zoom punch','Flash','Geser','Larut kabur','Lewat putih','Cahaya hangat','Piksel','Pita','Belah']){
 const p=await current(),clips=[{...edits[0],tr:{n,d:.3}},...effects]
 assert.ok(!(await call('edit_timeline',{revision:p.revision,clips})).isError)
 assert.deepEqual((await current()).project.clips,clips)
}
console.log('Thirteen transitions persisted and reloaded')
{
 const before=await current()
 assert.ok(!(await call('edit_timeline',{revision:before.revision,clips:before.project.clips.map(c=>c.id===edits[0].id?{...c,tr:{n:'Whip',d:.4,tune:{dir:'r',blur:140,slide:80}}}:c)})).isError)
 assert.deepEqual((await current()).project.clips.find(c=>c.id===edits[0].id).tr,{n:'Whip',d:.4,tune:{dir:'r',blur:140,slide:80}})
 const saved=await current()
 assert.ok((await call('edit_timeline',{revision:saved.revision,clips:saved.project.clips.map(c=>c.id===edits[0].id?{...c,tr:{n:'Whip',d:.4,tune:{amt:40}}}:c)})).isError)
 assert.ok((await call('edit_timeline',{revision:saved.revision,clips:saved.project.clips.map(c=>c.id===edits[0].id?{...c,tr:{n:'Flash',d:.4,tune:{amt:140}}}:c)})).isError)
 assert.ok(!(await call('edit_timeline',{revision:saved.revision,clips:saved.project.clips.map(c=>c.id===edits[0].id?{...c,tr:{n:'Geser',d:.4,tune:{dir:'u'}}}:c)})).isError)
 assert.deepEqual((await current()).project.clips.find(c=>c.id===edits[0].id).tr,{n:'Geser',d:.4,tune:{dir:'u'}})
 const tuned=await current()
 assert.ok((await call('edit_timeline',{revision:tuned.revision,clips:tuned.project.clips.map(c=>c.id===edits[0].id?{...c,tr:{n:'Larut kabur',d:.4,tune:{amt:240}}}:c)})).isError)
 assert.ok((await call('edit_timeline',{revision:tuned.revision,clips:tuned.project.clips.map(c=>c.id===edits[0].id?{...c,tr:{n:'Putar',d:.4}}:c)})).isError)
 assert.ok(!(await call('edit_timeline',{revision:tuned.revision,clips:tuned.project.clips.map(c=>c.id===edits[0].id?{...c,tr:{n:'Cross Dissolve',d:.3}}:c)})).isError)
 const built=(await import('node:fs')).readFileSync('editor.html','utf8')
 for(const name of ['Geser','Larut kabur','Lewat putih','Cahaya hangat'])assert.ok(built.includes("n==='"+name+"'"),name+' missing from transition paint')
 for(const fn of ['function pixelCut','function bandCut','function seamCut','function captureShots'])assert.ok(built.includes(fn),fn+' missing from build')
 for(const [tr,bad] of [[{n:'Piksel',d:.5,tune:{amt:150}},false],[{n:'Piksel',d:.5,tune:{amt:10}},true],[{n:'Pita',d:.6,tune:{dir:'d',n:6,blur:120}},false],[{n:'Pita',d:.6,tune:{n:12}},true],[{n:'Pita',d:.6,tune:{dir:'v'}},true],[{n:'Belah',d:.5,tune:{dir:'h',bend:60}},false],[{n:'Belah',d:.5,tune:{dir:'l'}},true],[{n:'Belah',d:.5,tune:{amt:50}},true]]){
  const now=await current(),res=await call('edit_timeline',{revision:now.revision,clips:now.project.clips.map(c=>c.id===edits[0].id?{...c,tr}:c)})
  assert.equal(!!res.isError,bad,JSON.stringify(tr))
  if(!bad)assert.deepEqual((await current()).project.clips.find(c=>c.id===edits[0].id).tr,tr)
 }
 console.log('Transition tune values persist and reject foreign or out-of-range settings')
}
const dialogProject={...project,tracks:[{k:'video',m:false},{k:'video',m:false}],markers:[{t:2,label:'mid'},{t:4,label:'after'}],media:{m1:{...project.media.m1,dur:12,words:[[1,2,'Aku'],[3,5,'eh'],[5,6,'suka'],[7,9,'baca.']]}},clips:[{...project.clips[0],in:1,sp:2,track:1},{...project.clips[0],id:'c3',start:.5,dur:3,in:2,vol:0}]}
assert.equal((await req('/project',{project:dialogProject,revision:(await current()).revision})).status,200)
const d=JSON.parse((await call('read_dialogue')).content[0].text)
assert.equal(d.rows.length,4)
assert.equal(d.rows[1].start,1)
assert.equal((await call('edit_dialogue',{revision:d.revision,cuts:[{first:1,last:8}]})).isError,true)
assert.ok(!(await call('edit_dialogue',{revision:d.revision,cuts:[{first:1,last:1}],subtitles:true})).isError)
let out=(await current()).project
assert.deepEqual(out.clips.filter(c=>c.track===1).map(c=>[c.start,c.in,c.dur]),[[0,1,1],[1,5,3]])
assert.deepEqual(out.clips.filter(c=>c.track===0).map(c=>[c.start,c.in,c.dur]),[[.5,2,.5],[1,3.5,1.5]])
assert.equal(out.clips.filter(c=>c.autoCaption).map(c=>c.name).join(' '),'Aku suka baca.')
assert.equal(out.markers[1].t,3)
assert.equal((await call('edit_dialogue',{revision:d.revision,cuts:[]})).isError,true)
console.log('Transcript, muted overlays, ripple, markers, captions, speed, stale edits passed')
const words=['ini','satu','take','contoh','eh','saya','mau','saya','mau'].map((x,i)=>[i,i+.5,x])
const testMedia={...dialogProject.media.m1,words}
assert.equal((await req('/project',{project:{...project,media:{m1:testMedia,m2:{...testMedia,key:'b'}},clips:[{...project.clips[0],dur:9}]},revision:(await current()).revision})).status,200)
const report=JSON.parse((await call('read_dialogue')).content[0].text)
assert.equal(report.matchingTakes.length,1)
assert.deepEqual(report.suggestions.map(s=>s.i),[4,5])
assert.ok(!(await call('edit_dialogue',{revision:report.revision,cuts:[{first:4,last:4},{first:5,last:6}],subtitles:true})).isError)
assert.equal((await current()).project.clips.filter(c=>c.autoCaption).map(c=>c.name).join(' '),'ini satu take contoh saya mau')
console.log('Take matching, correction hints and multiple cuts passed')
let now=await current()
const cmd=(action,options={})=>call('control_studio',{revision:now.revision,action,...options})
assert.ok((await cmd('listen',{src:'m1',time:0,duration:30})).isError)
assert.ok(!(await cmd('listen',{src:'m1',time:0,duration:3})).isError)
assert.ok((await cmd('play')).isError)
const poll={type:'poll',revision:now.revision,available:['m1'],hasMedia:true}
assert.equal((await(await req('/browser',poll,'other')).json()).job,undefined)
const job=(await(await req('/browser',poll)).json()).job
assert.equal(job.action,'listen')
assert.equal((await(await req('/browser',poll)).json()).job,undefined)
assert.equal((await req('/browser',{state:'done',token:'bad',audio:'AAAA'})).status,400)
assert.equal((await req('/browser',{state:'done',token:job.token,audio:'AAAA'})).status,200)
assert.equal((await call('studio_status')).content[1].type,'audio')
const testSteps=[{op:'split',id:'c2',time:.55},{op:'extract_audio',id:'c2'},{op:'set',id:'c2',settings:{adj:{tp:.2},flt:'film'}},{op:'effect',name:'Kilau',time:0,end:.5},{op:'remove_range',time:.2,end:.3}]
assert.ok(!(await call('edit_clips',{revision:now.revision,steps:testSteps})).isError)
assert.ok((await call('edit_clips',{revision:now.revision,steps:testSteps})).isError)
now=await current()
assert.equal(now.project.clips.find(c=>c.id==='c2').vol,0)
assert.equal(now.project.clips.find(c=>c.id==='c2').flt,'film')
assert.ok(now.project.clips.some(c=>c.name==='Kilau'))
assert.ok(!(await call('correct_transcript',{revision:now.revision,src:'m1',words:[{start:.1,end:.5,text:'Takaloka'}]})).isError)
assert.equal((await current()).project.media.m1.words[0][2],'Takaloka')
console.log('Command isolation, single claim, WAV response, batch cuts, FX, extraction and transcript correction passed')
const {readFileSync}=await import('node:fs')
const mixer=Function(readFileSync('mix.js','utf8')+';return {mixSamples,joinPlan,audioEnvelope}')()
for(const rate of [16000,44100,48000]){
 const buf=new Float32Array(2*rate).fill(.4)
 const buffers=new Map([['m1',{length:buf.length,numberOfChannels:2,getChannelData:()=>buf}]])
 const left={track:2,in:.25,src:'m1',joinMs:16,start:0,dur:.5}
 const right={...left,start:.5,in:1.125}
 const track=mixer.joinPlan([right,left],buffers,rate),a=new Float32Array(rate)
 mixer.mixSamples(track,a,0)
 assert.equal(a[0],0);assert.equal(a.at(-1),0)
 assert.ok(a.slice(rate*.4,rate*.6).every(x=>Math.abs(x-.4)<.001))
 // A mono source sits 3 dB lower in the centre, as the preview's StereoPanner plays it.
 const mono=new Map([['m1',{...buffers.get('m1'),numberOfChannels:1}]]),low=new Float32Array(rate)
 mixer.mixSamples(mixer.joinPlan([right,left],mono,rate),low,0)
 assert.ok(low.slice(rate*.4,rate*.6).every(x=>Math.abs(x-.4*Math.SQRT1_2)<.001))
 const faded={...left,fadeIn:.1,fadeOut:.2,vol:.5}
 const out=new Float32Array(rate)
 mixer.mixSamples(mixer.joinPlan([faded],buffers,rate),out,0)
 for(const [time,expected] of [[0,0],[.05,.1],[.2,.2],[.4,.1],[.5,0]]){
  assert.ok(Math.abs(out[Math.round(rate*time)]-expected)<.0001)
  assert.ok(Math.abs(mixer.audioEnvelope(faded,time)*.2-expected)<.0001)
 }
 assert.equal(mixer.audioEnvelope({...left,dur:.1,fadeIn:2,fadeOut:2},.05),.5)
 buf.fill(.4,0,rate);buf.fill(-.4,rate)
 a.fill(0);mixer.mixSamples(track,a,0)
 assert.ok(a.every((v,i)=>!i||Math.abs(v-a[i-1])<.01))
 const dry=mixer.joinPlan([left,{...right,in:0}],buffers,rate)
 assert.equal(dry[1].pre,0)
 const gap=mixer.joinPlan([left,{...right,start:.55}],buffers,rate)
 assert.equal(gap[0].post,0)
}
const ver=(await current()).revision
assert.ok((await call('edit_clips',{revision:ver,steps:[{op:'set',id:'c2',settings:{gainDb:30}}]})).isError)
// A phone across the room records speech near -33 LUFS; it needs more than 9 dB.
assert.ok(!(await call('edit_clips',{revision:ver,dryRun:true,steps:[{op:'set',id:'c2',settings:{gainDb:18}}]})).isError)
assert.ok(!(await call('edit_clips',{revision:ver,steps:[{op:'set',id:'c2',settings:{gainDb:1.3,joinMs:12,fadeIn:.1,fadeOut:.2}}]})).isError)
console.log('Sample joins, source boundaries, silence, gain and headroom checks passed')
const invoke=async(name,args={},user='u')=>{
 const data=await(await req('/mcp',{id:8,method:'tools/call',params:{name,arguments:args}},user)).json()
 return JSON.parse(data.result.content[0].text)
}
const catalog=(await(await req('/mcp',{id:1,method:'tools/list'})).json()).result.tools
assert.ok(catalog.find(t=>t.name==='read_timeline').description.includes('SOP'))
assert.ok(catalog.find(t=>t.name==='editorial_qc').annotations.readOnlyHint)
assert.equal(catalog.find(t=>t.name==='record_review').annotations.readOnlyHint,false)
const fresh=await invoke('read_timeline')
assert.equal(fresh.standard.version,'2.1')
assert.equal(fresh.qc.pending.length,11)
assert.ok(fresh.standard.stages.soundDesign.includes('idea.sound'))
// The sound library is visible to the AI with lengths and uses, not only as ids.
assert.ok(fresh.sounds.sfx.length>=45&&new Set(fresh.sounds.sfx.map(x=>x.id)).size===fresh.sounds.sfx.length)
assert.ok(fresh.sounds.sfx.every(x=>x.dur>0&&x.cat&&fresh.sounds.groups[x.cat]))
assert.equal(fresh.sounds.music[0].src,'score:studio-lights-v1')
assert.equal(fresh.sounds.music[0].bpm,120)
const entry={stage:'meaning',state:'reviewed',note:'Membandingkan kalimat pembuka dan penutup.'}
const log=await invoke('record_review',{revision:fresh.revision,checks:[entry]})
assert.equal(log.qc.pending.length,10)
assert.equal((await invoke('editorial_qc')).qc.review.meaning.note,entry.note)
assert.deepEqual((await invoke('read_timeline')).project,fresh.project)
assert.equal((await invoke('read_timeline',{},'other')).qc,null)
assert.ok((await call('record_review',{revision:fresh.revision,checks:[{...entry,stage:'playback',state:'not_applicable'}]})).isError)
const next=await invoke('edit_timeline',{revision:fresh.revision,ar:fresh.project.ar==='9:16'?'16:9':'9:16'})
assert.equal(next.qc.pending.length,11)
assert.deepEqual((await invoke('editorial_qc')).qc.review,{})
assert.ok((await call('record_review',{revision:fresh.revision,checks:[entry]})).isError)
const testClip={type:'media',id:'c11',src:'m1',name:'A',in:0,start:0,dur:1,track:0}
const flagged=await invoke('edit_timeline',{revision:next.revision,tracks:[{k:'video',m:false},{k:'video',m:false},{k:'text',m:false}],clips:[testClip,{...testClip,id:'c12',track:1},{...testClip,id:'c13',start:2},{type:'text',id:'c14',track:2,name:'short',autoCaption:true,start:0,dur:.15}]})
const issues=flagged.qc.checks.alerts.map(x=>x.reason)
assert.ok(issues.some(x=>x.includes('jeda gambar')))
assert.ok(issues.some(x=>x.includes('ganda')))
assert.ok(issues.some(x=>x.includes('keterbacaan')))
console.log('Editorial SOP, user isolation, independent sessions, stale notes, timeline integrity and technical flags passed')
const resultCode=readFileSync('result.js','utf8')
const saveVerified=Function(resultCode.slice(resultCode.indexOf('async function saveFileVerified'),resultCode.indexOf('saveAs.onclick'))+';return saveFileVerified')()
const testFile=new Blob(['video']),ops=[]
const handle={createWritable:async()=>({write:async f=>ops.push(f.size),close:async()=>ops.push('close'),abort:async()=>ops.push('abort')}),getFile:async()=>({name:'demo.mp4',size:5})}
assert.equal(await saveVerified(handle,testFile),'demo.mp4')
assert.deepEqual(ops,[5,'close'])
await assert.rejects(saveVerified({...handle,getFile:async()=>({size:0})},testFile))
await assert.rejects(saveVerified({...handle,createWritable:async()=>({write:async()=>{throw Error('full')},abort:async()=>ops.push('abort')})},testFile))
assert.equal(ops.at(-1),'abort')
assert.ok(!readFileSync('worker/index.js','utf8').includes('Unduhan dimulai'))
console.log('Verified file sizes, failed writes, abort and export messages passed')

// Simulate a heartbeat racing with final delivery in the in-memory bucket.
for(let i=0;i<100;i++){
 const {revision}=await current()
 await invoke('control_studio',{revision,action:'frame',time:0})
 const active=(await(await req('/browser',{...poll,revision})).json()).job
 const heartbeat={state:'running',token:active.token},done={state:'done',token:active.token,image:'AAAA'}
 const responses=await Promise.all((i%2?[heartbeat,done]:[done,heartbeat]).map(x=>req('/browser',x)))
 assert.deepEqual(responses.map(x=>x.status),[200,200])
 assert.equal((await req('/browser',done)).status,200)
 assert.equal((await invoke('studio_status')).state,'done')
}
const oldRevision=(await current()).revision
await invoke('control_studio',{revision:oldRevision,action:'frame',time:0})
const changed=await invoke('edit_timeline',{revision:oldRevision,ar:'1:1'})
assert.equal((await invoke('studio_status')).state,'stale')
await req('/browser',{...poll,revision:changed.revision})
const stale=await invoke('studio_status')
assert.equal(stale.state,'stale')
assert.equal(stale.jobRevision,oldRevision)
assert.equal(stale.revision,changed.revision)
console.log('100 concurrent delivery races, retries and revision separation passed')

const studioPage = await (await req('/')).text()
assert.match(studioPage, /<button[^>]+class="[^"]*studioAction/)
assert.match(studioPage, /--action-height:\s*26px/)
assert.match(studioPage, /--icon-button:\s*28px/)
assert.match(studioPage, /:focus-visible/)
assert.doesNotMatch(studioPage, /id="emptyImport"/)

// Exercise the actual browser handler with mock media and no timeline APIs.
{
 const {readFileSync}=await import('node:fs')
 const {runInNewContext}=await import('node:vm')
 const source=readFileSync(new URL('./client.js',import.meta.url),'utf8')
 const media={},uploads=[],messages=[]
 const mInfo={a:{key:'a',name:'A.mp4',size:100,kind:'vid',dur:3},b:{key:'b',name:'B.mp4',size:120,kind:'vid',dur:5},audio:{from:'a'}}
 const noop=()=>{}
 const context={ready:true,loading:false,rec:false,conflict:false,media,mInfo,setPlay:noop,draw:noop,render:noop,refreshPanels:noop,sync:noop,$:()=>({open:false}),say:t=>messages.push(t),loadFile:async id=>{media[id]={}},upload:id=>uploads.push(id)}
 const restore=runInNewContext(source.slice(source.indexOf('function matchesOriginal'),source.indexOf('async function addFiles'))+'\nrestoreOriginals',context)
 const file={name:'A.mp4',size:100,type:'video/mp4'},other={...file,name:'B.mp4',size:120}
 const target=new Map([['a','a']])
 await restore([other,{...file,size:87},{...file,type:'audio/wav'}],target)
 assert.deepEqual(uploads,[])
 await restore([file],new Map([['a','stale']]))
 assert.deepEqual(uploads,[])
 await restore([other,file,file],new Map([...target,['b','b']]))
 assert.deepEqual(uploads,['b','a'])
 assert.ok(media.audio)
 assert.equal(context.loading,false)
 context.loadFile=async()=>{throw Error('decode')}
 delete media.b
 await restore([other],new Map([['b','b']]))
 assert.match(messages.at(-1),/gagal dibaca/)
 assert.equal(context.loading,false)
 console.log('Reconnect scope, batch, mismatches, stale selection, audio, duplicates and decode failures passed')
}

{
 const {readFileSync}=await import('node:fs')
 const {runInNewContext}=await import('node:vm')
 const part=(file,start,end)=>{const s=readFileSync(file,'utf8');return s.slice(s.indexOf(start),s.indexOf(end,s.indexOf(start)))}
 let calls=0,paused=false,offlineError=true
 const health={classList:{toggle(){}}}
 const ctx={navigator:{onLine:true},document:{hidden:false,querySelector:()=>paused},Date:{now:()=>50000},console:{warn(){}},$:()=>health,
  commandBusy:false,ready:true,updating:false,conflict:false,finishPending:false,writingFile:false,loading:false,rec:false,speechJob:null,stabJob:null,drag:false,tdrag:false,beatBusy:false,
  notStored:()=>false,onlyHere:false,project:()=>1,baseline:1,revision:1,media:{},S:{clips:[]},pending:0,clearInterval,AbortController,setTimeout,clearTimeout,
  sync:async()=>{ctx.synced=true},post:async()=>{calls++;if(offlineError)throw Error('network');return {}}}
 runInNewContext(part('client.js','let retryAt','async function post')+'\nlet poll=0;\n'+part('client.js','async function wakeStudio','window.addEventListener')+part('bridge.js','let bridgeRetryAt','setInterval(commandTick')+part('workspace.js','function updateHealth','arrange();updateHealth()'),ctx)
 for(const [status,msg] of [[401,/login/],[403,/login/],[200,/login/],[503,/HTTP 503/]]){
  ctx.fetch=async()=>new Response('html',{status,headers:{'content-type':'text/html'}})
  await assert.rejects(ctx.requestJSON('/project'),msg)
 }
 ctx.navigator.onLine=false
 await ctx.commandTick();ctx.updateHealth();assert.equal(health.textContent,'Offline');assert.equal(calls,0)
 ctx.navigator.onLine=true
 await ctx.commandTick();await ctx.commandTick();assert.equal(calls,1)
 offlineError=false
 await ctx.wakeStudio();assert.equal(ctx.synced,true);assert.equal(calls,2)
 ctx.Date.now=()=>80000;paused=true
 await ctx.commandTick();ctx.updateHealth();assert.equal(calls,2);assert.equal(health.textContent,'Tersimpan')
 paused=false;ctx.conflict=true
 await ctx.wakeStudio();assert.equal(calls,2)
 console.log('Login, server failure, offline, backoff, resume, dialog and conflict checks passed')
}

{
 const revision=(await current()).revision
 await invoke('control_studio',{revision,action:'frame',time:0})
 const {job}=await (await req('/browser',{...poll,revision})).json()
 await req('/browser',{state:'done',token:job.token,image:'AAAA'})
 const live=await call('studio_status')
 assert.equal(live.content[1].type,'image')
 const clock=Date.now
 try{
  Date.now=()=>clock()+121000
  const expired=await call('studio_status')
  assert.equal(expired.content.length,1)
  assert.equal(JSON.parse(expired.content[0].text).state,'expired')
 }finally{Date.now=clock}
 await invoke('edit_timeline',{revision,ar:'16:9'})
 const outdated=await call('studio_status')
 assert.equal(outdated.content.length,1)
 assert.equal(JSON.parse(outdated.content[0].text).state,'stale')
 console.log('Preview expiry and revision isolation passed')
}

{
 const detect=Function(studioPage.slice(studioPage.indexOf('function detectBeats('),studioPage.indexOf('async function getBeats('))+';return detectBeats')()
 const rate=22050
 const tone=Float32Array.from({length:rate*8},(_,i)=>.1*Math.sin(2*Math.PI*330*i/rate))
 assert.deepEqual(detect(tone,rate),[])
 const pulse=tone.map((v,i)=>v*(i%(rate/2)<rate*.075?1:.1))
 const hits=detect(pulse,rate)
 assert.ok(hits.length>=15&&hits.length<=17)
 assert.ok(hits.every(t=>Math.abs(t-Math.round(t*2)/2)<.05))
 assert.match(studioPage,/Audio:\['Dasar','Lanjutan'\]/)
 assert.ok(studioPage.includes("range(box,'Intensitas',intensity*100"))
 assert.ok(studioPage.includes("clipM.append(toCommand(extractAudio),toCommand(beatTool))"),'alat klip ada di menu Ubah klip')
assert.ok(studioPage.includes('if(samePicture(act,vis,joins))return'),'pratinjau hanya menggambar saat ada gambar baru')
 assert.ok(studioPage.includes("if(!hasInspector.matches&&!sheetOpen)return"),'panel properti tampil di layar kecil')
assert.ok(studioPage.includes("showSheet(sheetPinned||c?.type==='fx'||c?.type==='gen')"),'klip efek membuka panel properti')
 assert.ok(!studioPage.includes("$('bBeat').hidden"))
 console.log('Steady tone rejected, 120 BPM pulses detected, advanced controls present')
}

{
 const {speedProfiles,speedShape,sourceDelta,elapsedFor,speedSlice,curveRate}=Function(readFileSync('speed.js','utf8')+';return {speedProfiles,speedShape,sourceDelta,elapsedFor,speedSlice,curveRate}')()
 for(const [name,points] of Object.entries(speedProfiles)){
  const c={...speedShape(4,name,points),in:.5}
  assert.ok(Math.abs(sourceDelta(c,c.dur)-4)<1e-8)
  for(let i=0;i<100;i++){
   const t=i*c.dur/100
   assert.ok(Math.abs(elapsedFor(c,sourceDelta(c,t))-t)<1e-7)
   assert.ok(Math.abs((sourceDelta(c,t+.00001)-sourceDelta(c,t))/.00001-curveRate(c.curve,t))<.001)
  }
  const cut={}
  speedSlice(c,cut,c.dur*.3,c.dur*.4)
  assert.ok(Math.abs(cut.in+sourceDelta(cut,cut.dur)-c.in-sourceDelta(c,c.dur*.7))<1e-8)
 }
 const row={type:'media',name:'demo',id:'c2',src:'m1',start:0,in:0,track:0,...speedShape(4,'Montage',speedProfiles.Montage)}
 const p={ar:'16:9',tracks:[{k:'video',m:false}],media:{m1:{name:'demo',key:'a',kind:'vid',dur:5}},markers:[],clips:[row]}
 assert.equal((await req('/project',{project:p,revision:'0'},'speedtest')).status,200)
 const data=await(await req('/project',null,'speedtest')).json()
 assert.deepEqual(data.project.clips[0].curve,row.curve)
 row.curve.points[1]=8
 assert.notEqual((await req('/project',{project:p,revision:data.revision},'speedtest')).status,200)
 console.log('Speed curves, source bounds, split mapping, validation and persistence passed')
}
assert.match(studioPage,/function drawSpeedPanel\(/)

// Exercise the compiled transport, including a second click before audio is ready.
{
 const {runInNewContext}=await import('node:vm')
 const part=(a,b)=>studioPage.slice(studioPage.indexOf(a),studioPage.indexOf(b,studioPage.indexOf(a)))
 let paints=0,resolveAudio
 const button={dataset:{},setAttribute(){},set innerHTML(v){paints++}}
 const pending=new Promise(resolve=>{resolveAudio=resolve})
 const noop=()=>{}
 const ctx={S:{t:0,pps:1,clips:[]},ph:{style:{}},GUT:0,fmt:String,total:()=>8,
  $:id=>id==='bPlay'?button:{},I:{play:'play',pause:'pause'},playing:false,rec:null,previewEnd:null,
  voicePlan:()=>({signature:'demo'}),prepareStem:()=>pending,stem:null,stemFailed:null,AC:null,
  media:{},players:new Map(),performance,render:noop,audioGraph:noop,startStem:noop,stopStem:noop}
 runInNewContext(part('function upd(){','function edges(')+part('let playRequest=','function warmStem()')+part('function setPlay(p){',"$('bPlay').onclick="),ctx)
 ctx.upd();ctx.togglePlayback()
 assert.equal(button.title,'Jeda')
 ctx.togglePlayback()
 resolveAudio();await pending
 assert.equal(ctx.playing,false)
 assert.equal(button.title,'Putar')
 ctx.stem={signature:'demo'}
 for(let i=0;i<40;i++){
  ctx.togglePlayback()
  assert.equal(ctx.playing,i%2===0)
  const count=paints
  for(let frame=0;frame<60;frame++)ctx.upd()
  assert.equal(paints,count)
 }
 console.log('Audio wait cancellation, 40 toggles and stable transport across 2400 frames passed')
}

{
 const {anim,animationTimes,selectAnimation}=Function('const W=1920,H=1080,clamp=(v,a,b)=>Math.max(a,Math.min(v,b));'+readFileSync('animation.js','utf8')+';return {anim,animationTimes,selectAnimation}')()
 for(const name of ['fade','geser','naik','zoom','putar']){
  const c={start:1,dur:5}
  selectAnimation(c,'ain',name)
  assert.equal(animationTimes(c).ain,1.2)
  c.ainDur=1.6
  selectAnimation(c,'aout',name)
  c.aoutDur=.8
  assert.deepEqual(animationTimes(c),{ain:1.6,aout:.8})
  assert.equal(anim(c,1).a,0)
  assert.ok(anim(c,1.001).a<.00001)
  assert.ok(Math.abs(anim(c,1.8).a-.5)<.00001)
  assert.equal(anim(c,3).a,1)
  assert.ok(Math.abs(anim(c,5.6).a-.5)<.00001)
  assert.equal(anim(c,6).a,0)
  c.dur=.4
  const d=animationTimes(c)
  assert.ok(d.ain+d.aout<=.400001)
  selectAnimation(c,'aout','')
  assert.equal(c.aoutDur,undefined)
 }
 {
  // Fokus: visible at once, racks from soft and offset to sharp on its place in 0.2 s.
  const c={start:1,dur:3,ain:'fokus'}
  assert.equal(animationTimes(c).ain,.2)
  const first=anim(c,1),mid=anim(c,1.1),late=anim(c,1.2)
  assert.ok(first.a>=.4&&first.a<.5&&first.blur>5&&first.dx>20)
  assert.ok(mid.blur<first.blur&&mid.dx<first.dx&&mid.a>first.a)
  assert.equal(late.a,1);assert.ok(!late.blur&&!late.dx)
  const out=anim({start:1,dur:3,aout:'fokus'},3.95)
  assert.ok(out.dx<0&&out.blur>0)
  const {withBlur}=Function('const W=1920,H=1080,clamp=(v,a,b)=>Math.max(a,Math.min(v,b));'+readFileSync('animation.js','utf8')+';return {withBlur}')()
  assert.equal(withBlur('none',{blur:3}),'blur(3.00px)')
  assert.equal(withBlur('contrast(1.2)',{blur:1.5}),'contrast(1.2) blur(1.50px)')
  assert.equal(withBlur('contrast(1.2)',{blur:0}),'contrast(1.2)')
  console.log('Fokus entrance racks into focus and adds its blur to existing filters')
 }
{
  // Pace and loudness (pace.js), after Cinetic's tempo.py and ITU-R BS.1770-4.
  const P=Function(readFileSync('pace.js','utf8')+';return {paceMeasure,paceSummary,loudness,paceText}')()
  const w=16,h=16,frame=v=>new Uint8ClampedArray(w*h*4).fill(v)
  assert.deepEqual(P.paceMeasure(frame(10),frame(20),w,h),[0,0,0])
  const centre=frame(0);for(let y=4;y<12;y++)for(let x=4;x<12;x++)centre.fill(255,(y*w+x)*4,(y*w+x)*4+3)
  assert.deepEqual(P.paceMeasure(frame(0),centre,w,h),[.25,1,0])
  // 10 s: busy, then 3 s nearly still, then busy again.
  const rows=[];for(let i=2;i<100;i++){const t=+(i/10).toFixed(1),still=t>=4&&t<7;rows.push({t,area:still?.005:.2,center:still?.01:.3,outside:.1})}
  const r=P.paceSummary(rows,10)
  assert.equal(r.quiet.length,1);assert.ok(r.quiet[0].start>=3.7&&r.quiet[0].end<=7)
  assert.ok(r.weakest[0].start>=3.7&&r.weakest[0].end<=7.1)
  assert.ok(r.strongest.meanArea>=.19)
  // EBU Tech 3341 case 1: 1 kHz sine at -23 dBFS in both channels reads -23.0 LUFS.
  const sec=20,n=48000*sec,amp=10**(-23/20),sine=new Float32Array(n).map((_,i)=>amp*Math.sin(2*Math.PI*1000*i/48000))
  const L=P.loudness([sine,sine])
  assert.ok(Math.abs(L.lufs+23)<=.1,'LUFS '+L.lufs)
  // A quarter-rate sine sampled 45 degrees off its peak: samples read -9 dB, the waveform reaches -6 dB.
  const tp=new Float32Array(48000).map((_,i)=>.5*Math.sin(Math.PI/2*i+Math.PI/4))
  const T=P.loudness([tp,tp])
  assert.ok(Math.abs(T.samplePeak+9)<=.1&&Math.abs(T.truePeak+6)<=.3,JSON.stringify(T))
  assert.equal(P.loudness([new Float32Array(48000),new Float32Array(48000)]).lufs,null)
  const text=P.paceText(r,L)
  assert.ok(text.length<1200&&text.includes('Diam panjang')&&text.includes('-23 LUFS'))
  assert.ok(studioPage.includes('async function reviewPace(j)'))
  console.log('Pace review: changed area, quiet runs, weakest windows, BS.1770 loudness and true peak passed')
 }
{
  // One name, every list: catalog.js is the only list. Menus, checks and tool text read it;
  // the places that give a name its behaviour must cover exactly the same names.
  const src=f=>readFileSync(f,'utf8'),u=src('updated.html'),sv=src('server.js'),ab=src('abilities.js'),ai=src('ai.js')
  const CATALOG=Function(src('catalog.js')+';return CATALOG')()
  const same=(a,b,what)=>assert.deepEqual([...new Set(a)].sort(),[...new Set(b)].sort(),what)
  const TR=CATALOG.transitions,FX=CATALOG.effects
  same([...sv.match(/const spec=\{(.*?)\}\[c\.tr\.n\]/)[1].matchAll(/'?([A-Z][\w ]+?)'?:\{/g)].map(m=>m[1]),TR,'transitions: server tune spec')
  same([...u.match(/const TR_TUNE=\{([\s\S]*?)\n\};/)[1].matchAll(/^ '?([^':]+)'?:\{/gm)].map(m=>m[1]),TR,'transitions: TR_TUNE')
  same([...ab.match(/transitions:\{([\s\S]*?)\},\n/)[1].matchAll(/'([^']+)':'/g)].map(m=>m[1]),TR,'transitions: abilities')
  const grouped=key=>[...u.match(new RegExp('"'+key+'":\\{(.*?)\\}(,|\\n)'))[1].matchAll(/\[([^\]]*)\]/g)].flatMap(m=>[...m[1].matchAll(/"([^"]+)"/g)].map(x=>x[1]))
  same(grouped('Transisi'),TR,'transitions: library groups')
  same([...ab.match(/effects:\{([\s\S]*?)\},\n  transitions/)[1].matchAll(/'?([A-Z][\w ]*?)'?:'/g)].map(m=>m[1].trim()),FX,'effects: abilities')
  same(grouped('Efek'),FX,'effects: library groups')
  // No copy of a list may come back beside the catalog.
  for(const [file,text] of [['server.js',sv],['ai.js',ai],['updated.html',u]])
   for(const [what,list] of [['transitions',TR.slice(0,4)],['masks',CATALOG.masks.slice(0,3)],['effects',FX.slice(0,3)]])
    assert.ok(!text.includes(list.map(x=>"'"+x+"'").join(',')),file+' keeps its own list of '+what)
  // The tool text the AI reads names every entry.
  const {default:app}=await import('./worker/index.js')
  const listed=await (await app.fetch(new Request('http://x/mcp',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer t'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'})}),{STUDIO_TOKENS:'t'},{})).text()
  for(const name of [...TR,...FX,...CATALOG.masks,...Object.keys(CATALOG.animations)])assert.ok(listed.includes(name),'tool text misses '+name)
  console.log('Catalog: menus, checks and tool text read one list; behaviour covers every name')
 }
{
  // A region the build replaces with a module (playback.py span) holds only a pointer there,
  // so nobody edits a copy that never reaches the editor.
  const py=readFileSync('playback.py','utf8'),u=readFileSync('updated.html','utf8')
  const unquote=x=>x.slice(1,-1).replace(/\\'/g,"'")
  const spans=[...py.matchAll(/^ span\(('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"),\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")/gm)].map(m=>[unquote(m[1]),unquote(m[2])])
  let checked=0
  for(const [a,b] of spans){
   // The transition preview region is still read by build patches before it is replaced.
   if(a.startsWith(' fillTr();'))continue
   const i=u.indexOf(a);if(i<0||u.indexOf(a,i+1)>=0)continue
   const j=u.indexOf(b,i);if(j<0)continue
   assert.ok(u.slice(i,j).includes('Bayangan:'),'updated.html still holds code the build replaces: '+a);checked++
  }
  assert.ok(checked>=7,'span regions found: '+checked)
  console.log('Regions the build replaces with modules hold only a pointer ('+checked+')')
 }
{
  // One build stamp everywhere: the editor page, the worker's /version and MCP serverInfo.
  const page=readFileSync('editor.html','utf8'),stamp=page.match(/const BUILD='([0-9a-f]{12})'/)?.[1]
  assert.ok(stamp,'editor carries a build stamp')
  const {default:app}=await import('./worker/index.js')
  const v=await (await app.fetch(new Request('http://x/version'),{},{})).json()
  assert.equal(v.build,stamp)
  const init=await (await app.fetch(new Request('http://x/mcp',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer t'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'initialize',params:{}})}),{STUDIO_TOKENS:'t'},{})).json()
  assert.equal(init.result.serverInfo.version,'2.1+'+stamp)
  assert.ok(page.includes('JSON.stringify({build:BUILD,formats:'),'browser_info reports the stamp')
  console.log('Build stamp '+stamp+' matches in editor, /version and serverInfo')
 }
 assert.ok(!studioPage.includes('SPD.map('))
 assert.ok(studioPage.includes('function animationTimes(c)'))
 const p={ar:'16:9',tracks:[{k:'video',m:false}],media:{m1:{name:'demo',key:'a',kind:'vid',dur:5}},markers:[],clips:[{type:'media',name:'demo',id:'c2',src:'m1',start:0,in:0,track:0,dur:5,ain:'zoom',aout:'geser',ainDur:1.6,aoutDur:.8}]}
 assert.equal((await req('/project',{project:p,revision:'0'},'anims')).status,200)
 const result=await(await req('/project',null,'anims')).json()
 assert.deepEqual(result.project.clips,p.clips)
 console.log('Five animation styles, easing, short clips and independent durations passed')
}

{
 const code=readFileSync('speed.js','utf8')+readFileSync('keys.js','utf8').split('function keySeek')[0]
 const {keyedClip,putKey,speedSlice,keyValue,keyTime}=Function('const FPS=30,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));'+code+';return {keyedClip,putKey,speedSlice,keyValue,keyTime}')()
 const c={type:'media',id:'c1',src:'m1',name:'test',track:0,start:0,dur:5,in:0,mask:'heart'}
 for(const [k,v,w] of [['vol',1,0],['zm',1,2],['mx',-.5,.5],['br',-.5,.5]]){
  putKey(c,k,v,0,true);putKey(c,k,w,.8)
 }
 assert.equal(keyTime(c,1.01),.2)
 assert.equal(keyedClip(c,2).adj.br,0)
 assert.equal(keyedClip(c,1).vol,.75)
 assert.equal(keyedClip(c,1).zm,1.15625)
 assert.equal(keyedClip({...c,dur:2.5},.5).zm,1.15625)
 const left={...c},right={...c,start:1.3}
 speedSlice(c,right,1.3,3.7);speedSlice(left,left,0,1.3)
 for(let i=0;i<150;i++){
  const t=i/30,d=t<1.3?left:right
  for(const k of Object.keys(c.keys))assert.ok(Math.abs(keyValue(c,k,t/5)-keyValue(d,k,(t-d.start)/d.dur))<1e-10)
 }
 const payload={ar:'16:9',tracks:[{k:'video',m:false}],media:{m1:{name:'demo',key:'a',kind:'vid',dur:5}},markers:[],clips:[c]}
 assert.equal((await req('/project',{project:payload,revision:'0'},'keys')).status,200)
 const persisted=(await(await req('/project',null,'keys')).json()).project
 assert.deepEqual(persisted.clips[0].keys,c.keys)
 c.keys.vol[1][1]=2
 assert.equal((await req('/project',{project:payload,revision:'0'},'invalidkeys')).status,400)
 console.log('Video, color, volume, mask, retiming, 150 frame split continuity and storage passed')
}
{
 const text={type:'text',id:'c9',name:'Halo',track:0,start:0,dur:4,sz:.08,x:.5,y:.88,keys:{sz:[[0,.08,'linear'],[.5,.16,'linear']],x:[[0,.2,'smooth'],[1,.8,'smooth']]}}
 const payload={ar:'16:9',tracks:[{k:'text',m:false}],media:{},markers:[],clips:[text]}
 assert.equal((await req('/project',{project:payload,revision:'0'},'textkeys')).status,200)
 const code=readFileSync('speed.js','utf8')
 const {keyedClip,cutKeys}=Function(code+';return {keyedClip,cutKeys}')()
 assert.equal(keyedClip(text,1).sz,.12)
 assert.ok(Math.abs(keyedClip(text,2).x-.5)<1e-9)
 const left={...text,dur:1,keys:structuredClone(text.keys)},right={...text,start:1,dur:3,keys:structuredClone(text.keys)}
 cutKeys(text,right,1,3);cutKeys(text,left,0,1)
 assert.ok(Math.abs(keyedClip(text,.5).sz-keyedClip(left,.5).sz)<1e-9)
 assert.ok(Math.abs(keyedClip(text,2.5).sz-keyedClip(right,2.5).sz)<1e-9)
 const badText={...payload,clips:[{...text,keys:{zm:[[0,1,'smooth']]}}]}
 assert.equal((await req('/project',{project:badText,revision:'0'},'badtextkeys')).status,400)
 const badMedia={ar:'16:9',tracks:[{k:'video',m:false}],media:{m1:{name:'demo',key:'a',kind:'vid',dur:5}},markers:[],clips:[{type:'media',id:'c2',src:'m1',name:'demo',track:0,start:0,in:0,dur:5,keys:{sz:[[0,.2,'smooth']]}}]}
 assert.equal((await req('/project',{project:badMedia,revision:'0'},'badmediakeys')).status,400)
 const user='text-key-edit'
 assert.equal((await req('/project',{project:payload,revision:'0'},user)).status,200)
 const revision=(await invoke('read_timeline',{},user)).revision
 const edited=await(await req('/mcp',{id:9,method:'tools/call',params:{name:'edit_clips',arguments:{revision,steps:[{op:'set',id:'c9',settings:{keyframe:{action:'upsert',property:'y',time:2,value:.7}}}]}}},user)).json()
 assert.ok(!edited.result.isError,JSON.stringify(edited.result))
 const saved=(await invoke('read_timeline',{},user)).project.clips[0]
 assert.equal(saved.keys.y[0][1],.7)
 const rejected=await(await req('/mcp',{id:10,method:'tools/call',params:{name:'edit_clips',arguments:{revision:(await invoke('read_timeline',{},user)).revision,steps:[{op:'set',id:'c9',settings:{keyframe:{action:'upsert',property:'zm',time:1,value:1.2}}}]}}},user)).json()
 assert.ok(rejected.result.isError)
 console.log('Text size and position keyframes interpolate, split, persist, and reject foreign properties')
}

// Exercise the production plugin routes without browser or account data.
{
 const user='studio-v2',p=structuredClone(project)
 p.clips=[{type:'media',name:'demo',id:'c2',src:'m1',track:0,start:2,in:0,dur:5,adj:{br:.15}}]
 p.media.m1.dur=5
 assert.equal((await req('/project',{project:p,revision:'0'},user)).status,200)
 const read=()=>invoke('read_timeline',{},user)
 const edit=async(settings,opts={})=>invoke('edit_clips',{revision:(await read()).revision,steps:settings.map(s=>({op:'set',id:'c2',settings:s})),...opts},user)
 const bad=async settings=>{
  const before=await read()
  const {result}=await(await req('/mcp',{id:2,method:'tools/call',params:{name:'edit_clips',arguments:{revision:before.revision,steps:[{op:'set',id:'c2',settings:{rot:99}},{op:'set',id:'c2',settings}]}}},user)).json()
  assert.ok(result.isError,JSON.stringify(settings))
  assert.deepEqual(await read(),before)
 }
 const initial=await read(),clip=async()=> (await read()).project.clips[0]
 assert.ok(initial.controls.presets.includes('Montage'))
 const pt=(property,time,value)=>({keyframe:{action:'upsert',property,time,value}})
 const ops=[{mask:'rrect',mx:.12,my:-.12,ms:.8,mr:30,mf:.2,invertMask:true,unlockMask:true,mw:1.2,mh:.9,radius:.4,rot:6,adj:{sa:-.2},ain:'zoom',ainDur:1.6,aout:'fade',aoutDur:.8},pt('zm',2,1),pt('zm',4.006,1.2),pt('vol',2,1),pt('vol',5,.3),pt('mx',3,.2),pt('br',3,.3)]
 const plan=await edit(ops,{dryRun:true})
 const samplePlan=await edit([...ops,{probe:[2,3,4]}])
 assert.equal(samplePlan.saved,false)
 assert.deepEqual(samplePlan.changes.probes.map(f=>f.values.zm),[1,1.1,1.2])
 assert.ok(Math.abs(samplePlan.changes.probes[1].values.vol-.7666666667)<1e-8)
 assert.equal(plan.saved,false);assert.equal(plan.changes.points[1].frame,60)
 assert.equal((await edit([{previewOnly:true},...ops])).saved,false)
 assert.deepEqual(await read(),initial)
 const done=await edit(ops)
 assert.equal(done.saved,true)
 assert.deepEqual(done.changes,plan.changes)
 assert.equal((await clip()).adj.br,.15)
 await edit([{maskCol:'#5ec8ff'}])
 assert.equal((await clip()).maskCol,'#5ec8ff')
 await bad({maskCol:'biru'})
 assert.deepEqual((await clip()).keys.vol[0],[0,1,'linear'])
 await edit([{keyframe:{action:'ease',time:2,property:'zm',easing:'out'}},{keyframe:{action:'move',time:4,property:'zm',to:5}}])
 assert.deepEqual((await clip()).keys.zm,[[0,1,'out'],[.6,1.2,'smooth']])
 for(const wrong of [pt('zm',1,2),pt('vol',3,3),{curve:{name:'Custom',points:[1]}},{keyframe:{action:'move',property:'zm',time:2,to:5}},{zm:4},{mask:'oval'},{trim:{start:0,end:3}},{keyframe:{action:'delete',property:'zm',time:4}},{previewOnly:'true'}])await bad(wrong)
 await edit([{keyframe:{action:'delete',property:'zm',time:5}},{keyframe:{action:'clear',property:'vol'}},{mask:null}])
 const reset=await clip()
 assert.equal(reset.keys.zm.length,1)
 for(const k of ['mx','vol'])assert.ok(!reset.keys[k])
 assert.ok(!reset.mask&&!reset.ms&&!reset.mr&&!reset.maskCol)
 await bad({maskCol:'#ffffff'})
 for(const name of initial.controls.presets){
  await edit([{curve:{name}}])
  const c=await clip()
  assert.ok(Math.abs(c.sp*c.dur-5)<1e-7)
  assert.equal(c.curve.name,name)
 }
 await edit([{curve:{name:'Custom',points:[1,2,1,.5,.25]}},{sp:2}])
 assert.ok(Math.abs((await clip()).dur-2.5)<1e-7)
 await edit([{curve:null},{trim:{start:3,end:6}}])
 const trimmed=await clip()
 assert.deepEqual([trimmed.start,trimmed.dur,trimmed.in],[3,3,1])
 const qc=await edit([{fadeIn:2,fadeOut:2,tr:{n:'Flash',d:.2}}],{dryRun:true})
 assert.ok(qc.qc.checks.alerts.some(x=>x.reason.includes('Fade audio')))
 assert.ok(qc.qc.checks.alerts.some(x=>x.reason.includes('Transisi tanpa')))
 const {frameMetrics}=Function(readFileSync('client.js','utf8').split('function frameMetrics')[1].split('function upload')[0].replace(/^/,'function frameMetrics')+';return {frameMetrics}')()
 const black=frameMetrics(new Uint8Array(16),2,2)
 assert.equal(black.metrics.darkPercent,100)
 const edge=frameMetrics(Uint8Array.from([0,0,0,255,255,255,255,255,0,0,0,255,255,255,255,255]),2,2,black.y)
 assert.equal(edge.metrics.change,127.5)
 await req('/sample',{key:p.media.m1.key,frames:[{t:0,data:'AAAA',metrics:black.metrics},{t:1,data:'AAAA',metrics:edge.metrics}]},user)
 const report=await invoke('inspect_source',{src:'m1'},user)
 assert.equal(report.candidates[0].time,1)
 const {revision}=await read()
 await invoke('control_studio',{action:'frame',revision,time:3},user)
 const {job}=await(await req('/browser',{type:'poll',revision,available:['m1'],hasMedia:true},user)).json()
 await req('/browser',{state:'done',token:job.token},user)
 assert.equal((await invoke('studio_status',{},user)).state,'failed')
 console.log('AI v2: simulations, rollback, all presets, key operations, mask, QC, source signals and missing preview passed')
}

{
 const code=readFileSync('grading.js','utf8')+readFileSync('colorRender.js','utf8')
 const {colorStats,autoRecipe,gradeValues,gradeCPU,wheelCPU}=Function(code+';return {colorStats,autoRecipe,gradeValues,gradeCPU,wheelCPU}')()
 const sample=(r,g,b)=>colorStats(Uint8Array.of(r,g,b,255))
 const source=sample(60,60,60),target=sample(164,152,140)
 assert.ok(autoRecipe('autoAdjust',source).ev>0)
 assert.ok(autoRecipe('colorCorrect',target).warm<0)
 assert.ok(autoRecipe('colorMatch',source,target).warm>0)
 assert.equal(autoRecipe('colorMatch',source,source).ev,0)
 const img={data:Uint8ClampedArray.from([25,50,100,255]),width:1,height:1}
 gradeCPU(img,[[2,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0]])
 assert.deepEqual([...img.data],[50,100,200,255])
 const shadow={data:Uint8ClampedArray.from([20,20,20,255,240,240,240,255]),width:2,height:1}
 wheelCPU(shadow,{sh:{x:1,y:0,l:0}})
 assert.ok(shadow.data[0]>shadow.data[1]&&shadow.data[0]>20)
 assert.ok(shadow.data[0]-20>shadow.data[4]-240)
 const user='grade',m={name:'X',kind:'vid',key:'x',dur:5}
 const c={id:'c1',name:'X',type:'media',src:'m1',start:0,in:0,dur:4,track:0,adj:{sa:.15}}
 const data={ar:'16:9',tracks:[{k:'video',m:false}],markers:[],media:{m1:m,m2:{...m,key:'y'}},clips:[c,{...c,id:'c2',src:'m2',start:4}]}
 assert.equal((await req('/project',{project:data,revision:'0'},user)).status,200)
 const read=()=>invoke('read_timeline',{},user)
 const edit=async(...items)=>(await(await req('/mcp',{id:4,method:'tools/call',params:{name:'edit_clips',arguments:{revision:(await read()).revision,steps:items.map(settings=>({id:'c1',op:'set',settings}))}}},user)).json()).result
 const initial=await read()
 const auto=(mode,ref)=>({autoColor:{mode,enabled:true,ref,intensity:.8}})
 assert.ok((await edit(auto('autoAdjust'))).isError)
 for(const [key,color] of [['x',source],['y',target]])await req('/sample',{key,frames:[{t:1,data:'AAAA',color}]},user)
 assert.ok((await edit(auto('colorMatch'))).isError)
 assert.ok((await edit(auto('colorMatch','c1'))).isError)
 assert.ok((await edit(auto('autoAdjust'),{adj:{sharp:-1}})).isError)
 assert.equal((await read()).revision,initial.revision)
 const ops=[auto('autoAdjust'),auto('colorMatch','c2'),auto('colorCorrect'),{adj:{tint:.1,hi:-.2,sharp:.3,grain:.05,blacks:.1}}]
 assert.equal(JSON.parse((await edit(...ops,{probe:[0]})).content[0].text).saved,false)
 assert.equal((await read()).revision,initial.revision)
 assert.ok(!(await edit(...ops)).isError)
 const a=(await read()).project.clips[0]
 assert.equal(a.grades.colorMatch.ref,'c2')
 assert.ok(gradeValues(a).ev>0)
 assert.deepEqual(gradeValues({...a,autoAdjust:0,colorMatch:0,colorCorrect:0}).sa,.15)
 assert.ok(!(await edit(...[0,1].map(time=>({keyframe:{action:'upsert',property:'autoAdjust',time,value:time?.35:.8}})))).isError)
 const off=['autoAdjust','colorMatch','colorCorrect'].map(mode=>({autoColor:{mode,enabled:false}}))
 assert.ok(!(await edit(...off)).isError)
 const b=(await read()).project.clips[0]
 assert.deepEqual(gradeValues(b),a.adj)
 assert.equal(b.keys.autoAdjust[1][1],.35)
 console.log('Auto color: pixels, fallback rendering, controls, missing reference, rollback, intensity keys and manual edits passed')
}
{
 const user='sequence-test'
 const media={m1:{key:'seq1',name:'A',dur:9,kind:'vid'},m2:{key:'seq2',name:'B',dur:6,kind:'vid'},m3:{key:'seq3',name:'C',dur:8,kind:'aud'}}
 const draft={ar:'16:9',tracks:[],markers:[],media,clips:[]}
 assert.equal((await req('/project',{project:draft,revision:'0'},user)).status,200)
 const {revision}=await invoke('read_timeline',{},user)
 const testCall=async(name,args)=> (await(await req('/mcp',{id:3,method:'tools/call',params:{name,arguments:args}},user)).json()).result
 assert.ok(catalog.find(t=>t.name==='plan_sequence').annotations.readOnlyHint)
 const first={src:'m1',from:1,to:3.15,scores:{action:1,emotion:.3},event:'a',angle:'wide',evidence:'1.5s movement'}
 const second={...first,src:'m2',scores:{action:.2,emotion:1},angle:'close',evidence:'2s expression'}
 const arg={revision,brief:'Focus on the movement',music:'m3',musicIn:1,weights:{action:1},moments:[{options:[first,second],trimTolerance:.2}]}
 const plan=(a={})=>invoke('plan_sequence',{...arg,...a},user)
 assert.equal((await plan()).warnings.length,1)
 await req('/sample',{key:'seq3',frames:[],loud:[5,10,70,80],beats:[1,1.5,2,2.5,3,3.5]},user)
 const signals=(await invoke('inspect_source',{src:'m3'},user)).signals
 assert.equal(signals.pulse.bpmEstimate,120)
 assert.equal(signals.energy[2].mean,70)
 assert.equal((await plan()).duration,2)
 assert.equal((await plan()).cuts[0].src,'m1')
 assert.equal((await plan({weights:{emotion:1}})).cuts[0].src,'m2')
 assert.equal((await plan({moments:[{options:[{...first,keepUntil:3.1}],trimTolerance:.2}]})).duration,2.15)
 const repeat=await plan({moments:[arg.moments[0],arg.moments[0]]})
 assert.equal(repeat.warnings.length,2)
 for(const patch of [{revision:'old'},{weights:{action:0}},{moments:[{options:[{...first,to:10}]}]}])assert.ok((await testCall('plan_sequence',{...arg,...patch})).isError)
 const frame={revision,action:'frame',src:'m1',time:6,duration:2}
 assert.ok((await testCall('control_studio',{...frame,duration:4})).isError)
 assert.equal((await invoke('control_studio',frame,user)).state,'waiting')
 const poll=async available=> (await req('/browser',{type:'poll',revision,hasMedia:true,available},user)).json()
 assert.ok(!(await poll(['m2'])).job)
 assert.equal((await poll(['m1'])).job.time,6)
 const end=await invoke('read_timeline',{},user)
 assert.equal(end.revision,revision)
 assert.deepEqual(end.project.clips,[])
 console.log('Contextual ranking, protected cuts, music offsets, missing cues, continuity and source-only preview requests passed')
}
{
 const src=readFileSync('workspace.js','utf8')
 const layout=Function(src.slice(src.indexOf('function panelState('),src.indexOf('function setPanel('))+';return panelState')()
 for(const wide of [false,true])for(const priority of ['media','properties']){
  assert.deepEqual(layout(wide,true,true,false,priority),{dock:true,properties:false})
  assert.deepEqual(layout(wide,true,false,true,priority),{dock:false,properties:true})
  assert.deepEqual(layout(wide,true,true,true,priority),{dock:wide||priority==='media',properties:wide||priority==='properties'})
  assert.deepEqual(layout(wide,false,true,true,priority),{dock:true,properties:false})
 }
 // The media library docks and must never regress into a modal. State that
 // directly instead of banning showModal from the file, so the delete
 // confirmation can be a modal without loosening the guarantee.
 const binSrc=readFileSync('bin.js','utf8')
 const openBinBody=binSrc.slice(binSrc.indexOf('function openBin('),binSrc.indexOf('function renderLibrary('))
 assert.ok(openBinBody.includes("setPanel('media',true)"))
 assert.ok(!openBinBody.includes('showModal('))
 assert.deepEqual([...binSrc.matchAll(/\$\('(\w+)'\)\.showModal\(/g)].map(m=>m[1]),['binConfirm'])
 assert.ok(src.includes("aria-label',side==='media'?'Lebar panel media':'Lebar panel properti'")&&src.includes('function setDock(')&&src.includes("localStorage.setItem(dockKey"),'Media and properties panels can be resized from the gap between panels')
 console.log('Independent and shared panel visibility checks passed')
}
{
 const user='music-check',score='studio-lights-v1'
 const wav=Function(readFileSync('score.js','utf8')+';return studioLights()')()
 assert.equal(wav.length,705644)
 assert.equal(new DataView(wav.buffer).getUint32(24,true),44100)
 const p={ar:'9:16',tracks:[{k:'video',m:true},{k:'audio',m:false}],media:{m1:{name:'demo',key:'orig',kind:'vid',dur:9}},markers:[],clips:[]}
 await req('/project',{project:p,revision:'0'},user)
 const {revision}=await invoke('read_timeline',{},user)
 const clips=[{id:'c1',type:'media',src:'m1',name:'demo',start:0,dur:8,track:0,vol:0},{id:'c2',type:'media',name:'Studio Lights',src:'m301',score,start:0,dur:8,track:1}]
 const saved=await invoke('edit_timeline',{revision,clips},user)
 const current=await invoke('read_timeline',{},user)
 assert.equal(current.revision,saved.revision)
 assert.equal(current.project.media.m301.size,wav.length)
 assert.equal(current.project.media.m301.kind,'aud')
 assert.equal(current.project.clips[0].vol,0)
 console.log('Instrumental duration, registration, mute and readback passed')
}
{
 // Built-in sound effects: every one renders, is deterministic and matches its catalog size;
 // the AI places them with clip.sfx; unknown ids and over-long clips are refused.
 const lib=Function(readFileSync('sfx.js','utf8')+'\n'+readFileSync('sfx-classic.js','utf8')+';return {SFX,SFX_ALL,sfxWav,sfxSize,sfxClassicBytes,sfxFromKey,SFX_RATE}')()
 assert.ok(lib.SFX.length>=40&&new Set(lib.SFX_ALL.map(x=>x.id)).size===lib.SFX_ALL.length)
 for(const fx of lib.SFX){
  const a=lib.sfxWav(fx.id),b=lib.sfxWav(fx.id),v=new DataView(a.buffer)
  assert.equal(a.length,lib.sfxSize(fx),fx.id)
  assert.ok(a.every((x,i)=>x===b[i]),fx.id+' deterministic')
  assert.equal(v.getUint32(24,true),48000);assert.equal(v.getUint16(22,true),2)
  let peak=0;for(let i=44;i<a.length;i+=2)peak=Math.max(peak,Math.abs(v.getInt16(i,true)))
  assert.ok(peak>(fx.lvl<=-20?3000:9000)&&peak<32767,fx.id+' level '+peak)
 }
 for(const fx of lib.SFX.filter(x=>x.cat!=='Klasik'))assert.equal(lib.sfxFromKey('sfx-'+fx.id),fx)
 for(const id of ['klasik-whoosh','klasik-pop','klasik-shutter'])assert.equal(new TextDecoder().decode(lib.sfxClassicBytes(id).slice(4,8)),'ftyp')
 assert.ok(readFileSync('client.js','utf8').includes('sfxFromKey(key)'))
 const user='sfx-check'
 const p={ar:'9:16',tracks:[{k:'video',m:false},{k:'audio',m:false}],media:{m1:{name:'demo',key:'orig',kind:'vid',dur:9}},markers:[],clips:[]}
 await req('/project',{project:p,revision:'0'},user)
 let {revision}=await invoke('read_timeline',{},user)
 const base={id:'c1',type:'media',src:'m1',name:'demo',start:0,dur:8,track:0}
 const fx=lib.SFX.find(x=>x.id==='whoosh')
 await invoke('edit_timeline',{revision,clips:[base,{id:'c2',type:'media',name:'Whoosh',src:'m401',sfx:'whoosh',start:1,in:0,dur:fx.dur,track:1}]},user)
 const cur=await invoke('read_timeline',{},user)
 assert.deepEqual(cur.project.media.m401,{kind:'aud',key:'sfx-whoosh',name:'Whoosh.wav',dur:fx.dur,size:lib.sfxSize(fx)})
 assert.equal(cur.project.clips.find(c=>c.id==='c2').sfx,undefined)
 const tool=async args=>(await (await req('/mcp',{id:9,method:'tools/call',params:{name:'edit_timeline',arguments:args}},user)).json()).result
 assert.ok((await tool({revision:cur.revision,clips:[base,{id:'c3',type:'media',name:'X',src:'m402',sfx:'tidak-ada',start:0,in:0,dur:.2,track:1}]})).isError)
 assert.ok((await tool({revision:cur.revision,clips:[base,{id:'c3',type:'media',name:'X',src:'m402',sfx:'pop',start:0,in:0,dur:2,track:1}]})).isError)
 assert.ok(catalog.find(t=>t.name==='edit_timeline').description.includes('sfx set to one of these ids (whoosh 0.7s'))
 // The library on read_timeline knows what is already in the project.
 const listed=(await invoke('read_timeline',{},user)).sounds.project.find(x=>x.src==='m401')
 assert.deepEqual({from:listed.from,clips:listed.clips},{from:'sfx:whoosh',clips:1})
 // An effect cannot outlast itself: compose trims end to the effect's length.
 {
  const s=await invoke('read_timeline',{},user)
  const r=await invoke('edit_clips',{revision:s.revision,steps:[{op:'compose',layers:[{sfx:'pop',time:5,end:7}]}]},user)
  const pop=r.project?.clips?.find(c=>c.start===5)||(await invoke('read_timeline',{},user)).project.clips.find(c=>c.start===5)
  assert.ok(Math.abs(pop.dur-lib.SFX.find(x=>x.id==='pop').dur)<1e-6,'pop trimmed to its length')
 }
 // editorial_qc.creative.sound states where sound meets picture and speech.
 {
  const said='satu dua tiga empat lima enam tujuh delapan'.split(' ').map((w,i)=>[i,i+.8,w])
  const q={ar:'9:16',tracks:[{k:'text',m:false},{k:'video',m:false},{k:'audio',m:false},{k:'audio',m:false}],media:{m1:{name:'bicara',key:'orig2',kind:'vid',dur:9,words:said}},markers:[],
   clips:[{id:'c1',type:'media',src:'m1',name:'bicara',start:0,in:0,dur:8,track:1}]}
  const who='sound-facts'
  await req('/project',{project:q,revision:'0'},who)
  const s=await invoke('read_timeline',{},who)
  await invoke('edit_clips',{revision:s.revision,steps:[{op:'compose',layers:[
   {text:'Judul',time:3.2,end:5,settings:{ain:'fade'}},
   {sfx:'pop',time:1.2,settings:{vol:.9}},
   {src:'score:studio-lights-v1',time:0,end:8,settings:{vol:.8}}]}]},who)
  const qc=(await invoke('editorial_qc',{},who)).creative.sound
  assert.equal(qc.effects,1);assert.equal(qc.music,1)
  assert.deepEqual(qc.quietEntrances.map(x=>x.time),[3.2])
  assert.equal(qc.loudOverWords[0].word,'dua')
  assert.equal(qc.musicOverSpeech.length,1)
  // A sound at the entrance answers it, and a quiet bed under speech is not flagged.
  const t2=await invoke('read_timeline',{},who),music=t2.project.clips.find(c=>c.start===0&&c.track!==1)
  await invoke('edit_clips',{revision:t2.revision,steps:[{op:'compose',layers:[{sfx:'klik',time:3.25}]},{op:'set',id:music.id,settings:{vol:.1}}]},who)
  const qc2=(await invoke('editorial_qc',{},who)).creative.sound
  assert.deepEqual(qc2.quietEntrances,[]);assert.deepEqual(qc2.musicOverSpeech,[])
 }
 // sound_map: one effect per moment on the timeline, named after its reason, never doubled.
 {
  const said='satu dua tiga empat lima enam tujuh delapan'.split(' ').map((w,i)=>[i,i+.8,w])
  const q={ar:'9:16',tracks:[{k:'text',m:false},{k:'video',m:false},{k:'video',m:false}],
   media:{m1:{name:'bicara',key:'orig3',kind:'vid',dur:9,words:said},m2:{name:'pantai',key:'orig4',kind:'vid',dur:9}},markers:[],
   clips:[{id:'c1',type:'media',src:'m1',name:'bicara',start:0,in:0,dur:8,track:2},
    {id:'c2',type:'media',src:'m2',name:'pantai',start:2,in:0,dur:2,track:1,vol:0},
    {id:'c3',type:'text',name:'PENTING',start:5,dur:1.5,in:0,track:0,sz:.12},
    {id:'c4',type:'text',name:'tujuh',start:6,dur:1,in:0,track:0,sz:.06}]}
  const who='sound-map'
  await req('/project',{project:q,revision:'0'},who)
  const s=await invoke('read_timeline',{},who)
  const dry=await invoke('edit_clips',{revision:s.revision,dryRun:true,steps:[{op:'sound_map',settings:{density:'utama',level:'subtle'}}]},who)
  assert.deepEqual(dry.changes.layers.map(l=>[l.role,+l.start.toFixed(2)]),[['cut',2],['back',3.95],['text',5]])
  assert.equal(dry.saved,false)
  const key=await invoke('edit_clips',{revision:s.revision,dryRun:true,steps:[{op:'sound_map',settings:{density:'kunci'}}]},who)
  assert.deepEqual(key.changes.layers.map(l=>l.role),['cut'])
  const bad=await (await req('/mcp',{id:9,method:'tools/call',params:{name:'edit_clips',arguments:{revision:s.revision,dryRun:true,steps:[{op:'sound_map',settings:{density:'banyak'}}]}}},who)).json()
  assert.ok(bad.result.isError)
  await invoke('edit_clips',{revision:s.revision,steps:[{op:'sound_map',settings:{level:'punchy'}}]},who)
  const after=await invoke('read_timeline',{},who),fx=after.project.clips.filter(c=>c.type==='media'&&after.project.media[c.src].key.startsWith('sfx-'))
  assert.equal(fx.length,3)
  assert.ok(fx.every(c=>c.name.includes(' · ')&&c.vol>0&&c.vol<=.6))
  const again=await invoke('edit_clips',{revision:after.revision,dryRun:true,steps:[{op:'sound_map',settings:{}}]},who)
  assert.equal(again.changes.layers,undefined)
  // A moment on the right of the frame sounds a little to the right; centre and returns stay centred.
  const side={...q,clips:[...q.clips.slice(0,1),{...q.clips[1],id:'c5',x:.85,zm:.5}]}
  await req('/project',{project:side,revision:after.revision},who)
  const s2=await invoke('read_timeline',{},who)
  await invoke('edit_clips',{revision:s2.revision,steps:[{op:'sound_map',settings:{density:'utama'}}]},who)
  const panned=await invoke('read_timeline',{},who),sfx=panned.project.clips.filter(c=>panned.project.media[c.src]?.key?.startsWith('sfx-'))
  const at=t=>sfx.find(c=>Math.abs(c.start-t)<.3)
  assert.equal(at(1.85).pan,.49)
  assert.equal(at(3.95).pan,undefined)
 }
 // The brief: asked in rounds, saved structured, confirmation drops when it changes.
 {
  const who='sound-map',st=await invoke('story_map',{},who)
  assert.deepEqual(st.briefMissing,['formats','captions','message','spellings','broll','sfx','confirmed'])
  const s1=await invoke('save_story',{version:st.version,brief:{formats:['9:16'],captions:'burn',message:'Pantai itu penting',spellings:[{heard:'takaloka',correct:'Takaloka'}],broll:['milik'],sfx:{use:'bawaan',density:'utama',level:'subtle'}}},who)
  assert.deepEqual(s1.briefMissing,['confirmed'])
  const s2=await invoke('save_story',{version:s1.version,brief:{confirmed:true}},who)
  assert.deepEqual(s2.briefMissing,[])
  const s3=await invoke('save_story',{version:s2.version,brief:{message:'Pesan baru'}},who)
  assert.deepEqual(s3.briefMissing,['confirmed'])
  const view=await invoke('story_map',{},who)
  assert.equal(view.brief.message,'Pesan baru');assert.equal(view.brief.sfx.level,'subtle')
  const wrong=await (await req('/mcp',{id:9,method:'tools/call',params:{name:'save_story',arguments:{version:view.version,brief:{captions:'kadang'}}}},who)).json()
  assert.ok(wrong.result.isError)
 }
 // Source facts: baked cuts warn at clip edges, credits and AI labels are asked for.
 {
  const who='media-facts'
  const q={ar:'9:16',tracks:[{k:'text',m:false},{k:'video',m:false},{k:'video',m:false}],
   media:{m1:{name:'bicara',key:'mf1',kind:'vid',dur:20},m2:{name:'arsip pantai',key:'mf2',kind:'vid',dur:9},m3:{name:'ilustrasi pabrik',key:'mf3',kind:'vid',dur:9}},markers:[],
   clips:[{id:'c1',type:'media',src:'m1',name:'bicara',start:0,in:4.95,dur:6,track:2},
    {id:'c2',type:'media',src:'m2',name:'arsip',start:1,in:0,dur:2,track:1,vol:0},
    {id:'c3',type:'media',src:'m3',name:'ai',start:3.5,in:0,dur:2,track:1,vol:0}]}
  await req('/project',{project:q,revision:'0'},who)
  let s=await invoke('read_timeline',{},who)
  const r=await invoke('edit_clips',{revision:s.revision,steps:[
   {op:'set',src:'m1',settings:{media:{cuts:[5,12],focus:[.45,.38]}}},
   {op:'set',src:'m2',settings:{media:{origin:'arsip'}}},
   {op:'set',src:'m3',settings:{media:{origin:'generate',credit:'Dibuat dengan AI'}}}]},who)
  const reasons=r.qc.checks.alerts.map(x=>x.reason)
  assert.ok(reasons.some(x=>x.startsWith('Sisa potongan bawaan sumber')),reasons.join('|'))
  assert.ok(reasons.includes('Sumber tanpa kredit: arsip pantai'))
  assert.ok(reasons.includes('Gambar AI tanpa label di layar'))
  s=await invoke('read_timeline',{},who)
  assert.deepEqual(s.project.media.m1.cuts,[5,12]);assert.deepEqual(s.project.media.m1.focus,[.45,.38])
  const fixed=await invoke('edit_clips',{revision:s.revision,steps:[{op:'set',id:'c1',settings:{in:5.05}},{op:'set',src:'m2',settings:{media:{credit:'Arsip publik'}}},{op:'compose',layers:[{text:'ILUSTRASI · AI',time:3.5,end:5.5}]}]},who)
  assert.deepEqual(fixed.qc.checks.alerts.filter(x=>/potongan bawaan|kredit|label/.test(x.reason)),[])
  const bad=await (await req('/mcp',{id:9,method:'tools/call',params:{name:'edit_clips',arguments:{revision:fixed.revision,steps:[{op:'set',src:'m1',settings:{media:{origin:'curian'}}}]}}},who)).json()
  assert.ok(bad.result.isError)
 }
 // reformat: aim at the subject, keep the frame covered, move text into the new safe area, list what needs eyes.
 {
  const who='reformat'
  const q={ar:'16:9',tracks:[{k:'text',m:false},{k:'video',m:false},{k:'video',m:false}],
   media:{m1:{name:'bicara',key:'rf1',kind:'vid',dur:20},m2:{name:'tanpa bentuk',key:'rf2',kind:'vid',dur:9}},markers:[],
   clips:[{id:'c1',type:'media',src:'m1',name:'bicara',start:0,in:0,dur:6,track:2},
    {id:'c2',type:'media',src:'m1',name:'panel',start:1,in:8,dur:2,track:1,zm:.5,x:.75,vol:0},
    {id:'c3',type:'media',src:'m2',name:'tanpa bentuk',start:3,in:0,dur:2,track:1,vol:0},
    {id:'c4',type:'text',name:'halo',start:0,dur:2,in:0,track:0,x:.97,y:.9}]}
  await req('/project',{project:q,revision:'0'},who)
  let s=await invoke('read_timeline',{},who)
  s=await invoke('edit_clips',{revision:s.revision,steps:[{op:'set',src:'m1',settings:{media:{aspect:16/9,focus:[.7,.4]}}}]},who)
  const r=await invoke('edit_clips',{revision:s.revision,steps:[{op:'reformat',settings:{ar:'9:16'}}]},who)
  const p2=(await invoke('read_timeline',{},who)).project,c=id=>p2.clips.find(x=>x.id===id)
  assert.equal(p2.ar,'9:16')
  assert.ok(Math.abs(c('c1').x-(.5-.2*(16/9)/(9/16)))<1e-3&&c('c1').y===.5,JSON.stringify(c('c1')))
  assert.deepEqual([c('c4').x,c('c4').y],[.88,.79])
  assert.deepEqual(r.changes.layers.map(l=>l.id).sort(),['c2','c3'])
  assert.ok(r.changes.layers.every(l=>l.review))
 }
 console.log('Sound effects: '+lib.SFX_ALL.length+' effects, deterministic WAV, sizes, classic files, AI placement and limits passed')
}
{
 const user='font-check'
 const clip={id:'c9',type:'text',name:'Judul',start:0,dur:2,track:0,in:0,ff:'Montserrat',col:'#12abef'}
 const project={ar:'16:9',tracks:[{k:'text',m:false}],media:{},markers:[],clips:[clip]}
 assert.equal((await req('/project',{project,revision:'0'},user)).status,200)
 assert.equal((await req('/project',{project:{...project,clips:[{...clip,ff:'Bad"Font'}]},revision:'1'},user)).status,400)
 assert.equal((await req('/project',{project:{...project,clips:[{...clip,col:'red'}]},revision:'1'},user)).status,400)
 const fontRevision=JSON.parse(await (await req('/project',null,user)).text()).revision
 assert.equal((await req('/project',{project:{...project,clips:[{...clip,bold:true,italic:true,under:true,strike:true,bg:'#112233',align:'left'}]},revision:fontRevision},user)).status,200)
 const styledRevision=JSON.parse(await (await req('/project',null,user)).text()).revision
 assert.equal((await req('/project',{project:{...project,clips:[{...clip,align:'justify'}]},revision:styledRevision},user)).status,400)
 assert.equal((await req('/project',{project:{...project,clips:[{...clip,bg:'black'}]},revision:styledRevision},user)).status,400)
 assert.equal((await req('/project',{project:{...project,clips:[{...clip,bold:'yes'}]},revision:styledRevision},user)).status,400)
 const fontCall=async(name,args)=>(await (await req('/mcp',{id:1,method:'tools/call',params:{name,arguments:args}},user)).json()).result
 const revision=JSON.parse((await fontCall('read_timeline',{})).content[0].text).revision
 assert.ok(!(await fontCall('edit_clips',{revision,steps:[{op:'set',id:'c9',settings:{ff:'Playfair Display',col:'#f4a261'}}]})).isError)
 const styled=JSON.parse((await fontCall('read_timeline',{})).content[0].text)
 assert.ok(!(await fontCall('edit_clips',{revision:styled.revision,steps:[{op:'set',id:'c9',settings:{bold:true,italic:true,under:true,strike:true,bg:'#224466',align:'right'}}]})).isError)
 const savedStyle=JSON.parse((await fontCall('read_timeline',{})).content[0].text).project.clips.find(c=>c.id==='c9')
 assert.equal(savedStyle.bold,true);assert.equal(savedStyle.italic,true);assert.equal(savedStyle.under,true);assert.equal(savedStyle.strike,true);assert.equal(savedStyle.bg,'#224466');assert.equal(savedStyle.align,'right')
 const next=JSON.parse((await fontCall('read_timeline',{})).content[0].text).revision
 assert.ok((await fontCall('edit_clips',{revision:next,steps:[{op:'set',id:'c9',settings:{ff:'Nope<script>'}}]})).isError)
 assert.ok((await fontCall('edit_clips',{revision:next,steps:[{op:'set',id:'c9',settings:{align:'justify'}}]})).isError)
 console.log('Custom text color and Google Fonts family names accepted, unsafe values rejected')
}
{
 const res=await req('/')
 const csp=res.headers.get('content-security-policy')
 assert.match(csp,/frame-ancestors 'self' https:\/\/chatgpt\.com/)
 for(const directive of ["object-src 'none'","base-uri 'none'","form-action 'none'","worker-src 'self'","script-src 'self' 'unsafe-inline'","https://fonts.gstatic.com","https://fonts.googleapis.com","media-src 'self' data: blob:"])assert.ok(csp.includes(directive),directive)
 // eval and the model CDN belong to the transcription worker, never the document.
 for(const absent of ["'unsafe-eval'","'wasm-unsafe-eval'","cdn.jsdelivr.net","huggingface"])assert.ok(!csp.includes(absent),absent)
 assert.equal(res.headers.get('x-content-type-options'),'nosniff')
 assert.equal(res.headers.get('referrer-policy'),'no-referrer')
 // No CORS headers anywhere, so a cross-origin preflight can never reach a write.
 assert.equal(res.headers.get('access-control-allow-origin'),null)
 const api=await req('/project',null,'header-check')
 assert.equal(api.headers.get('x-content-type-options'),'nosniff')
 assert.equal(api.headers.get('access-control-allow-origin'),null)
 // The worker script is served from its own route so it carries its own policy
 // instead of inheriting the document's, which is what a blob: URL would do.
 const noiseBridge=await req('/noise-worklet.js')
 assert.equal(noiseBridge.status,200)
 assert.match(noiseBridge.headers.get('content-type'),/text\/javascript/)
 assert.match(await noiseBridge.text(),/takaloka-noise/)
 const noiseHost=await req('/noise-worker.js')
 assert.equal(noiseHost.status,200)
 assert.match(noiseHost.headers.get('content-type'),/text\/javascript/)
 assert.match(noiseHost.headers.get('content-security-policy'),/'wasm-unsafe-eval'/)
 const noiseSource=await noiseHost.text()
 assert.match(noiseSource,/function rnnoiseWeights\(/)
 assert.match(noiseSource,/type==='boot'/)
 assert.doesNotMatch(noiseSource,/atob\(/)
 const worker=await req('/recognition.js')
 assert.equal(worker.status,200)
 assert.match(worker.headers.get('content-type'),/text\/javascript/)
 assert.equal(worker.headers.get('x-content-type-options'),'nosniff')
 const workerCsp=worker.headers.get('content-security-policy')
 for(const directive of ["default-src 'none'","'unsafe-eval'","'wasm-unsafe-eval'","https://cdn.jsdelivr.net","https://huggingface.co"])assert.ok(workerCsp.includes(directive),directive)
 const source=await worker.text()
 assert.match(source,/automatic-speech-recognition/)
 assert.match(source,/@xenova\/transformers@2\.17\.2/)
 const progress=source.match(/function modelProgress\([\s\S]*?\n\}/)
 assert.ok(progress,'Combine concurrent Whisper downloads into one progress indicator')
 const report=Function(progress[0]+';return modelProgress')()
 const files=new Map()
 const events=[['encoder',90,100],['decoder',5,200],['encoder',100,100],['decoder',200,200]]
 const values=events.map(([file,loaded,total])=>report(files,{file,loaded,total}))
 assert.deepEqual(values,[null,31,35,100])
 const recognize=Function(source.slice(source.indexOf('async function recognizeSpeech'),source.indexOf('self.onmessage'))+';return recognizeSpeech')()
 const input=new Float32Array(148480)
 const calls=[]
 const segment={timestamp:[.4,1.2],text:' Contoh'}
 const results=await recognize(async(_,opts)=>{
  calls.push(opts.return_timestamps)
  return {chunks:opts.return_timestamps==='word'?[{timestamp:[18.54,18.54],text:' invalid'}]:[segment]}
 },input)
 assert.deepEqual(calls,['word',true])
 assert.deepEqual(results,[segment])
 assert.deepEqual(await recognize(async()=>({chunks:[segment]}),input),[segment])
 assert.deepEqual(await recognize(async()=>({chunks:[{timestamp:[18.54,18.54],text:' invalid'}]}),input),[])
 const audio=new Float32Array(32000).fill(.1)
 audio.fill(0,17600,18880)
 const aligned=await recognize(async(_,opts)=>({chunks:opts.return_timestamps==='word'?[]:[{timestamp:[0,2],text:'satu dua'}]}),audio)
 assert.equal(aligned.length,2)
 assert.ok(aligned[0].timestamp[1]>=1.1&&aligned[0].timestamp[1]<=1.18)
 assert.equal(aligned[0].timestamp[1],aligned[1].timestamp[0])
 assert.ok(!(await req('/recognition.js')).headers.get('access-control-allow-origin'))
 // Embedding elsewhere is a binding, not a rebuild; a header-splitting value is ignored.
 const embed=async value=>(await app.fetch(new Request('https://studio/'),{...env,EMBED_ANCESTORS:value})).headers.get('content-security-policy')
 assert.match(await embed("'self' https://claude.ai https://*.claude.ai"),/frame-ancestors 'self' https:\/\/claude\.ai https:\/\/\*\.claude\.ai$/)
 assert.match(await embed('http://localhost:8787'),/frame-ancestors http:\/\/localhost:8787$/)
 for(const hostile of ["'self'; script-src *","evil\r\nx-injected: 1","   ",''])assert.match(await embed(hostile),/frame-ancestors 'self' https:\/\/chatgpt\.com/,JSON.stringify(hostile))
 console.log('Security headers, configurable frame-ancestors, scoped worker policy and absent CORS verified')
}
{
 const identity=u=>app.fetch(new Request('https://studio/project',{headers:{'oai-authenticated-user-id':u,'x-studio':'1'}}),env)
 for(const bad of ['','   ','a'.repeat(191)])assert.equal((await identity(bad)).status,401,JSON.stringify(bad.slice(0,12)))
 // A control character is rejected by the runtime or by us; either way it never reaches a key.
 let stopped=false
 try{stopped=(await identity('bad\u0001id')).status===401}catch{stopped=true}
 assert.ok(stopped)
 assert.equal((await identity('a'.repeat(190))).status,200)
 assert.equal((await identity('user_01-abc.def')).status,200)
 const anonymous=await(await app.fetch(new Request('https://studio/mcp',{method:'POST',body:JSON.stringify({id:1,method:'tools/call',params:{name:'read_timeline'}})}),env)).json()
 assert.equal(anonymous.result.isError,true)
 console.log('Identity bounds enforced on REST and MCP, oversized and blank ids refused')
}
{
 const user='bounds-check',base={ar:'16:9',tracks:[{k:'video',m:false}],media:{},markers:[],clips:[]}
 const post=(project,revision='0')=>req('/project',{project,revision},user)
 const rev=async()=>(await(await req('/project',null,user)).json()).revision
 assert.equal((await post(base)).status,200)
 // Validation runs before the etag check, so a rejected shape is 400 at any revision.
 assert.equal((await post({...base,markers:Array.from({length:2001},(_,i)=>({t:i/1000,label:'m'}))})).status,400)
 assert.equal((await post({...base,markers:[{t:0,label:'l'.repeat(301)}]})).status,400)
 const inventory=n=>Object.fromEntries(Array.from({length:n},(_,i)=>['m'+(i+1),{name:'x',key:'k'+i,kind:'vid',dur:1}]))
 const full=await post({...base,media:inventory(5001)})
 assert.equal(full.status,400)
 // Media cannot be deleted in the editor yet, so hitting the cap must say so
 // rather than leave the user with an unsaveable project and a generic error.
 assert.match((await full.json()).message,/Inventaris media penuh/)
 assert.equal((await post({...base,media:inventory(5000)},await rev())).status,200)
 assert.equal((await post({...base,media:{m1:{name:'x',key:'k'.repeat(81),kind:'vid',dur:1}}})).status,400)
 assert.equal((await post({...base,media:{m1:{name:'x'.repeat(2001),key:'ok',kind:'vid',dur:1}}})).status,400)
 assert.equal((await post({...base,clips:[{type:'text',id:'c1',name:'n'.repeat(2001),start:0,dur:1,track:0,in:0}]})).status,400)
 // The generous end of each cap still passes.
 assert.equal((await post({...base,markers:Array.from({length:2000},(_,i)=>({t:i/1000,label:'m'})),media:{m1:{name:'x'.repeat(2000),key:'k'.repeat(80),kind:'vid',dur:1}}},await rev())).status,200)
 console.log('Marker, media, key and name caps reject overflow and admit the limit')
}
{
 const user='gc-check',root='user/'+user+'/active'
 const media={m1:{name:'a',key:'ka',kind:'vid',dur:5},m2:{name:'b',key:'kb',kind:'vid',dur:5},m3:{name:'c',key:'kc',kind:'vid',dur:5}}
 const project={ar:'16:9',tracks:[{k:'video',m:false}],media,markers:[],clips:[]}
 assert.equal((await req('/project',{project,revision:'0'},user)).status,200)
 for(const key of ['ka','kb','kc'])await req('/sample',{key,frames:[{t:1,data:'AAAA'}]},user)
 const first=(await(await req('/project',null,user)).json()).revision
 const entry={stage:'meaning',state:'reviewed',note:'Memeriksa urutan sebelum memotong.'}
 await invoke('record_review',{revision:first,checks:[entry]},user)
 const editorial=[...map.keys()].filter(k=>k.startsWith(root+'/editorial/'))
 assert.equal(editorial.length,1)
 // The day of grace starts when the media is removed, not when it was analysed.
 age(root+'/sample/kb',2*86400000)
 const second=(await(await req('/project',{project:{...project,media:{m1:media.m1}},revision:first},user)).json()).revision
 for(const key of ['ka','kb','kc'])assert.ok(map.has(root+'/sample/'+key),key+' survives an undo window')
 assert.deepEqual([...map.keys()].filter(k=>k.startsWith(root+'/editorial/')),[],'review for the superseded revision pruned')
 assert.deepEqual((await invoke('editorial_qc',{},user)).qc.review,{})
 const clock=Date.now
 Date.now=()=>clock()+90000000
 try{await req('/project',{project:{...project,ar:'1:1',media:{m1:media.m1}},revision:second},user)}finally{Date.now=clock}
 assert.deepEqual([...map.keys()].filter(k=>k.startsWith(root+'/sample/')),[root+'/sample/ka'],'aged orphans collected, referenced sample kept')
 console.log('Orphan samples collected after grace, superseded reviews pruned, live data kept')
}
{
 const user='empty-check'
 const project={ar:'16:9',tracks:[{k:'video',m:false}],media:{},markers:[],clips:[]}
 await req('/project',{project,revision:'0'},user)
 const revision=(await(await req('/project',null,user)).json()).revision
 assert.match(await invoke('control_studio',{revision,action:'seek',time:0},user),/Timeline masih kosong/)
 console.log('Empty timeline reports why a transport command cannot run')
}
{
 const src=readFileSync('client.js','utf8')
 // Undo stores snapshot(). Media removal is the first thing that mutates the
 // inventory, so the inventory has to travel with it: restoring a clip whose
 // media is gone produces a project the server will refuse to store.
 const snapshotSrc=src.slice(src.indexOf('function snapshot('),src.indexOf('function apply('))
 const snapshot=Function('S','mInfo',snapshotSrc+';return snapshot')({clips:[{id:'c1',src:'m1'}],tracks:[],markers:[],ar:'16:9'},{m1:{key:'k1'}})
 assert.deepEqual(JSON.parse(snapshot()),{clips:[{id:'c1',src:'m1'}],tracks:[],markers:[],ar:'16:9',media:{m1:{key:'k1'}}})
 assert.match(src,/function travel\(a,b\)\{[^}]*apply\(JSON\.parse\(a\.pop\(\)\),true\)/)
 // Remote projects can lag behind a local import, so only time travel prunes.
 assert.match(src,/\bapply\(p\)\s*$/m)
 const user='orphan-check'
 const base={ar:'16:9',tracks:[{k:'video',m:false}],media:{},markers:[],clips:[]}
 const clip={id:'c1',type:'media',src:'m1',name:'x',start:0,dur:1,in:0,track:0}
 assert.equal((await req('/project',{project:{...base,clips:[clip]},revision:'0'},user)).status,400)
 assert.equal((await req('/project',{project:{...base,media:{m1:{kind:'vid',key:'k1',name:'x',dur:5}},clips:[clip]},revision:'0'},user)).status,200)
 console.log('Undo carries the media inventory and clips cannot outlive their media')
}
{
 const src=readFileSync('client.js','utf8')
 const body=src.slice(src.indexOf('async function addFiles('),src.indexOf('async function receive('))
 // Importing fills the media library and nothing else. The panel's "Tambahkan"
 // and "Semua" are the only way onto the timeline; while import appended clips
 // itself, no import could leave media unused and neither control ever showed.
 assert.ok(!body.includes('S.clips.push'))
 assert.ok(!body.includes('fitClips'))
 assert.ok(body.includes('openBin()'))
 // The snapshot has to precede the first inventory write, or undo cannot
 // take the import back.
 assert.ok(body.indexOf('if(first){save();first=false}')<body.indexOf('upload(k,f,kind'))
 // Overlay import is a separate, explicit action and still places a clip.
 assert.ok(body.includes('addOv({type:\'media\''))
 const bin=readFileSync('bin.js','utf8')
 assert.ok(bin.includes('S.clips.push(c)')&&bin.includes('function appendUnused('))
 console.log('Import fills the library only and the panel remains the way onto the timeline')
}
{
 const updated=readFileSync('updated.html','utf8')
 const playback=readFileSync('playback.js','utf8')
 const panel=readFileSync('inspector.js','utf8')
 const bin=readFileSync('bin.js','utf8')
 const built=readFileSync('editor.html','utf8')
 // The library tiles render through the same code as the canvas. If a tile ever
 // grows its own copy of an effect, the two drift the first time one is tuned
 // and the preview starts lying about what clicking it will do.
 assert.ok(updated.includes('function composeFx(ctx,cv,off,W,H,fx,clock)'))
 assert.ok(updated.includes(' composeFx(ctx,cv,off,W,H,fx,S.t);'))
 assert.ok(playback.includes('function composeTransition(oc,W,H,n,p,paintA,paintB,paintCurrent,tr)'))
 assert.match(playback,/function paintTrack\(c,t,j\)\{[\s\S]*composeTransition\(oc,W,H,n,p,[\s\S]*tr\)/)
 assert.ok(panel.includes('composeFx(')&&panel.includes('composeTransition('))
 // The panel must stay ignorant of individual effects: tiles are built from the
 // menu, so adding an effect gives it a preview with no further work.
 for(const name of ['Glitch','Retro Shake','Diamond','Kilau','Cross Dissolve','Zoom punch'])
  assert.ok(!panel.includes("'"+name+"'"),name+' leaked into the panel')
 assert.equal(built.split("f.n==='Glitch'").length-1,1)
 assert.equal(built.split('function composeFx(').length-1,1)
 // Studio Lights already existed for the AI only. Adding it fills the library,
 // like every other import, and cannot be added twice.
 assert.ok(bin.includes("const SCORE_KEY='studio-lights-v1'"))
 const addScore=bin.slice(bin.indexOf('async function addScore()'),bin.indexOf('let pendingRemoval'))
 assert.ok(!addScore.includes('S.clips.push'))
 assert.ok(addScore.includes('Object.keys(mInfo).find(id=>mInfo[id].key===SCORE_KEY)'))
 assert.ok(readFileSync('client.js','utf8').includes("key==='studio-lights-v1'"))
 console.log('Effect and transition tiles render through the production code, and the built-in score is reachable')
}
{
 const panel=readFileSync('inspector.js','utf8')
 const catalog=readFileSync('dialog.js','utf8').match(/const textPresets=(\[[\s\S]*?\n\])/)
 const library=readFileSync('panel.html','utf8')
 assert.ok(/id="binImport"[\s\S]*id="audioShelf"[\s\S]*id="binGrid"/.test(library),'Import must precede built-in audio and imported media')
 assert.ok(library.includes('id="audioCategories"')&&library.includes('id="audioSearch"'),'Audio needs categories and search')
 const filter=panel.match(/function filterAudioRows\([\s\S]*?\n\}/)
 assert.ok(filter)
 const pick=Function('return '+filter[0])()
 const tracks=[{m:{name:'Opening.wav'}},{m:{name:'Intro.mp3'},clip:{}}]
 assert.deepEqual(pick(tracks,'Musik',''),[])
 assert.deepEqual(pick(tracks,'Milik saya',' OPEN '),tracks.slice(0,1))
 assert.deepEqual(pick(tracks,'Terpakai',''),tracks.slice(1))
 const editor=readFileSync('editor.html','utf8')
 assert.ok(!editor.includes("input.onfocus=()=>save()")&&!editor.includes("$('tin').addEventListener('focus',()=>save())"),'Focusing text must not create an undo entry')
 assert.ok(catalog,'Text tab needs a preset catalog')
 const styles=JSON.parse(catalog[1])
 const groups=editor.match(/const assetGroups=(\{[\s\S]*?\n\})/)
 assert.ok(groups,'Creative tabs need categories')
 for(const [tab,items] of [['Teks',styles.map(s=>s.name)],['Efek',Function(readFileSync('catalog.js','utf8')+';return CATALOG')().effects],['Transisi',Function(readFileSync('catalog.js','utf8')+';return CATALOG')().transitions]]){
  assert.deepEqual(Object.values(JSON.parse(groups[1])[tab]).flat().sort(),items.sort(),tab+' category coverage')
 }
 assert.ok(readFileSync('updated.html','utf8').includes('id="bSubs"')&&readFileSync('speech.js','utf8').includes("$('bSubs').onclick=()=>createSubtitles($('bSubs'))")&&!panel.includes("'Subtitle'")&&!/speechImport|speechSource|speechFile|Impor subtitle/.test(editor),'Subtitle creation stays on the timeline, without a library tab')
 assert.ok(!panel.includes("Subtitle:['Subtitle','Teks','Animasi']")&&panel.includes("c.type==='text'?'Teks'"),'Caption clips use the Text inspector tabs')
 assert.ok(panel.includes("keyed(place,'Ukuran','sz'")&&panel.includes("keyButtons(placeHead,c,keys,'Transformasi'")&&!panel.includes("Tanpa zoom"),'Text transform uses the same keyframe controls')
 assert.ok(panel.includes("iconAction(line,'Buka dialog','transcript'")&&panel.includes("iconAction(styleLine,'Tekankan kata pilihan','emphasize'")&&!panel.includes('quietAction'),'Caption and word actions are icon buttons on the right')
 assert.ok(panel.includes("flatGroup('Transformasi'")&&panel.includes("flatGroup('Pangkas'")&&panel.includes("flatGroup('Campuran'")&&panel.includes("flatGroup('Chroma key'")&&panel.includes("flatGroup('Bentuk'")&&panel.includes('panelSides'),'Video and image properties use the flat text panel sections')
 assert.ok(panel.includes("flatGroup('Volume'")&&panel.includes("textSplit('Redam bising'")&&panel.includes("flatGroup('Kecepatan normal'")&&panel.includes("textSplit('Preset'")&&panel.includes("flatGroup(title,fields)")&&panel.includes("['fadeIn','Masuk'],['fadeOut','Keluar']")&&panel.includes("'Laju'")&&panel.includes("'Kurva'")&&panel.includes("hi:'Sorotan'")&&panel.includes("vignette:'Vinyet'")&&!panel.includes("'Fade in'")&&!panel.includes("'Speed'")&&!panel.includes("group('Volume'")&&!panel.includes("group('Kecepatan normal'")&&!panel.includes("group('Preset'"),'Audio, speed and color properties use the flat text panel sections')
 assert.ok(panel.includes("flatGroup('Proyek aktif'")&&panel.includes("flatGroup('Media belum terhubung'")&&!panel.includes("group('Proyek aktif'")&&!panel.includes("group('Media belum terhubung'"),'Project and missing-media panels use the flat text panel sections')
 assert.ok(panel.includes("iconAction(p.head,'Ambil dari pratinjau','eyedrop'")&&panel.includes("keyAlign")&&panel.includes("maskAlign")&&!panel.includes("panelButton(p,'Ambil dari pratinjau'"),'Chroma preview pick is an icon beside the color dropdown')
 assert.ok(panel.includes("textRow('Gaya'")&&panel.includes("textRow('Perataan'")&&panel.includes("textSplit('Efek teks'")&&panel.includes("textSplit('Jenis huruf'")&&panel.includes("'fontSize','Ukuran huruf'")&&panel.includes("textSplit('Latar teks'")&&panel.includes("alignLeft")&&panel.includes("'Rata kiri'")&&!panel.includes("['left','Kiri']")&&panel.includes("textSplit('Warna'")&&panel.includes("'Tanpa latar'")&&panel.includes('noneSwatch')&&!panel.includes("choices(latar,[['','Tanpa latar']]")&&panel.includes("textarea','copyField'"),'Text properties include style, icon alignment and background')
 assert.ok(readFileSync('updated.html','utf8').includes('paintTextMarks(')&&readFileSync('kinetic.js','utf8').includes('textFaceCss('),'Styled text is painted on titles, captions and motion text')
 assert.ok(panel.includes("flatGroup(c.name,c.tune?['tune']:[])")&&panel.includes("const time=flatGroup('Durasi')")&&panel.includes("range(time,'Durasi',c.dur")&&!panel.includes("group(c.name")&&!panel.includes("group('Durasi')")&&!panel.includes("group('Efek visual')"),'Effect properties tune the timeline effect and use the shared duration control')
 assert.ok(panel.includes('flatGroup(c.tr.n)')&&panel.includes("textSplit('Sambungan')")&&panel.includes('TR_TUNE[c.tr.n]')&&panel.includes("range(time,'Durasi',c.tr.d")&&!panel.includes('group(c.tr.n)')&&!panel.includes('Kembali ke klip')&&!panel.includes("choices(p,[['','Tidak ada'],...TR"),'Transition properties tune the selected transition and use the shared duration control')
 const source=readFileSync('speech.js','utf8')
 const fn=source.match(/function subtitleSources\(p\)\{[\s\S]*?\n\}/)
 assert.ok(fn)
 const sources=Function('SCORE_KEY',fn[0]+';return subtitleSources')('studio-lights-v1')
 const sampleAudio={tracks:[{m:false},{m:true}],media:{m1:{kind:'vid'},m2:{kind:'aud',from:'m1'},m3:{kind:'img'},m4:{kind:'aud',key:'studio-lights-v1'},m5:{kind:'aud'},m6:{kind:'vid'},m7:{kind:'aud'}},clips:['m1','m2','m3','m4','m5','m6'].map(src=>({type:'media',src,track:src==='m5'?1:0,vol:src==='m6'?0:1}))}
 assert.deepEqual([...sources(sampleAudio)],['m1'])
 assert.ok(styles.length>=4)
 assert.equal(new Set(styles.map(s=>s.name)).size,styles.length)
 const clips=styles.map((style,i)=>({...style,type:'text',id:'c'+i,in:0,start:i*4,dur:4,track:0}))
 const sample={ar:'9:16',tracks:[{k:'text',m:false}],media:{},markers:[],clips}
 assert.equal((await req('/project',{project:sample,revision:'0'},'preset-test')).status,200)
 assert.deepEqual((await (await req('/project',null,'preset-test')).json()).project.clips,clips)
 assert.ok(panel.includes('phase<.5?under:over'),'Transition preview must switch shots at the cut')
 console.log('Text presets survive a project round trip; transition previews switch shots')
}
{
 const p=structuredClone(dialogProject)
 p.media.m1.words=[[1,1.3,'Yang'],[1.4,2,'penting'],[2,2.5,'konsisten.'],[3,4,'100%']]
 assert.equal((await req('/project',{project:p,revision:(await current()).revision})).status,200)
 const applyStyle=async motion=>call('edit_dialogue',{revision:(await current()).revision,cuts:[],subtitles:true,motion})
 assert.ok(!(await applyStyle({style:'auto',camera:true,accents:[{word:1,style:'Editorial'}]})).isError)
 const captions=(await current()).project.clips.filter(c=>c.autoCaption)
 assert.equal(captions[0].motion,'Editorial')
 assert.equal(captions[0].focusWord,1)
 assert.ok(Math.abs(captions[0].wordTimes[1]-.2)<.001)
 assert.equal(captions[1].motion,'Impact')
 assert.equal(captions[1].camera,true)
 for(const style of ['Editorial','Punch','Keynote','Highlight','Minimal','Impact','Dynamic','Cinematic']){
  assert.ok(!(await applyStyle({style})).isError)
  const result=(await current()).project
  assert.ok(result.clips.filter(c=>c.autoCaption).every(c=>c.motion===style&&!c.camera))
  assert.equal(result.tracks.length,3)
 }
 for(const bad of [{style:'unknown'},{style:'auto',accents:[{word:99,style:'Punch'}]}]){
  assert.equal((await applyStyle(bad)).isError,true)
 }
 p.media.m1.words=['yang','paling','penting','itu','konsisten.'].map((word,i)=>[1+i*.5,1.5+i*.5,word])
 assert.equal((await req('/project',{project:p,revision:(await current()).revision})).status,200)
 assert.ok(!(await applyStyle({style:'auto'})).isError)
 const phrase=(await current()).project.clips.filter(c=>c.autoCaption)
 assert.equal(phrase.length,1)
 assert.equal(phrase[0].motion,'Highlight')
 assert.equal(phrase[0].wordTimes.length,5)
 console.log('Kinetic captions: eight styles, timed accents, camera, regeneration and invalid choices passed')
 const built=readFileSync('editor.html','utf8')
 assert.ok(built.includes('function kineticLayout('),'Canvas needs a shared typography layout')
 const textPaint=readFileSync('fonts.js','utf8')
 const textHelpers=textPaint.slice(textPaint.indexOf('function textAlignOf'),textPaint.indexOf('function watchFonts'))
 const {kineticLayout,paintKinetic,cameraScale}=Function('textFont','motionFocus',textHelpers+'\n'+readFileSync('kinetic.js','utf8')+';return {kineticLayout,paintKinetic,cameraScale}')(k=>({f:k||'sans',w:700}),()=>2)
 const draws=[]
 const g={measureText:s=>({width:s.length*parseFloat(g.font.match(/[\d.]+px/)[0])*.6}),save(){},restore(){},translate(...v){draws.push(v)},rotate(){},scale(...v){draws.push(v)},fillText(...v){draws.push([this.fillStyle,this.globalAlpha,...v])},strokeText(){},fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}}
 for(const motion of ['Editorial','Punch','Keynote','Highlight','Minimal','Impact','Dynamic','Cinematic']){
  const c={motion,type:'text',name:'yang paling penting itu konsisten',focusWord:2,dur:2,start:0,camera:true}
  const b=kineticLayout(g,c,540,960)
  assert.ok(b.l>=0&&b.r<=540&&b.t>=0&&b.b<=960)
  const frame=t=>{draws.length=0;paintKinetic(g,c,b,t);return JSON.stringify(draws)}
  assert.notEqual(frame(.03),frame(.92),motion)
  assert.equal(cameraScale(c,0),1)
  assert.ok(cameraScale(c,.95)>1)
  assert.equal(cameraScale(c,2),1)
 }
 {
  // The spoken word grows by up to 8%: even then it must keep clear of its neighbours.
  const c={motion:'Highlight',type:'text',name:'integrated sehingga ketika',dur:2,start:0}
  const b=kineticLayout(g,c,540,960)
  g.font=b.lines[0].font
  const space=g.measureText(' ').width,[a,n]=b.lines[0].runs,wa=g.measureText(a.text).width,wn=g.measureText(n.text).width
  assert.ok(n.x-wn/2-(a.x+wa*1.08/2)>=space*.99,'Highlight leaves a full space beside the grown word')
 }
 {
  // Half of the styles pair two different faces; the rest keep one voice.
  const fam=f=>f.replace(/^.*?px /,''),of=(motion,more={})=>kineticLayout(g,{motion,type:'text',name:'mulai dari sini',focusWord:0,dur:2,start:0,...more},540,960)
  const pairs={Editorial:['Pinyon Script','DM Serif Display'],Keynote:['biasa','playfair'],Dynamic:['bebas','Yellowtail'],Cinematic:['playfair','Instrument Sans']}
  for(const [motion,faces] of Object.entries(pairs))assert.deepEqual(of(motion).lines.map(l=>fam(l.font)),faces,motion)
  for(const motion of ['Highlight','Minimal'])assert.equal(new Set(of(motion).lines.map(l=>fam(l.font))).size,1,motion)
  assert.match(of('Keynote').lines[1].font,/italic/)
  assert.deepEqual(of('Cinematic').lines.map(l=>l.runs.map(r=>r.text).join(' ')),['mulai','DARI SINI'])
  // A typeface the person picked leads, at a size meant for ordinary letters.
  const own=of('Editorial',{ff:'Lora'});assert.equal(fam(own.lines[0].font),'Lora');assert.ok(own.lines[0].px<of('Editorial').lines[0].px)
  // Support stays large enough to read on a phone.
  for(const motion of Object.keys(pairs)){const b=of(motion);assert.ok(b.lines[1].px*b.fit>=540*.092*.4,motion)}
  assert.ok(/S\.clips\.filter\(c=>c\.type==='text'\)\.flatMap\(c=>c\.motion\?motionFonts\(c\)/.test(built),'export waits for both faces of a pair')
 }
 assert.ok(built.includes('function motionPanel(')&&built.includes('function motionTile('),'Manual and automatic motion controls')
 const phraseText='Hari ini kita mulai dengan satu langkah kecil lalu mencoba cara baru bersama teman kita'
 p.media.m1.dur=28
 p.media.m1.words=[[0,11,phraseText],[11,23.99,phraseText+' sampai semuanya terasa mudah']]
 p.clips=[{...p.clips[0],in:0,start:0,sp:1,dur:25}]
 p.ar='9:16'
 assert.equal((await req('/project',{project:p,revision:(await current()).revision})).status,200)
 assert.ok(!(await call('edit_dialogue',{revision:(await current()).revision,cuts:[],subtitles:true})).isError)
 const pieces=(await current()).project.clips.filter(c=>c.autoCaption)
 assert.ok(pieces.length>=9,'Long Whisper segments must become short subtitle cues')
 assert.equal(pieces.map(c=>c.name).join(' '),p.media.m1.words.map(w=>w[2]).join(' '))
 for(const [i,c] of pieces.entries()){
  assert.ok(c.name.length<=26&&c.dur<=2.801&&c.y<=.75)
  if(i)assert.ok(Math.abs(pieces[i-1].start+pieces[i-1].dur-c.start)<1e-6)
 }
 const layout=Function('textFont',textHelpers+'\n'+readFileSync('dialog.js','utf8')+'\n'+readFileSync('kinetic.js','utf8')+';return captionLayout')(()=>({f:'sans',w:600}))
 for(const [w,h] of [[1080,1920],[1920,1080],[1080,1080]]){
  const legacy={name:phraseText,start:0,dur:11,y:.81,sz:.057}
  const boxes=[0,3,6,9,10.99].map(t=>layout(g,legacy,w,h,t))
  assert.ok(new Set(boxes.map(b=>b.lines.join(' '))).size>=4)
  for(const fps of [24,25,30,60]){
   for(let f=0;f<11*fps;f++){
    const t=f/fps,box=layout(g,legacy,w,h,t)
    assert.ok(box.start<=t&&t<box.end)
   }
  }
  for(const b of boxes)assert.ok(b.lines.length<=2&&b.l>=w*.09&&b.r<=w*.91&&b.b<=h*.79)
 }
 console.log('Long Whisper segments and existing captions stay inside the safe area')
}
{
 const panel=readFileSync('inspector.js','utf8')
 assert.ok(!panel.includes("'Lacak'")&&!panel.includes("sub==='Lacak'")&&!panel.includes('paintTrackPanel('))
 const built=readFileSync('editor.html','utf8')
 assert.ok(!built.includes('function runTrack(')&&!built.includes('function frameFollow(')&&!built.includes('/tracker.js')&&!built.includes('id=\'bTrack\''))
 assert.equal((await req('/tracker.js')).status,403)
 const before=await current()
 const clip=before.project.clips.find(c=>c.type==='media'&&before.project.media[c.src]?.kind==='vid')
 assert.ok(clip)
 const tracked={...clip,follow:{subject:'face',apply:'frame',before:{keys:{x:[[0,.5,'smooth']]}},box:[.2,.2,.3,.3]}}
 assert.ok(!(await call('edit_timeline',{revision:before.revision,clips:before.project.clips.map(c=>c.id===clip.id?tracked:c)})).isError)
 assert.equal((await current()).project.clips.find(c=>c.id===clip.id).follow,undefined)
 assert.ok(!(await call('edit_timeline',{revision:(await current()).revision,clips:before.project.clips})).isError)
 console.log('Tracking tab, tracker route and saved follow state are gone')
}
{
 const math=readFileSync('stabmath.js','utf8')
 const api=Function(math+';return {stabShift,stabTrajectory,stabSmooth,stabCorrect,stabAt,stabScale,stabFit,stabTimes}')()
 const w=96,h=72,prev=new Uint8Array(w*h),next=new Uint8Array(w*h)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)prev[y*w+x]=(x*13+y*7+(x*y)%17)%220
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)next[y*w+x]=x>=4&&y>=3?prev[(y-3)*w+(x-4)]:0
 const shift=api.stabShift(prev,next,w,h)
 assert.ok(shift.ok&&Math.abs(shift.dx-4)<.6&&Math.abs(shift.dy-3)<.6)
 const raw=api.stabTrajectory([{dx:0,dy:0,rot:0},{dx:6,dy:-2,rot:0},{dx:-5,dy:3,rot:0},{dx:4,dy:-1,rot:0},{dx:-3,dy:1,rot:0}])
 const smooth=api.stabSmooth(raw,2)
 const corrected=api.stabCorrect(raw,smooth)
 const rough=raw.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-raw[i].x,p.y-raw[i].y),0)
 const calm=corrected.slice(1).reduce((sum,p,i)=>sum+Math.hypot((raw[i+1].x+p.x)-(raw[i].x+corrected[i].x),(raw[i+1].y+p.y)-(raw[i].y+corrected[i].y)),0)
 assert.ok(calm<rough)
 const path=corrected.map((p,i)=>[i/(corrected.length-1),p.x,p.y,p.rot])
 const mid=api.stabAt(path,.5)
 assert.ok(Number.isFinite(mid.x)&&Number.isFinite(mid.y))
 const box={cx:500,cy:250,w:1000,h:500,l:0,t:0}
 const rect={l:0,t:0,r:1000,b:500}
 assert.equal(api.stabScale(box,0,0,0,rect),1)
 const grown=api.stabScale(box,18,0,0,rect)
 assert.ok(grown>1.03&&grown<1.08)
 const fitted=api.stabFit(box,{x:80,y:0,rot:0},rect,1.05)
 assert.ok(fitted.held&&Math.abs(fitted.x)<80)
 assert.ok(api.stabTimes(2).length>8&&api.stabTimes(2).at(-1)<2)
 assert.ok(api.stabTimes(3).length>=80)
 const built=readFileSync('editor.html','utf8')
 assert.ok(built.includes('function runStab(')&&built.includes('function stabShift(')&&built.includes('paintStabPanel('))
 assert.ok(built.includes('target+.001')&&built.includes('lt+.001')&&built.includes('function stabShown(')&&built.includes('function stabSource(')&&built.includes('requestVideoFrameCallback'))
 assert.ok(built.includes('playing&&c&&!c.rev&&!el.paused ? .24:.018')&&!built.includes('!locked ? .24:.018'))
 const before=await current()
 const clip=before.project.clips.find(c=>c.type==='media'&&before.project.media[c.src]?.kind==='vid')
 assert.ok(clip)
 const stabilized={...clip,stab:{on:true,sig:'0|5|1|',aw:96,ah:72,path:[[0,0,0,0],[1,-2,1,0.01]]}}
 assert.ok(!(await call('edit_timeline',{revision:before.revision,clips:before.project.clips.map(c=>c.id===clip.id?stabilized:c)})).isError)
 assert.equal((await current()).project.clips.find(c=>c.id===clip.id).stab.on,true)
 const bad=await current()
 assert.ok((await call('edit_timeline',{revision:bad.revision,clips:bad.project.clips.map(c=>c.id===clip.id?{...stabilized,stab:{on:true,sig:'x',aw:96,ah:72,path:[[0,0,0,0]]}}:c)})).isError)
 assert.ok(!(await call('edit_timeline',{revision:(await current()).revision,clips:before.project.clips})).isError)
 console.log('Stabilization math, cover scale and saved toggle passed')
}
{
 const snapshot=await current()
 const video=snapshot.project.clips.find(c=>c.type==='media'&&snapshot.project.media[c.src]?.kind==='vid')
 assert.ok(video)
 const sig=['v4',video.in||0,video.dur,video.sp||1,video.curve?JSON.stringify(video.curve):''].join('|')
 const path={on:false,sig,aw:96,ah:72,path:[[0,0,0,0],[1,-2,1,0.01]]}
 const effect={op:'effect',name:'Zoom',time:0,end:1}
 assert.ok(!(await call('edit_clips',{revision:snapshot.revision,steps:[effect]})).isError)
 const withFx=await current()
 const zoom=withFx.project.clips.find(c=>c.type==='fx'&&c.name==='Zoom')
 assert.ok(zoom)
 assert.ok(!(await call('edit_clips',{revision:withFx.revision,steps:[{op:'set',id:zoom.id,settings:{tune:{amt:42,peak:30}}}]})).isError)
 assert.deepEqual((await current()).project.clips.find(c=>c.id===zoom.id).tune,{amt:42,peak:30})
 const tuned=await current()
 assert.ok((await call('edit_clips',{revision:tuned.revision,steps:[{op:'set',id:zoom.id,settings:{tune:{amt:200}}}]})).isError)
 assert.ok((await call('edit_clips',{revision:tuned.revision,steps:[{op:'set',id:video.id,settings:{tune:{amt:20}}}]})).isError)
 assert.ok(!(await call('edit_clips',{revision:tuned.revision,steps:[{op:'text',name:'Judul pembuka',time:0,end:3}]})).isError)
 const titled=await current()
 const title=titled.project.clips.find(c=>c.type==='text'&&c.name==='Mulai dari sini')
 assert.ok(title)
 assert.equal(title.ff,'anton')
 assert.equal(title.sz,0.16)
 assert.equal(title.motion,'Punch')
 assert.equal(title.camera,true)
 assert.equal(title.focusWord,0)
 assert.ok(!(await call('edit_clips',{revision:titled.revision,steps:[{op:'set',id:title.id,settings:{motion:'Cinematic',camera:false,focusWord:1}}]})).isError)
 const moved=await current()
 assert.equal(moved.project.clips.find(c=>c.id===title.id).motion,'Cinematic')
 assert.ok((await call('edit_clips',{revision:moved.revision,steps:[{op:'set',id:title.id,settings:{motion:'Nope'}}]})).isError)
 assert.ok((await call('edit_clips',{revision:moved.revision,steps:[{op:'set',id:video.id,settings:{motion:'Punch'}}]})).isError)
 assert.ok(!(await call('edit_clips',{revision:moved.revision,steps:[{op:'text',name:'Nama orang',time:0,end:4}]})).isError)
 const named=await current()
 assert.ok(named.project.clips.some(c=>c.name==='Raka Adi'&&c.motion==='Minimal'&&c.ff==='biasa'))
 assert.ok(named.project.clips.some(c=>c.name==='Sutradara'&&c.align==='left'))
 assert.ok(!(await call('edit_timeline',{revision:named.revision,clips:named.project.clips.map(c=>c.id===video.id?{...c,stab:path}:c)})).isError)
 const stored=await current()
 assert.ok((await call('edit_clips',{revision:stored.revision,steps:[{op:'set',id:video.id,settings:{stab:{on:true,sig,aw:96,ah:72,path:path.path}}}]})).isError)
 assert.ok((await call('edit_clips',{revision:stored.revision,steps:[{op:'set',id:title.id,settings:{stab:{on:false}}}]})).isError)
 assert.ok(!(await call('edit_clips',{revision:stored.revision,steps:[{op:'set',id:video.id,settings:{stab:{on:true}}}]})).isError)
 assert.equal((await current()).project.clips.find(c=>c.id===video.id).stab.on,true)
 const on=await current()
 assert.ok(!(await call('edit_clips',{revision:on.revision,steps:[{op:'set',id:video.id,settings:{stab:{on:false}}}]})).isError)
 assert.equal((await current()).project.clips.find(c=>c.id===video.id).stab.on,false)
 const bare=await current()
 assert.ok(!(await call('edit_timeline',{revision:bare.revision,clips:bare.project.clips.map(c=>{if(c.id!==video.id)return c;const next={...c};delete next.stab;return next})})).isError)
 const missing=await current()
 assert.ok((await call('edit_clips',{revision:missing.revision,steps:[{op:'set',id:video.id,settings:{stab:{on:true}}}]})).isError)
 const guide=(await current()).controls
 assert.ok(guide.controls.includes('tune')&&guide.controls.includes('motion')&&guide.controls.includes('stab'))
 assert.ok(String(guide.text).includes('Judul pembuka'))
 const tools=(await(await req('/mcp',{id:1,method:'tools/list'})).json()).result.tools
 assert.ok(tools.find(t=>t.name==='control_studio').inputSchema.properties.action.enum.includes('stabilize'))
 assert.ok(tools.find(t=>t.name==='edit_clips').description.includes('tune'))
 const ready=await current()
 assert.ok((await call('control_studio',{revision:ready.revision,action:'stabilize'})).isError)
 assert.ok((await call('control_studio',{revision:ready.revision,action:'stabilize',id:title.id})).isError)
 const asked=await call('control_studio',{revision:ready.revision,action:'stabilize',id:video.id})
 assert.ok(!asked.isError)
 assert.equal(JSON.parse(asked.content[0].text).state,'waiting')
 const status=JSON.parse((await call('studio_status')).content[0].text)
 assert.equal(status.state,'waiting')
 assert.equal(status.action,'stabilize')
 assert.equal((await(await req('/browser',{type:'poll',revision:ready.revision,available:[],hasMedia:false})).json()).job,undefined)
 assert.ok(!(await call('edit_timeline',{revision:(await current()).revision,clips:snapshot.project.clips,tracks:snapshot.project.tracks})).isError)
 console.log('Plugin tune, motion, text presets, stab toggle and stabilize wait passed')
}
{
 const built=readFileSync('editor.html','utf8')
 assert.ok(built.includes('function maskPick(')&&built.includes("add('mw'")&&built.includes("add('mh'")&&built.includes('maskUnit()')&&built.includes("maskHud.id='maskHud'")&&built.includes('maskKeep(')&&built.includes('function fillMaskColor(')&&built.includes('function maskColorRow(')&&built.includes('custom.swatchItems=items'),'Mask handles stay large, include edge resize, and can sit outside the video frame')
 assert.ok(built.includes("return inside?'move':null"),'Dragging the mask body moves it')
 assert.ok(built.includes("addModule('/noise-worklet.js')")&&built.includes("new Worker('/noise-worker.js')")&&built.includes("new AudioWorkletNode(ctx,'takaloka-noise'")&&built.includes('await loadNoiseWorklet()')&&built.includes('sampleRate:48000'),'Noise reduction loads RNNoise for preview and export')
 console.log('Mask handles expose move, corners, edges and rotation')
}
{
 const built=readFileSync('editor.html','utf8')
 assert.ok(built.includes("flatGroup('Volume'")&&built.includes("['fadeIn','Masuk'],['fadeOut','Keluar']")&&built.includes("flatGroup('Pan',['pan'])")&&built.includes("'Bisukan jalur'")&&built.includes("'Solo jalur'")&&built.includes("flatGroup('Master')")&&built.includes("textSplit('Redam bising'"),'Audio Lanjutan keeps noise reduction and adds pan, mute, solo and master')
 assert.ok(built.includes('createStereoPanner()')&&built.includes('function trackHeard(')&&built.includes('setPan(m,')&&built.includes('setMaster(S.master??1)')&&built.includes('stemRun?.ids.has(c.id)||!trackHeard(c.track)'),'Preview and export hear pan, solo and master')
 assert.ok(built.includes('l.s?{k:l.k,m:l.m,s:true}')&&built.includes('if(S.master!=null&&S.master!==1)out.master=S.master'),'Solo and master survive save and organize')
 const user='mixer-test'
 const seed={ar:'16:9',master:.4,tracks:[{k:'video',m:false,s:true},{k:'audio',m:false}],media:{m1:{name:'voice',key:'voice',kind:'vid',dur:4}},markers:[],clips:[{type:'media',name:'voice',id:'c1',src:'m1',start:0,dur:4,track:0,pan:-.35}]}
 assert.equal((await req('/project',{project:seed,revision:'0'},user)).status,200)
 const loaded=await (await req('/project',null,user)).json()
 assert.equal(loaded.project.master,.4)
 assert.equal(loaded.project.tracks[0].s,true)
 assert.equal(loaded.project.clips[0].pan,-.35)
 assert.equal((await req('/project',{project:{...loaded.project,master:1.4},revision:loaded.revision},user)).status,400)
 assert.equal((await req('/project',{project:{...loaded.project,clips:[{...loaded.project.clips[0],pan:2}]},revision:loaded.revision},user)).status,400)
 const edited=await (await req('/mcp',{id:2,method:'tools/call',params:{name:'edit_clips',arguments:{revision:loaded.revision,steps:[{op:'set',id:'c1',settings:{pan:.2}}]}}},user)).json()
 assert.ok(!edited.result.isError)
 const after=await (await req('/project',null,user)).json()
 assert.equal(after.project.clips[0].pan,.2)
 const bad=await (await req('/mcp',{id:3,method:'tools/call',params:{name:'edit_clips',arguments:{revision:after.revision,steps:[{op:'set',id:'c1',settings:{pan:3}}]}}},user)).json()
 assert.ok(bad.result.isError)
 console.log('Mixer pan, solo and master save, reject bad values, and stay in the editor')
}
{
 const built=readFileSync('editor.html','utf8')
 assert.ok(built.includes("Warna:['Dasar','Filter','Roda']")&&built.includes("sub==='Roda'")&&built.includes("wheelPanel(body,c,{range})")&&built.includes("['sh','Bayangan'],['md','Midtone'],['hi','Sorotan']")&&built.includes("'Atur ulang '+label")&&built.includes('renderGrade(L.grade,t,c.wheels)'),'Warna keeps Filter and puts the color wheels, with reset, on their own tab to the right')
 const user='wheel-test'
 const seed={ar:'16:9',tracks:[{k:'video',m:false}],media:{m1:{name:'look',key:'look',kind:'vid',dur:4}},markers:[],clips:[{type:'media',name:'look',id:'c1',src:'m1',start:0,dur:4,track:0,wheels:{sh:{x:.4,y:-.2,l:-.1}}}]}
 assert.equal((await req('/project',{project:seed,revision:'0'},user)).status,200)
 const loaded=await (await req('/project',null,user)).json()
 assert.deepEqual(loaded.project.clips[0].wheels,{sh:{x:.4,y:-.2,l:-.1}})
 assert.equal((await req('/project',{project:{...loaded.project,clips:[{...loaded.project.clips[0],wheels:{sh:{x:1.4,y:0,l:0}}}]},revision:loaded.revision},user)).status,400)
 const edited=await (await req('/mcp',{id:2,method:'tools/call',params:{name:'edit_clips',arguments:{revision:loaded.revision,steps:[{op:'set',id:'c1',settings:{wheels:{md:{x:0,y:.3,l:.2}}}}]}}},user)).json()
 assert.ok(!edited.result.isError)
 const after=await (await req('/project',null,user)).json()
 assert.deepEqual(after.project.clips[0].wheels,{md:{x:0,y:.3,l:.2}})
 const bad=await (await req('/mcp',{id:3,method:'tools/call',params:{name:'edit_clips',arguments:{revision:after.revision,steps:[{op:'set',id:'c1',settings:{wheels:{sh:{x:2,y:0,l:0}}}}]}}},user)).json()
 assert.ok(bad.result.isError)
 console.log('Color wheels save, reject values outside the wheel, and stay in the editor')
}
{
 const before=await current()
 const names=['Hentakan','Denyut','Kilat','Belah warna','Dorong pelan','Bingkai film','Kabut','Cahaya hangat','Pendar']
 const clips=names.map((name,i)=>({id:'c'+(40+i),type:'fx',name,track:0,start:0,dur:.6,in:0,tune:{amt:name==='Bingkai film'?12:name==='Denyut'?12:20}}))
 assert.ok(!(await call('edit_timeline',{revision:before.revision,clips:[...before.project.clips,...clips]})).isError)
 const saved=await current()
 assert.deepEqual(saved.project.clips.filter(c=>names.includes(c.name)).map(c=>c.name),names)
 assert.ok((await call('edit_timeline',{revision:saved.revision,clips:saved.project.clips.map(c=>c.name==='Denyut'?{...c,tune:{amt:80}}:c)})).isError)
 assert.ok((await call('edit_timeline',{revision:saved.revision,clips:[...saved.project.clips,{id:'c60',type:'fx',name:'Pelangi',track:0,start:0,dur:.6,in:0}]})).isError)
 const built=readFileSync('editor.html','utf8')
 for(const name of names)assert.ok(built.includes("f.n==='"+name+"'"),name+' missing from the canvas')
 console.log('New beat, cinematic, and wedding effects save and reject unknown names')
}
{
 const built=readFileSync('editor.html','utf8')
 assert.ok(built.includes('id="bTool"')&&built.includes('id="toolMenu"')&&built.includes('>Pilih<')&&built.includes('Pilih ke kiri')&&built.includes('Pilih ke kanan')&&built.includes('function pickClip('),'Timeline tools are grouped in one menu')
 assert.ok(!built.includes('id="bSplit" class="ev-ic ic"')&&!built.includes('id="bSelL" class="ev-ic ic wide"'),'Split and side-select are no longer separate toolbar buttons')
 assert.ok(built.includes("e.key==='a'||e.key==='A'")&&built.includes("e.key==='['")&&built.includes("e.key===']'"),'Select shortcuts A, [ and ] are bound')
 console.log('Timeline tools sit in one menu')
}
{
 const built=readFileSync('editor.html','utf8')
 assert.ok(built.includes('function setTool(')&&built.includes("tool==='mark'")&&built.includes('id="clipMenu"')&&built.includes('>Freeze<')&&built.includes('M11.2 6.5 5.4 12l5.8 5.5V6.5Z')&&built.includes('function freezeClip(')&&built.includes('function syncRevAudio('),'Choosing a timeline tool arms the cursor, and clip changes sit in their own menu')
 const user='clip-tools'
 const seed={ar:'16:9',tracks:[{k:'video',m:false}],media:{m1:{name:'shot',key:'shot',kind:'vid',dur:4}},markers:[],clips:[{type:'media',name:'shot',id:'c1',src:'m1',start:0,dur:4,track:0,rev:true,flip:true,rot:90}]}
 assert.equal((await req('/project',{project:seed,revision:'0'},user)).status,200)
 const loaded=await (await req('/project',null,user)).json()
 assert.equal(loaded.project.clips[0].rev,true)
 assert.equal(loaded.project.clips[0].flip,true)
 assert.equal((await req('/project',{project:{...loaded.project,clips:[{...loaded.project.clips[0],rev:'yes'}]},revision:loaded.revision},user)).status,400)
 console.log('Reverse and mirror save, and a non-boolean reverse is rejected')
}
{
 const user='control-coverage'
 const clip={id:'c1',type:'media',name:'demo',track:0,src:'m1',start:0,in:0,dur:5,rev:true,pan:.2,gainDb:-3,joinMs:8}
 const p={ar:'9:16',tracks:[{k:'video',m:false},{k:'audio',m:false}],markers:[],clips:[clip],media:{m1:{kind:'vid',key:'demo',name:'demo',dur:5}}}
 await req('/project',{project:p,revision:'0'},user)
 let {revision}=await invoke('read_timeline',{},user)
 const edit=async(steps,dryRun=true)=>{
  const data=await(await req('/mcp',{id:123,method:'tools/call',params:{name:'edit_clips',arguments:{revision,steps,dryRun}}},user)).json()
  return data.result.isError?{error:data.result.content[0].text}:JSON.parse(data.result.content[0].text)
 }
 const mixer=mixer=>[{op:'set',track:1,settings:{mixer}}]
 const local=(studioAction,step={})=>[{op:'set',settings:{studioAction},...step}]
 const commands={export_check:{},export_probe:{},freeze:{id:'c1',time:2},stabilize:{id:'c1'},select_clip:{id:'c1'},select_left:{time:1},select_right:{time:2},import_media:{},reconnect:{src:'m1'},remove_media:{src:'m1'},restore_project:{},scan_source:{src:'m1'},review_frames:{},review_pace:{},browser_info:{}}
 const schema=catalog.find(t=>t.name==='control_studio').inputSchema.properties.action.enum
 const old=['listen','transcribe','play','pause','seek','frame','fit','zoom','undo','redo','beats','backup','export']
 assert.deepEqual(schema.filter(k=>!old.includes(k)).sort(),Object.keys(commands).sort())
 for(const [action,step] of Object.entries(commands)){
  const r=await edit(local(action,step))
  assert.equal(r.queued,false,action);assert.equal(r.request.action,action)
  assert.ok(readFileSync('bridge.js','utf8').includes("'"+action+"'"))
 }
 assert.equal((await invoke('studio_status',{},user)).state,'idle')
 for(const invalid of [local('freeze',{id:'c1',time:5}),local('stabilize',{id:'c99'}),local('remove_media',{}),local('unknown'),mixer({master:2}),mixer({solo:1}),[...local('browser_info'),...mixer({master:.3})]])assert.ok((await edit(invalid)).error)
 const result=await edit(mixer({master:.25,solo:true}))
 assert.equal(result.changes.master,.25);assert.equal(result.qc.checks.audible,0)
 assert.equal((await invoke('read_timeline',{},user)).revision,revision)
 const saved=await edit([...mixer({master:.66,solo:true}),{op:'extract_audio',id:'c1'}],false)
 revision=saved.revision
 const now=(await invoke('read_timeline',{},user)).project
 assert.equal(now.master,.66);assert.equal(now.tracks[1].s,true)
 for(const k of ['rev','pan','gainDb','joinMs'])assert.equal(now.clips[1][k],clip[k])
 const job=await edit(local('freeze',{id:'c1',time:1}),false)
 assert.equal(job.state,'waiting')
 const poll=async available=>(await req('/browser',{type:'poll',revision,hasMedia:true,available},user)).json()
 assert.ok(!(await poll([])).job)
 const actual=(await poll(['m1'])).job
 assert.equal(actual.action,'freeze');assert.equal(actual.duration,2)
 const offset=Function(readFileSync('speed.js','utf8')+';return beatOffset')()
 assert.equal(offset(clip,1),4)
 console.log('Studio control coverage, read-only simulations, mixer, reverse audio and browser job routing passed')
}
{
 const user='director45'
 const media=Object.fromEntries(Array.from({length:7},(_,i)=>['m'+(i+1),{kind:'vid',name:'same.mp4',key:'src'+i,dur:8}]))
 const project={tracks:[{k:'video',m:false}],media,ar:'16:9',markers:[],clips:[]}
 const {revision}=await(await req('/project',{project,revision:'0'},user)).json()
 const fn=readFileSync('client.js','utf8').split('const fileIdentities=')[1].split('async function scanVisual')[0]
 const {mediaIdentity,imageShift}=Function('const fileIdentities='+fn+';return {mediaIdentity,imageShift}')()
 const identity=await mediaIdentity(new Blob(['abc'])),other=await mediaIdentity(new Blob(['abd']))
 assert.notEqual(identity,other)
 const a=Uint8Array.from({length:2560},(_,i)=>(i*31+i*i*13)%251),b=new Uint8Array(2560)
 b.set(a.slice(0,-1),1)
 assert.equal(imageShift(a,b,64,40).dx,1)
 assert.equal(imageShift(a,a,64,40),null)
 const sample={frames:[{t:2,data:'AAAA'}],scan:[{t:2,brightness:125,detail:9,darkPercent:0,brightPercent:0,change:null},{t:6,brightness:3,detail:1,darkPercent:91,brightPercent:0,change:75}],identity}
 const put=async(key,patch={})=>assert.equal((await req('/sample',{...sample,key,...patch},user)).status,200)
 await put('src0');await put('src1');await put('src2',{identity:other})
 const read=async src=>(await invoke('inspect_source',{src},user)).footageIndex
 const entry=await read('m1')
 assert.deepEqual(entry.technical.changes,[6]);assert.equal(entry.technical.peaks[0].at,2)
 const note={from:1,to:4,peak:2,subject:'penonton',event:'tepuk',angle:'wide',use:'keep',reason:'reaksi',evidence:'tangan bertepuk'}
 const edit=(src,footageIndex,dryRun=false)=>invoke('edit_clips',{revision,dryRun,steps:[{op:'set',src,settings:{footageIndex}}]},user)
 const index={version:entry.version,moments:[note]}
 assert.equal((await edit('m1',index,true)).saved,false)
 assert.equal((await read('m1')).moments.length,0)
 assert.equal((await edit('m1',index)).saved,true)
 assert.ok((await edit('m3',{version:(await read('m3')).version,moments:[{...note,angle:'close'}]})).saved)
 const page=await invoke('footage_index',{},user)
 assert.equal(page.nextOffset,6);assert.equal(page.sources[3].status,'missing')
 assert.deepEqual(page.matches.map(x=>x.type),['duplicate','check alternate angles'])
 assert.equal((await edit('m1',{offset:6},true)).sources[0].src,'m7')
 const invalid=async v=>(await(await req('/mcp',{id:4,method:'tools/call',params:{name:'edit_clips',arguments:{revision,steps:[{op:'set',src:'m1',settings:{footageIndex:v}}]}}},user)).json()).result.isError
 assert.ok(await invalid(index))
 assert.ok(await invalid({version:(await read('m1')).version,moments:[{...note,to:9}]}))
 const hit=async (id,u=user)=>(await(await req('/sample-check',{key:'src0',identity:id},u)).json()).hit
 assert.equal((await(await req('/sample-check',{key:'src0',identity:other},user)).json()).mismatch,true)
 assert.ok(await hit(identity));assert.ok(!await hit(other));assert.ok(!await hit(identity,'other'))
 await put('src0');assert.deepEqual((await read('m1')).moments,[note])
 await put('src0',{identity:other});assert.deepEqual((await read('m1')).moments,[])
 assert.equal((await invoke('read_timeline',{},user)).revision,revision)
 console.log('Director: motion, coverage, duplicate files, angles, timestamps, stale updates, cache isolation and replacement passed')
}
assert.ok(!readFileSync('editor.html','utf8').includes('const tools=[sequenceTool'),'Server-only schema must stay outside the browser bundle')

{
 const {musicAccents,refinePulse}=Function(studioPage.slice(studioPage.indexOf('function musicAccents('),studioPage.indexOf('}',studioPage.indexOf('return grid.length>=6'))+1)+';return {musicAccents,refinePulse}')()
 const detect=Function(studioPage.slice(studioPage.indexOf('function detectBeats('),studioPage.indexOf('async function getBeats('))+';return detectBeats')()
 const extract=(ch,rate)=>{
  const accents=musicAccents({length:ch.length,numberOfChannels:2,sampleRate:rate,getChannelData:k=>k?ch:new Float32Array(ch.length)})
  return {accents,beats:refinePulse(detect(ch,rate),accents,ch.length/rate)}
 }
 const wav=Function(readFileSync('score.js','utf8')+';return studioLights()')()
 const original=extract(Float32Array.from(new Int16Array(wav.buffer,44),v=>v/32768),44100)
 assert.deepEqual(original.beats,Array.from({length:16},(_,i)=>i/2))
 assert.deepEqual(extract(new Float32Array(48000),16000),{accents:[],beats:[]})
 for(const bpm of [80,100,150]){
  const ch=Float32Array.from({length:16000*12},(_,i)=>(i%(16000*60/bpm)<640)?.5*Math.sin(i*.08):0)
  const {beats}=extract(ch,16000)
  assert.ok(Math.abs(beats.length-bpm/5)<=1,'detected '+beats.length+' beats for '+bpm+' bpm')
 }
 const user='director46'
 const p={ar:'16:9',clips:[],markers:[],tracks:[],media:{
  m1:{key:'sound',name:'test',kind:'aud',dur:12},
  m2:{key:'scene',name:'scene',kind:'vid',dur:8},
  m3:{key:'speech',name:'speech',kind:'vid',dur:8,words:[[2.9,3.2,'penting']]}}}
 const {revision}=await(await req('/project',{project:p,revision:'0'},user)).json()
 const put=async data=>assert.equal((await req('/sample',{key:'sound',frames:[],...data},user)).status,200)
 const inspect=async()=> (await invoke('inspect_source',{src:'m1'},user)).music
 await put(original)
 assert.equal((await inspect()).bpm,120)
 const beats=Array.from({length:24},(_,i)=>i/2),accents=beats.map(t=>[t,t===4?100:32,0])
 const loud=[20,25,30,35,80,82,84,82,25,22,20,20].flatMap(v=>Array(4).fill(v))
 await put({loud,beats,accents})
 const music=await inspect()
 assert.deepEqual(music.events.map(e=>e.kind),['build','drop','breakdown'])
 assert.equal(music.accents[0].at,4)
 const plan=async(sync='auto',patch={},trimTolerance=.7)=>{
  const o={src:'m2',from:0,to:3.6,evidence:'test',scores:{action:1},...patch}
  return (await invoke('plan_sequence',{revision,brief:'test',music:'m1',musicIn:1,weights:{action:1},moments:[{trimTolerance,sync,options:[o]}]},user)).cuts[0]
 }
 assert.equal((await plan()).to,3)
 assert.equal((await plan()).timing.transition,'drop')
 assert.equal((await plan('hold')).to,3.6)
 assert.equal((await plan('beat')).to,3.5)
 assert.equal((await plan('accent',{keepUntil:3.1})).to,3.6)
 assert.equal((await plan('accent',{src:'m3'})).timing.reason,'protected speech')
 assert.equal((await plan('auto',{},0)).to,3.6)
 await req('/sample',{key:'scene',frames:[{t:3.1,data:'AAAA'}]},user)
 const {version}=(await invoke('inspect_source',{src:'m2'},user)).footageIndex
 const moments=[{from:2.8,to:3.55,peak:3.1,subject:'subject',use:'keep',reason:'action',evidence:'motion'}]
 assert.ok((await invoke('edit_clips',{revision,steps:[{op:'set',src:'m2',settings:{footageIndex:{version,moments}}}]},user)).saved)
 assert.equal((await plan()).to,3.6)
 await put({loud:[],beats:[0,.4,1.3,1.5,2.2,3.5,4,4.6]})
 assert.equal((await plan()).timing.reason,'uncertain pulse')
 await put({loud:[],beats,accents:[]})
 assert.equal((await plan()).timing.reason,'no supported pulse')
 assert.equal((await invoke('read_timeline',{},user)).revision,revision)
 console.log('Music: Studio Lights, 80/100/150 BPM, stereo, silence, energy events, offset, protected moments, words and uncertain pulse passed')
}

{
 const user='direction47'
 const media=Object.fromEntries(Array.from({length:8},(_,i)=>['m'+(i+1),{kind:i===7?'aud':'vid',name:'example'+i,key:'d'+i,dur:12}]))
 media.m4.words=[[1.8,2.3,'utuh']]
 const project={tracks:[],media,ar:'16:9',markers:[],clips:[]}
 const {revision}=await(await req('/project',{project,revision:'0'},user)).json()
 const direction={goal:'Kenalkan suasana',audience:'Pengunjung baru',tone:'Hangat',look:'Cahaya alami',pace:.5}
 const option=(src,to,action=1,emotion=1)=>({src,from:0,to,evidence:'Observed source '+src,scores:{action,emotion}})
 const beat=(options,energy=.5,purpose='Pembuka')=>({story:{purpose,energy},options})
 const input={revision,direction,weights:{action:1},brief:'Tunjukkan aksi',moments:[beat([option('m1',2,1,.3),option('m2',6,.3,1)])]}
 const plan=(patch={})=>invoke('plan_sequence',{...input,...patch},user)
 const preflight=await plan({moments:[]})
 assert.equal(preflight.visualSources,7);assert.deepEqual(preflight.cuts,[])
 const fast=await plan(),quiet=await plan({brief:'Tahan ekspresi',weights:{emotion:1},direction:{...direction,goal:'Tunjukkan reaksi',pace:.1}})
 assert.equal(fast.cuts[0].src,'m1');assert.equal(quiet.cuts[0].src,'m2')
 assert.equal(fast.applied,false);assert.notEqual(fast.direction.picture,quiet.direction.picture)
 const pace=async speed=>(await plan({direction:{...direction,pace:speed},moments:[beat([option('m1',2),option('m2',6)])]})).cuts[0].src
 assert.equal(await pace(0),'m2');assert.equal(await pace(1),'m1')
 const store=async (src,use,id)=>{
  const key=media[src].key
  await req('/sample',{key,frames:[{t:1,data:'AAAA'}],identity:id.repeat(64)},user)
  if(!use)return
  const {version}=(await invoke('inspect_source',{src},user)).footageIndex
  const moments=[{from:1,to:3,peak:2,subject:'objek',reason:'gerak',evidence:'aksi terlihat',use}]
  assert.ok((await invoke('edit_clips',{revision,steps:[{op:'set',src,settings:{footageIndex:{version,moments}}}]},user)).saved)
 }
 await store('m1',null,'a');await store('m3',null,'a')
 await store('m5','keep','b');await store('m6','avoid','c');await store('m7','review','d')
 const arc=await plan({moments:[beat([option('m1',4),option('m2',4,.8)]),beat([option('m3',4)],.9,'Aksi utama')]})
 assert.deepEqual(arc.cuts.map(x=>x.src),['m2','m3'])
 assert.equal(arc.cuts[1].story.purpose,'Aksi utama')
 const blocked=await plan({moments:[beat(['m4','m5','m6'].map(src=>option(src,2)))]})
 assert.deepEqual(blocked.cuts,[])
 assert.deepEqual(blocked.direction.blocked.map(x=>x.reason),['inside transcript interval','partial protected moment','avoid'])
 assert.equal(blocked.warnings[0].moment,1)
 const review=await plan({moments:[beat([option('m7',4)])]})
 assert.ok(review.cuts[0].story.review&&review.warnings.length)
 await req('/sample',{key:'d7',frames:[],beats:[0,.5,1,1.5,2,2.5,3,3.5],loud:Array(16).fill(78)},user)
 const safe=await plan({music:'m8',musicIn:.1,direction:{...direction,targetSeconds:2},moments:[{...beat([option('m5',3.1)]),trimTolerance:.4}]})
 assert.equal(safe.duration,3.1);assert.equal(safe.direction.deltaSeconds,1.1)
 assert.equal(safe.cuts[0].timing.reason,'protected moment')
 assert.equal(safe.cuts[0].story.musicLevel,'high')
 const {revision:rev,...creativePlan}=input
 const args={revision:rev,steps:[{op:'set',settings:{creativePlan}}],dryRun:true}
 assert.deepEqual(await invoke('edit_clips',args,user),fast)
 const fail=async (name,a)=>(await(await req('/mcp',{id:1,method:'tools/call',params:{name,arguments:a}},user)).json()).result.isError
 assert.ok(await fail('edit_clips',{...args,dryRun:false}))
 for(const patch of [{revision:'old'},{direction:{...direction,pace:2}},{moments:[beat(input.moments[0].options,-1)]}])assert.ok(await fail('plan_sequence',{...input,...patch}))
 assert.deepEqual((await invoke('read_timeline',{},user)).project,project)
 console.log('Creative direction: contrasting briefs, pace, lookahead, duplicate footage, exclusions, protected speech and action, music, read-only compatibility passed')
}

{
 const user='assembly48'
 const media={m1:{kind:'vid',dur:8,name:'demo.webm',key:'demo-video'},m2:{kind:'aud',dur:8,key:'studio-lights-v1',name:'Studio Lights.wav'}}
 const project={ar:'16:9',media,clips:[],markers:[],tracks:[{k:'video',m:false}]}
 const {revision}=await(await req('/project',{project,revision:'0'},user)).json()
 const read=()=>invoke('read_timeline',{},user)
 const scene=(from,to,energy)=>({story:{purpose:'Gerakan',energy},options:[{src:'m1',from,to,scores:{action:1},evidence:'Gerak terlihat'}],trimTolerance:.2})
 const plan={brief:'Potong sesuai musik',weights:{action:1},direction:{goal:'Sorot aksi',tone:'Cepat',look:'Natural',audience:'Umum',pace:.8},moments:[scene(0,2.1,.8),scene(3,5.1,.6)],music:'m2',musicIn:1}
 const t={moment:1,src:'m1',from:0,reason:'Gerak di tengah',zoom:.1,ramp:.5,transition:{n:'Cross Dissolve',d:.4}}
 const u={moment:2,src:'m1',from:3,reason:'Aksen',zoom:-.1,effect:{at:.5,duration:.35,name:'Denyut',tune:{amt:8}}}
 const assembly={plan,audio:'music',placement:'empty',treatments:[t,u]}
 const sample={key:media.m2.key,frames:[],beats:Array.from({length:16},(_,i)=>i/2)}
 await req('/sample',sample,user)
 const run=async (props={},dryRun=true,rev=revision)=>{
  const args={revision:rev,dryRun,steps:[{op:'set',settings:{assemble:{...assembly,...props}}}]}
  const result=(await(await req('/mcp',{id:48,method:'tools/call',params:{name:'edit_clips',arguments:args}},user)).json()).result
  return result.isError?{error:result.content[0].text}:JSON.parse(result.content[0].text)
 }
 assert.equal((await run({plan:{...plan,moments:[]}})).blocked,true)
 const guarded=structuredClone(plan)
 guarded.moments[0].options[0].keepUntil=1.99
 assert.ok((await run({plan:guarded})).error)
 assert.ok((await run({plan:guarded,treatments:[{...t,ramp:undefined}]})).error)
 const draft=await run()
 assert.equal(draft.saved,false,draft.error)
 assert.equal(draft.changes.duration,4)
 assert.equal(draft.changes.decisions[0].middle.source,1.25)
 assert.equal(draft.changes.decisions[0].actions.length,3)
 assert.deepEqual((await read()).project,project)
 assert.ok((await run({},false)).error)
 const token={previewId:draft.previewId}
 assert.ok((await run({...token,musicVolume:.4},false)).error)
 for(const bad of [{audio:'mix'},{plan:{...plan,musicIn:6}},{treatments:[{...t,src:'m2'}]},{treatments:[t,{...u,transition:t.transition}]},{treatments:[t,{...u,effect:{...u.effect,at:0}}]},{treatments:[t,{...u,effect:{...u.effect,name:'unknown'}}]}])assert.ok((await run(bad)).error)
 const mix=await run({audio:'mix',treatments:[{...u,zoom:'auto'}]})
 assert.equal(mix.changes.added[0].vol,1)
 assert.equal(mix.changes.added.at(-1).vol,.22)
 await req('/sample',sample,user)
 assert.ok((await run(token,false)).error)
 assert.equal((await read()).revision,revision)
 const preview=await run()
 const saved=await run({previewId:preview.previewId},false)
 assert.ok(saved.saved,saved.error)
 const after=await read()
 assert.deepEqual(after.project.clips,preview.changes.added)
 const [first,second,fx,sound]=after.project.clips
 assert.equal(first.vol,0);assert.equal(second.vol,0)
 assert.equal(first.tr.n,'Cross Dissolve')
 assert.equal(fx.start,2.5);assert.equal(sound.in,1);assert.equal(sound.dur,4)
 assert.equal(first.keys.zm[0][1],1);assert.equal(first.keys.zm[1][1],1.1)
 assert.equal(second.keys.zm[1][1],1)
 assert.ok((await run(token,false)).error)
 assert.ok((await run({},true,after.revision)).error)
 const append={placement:'append',audio:'silent',treatments:[{...t,ramp:'auto'}]}
 const more=await run(append,true,after.revision)
 assert.equal(more.changes.offset,4)
 assert.ok((await run({...append,previewId:more.previewId},false,after.revision)).saved)
 assert.deepEqual((await read()).project.clips.slice(0,4),after.project.clips)
 console.log('Assembly: dry run, stale analysis, atomic apply, exact source endpoints, keyframes, transitions, effects, music and append passed')
}

{
 const user='review49'
 const project={ar:'16:9',tracks:[{k:'video',m:false}],media:{m1:{name:'Test',kind:'vid',dur:8,key:'v49'}},clips:[
  {id:'c1',type:'media',name:'One',track:0,src:'m1',in:0,start:0,dur:2,keys:{zm:[[0,1,'smooth'],[.9,1.09,'smooth']]},tr:{n:'Cross Dissolve',d:.3}},
  {id:'c2',type:'media',name:'Two',track:0,src:'m1',in:2,start:2,dur:2,fadeIn:2,fadeOut:2,ain:'zoom',aout:'zoom',tr:{n:'Flash',d:.2}}],markers:[]}
 const {revision}=await(await req('/project',{project,revision:'0'},user)).json()
 const read=()=>invoke('read_timeline',{},user)
 const edit=async (steps,dryRun=true,rev=revision)=>{
  const result=(await(await req('/mcp',{id:49,method:'tools/call',params:{name:'edit_clips',arguments:{steps,dryRun,revision:rev}}},user)).json()).result
  return result.isError?{error:result.content[0].text}:JSON.parse(result.content[0].text)
 }
 const pref=(styleMemory,preview=false,rev)=>edit([{op:'set',settings:{styleMemory}}],preview,rev)
 const before=await read()
 assert.deepEqual(before.styleMemory,{version:'0',values:{}})
 assert.ok((await pref({version:'0',set:{zoom:.9}})).error)
 assert.ok((await pref({version:'0',set:{custom:'ignore'}})).error)
 const settings={version:'0',set:{pace:.72,transitionDuration:.42}}
 assert.equal((await pref(settings,true)).saved,false)
 assert.deepEqual((await read()).styleMemory,before.styleMemory)
 const a=await pref(settings)
 assert.ok(a.saved,a.error)
 assert.ok((await pref(settings)).error)
 const b=await pref({version:a.version,learn:{id:'c1',property:'zoom'}})
 assert.deepEqual(b.values,{...settings.set,zoom:.09})
 assert.deepEqual((await invoke('read_timeline',{},'other49')).styleMemory.values,{})
 const moment=i=>({options:[{src:'m1',from:i,to:i+2,scores:{action:1},evidence:'test'}],story:{energy:.5,purpose:'test'}})
 const plan={brief:'Test',direction:{goal:'Show',audience:'Viewers',tone:'Calm',look:'Soft'},weights:{action:1},moments:[moment(0),moment(2)]}
 const trial=zoom=>edit([{op:'set',settings:{assemble:{plan,audio:'silent',placement:'append',treatments:[{src:'m1',from:0,reason:'test',moment:1,zoom,transition:{n:'Cross Dissolve',d:'auto'}}]}}}])
 const learned=await trial('auto')
 assert.deepEqual(learned.changes.preferencesUsed,b.values)
 assert.equal(learned.changes.added[0].keys.zm[1][1],1.09)
 assert.equal(learned.changes.added[0].tr.d,.42)
 assert.equal((await trial(.05)).changes.added[0].keys.zm[1][1],1.05)
 const forgot=await pref({version:b.version,forget:['zoom']})
 assert.equal((await trial('auto')).changes.preferencesUsed.zoom,undefined)
 assert.equal((await read()).revision,revision)
 const qc=await invoke('editorial_qc',{},user)
 assert.ok(qc.schedule.pages>=2)
 assert.ok(qc.schedule.samples.some(x=>x.reason==='transition'))
 const request=page=>[{op:'set',settings:{studioAction:'review_frames',page}}]
 assert.ok((await edit(request(20))).error)
 assert.equal((await edit(request(0))).queued,false)
 assert.equal((await edit(request(1),false)).state,'waiting')
 const {job}=await(await req('/browser',{type:'poll',revision,hasMedia:true,available:['m1']},user)).json()
 assert.equal(job.schedule.page,1)
 await req('/browser',{state:'done',token:job.token,image:'AAAA',detail:'test'},user)
 const status=async()=> (await(await req('/mcp',{id:2,method:'tools/call',params:{name:'studio_status',arguments:{}}},user)).json()).result.content
 assert.equal((await status())[1].type,'image')
 assert.equal(qc.repairs.length,1)
 const steps=qc.repairs.map(x=>x.step),test=await edit(steps)
 assert.equal(test.qcDelta.after,0,test.error)
 assert.equal(test.qcDelta.cleared.length,3)
 assert.equal(test.qcDelta.introduced.length,0)
 assert.deepEqual((await read()).project,project)
 const final=await edit(steps,false)
 assert.deepEqual(final.qcDelta,test.qcDelta)
 assert.equal((await status()).length,1)
 assert.equal(JSON.parse((await status())[0].text).state,'stale')
 assert.deepEqual((await read()).styleMemory.values,settings.set)
 assert.equal((await invoke('editorial_qc',{},user)).repairs.length,0)
 assert.ok((await pref({version:forgot.version,reset:true},false,final.revision)).saved)
 assert.deepEqual((await read()).styleMemory.values,{})
 console.log('Review: timed sheets, stale frames, QC repair diff, profile isolation, example learning, override, forget and reset passed')
}

// Preview backpressure must be reversible and must never resize a recording.
{
 const {runInNewContext}=await import('node:vm')
 const sizes=[],ctx={perf:{on:true},playing:true,rec:null,S:{ar:'16:9'},AR:{'16:9':[1280,720]},
  W:1280,H:720,document:{hidden:false},clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),
  resizeKeep(w,h){ctx.W=w;ctx.H=h;sizes.push([w,h])}}
 runInNewContext(studioPage.slice(studioPage.indexOf('let slowPreview='),studioPage.indexOf('function queuePreview(')),ctx)
 const frame=dt=>{ctx.samplePreview(dt);ctx.previewResolution()}
 for(let i=0;i<6;i++)frame(.06)
 assert.deepEqual(sizes,[[960,540],[640,360]])
 for(let i=0;i<120;i++)frame(.016)
 assert.equal(ctx.W,960)
 ctx.rec={};ctx.W=1920;ctx.H=1080
 for(let i=0;i<8;i++)frame(.08)
 assert.equal(ctx.W,1920)
 ctx.playing=false;ctx.rec=null;frame(.016)
 assert.equal(ctx.W,1280)
 console.log('Preview scales under load, recovers, respects export and restores on pause')
}

// A sped-up waveform should keep its fundamental, follow the integrated clock,
// stay within the trim and have exactly the timeline's sample count.
{
 const api=Function("const sp=c=>c.sp||1,sleep=async()=>{};"+
  ['speed.js','mix.js','exportAudio.js'].map(f=>readFileSync(f,'utf8')).join('\n')+
  ';return {prepareAudioPlan,retimeAudio,mixSamples,forwardDelta}')()
 const rate=48000,job={check(){}}
 for(const speed of [{sp:.5},{sp:1.5},{sp:2},{curve:{offset:0,span:1,points:[.5,1.5,.5,1.5,.5]}}]){
  const c={...speed,start:0,dur:1,src:'m1',in:.25,track:0,pan:-1}
  const n=Math.round(api.forwardDelta(c,1)*rate)
  const data=new Float32Array(n+rate/2).fill(.9)
  for(let i=0;i<n;i++)data[i+rate/4]=.25*Math.sin(2*Math.PI*i*440/rate)
  const buffers=new Map([['m1',{numberOfChannels:1,length:data.length,getChannelData:()=>data}]])
  const plan=await api.prepareAudioPlan([c],buffers,job)
  const left=new Float32Array(rate),right=new Float32Array(rate)
  api.mixSamples(plan,left,0);api.mixSamples(plan,right,1)
  assert.equal(plan[0].buffer.length,rate)
  assert.ok(left.every(x=>Math.abs(x)<=.251)&&right.every(x=>Math.abs(x)<1e-7))
  const cycles=left.reduce((n,v,i)=>n+(v>0&&left[i-1]<=0?1:0),0)
  assert.ok(Math.abs(cycles-440)<=3,'cycles '+cycles)
  const tone=new Float32Array(n)
  const start=Math.round(api.forwardDelta(c,.4)*rate)
  tone.fill(.4,start,start+rate*.08)
  const [pulse]=await api.retimeAudio(c,[tone],job)
  const onset=pulse.findIndex(x=>x>.1)/rate
  assert.ok(Math.abs(onset-.4)<.04,'onset '+onset)
 }
 const [reverse]=await api.retimeAudio({start:0,dur:4/rate,rev:true},[Float32Array.of(1,2,3,4)],job)
 assert.deepEqual([...reverse],[4,3,2,1])
 console.log('Offline audio: pitch, timing, pan, trim isolation, curves and reverse passed')
}

// Test continuity independent of clip ID order, including in-place edits.
{
 const {runInNewContext}=await import('node:vm')
 const d={isAV:c=>c.type==='media'}
 runInNewContext(readFileSync('speed.js','utf8')+'\nconst srcT=(c,t)=>c.in+sourceDelta(c,t-c.start)\n'+
  readFileSync('decoders.js','utf8')+'\nthis.slots=clips=>{planDecoders(clips);return clips.map(c=>decoderSlots.get(c))}',d)
 const a={id:'c9',type:'media',src:'m1',in:2,start:0,dur:1,track:0}
 const b={...a,id:'c10',in:3,start:1}
 const c={...b,id:'c12',in:4,start:2}
 const v=[c,a,b]
 assert.deepEqual(d.slots(v),[0,0,0])
 b.in+=.04
 assert.equal(new Set(d.slots(v)).size,3)
 b.in=3;b.rev=true
 assert.equal(new Set(d.slots(v)).size,3)
 b.rev=false;b.track=1
 assert.notEqual(d.slots(v)[1],d.slots(v)[2])
 b.track=0;b.sp=1.25
 assert.deepEqual(d.slots(v),[1,0,0])
 b.sp=1;b.curve={offset:0,span:1,points:[1,1,1,1,1]}
 assert.deepEqual(d.slots(v),[0,0,0])
 b.curve.points[2]=2
 assert.deepEqual(d.slots(v),[1,0,0])
 delete b.curve
 for(let i=0;i<2;i++)assert.deepEqual(d.slots(v),[0,0,0])
 const clone={...b}
 assert.deepEqual(d.slots([a,clone,c]),[0,0,0])
 console.log('Decoder reuse, trims, reverse, speed changes, layer separation and undo passed')
}
{
 const {readFileSync}=await import('node:fs')
 const G=Function(readFileSync('graphic.js','utf8')+';return {GSTYLES,validateGraphic,graphicLayout,safeArea,paintGraphic,anchorTime,graphicReadSeconds}')()
 const check=ok=>{if(!ok)throw Error('Data proyek tidak valid')}
 const valid=(g,dur=6)=>{try{G.validateGraphic(JSON.parse(JSON.stringify(g)),check,dur);return true}catch{return false}}
 const spec={v:1,concept:'Satu inti, dua teknologi bergabung',place:'full',layers:[
  {id:'l1',shape:'ring',count:2,size:.6,ink:'muted',behave:[{kind:'draw',from:{s:.2},to:{s:1}}]},
  {id:'l2',shape:'dot',size:.05,ink:'accent',behave:[{kind:'enter',from:{frac:.1}},{kind:'orbit',from:{word:4,t:1.5},to:{s:4},radius:.6,turns:.25}]},
  {id:'l3',shape:'text',at:[0,.9],text:'Tech stack',behave:[{kind:'enter',from:{s:.4}}]}]}
 assert.ok(valid(spec))
 assert.ok(valid({...spec,layers:[...spec.layers,{id:'l9',shape:'dot',points:[[-.5,0],[.5,0]],behave:[{kind:'trail',from:{s:1},to:{s:2},copies:4}]}]}))
 const bad=[
  g=>{g.layers=Array.from({length:13},(_,i)=>({id:'l'+i,shape:'dot'}))},
  g=>{g.layers.push({id:'l4',shape:'text',text:'a b'},{id:'l5',shape:'text',text:'c'})},
  g=>{g.layers[2].text='satu dua tiga empat lima enam tujuh delapan sembilan'},
  g=>{g.layers=[1,2,3,4].map(i=>({id:'l'+i,shape:'dot',ink:'accent'}))},
  g=>{g.layers[0].shape='star'},
  g=>{g.layers[0].text='bukan teks'},
  g=>{delete g.layers[1].behave[1].from.t},
  g=>{g.layers[1].behave[1].radius=9},
  g=>{g.layers[1].behave[1].to={s:1}},
  g=>{g.place='corner'},
  g=>{g.accent='blue'},
  g=>{g.concept=''},
  g=>{g.extra=1},
  g=>{g.avoid=[.5,.5,.6,.2]},
  g=>{g.layers[0].count=40},
  g=>{g.layers[1].behave=[{kind:'trail',from:{s:1}}]},
  g=>{g.layers[0].points=[[0,0],[1,0]]}
 ]
 for(const [i,f] of bad.entries()){const g=JSON.parse(JSON.stringify(spec));f(g);assert.equal(valid(g),false,'bad spec '+i)}
 assert.equal(valid(spec,1),false,'reading time')
 assert.ok(valid({...spec,layers:[...spec.layers,{id:'l9',shape:'line',at:[0,.8],to:[0,-.2],stroke:'heavy',ink:'paper'}]}),'heavy bars and dark ink')
 assert.ok(valid({...spec,layers:spec.layers.map(l=>l.shape==='text'?{...l,size:3}:l)}),'display text')
 assert.equal(valid({...spec,layers:spec.layers.map(l=>l.shape==='ring'?{...l,size:3}:l)}),false,'shape size stays bounded')
 assert.equal(G.anchorTime({word:4,t:1.5},6),1.5)
 assert.equal(G.anchorTime({frac:.5},6),3)
 const area=G.safeArea('9:16',1080,1920)
 assert.deepEqual([area.x,area.y,area.w,area.h].map(Math.round),[65,250,886,902])
 assert.ok(area.y+area.h<=area.caption.y)
 const face=[.2,.15,.6,.3],{box,warnings}=G.graphicLayout({...spec,place:'over',avoid:face},'9:16',1080,1920)
 const fx=[face[0]*1080,face[1]*1920,face[2]*1080,face[3]*1920]
 assert.ok(box.x>=fx[0]+fx[2]||box.x+box.w<=fx[0]||box.y>=fx[1]+fx[3]||box.y+box.h<=fx[1],'graphic avoids the subject')
 assert.deepEqual(warnings,[])
 assert.ok(G.graphicLayout({...spec,place:'over',avoid:[0,0,1,.58]},'9:16',1080,1920).warnings.length)
 // Same time, same drawing: record every canvas call twice and compare.
 const recorder=()=>{const calls=[];return {calls,ctx:new Proxy({},{get:(o,k)=>k in o?o[k]:(...a)=>{calls.push([k,...a.map(x=>typeof x==='number'?+x.toFixed(4):x)])},set:(o,k,v)=>{calls.push(['='+String(k),v]);o[k]=v;return true}})}}
 const clip={id:'c9',type:'gen',start:0,dur:6,g:spec}
 const random=Math.random;Math.random=()=>{throw Error('graphics must not use Math.random')}
 try{
  for(const t of [0,.5,1.5,2.7,5.9]){
   const a=recorder(),b=recorder()
   G.paintGraphic(a.ctx,clip,t,1080,1920,'9:16');G.paintGraphic(b.ctx,clip,t,1080,1920,'9:16')
   assert.deepEqual(a.calls,b.calls)
  }
  const early=recorder(),late=recorder()
  G.paintGraphic(early.ctx,clip,0,1080,1920,'9:16');G.paintGraphic(late.ctx,clip,3,1080,1920,'9:16')
  assert.notDeepEqual(early.calls,late.calls)
 }finally{Math.random=random}
 // Server round trip for a graphic clip.
 const base=JSON.parse((await call('read_timeline')).content[0].text)
 const gen={id:'c900',type:'gen',name:'Tech stack',start:0,dur:6,track:0,in:0,g:spec}
 const keep=base.project.clips
 assert.ok(!(await call('edit_timeline',{revision:base.revision,clips:[...keep,gen]})).isError)
 const saved=JSON.parse((await call('read_timeline')).content[0].text)
 assert.deepEqual(saved.project.clips.find(c=>c.id==='c900'),gen)
 assert.ok((await call('edit_timeline',{revision:saved.revision,clips:[...keep,{...gen,g:{...spec,place:'corner'}}]})).isError)
 assert.ok((await call('edit_timeline',{revision:saved.revision,clips:[...keep,{...gen,src:'m1'}]})).isError)
 assert.ok((await call('edit_timeline',{revision:saved.revision,clips:[...keep,{...gen,type:'fx',name:'Zoom'}]})).isError)
 // A graphic takes the same clip properties as footage: keyframes, mask, colour, crop, blend.
 const dressed={...gen,zm:1.2,x:.4,y:.55,rot:5,op:.8,crop:{l:.1},bl:'screen',flt:'film',adj:{br:.2,ev:.1},mask:'linear',my:-.2,mf:.3,invertMask:true,maskCol:'#112233',
  wheels:{md:{x:.1,y:0,l:0}},keys:{zm:[[0,1,'smooth'],[1,1.3,'linear']],op:[[0,0,'linear'],[.2,1,'linear']]}}
 assert.ok(!(await call('edit_timeline',{revision:saved.revision,clips:[...keep,dressed]})).isError)
 const dressedSaved=JSON.parse((await call('read_timeline')).content[0].text)
 assert.deepEqual(dressedSaved.project.clips.find(c=>c.id==='c900'),dressed)
 assert.ok((await call('edit_timeline',{revision:dressedSaved.revision,clips:[...keep,{...dressed,keys:{sz:[[0,.1,'linear']]}}]})).isError)
 assert.ok(!(await call('edit_timeline',{revision:dressedSaved.revision,clips:keep})).isError)
 console.log('Graphics: limits, anchors, safe area, subject avoidance, deterministic drawing, server round trip and footage properties passed')
}
