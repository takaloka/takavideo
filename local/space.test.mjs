// Depth, tilt and a camera: abilities only, nothing here names a look.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import app from '../worker/index.js'
import {memoryBucket} from './bucket.mjs'
import {toolCaller} from './orchestra.mjs'
const {spaceMatrix,spaceStill}=new Function(readFileSync('spaceMath.js','utf8')+';return {spaceMatrix,spaceStill}')()
const W=1600,H=900,rest={x:0,y:0,z:0,rx:0,ry:0}
// Where a point of the flat frame, measured from its centre, lands.
const at=(layer,cam,u,v)=>{const m=spaceMatrix({cx:0,cy:0,z:0,rx:0,ry:0,...layer},{...rest,...cam},W,H),p=[0,1,2].map(i=>m[i][0]*u+m[i][1]*v+m[i][2]);return p.slice(0,2).map(x=>x/p[2])}
const near=(a,b,e=.01)=>a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<e,a+' vs '+b))

test('at rest every layer stays exactly where it was, whatever its depth',()=>{
 for(const z of [-4,-1,0,.5,.8])near(at({z,cx:300,cy:-100},{},420,77),[420,77])
 assert.equal(spaceStill({z:.5},rest),true);assert.equal(spaceStill({z:.5},{...rest,x:10}),false);assert.equal(spaceStill({ry:5},rest),false)
})
test('a tilted layer turns about its own centre, the far edge smaller',()=>{
 near(at({cx:200,ry:50},{},200,0),[200,0])
 const right=at({ry:50},{},400,100),left=at({ry:50},{},-400,100)
 assert.ok(right[0]<-left[0]&&right[1]<left[1],'positive ry sends the right edge away')
 assert.ok(at({rx:50},{},300,-200)[0]<at({rx:50},{},300,200)[0],'positive rx leans the top away')
})
test('when the camera moves, near things pass faster than far things',()=>{
 const shift=z=>-at({z},{x:100},0,0)[0]
 assert.ok(shift(.5)>shift(0)&&shift(0)>shift(-2)&&shift(-2)>0);assert.equal(Math.round(shift(0)),100)
 const grow=z=>at({z},{z:.2},100,0)[0]
 assert.ok(grow(.5)>grow(0)&&grow(0)>grow(-2)&&grow(-2)>100)
})
test('what is behind the camera is not drawn mirrored',()=>{
 const m=spaceMatrix({cx:0,cy:0,z:.8,rx:0,ry:0},{...rest,z:.5},W,H)
 assert.ok(m[2][2]<=0)
})

async function studio(){
 const env={BUCKET:memoryBucket(),STUDIO_LOCAL_USER:'uji'},call=toolCaller(env)
 const project={ar:'16:9',markers:[],tracks:[{k:'video',m:false},{k:'audio',m:false}],media:{m1:{name:'a.mp4',key:'a',kind:'vid',dur:20},m3:{name:'b.mp3',key:'b',kind:'aud',dur:20}},
  clips:[{type:'media',id:'c1',src:'m1',name:'bicara',start:0,dur:10,in:0,track:0,vol:1},{type:'media',id:'c2',src:'m3',name:'musik',start:0,dur:10,in:0,track:1,vol:1}]}
 assert.equal((await app.fetch(new Request('https://studio/project',{method:'POST',headers:{'x-studio':'1'},body:JSON.stringify({project,revision:'0'})}),env)).status,200)
 const read=async()=>JSON.parse((await call('read_timeline',{})).content[0].text)
 return {read,edit:async steps=>call('edit_clips',{revision:(await read()).revision,steps})}
}
const key=(property,time,value)=>({property,time,value})
test('the AI can tilt, place in depth and fly a camera, all over time',async()=>{
 const {edit,read}=await studio()
 const r=await edit([{op:'compose',layers:[
  {ref:'foto',src:'m1',time:1,end:4,settings:{z:-1,rx:20},keyframes:[key('ry',1,-60),key('ry',4,0)]},
  {ref:'kata',text:'JAUH',time:1,end:4,settings:{z:.4},keyframes:[key('ry',1,40),key('ry',3,0)]},
  {ref:'mata',effect:'Kamera',time:1,end:4,settings:{y:.45},keyframes:[key('x',1,.4),key('x',4,.6),key('z',1,0),key('z',4,.3)]}]}])
 assert.ok(!r.isError,r.content[0].text)
 const clips=(await read()).project.clips,cam=clips.find(c=>c.name==='Kamera')
 assert.deepEqual([cam.y,Object.keys(cam.keys).sort()],[.45,['x','z']])
 assert.equal(clips.find(c=>c.name==='JAUH').z,.4)
})
test('space is refused where it cannot be seen, with the limits named',async()=>{
 const {edit}=await studio()
 for(const [step,why] of [
  [{op:'set',id:'c2',settings:{rx:10}},/video, gambar, grafik/],[{op:'set',id:'c1',settings:{z:3}},/z harus -4–0\.8/],
  [{op:'compose',layers:[{effect:'Glitch',time:1,end:2,settings:{ry:10}}]},/Kamera/],[{op:'compose',layers:[{effect:'Glitch',time:1,end:2,settings:{x:.2}}]},/Kamera/],
  [{op:'compose',layers:[{effect:'Kamera',time:1,end:2,settings:{zm:2}}]},/./]]){const r=await edit([step]);assert.ok(r.isError,JSON.stringify(step));assert.match(r.content[0].text,why)}
})
test('the AI is told what depth does, and no longer that 3D is impossible',async()=>{
 const {controls}=await (await studio()).read()
 for(const k of ['rx','ry','z'])assert.ok(controls.abilities.properties[k],k)
 assert.ok(controls.abilities.effects.Kamera);assert.doesNotMatch(controls.abilities.reach,/no true 3D/)
})
