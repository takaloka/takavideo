import app from './worker/index.js'
import assert from 'node:assert/strict'
const map=new Map()
let seq=0
const env={BUCKET:{get:k=>map.get(k),head:k=>map.get(k),put(k,v,o){if(o&&(o.onlyIf.etagMatches?o.onlyIf.etagMatches!==map.get(k)?.etag:map.has(k)))return null
const row={etag:String(++seq),json:()=>JSON.parse(v)};map.set(k,row);return row}}}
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
for(const n of ['Cross Dissolve','Dip hitam','Wipe','Whip','Zoom punch','Flash']){
 const p=await current(),clips=[{...edits[0],tr:{n,d:.3}},...effects]
 assert.ok(!(await call('edit_timeline',{revision:p.revision,clips})).isError)
 assert.deepEqual((await current()).project.clips,clips)
}
console.log('Six transitions persisted and reloaded')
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
const mixer=Function(readFileSync('mix.js','utf8')+';return {mixSamples,joinPlan}')()
for(const rate of [16000,44100,48000]){
 const buf=new Float32Array(2*rate).fill(.4)
 const buffers=new Map([['m1',{length:buf.length,numberOfChannels:1,getChannelData:()=>buf}]])
 const left={track:2,in:.25,src:'m1',joinMs:16,start:0,dur:.5}
 const right={...left,start:.5,in:1.125}
 const track=mixer.joinPlan([right,left],buffers,rate),a=new Float32Array(rate)
 mixer.mixSamples(track,a,0)
 assert.equal(a[0],0);assert.equal(a.at(-1),0)
 assert.ok(a.slice(rate*.4,rate*.6).every(x=>Math.abs(x-.4)<.001))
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
assert.ok(!(await call('edit_clips',{revision:ver,steps:[{op:'set',id:'c2',settings:{gainDb:1.3,joinMs:12}}]})).isError)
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
assert.equal(fresh.standard.version,'1.0')
assert.equal(fresh.qc.pending.length,10)
const entry={stage:'meaning',state:'reviewed',note:'Membandingkan kalimat pembuka dan penutup.'}
const log=await invoke('record_review',{revision:fresh.revision,checks:[entry]})
assert.equal(log.qc.pending.length,9)
assert.equal((await invoke('editorial_qc')).qc.review.meaning.note,entry.note)
assert.deepEqual((await invoke('read_timeline')).project,fresh.project)
assert.equal((await invoke('read_timeline',{},'other')).qc,null)
assert.ok((await call('record_review',{revision:fresh.revision,checks:[{...entry,stage:'playback',state:'not_applicable'}]})).isError)
const next=await invoke('edit_timeline',{revision:fresh.revision,ar:fresh.project.ar==='9:16'?'16:9':'9:16'})
assert.equal(next.qc.pending.length,10)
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
