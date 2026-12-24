// Free composition: the AI stacks any layers, at any time, with every setting
// the property panel offers. Nothing here names a style; tests cover abilities.
import test from 'node:test'
import assert from 'node:assert/strict'
import app from '../worker/index.js'
import {memoryBucket} from './bucket.mjs'
import {toolCaller} from './orchestra.mjs'
import {readFileSync} from 'node:fs'

const talk=(id,extra={})=>({type:'media',id,name:'bicara',src:'m1',start:0,dur:20,in:0,track:0,vol:1,...extra})
const project=(extra={})=>({ar:'16:9',markers:[],tracks:[{k:'video',m:false}],clips:[talk('c1')],
 media:{m1:{name:'bicara.mp4',key:'k1',kind:'vid',dur:30},m2:{name:'kota.mp4',key:'k2',kind:'vid',dur:12},
  m3:{name:'struk.jpg',key:'k3',kind:'img',dur:0},m4:{name:'lagu.mp3',key:'k4',kind:'aud',dur:60}},...extra})
async function studio(p=project()){
 const env={BUCKET:memoryBucket(),STUDIO_LOCAL_USER:'uji'}
 const post=await app.fetch(new Request('https://studio/project',{method:'POST',headers:{'x-studio':'1'},body:JSON.stringify({project:p,revision:'0'})}),env)
 assert.equal(post.status,200)
 const raw=toolCaller(env)
 const call=async(n,a)=>{const r=await raw(n,a);if(r.isError)throw Error(r.content[0].text);return JSON.parse(r.content[0].text)}
 const read=()=>call('read_timeline',{})
 const steps=async(list,dryRun)=>call('edit_clips',{revision:(await read()).revision,steps:list,...(dryRun===undefined?{}:{dryRun})})
 const compose=(layers,dryRun)=>steps([{op:'compose',layers}],dryRun)
 const clips=async()=>(await read()).project.clips
 // A layer the test placed, by its ref.
 const made=async(result,ref)=>(await clips()).find(c=>c.id===result.changes.layers.find(l=>l.ref===ref).id)
 return {read,steps,compose,clips,made,call}
}
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,a+' vs '+b)
const apart=clips=>{for(const a of clips)for(const b of clips)if(a!==b&&a.track===b.track)assert.ok(a.start+a.dur<=b.start+1e-6||b.start+b.dur<=a.start+1e-6,a.id+' overlaps '+b.id)}

test('one layer goes over the speaker without touching the speaker or its sound',async()=>{
 const s=await studio(),r=await s.compose([{ref:'kota',src:'m2',in:3,time:4,end:7}])
 const c=await s.made(r,'kota'),a=(await s.clips()).find(x=>x.id==='c1')
 assert.deepEqual([c.start,c.dur,c.in,c.vol],[4,3,3,0])
 assert.ok(c.track<a.track)
 const {track,...rest}=a,{track:_,...was}=talk('c1')
 assert.deepEqual(rest,was)
})

test('layers stack in the order they are listed, over and under named clips',async()=>{
 const s=await studio()
 const r=await s.compose([
  {ref:'latar',src:'m2',time:2,end:6,under:'c1'},
  {ref:'depan',src:'m3',time:2,end:6},
  {ref:'atas',src:'m3',time:3,end:5},
  {ref:'tengah',src:'m3',time:2,end:6,under:'depan'}])
 const t=Object.fromEntries(await Promise.all(['latar','depan','atas','tengah'].map(async k=>[k,(await s.made(r,k)).track])))
 const a=(await s.clips()).find(x=>x.id==='c1').track
 assert.ok(t.atas<t.depan&&t.depan<t.tengah&&t.tengah<a&&a<t.latar,JSON.stringify([t,a]))
 apart(await s.clips())
})

test('a layer over a buried clip stays under what already covers it',async()=>{
 const s=await studio(project({tracks:[{k:'text',m:false},{k:'video',m:false}],clips:[talk('c1',{track:1}),{type:'text',id:'c9',name:'Judul',start:0,dur:5,in:0,track:0}]}))
 const r=await s.compose([{ref:'x',src:'m3',time:1,end:3,over:'c1'}]),clips=await s.clips()
 const at=id=>clips.find(c=>c.id===id).track
 assert.ok(at('c9')<(await s.made(r,'x')).track&&(await s.made(r,'x')).track<at('c1'))
})

test('back-to-back layers share a lane so a transition can join them',async()=>{
 const s=await studio()
 const r=await s.compose([{ref:'a',src:'m2',time:1,end:3,settings:{tr:{n:'Whip',d:.3}}},{ref:'b',src:'m3',time:3,end:5}])
 assert.equal((await s.made(r,'a')).track,(await s.made(r,'b')).track)
 assert.equal((await s.read()).project.tracks.length,2)
 assert.ok(!r.qcDelta.introduced.some(x=>x.reason.includes('Transisi')))
})

test('layers never join a muted lane or a lane of another kind',async()=>{
 const s=await studio(project({tracks:[{k:'video',m:true},{k:'video',m:false}],clips:[talk('c1',{track:1})]}))
 const r=await s.compose([{ref:'a',src:'m3',time:1,end:2},{ref:'t',text:'halo',time:3,end:4}]),p=(await s.read()).project
 for(const k of ['a','t'])assert.equal(p.tracks[(await s.made(r,k)).track].m,false)
 assert.equal(p.tracks[(await s.made(r,'t')).track].k,'text')
})

test('a layer takes every panel setting and its own keyframes at once',async()=>{
 const s=await studio()
 const r=await s.compose([{ref:'x',src:'m2',in:1,time:4,end:8,
  settings:{mask:'rrect',mf:.2,radius:.4,crop:{l:.1},adj:{ct:.2,vignette:.3},wheels:{sh:{x:.1,y:-.2,l:0}},flt:'film',bl:'screen',flip:true,ain:'geser',ainDur:.4,ck:{c:'#00b140',t:.4},y:.3},
  keyframes:[{property:'zm',time:4,value:.4},{property:'zm',time:8,value:.6,easing:'out'},{property:'ms',time:4,value:.2},{property:'ms',time:5,value:1}]}])
 const c=await s.made(r,'x')
 assert.equal(c.mask,'rrect');assert.equal(c.adj.vignette,.3);assert.equal(c.wheels.sh.y,-.2);assert.equal(c.flip,true);assert.equal(c.ck.c,'#00b140')
 assert.deepEqual(c.keys.zm.map(k=>k[1]),[.4,.6]);assert.equal(c.keys.zm[1][2],'out');assert.equal(c.keys.ms.length,2)
 assert.deepEqual([c.start,c.dur],[4,4])
})

test('time and end stay put when a layer changes speed',async()=>{
 const s=await studio()
 const r=await s.compose([{ref:'cepat',src:'m2',in:2,time:1,end:4,settings:{sp:2}},{ref:'kurva',src:'m2',time:5,end:8,settings:{curve:{name:'Custom',points:[1,2,.5,2,1]}}}])
 const a=await s.made(r,'cepat'),b=await s.made(r,'kurva')
 near(a.dur,3);assert.equal(a.sp,2);assert.equal(a.in,2)
 near(b.dur,3);assert.deepEqual(b.curve.points,[1,2,.5,2,1])
})

test('part of the speaker can be lifted onto its own layer, in sync and silent',async()=>{
 const s=await studio(project({clips:[talk('c1',{in:5,flt:'hangat',fadeIn:1,keys:{vol:[[0,1,'linear'],[.5,.4,'linear']]}})]}))
 const r=await s.compose([{ref:'penuh',src:'m2',time:4,end:9},{ref:'wajah',copy:'c1',time:4,end:9,settings:{mask:'circle',ms:.5,zm:.4,x:.85,y:.8}}])
 const c=await s.made(r,'wajah')
 assert.deepEqual([c.start,c.dur,c.in,c.vol,c.flt,c.mask],[4,5,9,0,'hangat','circle'])
 assert.equal(c.keys?.vol,undefined);assert.equal(c.fadeIn,undefined)
 assert.ok(c.track<(await s.made(r,'penuh')).track)
 const a=(await s.clips()).find(x=>x.id==='c1');assert.equal(a.dur,20);assert.equal(a.keys.vol.length,2)
})

test('text, effects, graphics, music and sound effects belong to the same idea',async()=>{
 const s=await studio()
 const g={v:1,concept:'habis',place:'over',layers:[{id:'l1',shape:'ring',size:.5,behave:[{kind:'draw',from:{frac:0},to:{frac:.5}}]}]}
 const r=await s.compose([
  {ref:'g',graphic:g,time:1,end:4},
  {ref:'t',text:'Ke mana gajinya?',preset:'Kutipan',time:1,end:4,settings:{motion:'Punch',col:'#ff0000'}},
  {ref:'e',effect:'Denyut',time:2,end:3,settings:{tune:{amt:20}}},
  {ref:'s',sfx:'whoosh',time:1},
  {ref:'m',src:'m4',in:10,time:0,end:20,settings:{fadeOut:2},keyframes:[{property:'vol',time:0,value:.6},{property:'vol',time:1,value:.15}]}])
 const p=(await s.read()).project,get=k=>s.made(r,k)
 assert.equal((await get('g')).g.concept,'habis')
 const t=await get('t');assert.equal(t.name,'Ke mana gajinya?');assert.equal(t.col,'#ff0000');assert.equal(t.motion,'Punch');assert.ok(t.ff)
 assert.equal((await get('e')).tune.amt,20)
 const w=await get('s');assert.equal(p.media[w.src].key.startsWith('sfx'),true);assert.equal(w.vol,1);near(w.dur,p.media[w.src].dur)
 const m=await get('m');assert.equal(m.keys.vol.length,2);assert.equal(m.in,10)
 for(const [k,kind] of [['t','text'],['e','fx'],['s','audio'],['m','audio'],['g','video']])assert.equal(p.tracks[(await get(k)).track].k,kind)
 apart(p.clips)
})

test('the same sound effect is registered once',async()=>{
 const s=await studio(),before=Object.keys((await s.read()).project.media).length
 await s.compose([{sfx:'pop',time:1},{sfx:'pop',time:3}])
 await s.compose([{sfx:'pop',time:5}])
 assert.equal(Object.keys((await s.read()).project.media).length,before+1)
})

test('graphics accept the picture, colour and animation settings the panel shows',async()=>{
 const s=await studio()
 const g={v:1,concept:'x',place:'full',layers:[{id:'l1',shape:'dot'}]}
 const r=await s.compose([{ref:'g',graphic:g,time:1,end:4,settings:{mask:'circle',op:.8,adj:{br:.1},ain:'fade'},keyframes:[{property:'rot',time:1,value:0},{property:'rot',time:4,value:20}]}])
 const c=await s.made(r,'g');assert.equal(c.mask,'circle');assert.equal(c.keys.rot[1][1],20)
 await s.steps([{op:'set',id:c.id,settings:{x:.3,keyframe:{action:'upsert',property:'zm',time:2,value:1.2}}}])
 assert.equal((await s.made(r,'g')).x,.3)
 await assert.rejects(s.steps([{op:'set',id:c.id,settings:{vol:.5}}]),/audio/)
})

test('later steps can address a layer by its ref',async()=>{
 const s=await studio()
 const r=await s.steps([{op:'compose',layers:[{ref:'k',src:'m2',time:1,end:4}]},{op:'set',id:'k',settings:{op:.5}},{op:'compose',layers:[{ref:'j',src:'m3',time:1,end:4,under:'k'}]}])
 assert.equal((await s.made(r,'k')).op,.5)
 assert.ok((await s.made(r,'k')).track<(await s.made(r,'j')).track)
 for(const l of r.changes.layers)assert.equal((await s.clips()).find(c=>c.id===l.id).track,l.track)
})

test('a simulation returns the same layers and saves nothing',async()=>{
 const s=await studio(),layers=[{ref:'k',src:'m2',time:1,end:4}]
 const dry=await s.compose(layers,true)
 assert.equal(dry.saved,false);assert.equal((await s.clips()).length,1)
 assert.deepEqual((await s.compose(layers)).changes.layers,dry.changes.layers)
})

test('mistakes say which layer is wrong and how to fix it, and change nothing',async()=>{
 const s=await studio(),ok={src:'m2',time:1,end:4}
 for(const [layers,why] of [
  [[],/lapisan/],
  [[ok,{src:'m99',time:1,end:2}],/Lapisan 2.*m99/],
  [[{src:'m2',in:10,time:1,end:9}],/Lapisan 1.*2 detik/],
  [[{src:'m2',in:4,time:1,end:7,settings:{sp:2}}],/Lapisan 1.*4 detik/],
  [[{src:'m2',text:'x',time:1,end:2}],/Lapisan 1.*satu/],
  [[{time:1,end:2}],/Lapisan 1.*satu/],
  [[{src:'m2',time:4,end:4}],/Lapisan 1.*end/],
  [[{...ok,over:'c77'}],/Lapisan 1.*c77/],
  [[{...ok,over:'c1',under:'c1'}],/Lapisan 1.*over/],
  [[{...ok,settings:{start:3}}],/Lapisan 1.*start/],
  [[{...ok,settings:{mask:'segitiga'}}],/Lapisan 1.*[Mm]ask/],
  [[{...ok,keyframes:[{property:'zm',time:9,value:1}]}],/Lapisan 1.*keyframe/],
  [[{copy:'c1',time:18,end:25}],/Lapisan 1.*c1/],
  [[{sfx:'tidak-ada',time:1}],/Lapisan 1.*tidak-ada/],
  [[{effect:'Ajaib',time:1,end:2}],/Lapisan 1.*Ajaib/],
  [[{text:'x',preset:'Ajaib',time:1,end:2}],/Lapisan 1.*Ajaib/],
  [[{...ok,ref:'a'},{...ok,ref:'a'}],/Lapisan 2.*a/],
  [[{...ok,ref:'c1'}],/Lapisan 1.*ref/],
  [[{...ok,warna:'merah'}],/Lapisan 1.*warna/]])await assert.rejects(s.compose(layers),why,JSON.stringify(layers))
 assert.equal((await s.clips()).length,1)
})

test('the AI is told composing exists and what its parts can do',async()=>{
 const s=await studio(),{controls}=await s.read()
 assert.match(JSON.stringify(controls.compose),/copy/)
 // Every graphic shape and behaviour, since the design document is not readable from a chat.
 for(const k of ['ring','path','orbit','spring','sweep'])assert.match(JSON.stringify(controls.graphic),new RegExp(k))
 const env={BUCKET:memoryBucket(),STUDIO_LOCAL_USER:'uji'}
 const r=await (await app.fetch(new Request('https://studio/mcp',{method:'POST',body:JSON.stringify({id:1,method:'tools/list'})}),env)).json()
 const tool=r.result.tools.find(t=>t.name==='edit_clips'),step=tool.inputSchema.properties.steps.items
 assert.ok(step.properties.op.enum.includes('compose')&&step.properties.layers)
 assert.doesNotMatch(JSON.stringify(r.result.tools),/docs\/plans/)
})

test('settings that a text or effect cannot show are refused instead of ignored',async()=>{
 const s=await studio()
 for(const settings of [{mask:'circle'},{adj:{br:.2}},{vol:.5},{crop:{l:.1}}]){
  await assert.rejects(s.compose([{text:'halo',time:1,end:3,settings}]),/Lapisan 1: \S/)
  await assert.rejects(s.compose([{effect:'Kabut',time:1,end:3,settings}]),/Lapisan 1: \S/)
 }
 await assert.rejects(s.compose([{effect:'Kabut',time:1,end:3,settings:{rot:10}}]),/rot/)
 await s.compose([{text:'halo',time:1,end:3,settings:{op:.5,x:.3}}])
})

// What three AI editors ran into on their first real cuts.
test('text placed by the AI keeps its place among the layers',async()=>{
 const s=await studio()
 const r=await s.compose([{ref:'t',text:'di belakang',time:1,end:4,under:'c1'},{ref:'k',src:'m3',time:1,end:4}])
 assert.equal((await s.made(r,'t')).layered,true)
 await assert.rejects(s.compose([{src:'m3',time:5,end:6,settings:{layered:true}}]),/layered/)
})

test('many layers stay on few lanes and rebuilding leaves none behind',async()=>{
 const s=await studio()
 const r=await s.compose(Array.from({length:12},(_,i)=>({src:'m3',time:i%6,end:i%6+1,ref:'r'+i})))
 apart(await s.clips())
 assert.equal((await s.read()).project.tracks.length,3)
 // The second round still sits in front of the first.
 for(let i=0;i<6;i++)assert.ok((await s.made(r,'r'+(i+6))).track<(await s.made(r,'r'+i)).track)
 await s.steps(r.changes.layers.map(l=>({op:'delete',id:l.id})))
 const p=(await s.read()).project
 assert.equal(p.tracks.length,1);assert.equal(p.clips[0].track,0)
})

test('lanes the user keeps empty or muted are left alone',async()=>{
 const s=await studio(project({tracks:[{k:'text',m:false},{k:'video',m:false},{k:'audio',m:true}],clips:[talk('c1',{track:1})]}))
 const r=await s.compose([{ref:'a',src:'m3',time:1,end:2}])
 await s.steps([{op:'delete',id:r.changes.layers[0].id}])
 assert.deepEqual((await s.read()).project.tracks.map(t=>t.k),['text','video','audio'])
})

test('a refused value names the setting, its limits and the step',async()=>{
 const s=await studio(),ok={src:'m2',time:1,end:4},g=l=>({v:1,concept:'x',place:'over',layers:l})
 for(const [layer,why] of [
  [{...ok,settings:{y:3}},/y harus -1–2/],[{...ok,settings:{crop:{l:.467}}},/crop\.l harus 0–0\.45/],[{text:'x',time:1,end:2,settings:{sz:1.05}},/sz harus/],
  [{...ok,settings:{adj:{br:4}}},/br harus/],[{...ok,keyframes:[{property:'zm',time:1,value:9}]},/zm harus/],[{effect:'Zoom',time:1,end:2,settings:{tune:{amt:900}}},/amt harus/],
  [{graphic:g([{id:'m0',shape:'dot'}]),time:1,end:4},/l1/],
  [{graphic:g([1,2,3,4].map(i=>({id:'l'+i,shape:'dot',ink:'accent'}))),time:1,end:4},/accent/],
  [{graphic:g([{id:'l1',shape:'text',text:'satu dua tiga empat'}]),time:1,end:2.2},/1\.8 detik/],
  [{graphic:g([{id:'l1',shape:'dot',at:[4,0]}]),time:1,end:4},/l1/]])await assert.rejects(s.compose([layer]),why)
 await assert.rejects(s.steps([{op:'compose',layers:[ok]},{op:'compose',layers:[{...ok,src:'m9'}]}]),/Langkah 2.*Lapisan 1/)
})

test('a copy may end where the clip visibly ends',async()=>{
 const s=await studio(project({clips:[talk('c1',{dur:12.666667})]}))
 const c=await s.made(await s.compose([{ref:'x',copy:'c1',time:10,end:12.67}]),'x')
 near(c.start+c.dur,12.666667)
})

test('tidying the lanes keeps text where it was placed among the layers',()=>{
 const html=readFileSync('updated.html','utf8'),from=html.indexOf('function organize(){'),S={
  tracks:[{k:'video',m:false},{k:'text',m:true},{k:'video',m:false},{k:'audio',m:false},{k:'text',m:false},{k:'fx',m:false}],
  clips:[{id:'c1',type:'media',src:'v',track:0,start:0,dur:5},{id:'c2',type:'text',layered:true,name:'di belakang',track:1,start:0,dur:5},{id:'c3',type:'media',src:'v',track:2,start:0,dur:5},
   {id:'c4',type:'media',src:'a',track:3,start:0,dur:5},{id:'c5',type:'text',name:'subtitle',track:4,start:0,dur:5},{id:'c6',type:'fx',name:'Kilat',track:5,start:0,dur:1}]}
 const tidy=new Function('S','TR','clamp','kindOf','KORD',html.slice(from,html.indexOf('/* transitions sit on the cut',from))+';return organize')(S,[],Math.min,c=>c.type==='media'?(c.src==='a'?'audio':'video'):c.type,['text','fx','video','audio'])
 tidy()
 const lane=id=>S.clips.find(c=>c.id===id).track
 assert.deepEqual(['c5','c6','c1','c2','c3','c4'].map(lane),[0,1,2,3,4,5])
 assert.deepEqual(S.tracks.map(t=>t.k),['text','fx','video','text','video','audio'])
 assert.equal(S.tracks[3].m,true)
 // Doing it again changes nothing.
 const before=JSON.stringify(S);tidy();assert.equal(JSON.stringify(S),before)
})

test('text turns and fades with keyframes, like any other layer',async()=>{
 const s=await studio(),r=await s.compose([{ref:'kata',text:'Jatuh',time:2,end:4,settings:{rot:-8},keyframes:[{property:'op',time:2,value:0},{property:'op',time:3,value:1}]}])
 const c=await s.made(r,'kata')
 assert.equal(c.rot,-8);assert.equal(c.keys.op.length,2)
 await s.steps([{op:'set',id:c.id,settings:{rot:null}},{op:'set',id:c.id,settings:{keyframe:{action:'upsert',property:'rot',time:3.5,value:90}}}])
 assert.equal((await s.clips()).find(x=>x.id===c.id).keys.rot[0][1],90)
 await assert.rejects(s.compose([{text:'A',time:1,end:2,settings:{mask:'circle'}}]),/mask.*video, gambar, atau grafik/)
 await assert.rejects(s.steps([{op:'set',id:c.id,settings:{keyframe:{action:'upsert',property:'op',time:9,value:1}}}]),/9.*Jatuh.*2.*4/)
})

test('a keyframe on the very edge of a clip is not refused for a rounding error',async()=>{
 const s=await studio(project({clips:[talk('c1',{start:21.050000000000004,dur:4})]}))
 await s.steps([{op:'set',id:'c1',settings:{keyframe:{action:'upsert',property:'zm',time:21.05,value:1.2}}}])
 assert.equal((await s.clips())[0].keys.zm[0][0],0)
})

test('the built-in music is a layer like any other',async()=>{
 const s=await studio(),src='score:studio-lights-v1'
 const r=await s.compose([{ref:'a',src,time:0,end:6,settings:{vol:.2}},{ref:'b',src,time:6,end:10}])
 const a=await s.made(r,'a'),b=await s.made(r,'b'),p=(await s.read()).project
 assert.equal(a.src,b.src);assert.equal(p.media[a.src].key,'studio-lights-v1');assert.equal(p.media[a.src].kind,'aud');assert.equal(a.vol,.2)
 assert.equal(p.tracks[a.track].k,'audio')
 // Again later, still the same source.
 const r2=await s.compose([{ref:'d',src,time:12,end:14}]);assert.equal((await s.made(r2,'d')).src,a.src)
})

test('graphics can be solid, in any colour, and placed on the whole frame',async()=>{
 const s=await studio(),g=layers=>({v:1,concept:'kartu',place:'free',layers})
 const card={id:'l1',shape:'box',at:[.2,-.3],w:.5,h:.25,radius:.3,color:'#ff9900',shadow:.5,turn:-6}
 const r=await s.compose([{ref:'k',graphic:g([card,{id:'l2',shape:'ring',size:.2,fill:true,color:'#123456'},{id:'l3',shape:'path',points:[[0,0],[1,0],[0,1]],fill:true},{id:'l4',shape:'arc',angle:-90,span:120,fill:true}]),time:1,end:3}])
 assert.deepEqual((await s.made(r,'k')).g.layers[0],card)
 for(const [bad,why] of [[{...card,color:'red'},/color/],[{...card,w:9},/w harus/],[{...card,radius:3},/radius harus/],[{id:'l1',shape:'line',to:[1,1],fill:true},/fill/],[{id:'l1',shape:'dot',w:1},/box/]])
  await assert.rejects(s.compose([{graphic:g([bad]),time:1,end:3}]),why)
 const {controls}=await s.read()
 assert.ok(controls.graphic.shapes.includes('box')&&controls.graphic.places.includes('free'));assert.match(controls.graphic.usage,/color/)
})

test('the shadow behind letters can be set or left out',async()=>{
 const s=await studio(),r=await s.compose([{ref:'t',text:'Bersih',time:1,end:3,settings:{shadow:0}}])
 assert.equal((await s.made(r,'t')).shadow,0)
 await assert.rejects(s.compose([{text:'a',time:1,end:3,settings:{shadow:4}}]),/shadow harus 0–1/)
 await assert.rejects(s.compose([{src:'m3',time:1,end:3,settings:{shadow:0}}]),/shadow hanya untuk klip teks/)
 assert.ok((await s.read()).controls.abilities.properties.shadow)
})

test('a preview for the AI waits for the typefaces it shows',async()=>{
 const code=readFileSync('fonts.js','utf8'),from=code.indexOf('function fontsFor(')
 assert.ok(from>=0,'fontsFor')
 const asked=[],fontsFor=new Function('motionFonts','faceReady','textFont',code.slice(from,code.indexOf('\n}',from)+2)+';return fontsFor')(()=>['x','y'],async(f,c)=>{asked.push(f+(c.bold?'*':''))},k=>k)
 await fontsFor([{type:'text',ff:'anton',bold:true,start:0,dur:2},{type:'text',motion:'M',start:0,dur:2},{type:'text',ff:'jauh',start:5,dur:1},{type:'media',start:0,dur:9}],[1])
 assert.deepEqual(asked,['anton*','x','y'])
 // A font that never arrives must not hold the preview for ever.
 const slow=new Function('motionFonts','faceReady','textFont',code.slice(from,code.indexOf('\n}',from)+2)+';return fontsFor')(()=>[],()=>new Promise(()=>{}),k=>k)
 await slow([{type:'text',start:0,dur:2}],[1],20)
 const bridge=readFileSync('bridge.js','utf8')
 assert.ok(bridge.indexOf('await fontsFor(')>0&&bridge.indexOf('await fontsFor(')<bridge.indexOf("if(a==='review_frames')return"))
})

test('type can be set: weight, letter spacing, leading and line breaks',async()=>{
 const s=await studio(),r=await s.compose([{ref:'t',text:'kelasnya\nbuka',time:1,end:3,settings:{ff:'Fraunces',weight:300,spacing:-.03,leading:.95,align:'left'}}])
 const c=await s.made(r,'t')
 assert.deepEqual([c.name,c.weight,c.spacing,c.leading],['kelasnya\nbuka',300,-.03,.95])
 for(const [settings,why] of [[{weight:350},/weight harus/],[{spacing:3},/spacing harus/],[{leading:9},/leading harus/]])await assert.rejects(s.compose([{text:'a',time:1,end:3,settings}]),why)
 await assert.rejects(s.compose([{src:'m3',time:1,end:3,settings:{weight:300}}]),/weight hanya untuk klip teks/)
 const {controls}=await s.read()
 for(const k of ['weight','spacing','leading'])assert.ok(controls.abilities.properties[k],k)
 assert.match(controls.craft.type,/pair/)
})

test('text that a phone app would cover is named, with how far it is out',async()=>{
 const code=readFileSync('graphic.js','utf8'),a=code.indexOf('const G_SAFE='),b=code.indexOf('function outsideSafe(')
 assert.ok(b>0,'outsideSafe')
 const outsideSafe=new Function(code.slice(a,code.indexOf('\n}',a)+2)+'\n'+code.slice(b,code.indexOf('\n}',b)+2)+';return outsideSafe')()
 const at=(name,l,t,r,b)=>({name,l:l*1080,t:t*1920,r:r*1080,b:b*1920})
 assert.deepEqual(outsideSafe([at('Judul',.1,.2,.8,.4)],'9:16',1080,1920),[])
 assert.deepEqual(outsideSafe([at('Kelas jadi',.06,.05,.95,.16),at('subtitle\ndua',.1,.7,.6,.86)],'9:16',1080,1920),['"Kelas jadi" atas 8%, kanan 7%','"subtitle dua" bawah 7%'])
 // A hair over the line is not worth a warning.
 assert.deepEqual(outsideSafe([at('tipis',.055,.2,.8,.4)],'9:16',1080,1920),[])
 const s=await studio(),{controls}=await s.read()
 assert.deepEqual(controls.frame.safe['9:16'],{x:[.06,.88],y:[.13,.79]})
 assert.match(controls.frame.use,/b-roll/)
 assert.match(controls.craft.lockup,/one shape/)
})
