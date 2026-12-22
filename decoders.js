// Reuse a moving picture across a split only when both timeline and source
// boundaries match. Never pull hidden handles across a trim or a different take.
function continuousCut(a,b){
 if(!a||a.src!==b.src||a.track!==b.track||a.rev||b.rev)return false
 const end=a.start+a.dur
 return Math.abs(end-b.start)<1e-7&&Math.abs(srcT(a,end)-srcT(b,b.start))<1e-7
}
const decoderSlots=new WeakMap()
let previousLayout=[]
function sameDecoderLayout(clips){
 let i=0
 for(const c of clips){
  if(!isAV(c))continue
  const p=previousLayout[i++]
  if(!p||p.clip!==c||p.track!==c.track||p.src!==c.src||p.start!==c.start||
     p.dur!==c.dur||p.reverse!==!!c.rev||p.from!==c.in||p.to!==srcT(c,c.start+c.dur))return false
 }
 return i===previousLayout.length
}
function planDecoders(clips){
 if(sameDecoderLayout(clips))return
 previousLayout=clips.filter(isAV).map(c=>({clip:c,src:c.src,track:c.track,start:c.start,dur:c.dur,
  reverse:!!c.rev,from:c.in,to:srcT(c,c.start+c.dur)}))
 // Deterministic assignment keeps a decoder stable when a preceding clip
 // leaves the active set. Reserve 0.9 s for preloading and 0.5 s for blends.
 const previous=new Map(),bySource=new Map()
 const ordered=previousLayout.map(p=>p.clip).sort((a,b)=>a.start-b.start||a.track-b.track||a.id.localeCompare(b.id))
 for(const c of ordered){
  const a=previous.get(c.track)
  let slots=bySource.get(c.src)
  if(!slots)bySource.set(c.src,slots=[])
  let slot=continuousCut(a,c)?decoderSlots.get(a):slots.findIndex(end=>end+1.401<c.start)
  if(slot<0)slot=slots.length
  slots[slot]=c.start+c.dur
  decoderSlots.set(c,slot)
  previous.set(c.track,c)
 }
}
function playerFor(c){
 const m=previewMedia(c),slot=decoderSlots.get(c)
 if(!m||m.kind==='img'||!slot)return m
 const key=(m.original?'proxy-':'')+slot+'-'+c.src
 let copy=players.get(key)
 if(!copy||copy.url!==m.url){
  if(copy)releaseCopy(key,copy)
  const el=m.el.cloneNode(false)
  el.muted=true;el.playsInline=true
  el.onloadeddata=el.onseeked=()=>{if(!playing)render()}
  copy={kind:m.kind,url:m.url,el,dur:m.dur}
  players.set(key,copy);route(copy)
 }
 return copy
}
