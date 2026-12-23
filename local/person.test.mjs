import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import app from '../worker/index.js'
import {memoryBucket} from './bucket.mjs'
import {toolCaller} from './orchestra.mjs'

const M=new Function(readFileSync('personMath.js','utf8')+';return {packMatte,unpackMatte,mainPeople,steadyMatte,matteIndex,matteCovers,matteAdd,personRanges}')()
const v=(k,kind='vid')=>({name:k+(kind==='img'?'.jpg':'.mp4'),key:k,kind,dur:kind==='img'?0:20})
async function studio(){
 const env={BUCKET:memoryBucket(),STUDIO_LOCAL_USER:'uji'},call=toolCaller(env)
 const project={ar:'9:16',markers:[],tracks:[{k:'video',m:false},{k:'audio',m:false}],media:{m1:v('m1'),m2:v('m2','img'),m3:v('m3','aud')},
  clips:[{type:'media',id:'c1',src:'m1',name:'bicara',start:0,dur:10,in:2,track:0,vol:1},{type:'media',id:'c2',src:'m3',name:'musik',start:0,dur:10,in:0,track:1,vol:1}]}
 const r=await app.fetch(new Request('https://studio/project',{method:'POST',headers:{'x-studio':'1'},body:JSON.stringify({project,revision:'0'})}),env)
 assert.equal(r.status,200)
 const read=async()=>JSON.parse((await call('read_timeline',{})).content[0].text)
 return {env,call,read,edit:async steps=>call('edit_clips',{revision:(await read()).revision,steps})}
}

test('a matte survives packing, and stays small',()=>{
 const w=288,h=512,a=new Uint8Array(w*h)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const d=Math.hypot(x-144,y-300)-110;a[y*w+x]=Math.max(0,Math.min(15,Math.round(8-d*2)))}
 const packed=M.packMatte(a),back=M.unpackMatte(packed,w*h)
 assert.deepEqual(back,a)
 assert.ok(packed.length<8000,'bytes: '+packed.length)
 for(const flat of [0,15])assert.deepEqual(M.unpackMatte(M.packMatte(new Uint8Array(1e5).fill(flat)),1e5),new Uint8Array(1e5).fill(flat))
})
test('small strangers at the edge are dropped, a second person of similar size stays',()=>{
 const w=40,h=20,a=new Float32Array(w*h),box=(x0,x1,y0,y1)=>{for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)a[y*w+x]=1}
 box(2,12,2,18);box(16,24,4,18);box(37,40,15,18)
 const out=M.mainPeople(a,w,h)
 assert.equal(out[5*w+5],1);assert.equal(out[8*w+20],1);assert.equal(out[16*w+38],0)
})
test('a still edge is steadied, a moving hand is not smeared',()=>{
 const out=M.steadyMatte(Float32Array.of(.6,1,0),Float32Array.of(.5,0,1))
 assert.ok(out[0]>.5&&out[0]<.6);assert.equal(out[1],1);assert.equal(out[2],0)
})
test('mattes are found by source time and never borrowed from another moment',()=>{
 const m={times:[],rows:[],done:[]}
 for(const t of [1.0667,1,1.0333,1.1])M.matteAdd(m,t,t)
 assert.deepEqual(m.times,[1,1.0333,1.0667,1.1])
 assert.equal(m.rows[M.matteIndex(m,1.05)],1.0333)
 assert.equal(m.rows[M.matteIndex(m,1)],1)
 assert.equal(M.matteIndex(m,3),-1);assert.equal(M.matteIndex(m,.5),-1)
 m.done.push([1,4]);assert.equal(m.rows[M.matteIndex(m,3)],1.1)
 assert.equal(M.matteCovers(m,1.2,3.9),true);assert.equal(M.matteCovers(m,.5,2),false)
})
test('copies of one shot are cut out once',()=>{
 const media={m1:{key:'a',kind:'vid',dur:20},m2:{key:'b',kind:'img'}}
 const c=(id,src,at,dur,x)=>({id,type:'media',src,in:at,dur,person:true,...x})
 const span=c=>c.dur*(c.sp||1)
 const rows=M.personRanges([c('c1','m1',2,4),c('c2','m1',5,3),c('c3','m1',12,2,{sp:2}),c('c4','m2',0,3),c('c5','m1',0,20,{person:false})],media,span)
 assert.deepEqual(rows.map(r=>[r.key,r.from,r.to]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:a[1]-b[1]),[['a',2,8],['a',12,16],['b',0,0]])
})
test('the AI can put something between the speaker and the room',async()=>{
 const {edit,read}=await studio()
 const r=await edit([{op:'compose',layers:[{ref:'kata',text:'LUBANG',time:1,end:4},{ref:'orang',copy:'c1',time:1,end:4,settings:{person:true}},{src:'m2',time:5,end:6,settings:{person:true}}]}])
 assert.ok(!r.isError,r.content[0].text)
 const {clips}=(await read()).project,who=clips.filter(c=>c.person)
 assert.equal(who.length,2);assert.ok(who.find(c=>c.src==='m1').track<clips.find(c=>c.type==='text').track)
 assert.ok(!(await edit([{op:'set',id:who[0].id,settings:{person:false}}])).isError)
 assert.equal((await read()).project.clips.find(c=>c.id===who[0].id).person,undefined)
})
test('the room can be kept without its people, from the same mattes',async()=>{
 const {edit,read}=await studio()
 const r=await edit([{op:'set',id:'c1',settings:{person:'hide'}},{op:'compose',layers:[{copy:'c1',time:1,end:4,settings:{person:true}}]}])
 assert.ok(!r.isError,r.content[0].text)
 assert.deepEqual((await read()).project.clips.filter(c=>c.src==='m1').map(c=>c.person).sort(),['hide',true])
 const media={m1:{key:'a',kind:'vid',dur:20}},c=person=>({type:'media',src:'m1',in:0,dur:5,person})
 assert.equal(M.personRanges([c(true),c('hide')],media,c=>c.dur).length,1)
})
test('person is refused where there is no picture of one',async()=>{
 const {edit}=await studio()
 for(const [step,why] of [
  [{op:'set',id:'c2',settings:{person:true}},/video atau gambar/],
  [{op:'set',id:'c1',settings:{person:'ya'}},/true, false atau hide/],
  [{op:'compose',layers:[{text:'a',time:1,end:2,settings:{person:true}}]},/video atau gambar/]
 ]){const r=await edit([step]);assert.ok(r.isError);assert.match(r.content[0].text,why)}
})
test('the AI knows what person can and cannot do',async()=>{
 const {read}=await studio(),{controls}=await read()
 assert.match(controls.abilities.properties.person,/ragged/);assert.doesNotMatch(controls.abilities.reach,/do not cut out/)
 assert.match(controls.compose,/person:true/)
})
test('the cut-out worker is served with only the sources it needs',async()=>{
 const r=await app.fetch(new Request('https://studio/person-worker.js'),{BUCKET:memoryBucket()})
 assert.equal(r.status,200);const csp=r.headers.get('content-security-policy'),code=await r.text()
 assert.match(csp,/default-src 'none'/);assert.match(csp,/connect-src[^;]*storage\.googleapis\.com/)
 assert.match(code,/function mainPeople/);assert.match(code,/c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0/)
})
