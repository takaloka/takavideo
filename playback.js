// A single playback clock owns both preview windows and ordinary playback.
let previewEnd=null
function previewRange(from,to){
 if(rec)return
 if(playing)setPlay(false)
 S.t=Math.max(0,from)
 setPlay(true)
 previewEnd=Math.min(total()-.00001,to)
}
const easeMix=x=>x*x*(3-2*x)
function joinsAt(t){
 const joins=[]
 for(const a of S.clips){
  if(!a.tr||!TR.includes(a.tr.n))continue
  const e=a.start+a.dur
  if(Math.abs(t-e)>.5)continue
  const b=nextOf(a)
  if(!b||![a,b].every(c=>isVis(c)||c.type==='gen'))continue
  const d=Math.min(a.dur,b.dur,a.tr.d||.5),p=(t-e)/d+.5
  if(p>=0&&p<1)joins.push({a,b,n:a.tr.n,p,lt:d*p,tr:a.tr})
 }
 return joins
}
function syncPlayers(act,t){
 const assigned=new Map(act.filter(isAV).map(c=>[playerFor(c),c]))
 // Stage the nearest incoming frame on an idle decoder.
 const warm=new Map()
 for(const c of S.clips){
  if(c.start<=t||c.start>t+.9||!isAV(c))continue
  const m=playerFor(c)
  if(!assigned.has(m)&&(!warm.has(m)||warm.get(m).start>c.start))warm.set(m,c)
 }
 for(const m of [...Object.values(media),...players.values()]){
  if(m.kind==='img')continue
  const el=m.el,c=assigned.get(m),target=c||warm.get(m)
  if(!playing||!c){if(!el.paused)el.pause()}
  if(!target||el.readyState<1)continue
  const lt=c?srcT(c,t):(target.in||0)
  // Stabilization follows the presented frame. Seeking the decoder to the playhead every 18 ms chops the clip audio.
  if(!el.seeking&&!(playing&&c&&el.ended&&lt>=el.duration-.04)&&Math.abs(el.currentTime-lt)>(playing&&c&&!el.paused ? .24:.018))el.currentTime=Math.min(Math.max(0,(el.duration||0)-.001),lt+.001)
  if(!c)continue
  if(AC&&!m.g)route(m)
  setVol(m,S.tracks[c.track].m?0:clamp(keyValue(c,"vol",(t-c.start)/c.dur),0,1)*audioEnvelope(c,t-c.start))
  setNr(m,clamp(+c.nr||0,0,1))
  const rate=c.curve?curveRate(c.curve,t-c.start):sp(c)
  if(Math.abs(el.playbackRate-rate)>.0001)el.playbackRate=rate
  if(playing&&el.paused&&!el.ended)el.play().catch(()=>{})
 }
}
function available(c){
 if(!isVis(c)||media[c.src].kind==='img')return true
 const v=playerFor(c).el
 return !v.seeking&&v.readyState>=2
}
function paintClip(c,t){
 const local=clamp(t,c.start,c.start+c.dur-.000001)
 if(c.type==='gen'){scene(oc,c.sc,srcT(c,local));return}
 const b=mbox(c,local)
 if(b)drawClip(c,playerFor(c),b,local)
}
// Pure given its three painters, so the transition tiles in the library can run
// the real thing against two stand-in shots instead of a second copy of the
// maths that would drift the moment a transition is tuned here.
function composeTransition(oc,W,H,n,p,paintA,paintB,paintCurrent,tr){
 const u=easeMix(p)
 if(n==='Cross Dissolve'||n==='Wipe'){
  paintA()
  oc.save()
  if(n==='Wipe'){
   const dir=trDir(tr||{n})
   oc.beginPath()
   if(dir==='r')oc.rect(W*(1-u),0,W*u,H)
   else if(dir==='u')oc.rect(0,0,W,H*u)
   else if(dir==='d')oc.rect(0,H*(1-u),W,H*u)
   else oc.rect(0,0,W*u,H)
   oc.clip()
  }
  else oc.globalAlpha=u
  paintB();oc.restore();return
 }
 const strength=easeMix(1-Math.abs(p*2-1))
 oc.save()
 if(n==='Whip'||n==='Zoom punch'){
  const slide=n==='Whip'?trTune(tr,'slide',100)/100:1
  const amt=n==='Zoom punch'?trTune(tr,'amt',100)/100:1
  const blur=trTune(tr,'blur',100)/100
  const flip=n==='Whip'&&trDir(tr||{n})==='r'?-1:1
  const offset=n==='Whip'?(p<.5?-1:1)*W*.12*strength*slide*flip:0
  const scale=1+(n==='Whip' ? .34:.24*amt)*strength
  oc.translate(W/2+offset,H/2);oc.scale(scale,scale);oc.translate(-W/2,-H/2)
  oc.filter='blur('+strength*blur*Math.min(W,H)*.009+'px)'
 }
 paintCurrent()
 if(n==='Flash'||n==='Dip hitam'){
  oc.globalAlpha=strength*trTune(tr,'amt',100)/100;oc.fillStyle=n==='Flash'?'#fff':'#000';oc.fillRect(0,0,W,H)
 }
 oc.restore()
}
function paintTrack(c,t,j){
 if(!j){paintClip(c,t);return}
 const {a,b,n,p,tr}=j
 if(n==='Cross Dissolve'||n==='Wipe'){
  if(!available(b)){paintClip(a,t);return}
  if(!available(a)){paintClip(b,t);return}
 }
 composeTransition(oc,W,H,n,p,()=>paintClip(a,t),()=>paintClip(b,t),()=>paintClip(c,t),tr)
}
function render(){
 keySync()
 const t=S.t,act=S.clips.filter(c=>t>=c.start&&t<c.start+c.dur)
 const joins=joinsAt(t)
 syncPlayers(act,t)
 const vis=act.filter(c=>c.type==='gen'||isVis(c)).sort((a,b)=>b.track-a.track)
 // Hold the last complete composite while the browser decodes a seek.
 if(vis.some(c=>!available(c)))return false
 oc.fillStyle='#000';oc.fillRect(0,0,W,H)
 const zoom=Math.max(1,...act.filter(c=>c.type==='text'&&c.camera).map(c=>cameraScale(c,t-c.start)))
 if(zoom>1){oc.save();oc.translate(W/2,H/2);oc.scale(zoom,zoom);oc.translate(-W/2,-H/2)}
 for(const c of vis)paintTrack(c,t,joins.find(j=>j.a===c||j.b===c))
 if(zoom>1)oc.restore()
