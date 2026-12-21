// Assemble only the server's freshly evaluated sequence. Never accept arbitrary
// client clips, and never let the output replace an existing manual edit.
function assemblyFields(value,keys){
 check(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>keys.includes(k)))
}
async function assemblyPreviewId(data){
 const bytes=new TextEncoder().encode(JSON.stringify(data,(_,v)=>
  v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v))
 const digest=await crypto.subtle.digest('SHA-256',bytes)
 return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('')
}
function assembleSequence(original,plan,request,index){
 assemblyFields(request,['plan','placement','audio','musicVolume','treatments','previewId'])
 requireEdit(plan.cuts.length>0,'Draf belum memiliki rangkaian aman. Periksa plan_sequence.')
 check(['empty','append'].includes(request.placement)&&['source','music','mix','silent'].includes(request.audio))
 requireEdit(!original.clips.length||request.placement==='append','Timeline sudah berisi klip. Gunakan append untuk menambahkan di akhir.')
 const p=structuredClone(original),offset=timelineEnd(p),added=[],decisions=[]
 const withMusic=['music','mix'].includes(request.audio),source=['source','mix'].includes(request.audio)
 const volume=request.musicVolume??(source ? .22 : .8)
 check(Number.isFinite(volume)&&volume>0&&volume<=1&&(withMusic||request.musicVolume===undefined))
 requireEdit(offset+plan.duration<=86400,'Rangkaian melebihi batas timeline')
 if(withMusic){
  const m=p.media[plan.music]
  requireEdit(m?.kind==='aud','Gunakan sumber audio untuk musik. Pisahkan audio video terlebih dahulu.')
  requireEdit(plan.musicIn+plan.duration<=m.dur+1e-7,'Musik terlalu pendek untuk rangkaian ini')
 }
 const treatments=request.treatments??[]
 check(Array.isArray(treatments)&&treatments.length<=plan.cuts.length)
 const styles=new Map()
 for(const t of treatments){
  assemblyFields(t,['moment','src','from','reason','zoom','ramp','transition','effect'])
  const cut=plan.cuts[t.moment-1]
  requireEdit(Number.isInteger(t.moment)&&cut&&cut.src===t.src&&cut.from===t.from&&!styles.has(t.moment),'Periksa nomor momen dan sumber yang terpilih')
  check(typeof t.reason==='string'&&t.reason.trim()&&t.reason.length<=400)
  styles.set(t.moment,t)
 }
 const lanes=new Map()
 function lane(k){
  if(lanes.has(k))return lanes.get(k)
  let i=p.tracks.findIndex((t,j)=>t.k===k&&!t.m&&!t.s&&!p.clips.some(c=>c.track===j))
  if(i<0){i=Math.max(p.tracks.length,...p.clips.map(c=>c.track+1));while(p.tracks.length<i)p.tracks.push({k:'video',m:false});p.tracks.push({k,m:false})}
  lanes.set(k,i)
  return i
 }
 let seq=Math.max(0,...p.clips.map(c=>+c.id.slice(1)),...Object.keys(p.media).map(k=>+k.slice(1)))
 function add(clip){
  check(Number.isSafeInteger(++seq))
  const c={id:'c'+seq,...clip}
  added.push(c);p.clips.push(c)
  return c
 }
 // Match the editor's display order for an empty timeline.
 if(!p.clips.length&&(!p.tracks.length||p.tracks.length===1&&p.tracks[0].k==='video'&&!p.tracks[0].m&&!p.tracks[0].s)){
  p.tracks=[]
  if(treatments.some(t=>t.effect))lane('fx')
  lane('video')
  if(withMusic)lane('audio')
 }
 const spans=plan.cuts.map(c=>{
  const m=p.media[c.src],notes=index.get(m.key).moments
  return [...notes.filter(n=>n.use==='keep').map(n=>[n.from,n.to]),...(m.words||[])]
 })
 const protectedAt=(i,l,r)=>spans[i].some(([a,b])=>a<r&&b>l)
 for(const [i,cut] of plan.cuts.entries()){
  const t=styles.get(i+1)||{},m=p.media[cut.src],start=offset+cut.start
  const c=add({type:'media',track:lane('video'),src:cut.src,name:m.name,start,dur:cut.dur,in:cut.from})
  if(m.kind==='vid')c.vol=source?1:0
  else c.frozen=true
  const actions=[]
  if(styles.has(i+1))check(['zoom','ramp','effect','transition'].some(k=>t[k]!==undefined))
  if(t.zoom!==undefined){
   const zoom=t.zoom==='auto' ? .035+.045*cut.story.energy : t.zoom
   requireEdit(Number.isFinite(zoom)&&Math.abs(zoom)<=.3&&Math.abs(zoom)>=.01&&c.dur>=.4,'Zoom memerlukan klip minimal 0,4 detik dan perubahan 1–30%')
   const z=1+Math.abs(zoom)
   for(const [time,value] of [[start,zoom>0?1:z],[start+Math.floor(c.dur*30-1e-7)/30,zoom>0?z:1]]){
    editPoint(c,{action:'upsert',property:'zm',time,value,easing:'smooth'})
   }
   actions.push(zoom>0?'zoom in':'zoom out')
  }
  if(t.ramp!==undefined){
   const ramp=t.ramp==='auto' ? .15+.4*cut.story.energy : t.ramp
   requireEdit(m.kind==='vid'&&!source&&c.dur>=1&&Number.isFinite(ramp)&&Math.abs(ramp)>=.05&&Math.abs(ramp)<=.75,'Ramp hanya untuk video tanpa suara asli, durasi minimal satu detik')
   requireEdit(!protectedAt(i,cut.from,cut.to)&&cut.keepUntil==null,'Pertahankan laju asli untuk ucapan dan momen terlindungi')
   // Symmetric rates integrate to exactly one source second per timeline second.
   c.curve={name:'Custom',points:[1,1+ramp,1,1-ramp,1],offset:0,span:c.dur}
   c.sp=1
   actions.push('speed ramp')
  }
  if(t.transition!==undefined){
   const tr=t.transition,next=plan.cuts[i+1]
   assemblyFields(tr,['n','d','tune'])
   requireEdit(next&&Number.isFinite(tr.d)&&tr.d<=Math.min(c.dur,next.dur),'Transisi memerlukan dua klip berdekatan yang cukup panjang')
   requireEdit(!protectedAt(i,cut.to-tr.d/2,cut.to)&&!protectedAt(i+1,next.from,next.from+tr.d/2)&&!(cut.keepUntil>cut.to-tr.d/2),'Transisi menutupi momen terlindungi')
   c.tr=tr;actions.push(tr.n)
  }
  if(t.effect!==undefined){
   const fx=t.effect
   assemblyFields(fx,['name','at','duration','tune'])
   check(typeof fx.name==='string'&&fx.name!=='Cahaya hangat'&&Number.isFinite(fx.at)&&fx.at>=0&&Number.isFinite(fx.duration)&&fx.duration>=.1&&fx.at+fx.duration<=c.dur+1e-7)
   const incoming=styles.get(i)?.transition
   requireEdit(fx.at>=(incoming?.d||0)/2&&fx.at+fx.duration<=c.dur-(c.tr?.d||0)/2+1e-7,'Efek bertumpuk dengan transisi')
   const from=cut.from+sourceDelta(c,fx.at),to=cut.from+sourceDelta(c,fx.at+fx.duration)
   requireEdit(!protectedAt(i,from,to)&&!(cut.keepUntil>from),'Efek menutupi momen terlindungi')
   add({type:'fx',track:lane('fx'),name:fx.name,start:start+fx.at,dur:fx.duration,in:0,...(fx.tune?{tune:fx.tune}:{})})
   actions.push(fx.name)
  }
  if(m.kind==='vid')check(Math.abs(c.in+sourceDelta(c,c.dur)-cut.to)<1e-6)
  const middle={source:m.kind==='img'?0:c.in+sourceDelta(c,c.dur/2),zoom:keyValue(c,'zm',.5)}
  decisions.push({middle,moment:i+1,id:c.id,src:c.src,start,end:start+c.dur,sourceIn:c.in,sourceOut:cut.to,actions,reason:t.reason||cut.story.purpose})
 }
 if(withMusic){
  const m=p.media[plan.music]
  add({type:'media',name:m.name,src:plan.music,track:lane('audio'),start:offset,in:plan.musicIn,dur:plan.duration,vol:volume,fadeOut:Math.min(.35,plan.duration/4)})
 }
 validate(p)
 check(Math.abs(timelineEnd(p)-offset-plan.duration)<1e-6)
 const warnings=[...plan.warnings]
 if((source||withMusic)&&(p.master===0||p.tracks.some(t=>t.s)))warnings.push({reason:'Periksa Master atau Solo. Audio baru mungkin tidak terdengar.'})
 return {p,changes:{offset,duration:plan.duration,added,decisions,warnings}}
}
