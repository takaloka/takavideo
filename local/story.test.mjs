// Understanding comes first: the AI divides the talk by meaning, in its own
// words, and those notes follow the speech through every later edit.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import app from '../worker/index.js'
import {memoryBucket} from './bucket.mjs'
import {toolCaller} from './orchestra.mjs'

const say=(text,from,step=.4)=>text.split(' ').map((w,i)=>[+(from+i*step).toFixed(2),+(from+i*step+.35).toFixed(2),w])
const words=[...say('Tiap bulan gaji saya habis.',0),...say('Padahal rasanya tidak beli apa-apa.',3.5),...say('Lalu saya catat semuanya.',8)]
const project=()=>({ar:'16:9',markers:[],tracks:[{k:'video',m:false}],clips:[{type:'media',id:'c1',name:'bicara',src:'m1',start:0,dur:12,in:0,track:0}],
 media:{m1:{name:'bicara.mp4',key:'k1',kind:'vid',dur:20,words},m2:{name:'struk.mp4',key:'k2',kind:'vid',dur:9}}})
async function studio(p=project()){
 const env={BUCKET:memoryBucket(),STUDIO_LOCAL_USER:'uji'}
 const put=async(project,revision)=>{const r=await app.fetch(new Request('https://studio/project',{method:'POST',headers:{'x-studio':'1'},body:JSON.stringify({project,revision})}),env);assert.equal(r.status,200)}
 await put(p,'0')
 const raw=toolCaller(env)
 const call=async(n,a={})=>{const r=await raw(n,a);if(r.isError)throw Error(r.content[0].text);return JSON.parse(r.content[0].text)}
 const map=()=>call('story_map'),read=()=>call('read_timeline')
 const save=async x=>call('save_story',{version:(await map()).version,...x})
 const steps=async list=>call('edit_clips',{revision:(await read()).revision,steps:list})
 return {env,put,call,map,read,save,steps}
}
const idea={see:'Struk jatuh satu per satu di belakangnya',why:'Pengeluaran kecil terasa menumpuk',instead:'Grafik batang, terlalu dingin untuk keluhan pribadi'}
const habis={start:0,end:2.5,says:'Gajinya selalu habis tanpa terasa',matters:'Masalah yang menahan penonton'}
const near=(a,b)=>assert.ok(Math.abs(a-b)<.06,a+' vs '+b)

test('the talk is readable as lines with pace, pauses and what is on screen',async()=>{
 const s=await studio()
 await s.steps([{op:'compose',layers:[{src:'m2',time:3.6,end:5},{text:'KOSONG',time:4,end:5}]}])
 const m=await s.map()
 assert.deepEqual(m.lines.map(l=>l.text),['Tiap bulan gaji saya habis.','Padahal rasanya tidak beli apa-apa.','Lalu saya catat semuanya.'])
 near(m.lines[0].pause,1.55);assert.ok(m.lines[0].wordsPerSecond>2)
 assert.deepEqual(m.lines[0].shown,[])
 assert.deepEqual(m.lines[1].shown.map(x=>x.what).sort(),['KOSONG','struk.mp4'])
 assert.deepEqual(m.passages,[]);assert.equal(m.unread.length,3)
})

test('meaning and ideas are saved in the AI\'s own words without touching the timeline',async()=>{
 const s=await studio(),before=(await s.read()).revision
 await s.save({about:{point:'Uang habis karena hal kecil',look:'Kertas, bayangan, hangat'},passages:[{...habis,feeling:'pasrah',hard:'Uang keluar tanpa terasa',idea}]})
 const m=await s.map(),p=m.passages[0]
 assert.equal((await s.read()).revision,before)
 assert.equal(m.about.look,'Kertas, bayangan, hangat')
 assert.deepEqual([p.says,p.feeling,p.idea.see,p.state],[habis.says,'pasrah',idea.see,'same'])
 assert.equal(p.quote,'Tiap bulan gaji saya habis.');near(p.start,0);near(p.end,1.95)
 assert.deepEqual(m.unread.map(l=>l.text),['Padahal rasanya tidak beli apa-apa.','Lalu saya catat semuanya.'])
 assert.deepEqual(m.withoutIdea,[])
})

test('notes follow the words when the edit moves them',async()=>{
 const s=await studio()
 await s.save({passages:[habis,{start:8,end:10,says:'Mulai mencatat',matters:'Titik balik'}]})
 await s.steps([{op:'remove_range',time:2.5,end:3.4}])
 let [a,b]=(await s.map()).passages
 near(a.start,0);near(b.start,7.1);assert.equal(b.state,'same')
 await s.steps([{op:'remove_range',time:0,end:2}])
 // What is left on the timeline comes first.
 ;[b,a]=(await s.map()).passages
 assert.equal(a.state,'gone');near(b.start,5.1)
})

test('a passage whose words were trimmed or corrected asks to be read again',async()=>{
 const s=await studio()
 await s.save({passages:[habis]})
 await s.call('correct_transcript',{revision:(await s.read()).revision,src:'m1',words:words.map(([start,end,text])=>({start,end,text:text==='gaji'?'uang':text}))})
 const p=(await s.map()).passages[0]
 assert.equal(p.state,'changed');assert.match(p.now,/uang/)
 await s.save({passages:[{...habis,id:p.id}]})
 assert.equal((await s.map()).passages.length,1);assert.equal((await s.map()).passages[0].state,'same')
})

test('a quote replayed as an opening is found in both places',async()=>{
 const s=await studio()
 await s.save({passages:[{start:8,end:10,says:'Mulai mencatat',matters:'Titik balik'}]})
 await s.steps([{op:'compose',layers:[{src:'m1',in:7.9,time:13,end:15.5,settings:{vol:1}}]}])
 const p=(await s.map()).passages[0]
 assert.equal(p.state,'same');near(p.start,8);near(p.also[0].start,13.1)
})

test('a stretch without speech can be understood too',async()=>{
 const p=project();p.clips=[{type:'media',id:'c1',name:'struk',src:'m2',start:0,dur:8,in:0,track:0}]
 const s=await studio(p)
 await s.save({passages:[{start:2,end:5,says:'Tangan meremas struk',matters:'Emosi tanpa kata'}]})
 await s.steps([{op:'remove_range',time:0,end:1}])
 const m=await s.map();near(m.passages[0].start,1);near(m.passages[0].end,4);assert.equal(m.passages[0].state,'same')
 assert.deepEqual(m.needTranscript,['m2'])
})

test('another project does not inherit the notes',async()=>{
 const s=await studio();await s.save({about:{point:'x'},passages:[habis]})
 const other=project();other.media.m1.key='lain'
 await s.put(other,(await s.read()).revision)
 const m=await s.map()
 assert.deepEqual([m.passages,m.about],[[],{}])
})

test('an idea needs a reason and a rejected alternative, and says which passage is wrong',async()=>{
 const s=await studio()
 for(const [x,why] of [
  [{passages:[habis,{...habis,says:''}]},/Bagian 2.*says/],
  [{passages:[{...habis,idea:{see:'b-roll'}}]},/Bagian 1.*why/],
  [{passages:[{...habis,idea:{...idea,gaya:'x'}}]},/Bagian 1.*gaya/],
  [{passages:[{...habis,start:5,end:4}]},/Bagian 1.*end/],
  [{passages:[{...habis,start:50,end:60}]},/Bagian 1.*tidak ada/],
  [{about:{gaya:'x'}},/gaya/],[{},/passages/]])await assert.rejects(s.save(x),why)
 assert.deepEqual((await s.map()).passages,[])
 await s.save({passages:[habis]})
 assert.deepEqual((await s.map()).withoutIdea,['p1'])
})

test('two writers cannot overwrite each other, and notes can be removed',async()=>{
 const s=await studio(),{version}=await s.map()
 await s.call('save_story',{version,passages:[habis]})
 await assert.rejects(s.call('save_story',{version,passages:[habis]}),/story_map/)
 await s.save({remove:['p1']});assert.deepEqual((await s.map()).passages,[])
})

test('every property in the panel is explained to the AI',async()=>{
 const s=await studio(),{abilities}=(await s.read()).controls
 const src=async f=>readFile(new URL('../'+f,import.meta.url),'utf8')
 const html=await src('updated.html'),panel=(await Promise.all(['inspector.js','colorPanel.js','curvePanel.js','stab.js'].map(src))).join('\n')
 const names=(text,re)=>[...text.matchAll(re)].map(m=>m[1])
 const list=(id,re)=>names(html.match(new RegExp('const '+id+'=([\\s\\S]*?);'))[1],re)
 const same=(got,want,what)=>assert.deepEqual(Object.keys(got).sort(),[...new Set(want)].sort(),what)
 // Names come from catalog.js, the one list the editor, server and tool text read.
 const CATALOG=Function((await src('catalog.js'))+';return CATALOG')()
 same(abilities.effects,CATALOG.effects,'effects')
 same(abilities.transitions,CATALOG.transitions,'transitions')
 same(abilities.blends,list('BL',/\['([^']+)'/g).filter(Boolean),'blends')
 same(abilities.masks,html.match(/const MK=\{([^}]*)\}/)[1].split(',').map(x=>x.split(':')[0]),'masks')
 // Whatever the panel writes on a clip, minus what the timeline itself holds.
 const inner=['keys','start','dur','in','name','g','type','track','src','grades','wordTimes','id','autoCaption','frozen']
 const written=[...names(panel,/\bc\.(\w+)(?:\?\?)?=(?!=)/g),...names(panel,/keyed\(\w+,'[^']*'(?:\+\w+\.toUpperCase\(\))?,'(\w+)'/g)].filter(k=>!inner.includes(k))
 assert.ok(written.length>20)
 // Everything the AI itself may set, so neither list can grow alone.
 written.push(...(await src('ai.js')).match(/const fields='([^']+)'/)[1].split(' ').filter(k=>!inner.includes(k)),...(await src('ai.js')).match(/const maskFields=\[([^\]]+)\]/)[1].replace(/'/g,'').split(','))
 const missing=[...new Set(written)].filter(k=>!abilities.properties[k])
 assert.deepEqual(missing,[])
 for(const v of Object.values(abilities).flatMap(x=>typeof x==='object'?Object.values(x):[]))assert.ok(v.length>12,v)
})

test('chat models and the orchestra both start from understanding',async()=>{
 const s=await studio()
 const r=await (await app.fetch(new Request('https://studio/mcp',{method:'POST',body:JSON.stringify({id:1,method:'initialize',params:{}})}),s.env)).json()
 const text=r.result.instructions
 assert.ok(text.indexOf('story_map')>=0&&text.indexOf('story_map')<text.indexOf('compose')&&text.indexOf('compose')<text.indexOf('review_frames'))
 const {roles}=await s.call('agent_board')
 for(const k of ['analyst','director'])assert.ok(roles[k].tools.includes('save_story'),k)
 for(const k of ['editor','sound','graphics','qc'])assert.ok(roles[k].tools.includes('story_map'),k)
})

test('the AI may name its own passages',async()=>{
 const s=await studio()
 await s.save({passages:[{...habis,id:'habis'}]});await s.save({passages:[{...habis,id:'habis',says:'baru'}]})
 assert.deepEqual((await s.map()).passages.map(p=>[p.id,p.says]),[['habis','baru']])
 await assert.rejects(s.save({passages:[{...habis,id:'a b'}]}),/id/)
})

test('two accents in one caption are explained',async()=>{
 const s=await studio()
 await assert.rejects(s.call('edit_dialogue',{revision:(await s.read()).revision,cuts:[],subtitles:true,motion:{style:'auto',accents:[{word:0,style:'Punch'},{word:1,style:'Punch'}]}}),/satu aksen/i)
})

test('stretches with sound but no words are named, so a lost sentence is not mistaken for silence',async()=>{
 const s=await studio(),m=await s.map()
 // Words end near 9.6 s and the clip runs to 12: too short to mention.
 assert.deepEqual(m.unheard,[])
 const p=project();p.clips[0].dur=18
 const long=await (await studio(p)).map()
 assert.equal(long.unheard.length,1)
 near(long.unheard[0].start,9.55);near(long.unheard[0].end,18);assert.equal(long.unheard[0].src,'m1')
 // Without any transcript there is nothing to compare with; needTranscript covers that.
 const q=project();delete q.media.m1.words
 const none=await (await studio(q)).map()
 assert.deepEqual(none.unheard,[]);assert.deepEqual(none.needTranscript,['m1'])
})
