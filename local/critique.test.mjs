// The AI judges its own cut. Studio reports what is true about the picture and
// remembers what the AI saw; it never scores creativity.
import test from 'node:test'
import assert from 'node:assert/strict'
import app from '../worker/index.js'
import {memoryBucket} from './bucket.mjs'
import {toolCaller} from './orchestra.mjs'

const words=Array.from({length:30},(_,i)=>[i,i+.8,i%5===4?'akhir.':'kata'+i])
const project=()=>({ar:'16:9',markers:[],tracks:[{k:'video',m:false}],clips:[{type:'media',id:'c1',name:'bicara',src:'m1',start:0,dur:30,in:0,track:0}],
 media:{m1:{name:'bicara.mp4',key:'k1',kind:'vid',dur:30,words},m2:{name:'kota.mp4',key:'k2',kind:'vid',dur:20},m3:{name:'struk.jpg',key:'k3',kind:'img',dur:0}}})
async function studio(p=project()){
 const env={BUCKET:memoryBucket(),STUDIO_LOCAL_USER:'uji'}
 const post=(path,body)=>app.fetch(new Request('https://studio'+path,{method:'POST',headers:{'x-studio':'1'},body:JSON.stringify(body)}),env)
 assert.equal((await post('/project',{project:p,revision:'0'})).status,200)
 const raw=toolCaller(env)
 const call=async(n,a={})=>{const r=await raw(n,a);if(r.isError)throw Error(r.content[0].text);return JSON.parse(r.content[0].text)}
 const rev=async()=>(await call('read_timeline')).revision
 const compose=async layers=>call('edit_clips',{revision:await rev(),steps:[{op:'compose',layers}]})
 const save=async x=>call('save_story',{version:(await call('story_map')).version,...x})
 const creative=async()=>(await call('editorial_qc')).creative
 // Stand in for the open tab: take the queued command and answer with a picture.
 const look=async(time,duration)=>{
  await call('control_studio',{revision:await rev(),action:'review_frames',time,duration})
  const {job}=await (await post('/browser',{type:'poll',revision:await rev(),hasMedia:true,available:['m1','m2','m3']})).json()
  const r=await post('/browser',{token:job.token,state:'done',image:'AAAA'});assert.equal(r.status,200)
  return job
 }
 return {call,rev,compose,save,creative,look,post}
}
const part=(start,end,extra={})=>({start,end,says:'isi '+start,matters:'peran '+start,...extra})
const idea={see:'kota kosong',why:'sepi',instead:'grafik'}
const near=(a,b,e=.06)=>assert.ok(Math.abs(a-b)<e,a+' vs '+b)

test('it finds the longest stretches where nothing new happens',async()=>{
 const s=await studio()
 let c=await s.creative();near(c.still[0].seconds,30)
 await s.compose([{src:'m2',time:10,end:14}])
 c=await s.creative()
 near(c.still[0].start,14);near(c.still[0].seconds,16);near(c.still[1].seconds,10)
})

test('movement counts as something happening, a frozen layer does not',async()=>{
 const s=await studio()
 await s.compose([{src:'m3',time:0,end:15,keyframes:[{property:'zm',time:0,value:1},{property:'zm',time:15,value:1.3}]},{src:'m3',time:15,end:30,keyframes:[{property:'zm',time:15,value:1},{property:'zm',time:30,value:1}]}])
 const c=await s.creative()
 near(c.still[0].start,15);near(c.still[0].seconds,15);assert.equal(c.still.length,1)
})

test('it shows when different passages were solved the same way',async()=>{
 const s=await studio(),card=(time,src)=>({src,time,end:time+2,settings:{mask:'rrect',zm:.5,x:.75,ain:'geser'}})
 await s.save({passages:[part(0,4),part(5,9),part(10,14),part(15,19)]})
 await s.compose([card(1,'m2'),card(6,'m3'),card(11,'m2'),{text:'LAIN',time:16,end:18}])
 const c=await s.creative()
 assert.equal(c.sameArrangement.length,1)
 assert.deepEqual(c.sameArrangement[0].passages,['p1','p2','p3'])
 assert.match(c.sameArrangement[0].how,/rrect/)
})

test('it shows footage used more than once, but not a copy of the speaker',async()=>{
 const s=await studio()
 await s.compose([{src:'m2',in:2,time:1,end:3},{src:'m2',in:2.5,time:8,end:10},{src:'m2',in:12,time:15,end:17},{copy:'c1',time:20,end:22}])
 const c=await s.creative()
 assert.equal(c.reused.length,1);assert.equal(c.reused[0].src,'m2');assert.deepEqual(c.reused[0].times.map(Math.round),[1,8])
})

test('it names passages with an idea but nothing added, and the busiest moment',async()=>{
 const s=await studio()
 await s.save({passages:[part(0,4,{idea}),part(5,9,{idea}),part(10,14)]})
 await s.compose([{src:'m2',time:5,end:9},{src:'m3',time:6,end:8},{text:'A',time:6.5,end:7.5}])
 const c=await s.creative()
 assert.deepEqual(c.ideaNotOnScreen,['p1'])
 assert.equal(c.busiest.layers,3);near(c.busiest.time,6.5)
})

test('one idea can be watched from start to end',async()=>{
 const s=await studio(),job=await s.look(5,4)
 const t=job.schedule.samples.map(x=>x.time)
 assert.equal(t.length,6);assert.ok(t[0]>=5&&t[0]<5.5&&t[5]<9&&t[5]>8.4,t)
 await assert.rejects(s.call('control_studio',{revision:await s.rev(),action:'review_frames',time:28,duration:5}))
 await assert.rejects(s.call('control_studio',{revision:await s.rev(),action:'review_frames',time:5,duration:4,page:1}))
})

test('what the AI saw is remembered, and only counts as seen when it looked',async()=>{
 const s=await studio()
 await s.save({passages:[part(0,4,{idea}),part(5,9,{idea})]});await s.compose([{src:'m2',time:5,end:9}])
 assert.deepEqual((await s.creative()).unseen,['p1','p2'])
 await s.save({seen:[{id:'p1',reads:'Orang bicara',lands:true}]})
 assert.equal((await s.creative()).passages.find(x=>x.id==='p1').seen.basis,'unverified')
 assert.deepEqual((await s.creative()).unseen,['p1','p2'])
 await s.look(5,4)
 await s.save({seen:[{id:'p2',reads:'Hanya kota, tidak terasa sepi',lands:false,change:'Hapus suara, tahan lebih lama'}]})
 const c=await s.creative(),p=c.passages.find(x=>x.id==='p2')
 assert.deepEqual([p.seen.basis,p.seen.lands],['frames',false]);assert.deepEqual(c.unseen,['p1']);assert.deepEqual(c.notLanding,['p2'])
})

test('changing a passage asks for another look, moving it does not',async()=>{
 const s=await studio()
 await s.save({passages:[part(5,9,{idea})]});await s.compose([{ref:'k',src:'m2',time:5,end:9}])
 await s.look(5,4);await s.save({seen:[{id:'p1',reads:'Kota',lands:true}]})
 await s.call('edit_clips',{revision:await s.rev(),steps:[{op:'remove_range',time:0,end:2}]})
 assert.deepEqual((await s.creative()).unseen,[])
 const id=(await s.call('read_timeline')).project.clips.find(c=>c.src==='m2').id
 await s.call('edit_clips',{revision:await s.rev(),steps:[{op:'set',id,settings:{flt:'bw'}}]})
 assert.deepEqual((await s.creative()).unseen,['p1'])
 // Rewriting the idea also makes the old judgement stale.
 await s.look(3,4);await s.save({seen:[{id:'p1',reads:'Kota',lands:true}]})
 await s.save({passages:[{...part(3,7,{idea:{...idea,see:'lain'}}),id:'p1'}]})
 assert.deepEqual((await s.creative()).unseen,['p1'])
})

test('a judgement needs a known passage and a plain reading',async()=>{
 const s=await studio();await s.save({passages:[part(0,4)]})
 await assert.rejects(s.save({seen:[{id:'p9',reads:'x',lands:true}]}),/p9/)
 await assert.rejects(s.save({seen:[{id:'p1',lands:true}]}),/reads/)
 await assert.rejects(s.save({seen:[{id:'p1',reads:'x',lands:false}]}),/change/)
})

test('looks add up, and captions do not undo them',async()=>{
 const s=await studio()
 await s.save({passages:[part(0,4),part(10,14)]})
 await s.look(0,4);await s.look(10,4)
 await s.save({seen:[{id:'p1',reads:'a',lands:true},{id:'p2',reads:'b',lands:true}]})
 assert.deepEqual((await s.creative()).unseen,[])
 // A change elsewhere does not invalidate a look taken before it.
 await s.compose([{src:'m2',time:20,end:22}])
 await s.save({seen:[{id:'p1',reads:'a lagi',lands:true}]})
 assert.deepEqual((await s.creative()).unseen,[])
 await s.call('edit_dialogue',{revision:await s.rev(),cuts:[],subtitles:true})
 assert.deepEqual((await s.creative()).unseen,[])
})

test('built-in sounds side by side are not reported as a speech join',async()=>{
 const s=await studio();await s.compose([{sfx:'pop',time:1},{sfx:'klik',time:1.25,end:1.3}])
 const q=await s.call('editorial_qc')
 assert.equal(q.qc.checks.alerts.filter(a=>/crossfade|gain/.test(a.reason)).length,0)
 // The manual comes with read_timeline once, not with every check.
 assert.equal(q.standard.workflow,undefined)
})

test('it shows the AI what its design is made of: plates, colours, type, entrances and echoes',async()=>{
 const s=await studio()
 let l=(await s.creative()).look
 assert.deepEqual([l.plates.count,l.colours,l.typefaces,l.echo],[0,[],[],[]])
 const box=color=>({v:1,concept:'panel',place:'free',layers:[{id:'l1',shape:'box',w:.5,h:.3,color}]})
 await s.compose([
  {graphic:box('#ff9900'),time:0,end:6,settings:{ain:'zoom'}},
  {text:'label',time:4,end:8,settings:{bg:'#1D5CFF',col:'#ffffff',ff:'anton',sz:.1,ain:'zoom'}},
  {src:'m2',time:10,end:12,settings:{mask:'rrect',zm:.4,ain:'zoom'}},
  {text:'kata6 kata7',time:6,end:8,settings:{col:'#ffffff',ff:'bebas',sz:.05}},
  {text:'maksud lain',time:14,end:16,settings:{col:'#ffffff',ff:'bebas',sz:.05}}])
 l=(await s.creative()).look
 assert.equal(l.plates.count,3);near(l.plates.seconds,10);near(l.plates.share,1/3,.01)
 assert.deepEqual(l.colours,['#ff9900','#ffffff','#1d5cff'].sort());assert.deepEqual(l.typefaces,['anton','bebas']);assert.deepEqual(l.textSizes,[.05,.1])
 assert.deepEqual(l.entrances,{zoom:3})
 assert.equal(l.echo.length,1);assert.equal(l.echo[0].text,'kata6 kata7');near(l.echo[0].start,6)
 // The cut-out of a person or a full picture is not a plate.
 const t=await studio();await t.compose([{src:'m2',time:0,end:5},{copy:'c1',time:0,end:5,settings:{person:true}}])
 assert.equal((await t.creative()).look.plates.count,0)
})

test('the AI is given ways to judge craft, not a style to copy',async()=>{
 const s=await studio(),{controls,standard}=await s.call('read_timeline')
 for(const k of ['surface','focus','material','type','colour','motion','restraint','tell'])assert.ok(controls.craft[k],k)
 assert.doesNotMatch(JSON.stringify(controls.craft),/#[0-9a-f]{6}|always use/i)
 assert.match(standard.workflow,/ARAH RUPA/)
})
