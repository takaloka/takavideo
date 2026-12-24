// Render only a bounded page at a time. Keep timestamps on the timeline clock.
function reviewSchedule(p,page=0){
 check(Number.isInteger(page)&&page>=0)
 const end=timelineEnd(p),points=new Map(),step=1/30
 const mark=(t,why)=>{
  if(t<0||t>=end||!Number.isFinite(t))return
  const at=Math.floor(t*1000000)/1000000
  if(!points.has(at))points.set(at,why)
 }
 for(const c of p.clips){
  if(c.type==='media'&&p.media[c.src]?.kind==='aud')continue
  const e=c.start+c.dur,pad=Math.min(step,c.dur/3)
  mark(c.start+pad,'in')
  mark(e-pad,'out')
  if(c.tr){mark(e-c.tr.d/2,'transition');mark(e,'transition');mark(e+c.tr.d/2,'transition')}
  if(c.type!=='media'||c.curve||c.dur>=3)mark(c.start+c.dur/2,c.type==='media'?'mid':c.type)
  for(const [key,keys] of Object.entries(c.keys||{})){
   if(key==='vol')continue
   for(const [u] of keys)if(u>=0&&u<1)mark(c.start+c.dur*u,key)
  }
 }
 const visual=p.clips.filter(c=>c.type==='media'&&p.media[c.src]?.kind!=='aud'&&(c.op!==0||c.keys?.op)).sort((a,b)=>a.start-b.start)
 let covered=0
 for(const c of visual){
  if(c.start-covered>.04)mark((covered+c.start)/2,'gap')
  covered=Math.max(covered,c.start+c.dur)
 }
 if(visual.length&&end-covered>.04)mark((end+covered)/2,'gap')
 const ordered=[...points].sort((a,b)=>a[0]-b[0])
 const samples=ordered.slice(page*6,page*6+6).map(([time,reason])=>({time,reason}))
 return {page,samples,total:ordered.length,pages:Math.ceil(ordered.length/6),limits:'Sampled preview only. Check motion and audio separately. Dark or bright frames can be intentional.'}
}
// One stretch from start to end, to watch an idea unfold.
function reviewSpan(p,{time,duration,page}){
 requireEdit(page===undefined,'Pakai time dan duration, atau page')
 requireEdit(Number.isFinite(time)&&Number.isFinite(duration)&&time>=0&&duration>=.1&&duration<=120&&time+duration<=timelineEnd(p)+.05,'Rentang di luar timeline')
 const samples=Array.from({length:6},(_,i)=>({time:+(time+duration*(i+.5)/6).toFixed(6),reason:'span'}))
 return {page:0,samples,total:6,pages:1,limits:'Six moments only. Check motion and audio separately.'}
}
function reviewRepairs(p){
 const out=[]
 for(const c of p.clips){
  if(c.type!=='media')continue
  const settings={},reasons=[]
  if(c.tr&&!p.clips.some(n=>n!==c&&n.track===c.track&&Math.abs(n.start-c.start-c.dur)<.05)){
   settings.tr=null;reasons.push('Transisi tanpa klip berikutnya')
  }
  for(const [a,b,fa,fb] of [['fadeIn','fadeOut',c.fadeIn||0,c.fadeOut||0],['ainDur','aoutDur',c.ain?c.ainDur??1.2:0,c.aout?c.aoutDur??1.2:0]]){
   if(fa+fb<=c.dur||a==='fadeIn'&&p.media[c.src].kind==='img')continue
   const left=fa*c.dur/(fa+fb)
   if(fa)settings[a]=left
   if(fb)settings[b]=c.dur-left
   reasons.push(a==='fadeIn'?'Seimbangkan fade audio':'Seimbangkan durasi animasi')
  }
  if(reasons.length)out.push({reasons,step:{op:'set',id:c.id,settings}})
  if(out.length===40)break
 }
 return out
}
function reviewDelta(p,after){
 const before=technical(p),key=x=>JSON.stringify([x.reason,x.clip,x.time])
 const diff=(a,b)=>a.alerts.filter(x=>!b.alerts.some(y=>key(x)===key(y)))
 return {before:before.count,after:after.count,cleared:diff(before,after),introduced:diff(after,before),partial:!!(before.more||after.more)}
}
// Only whitelisted values survive. Never store the reference clip, free text,
// project names, observations or access credentials in the style profile.
const styleBounds={pace:[0,1],zoom:[.01,.3],ramp:[.05,.75],musicVolume:[.01,1],transitionDuration:[.2,1]}
function reviseStyle(p,current,change){
 assemblyFields(change,['version','set','forget','reset','learn'])
 if(change.reset===true){check(Object.keys(change).length===2);return {}}
 const next={...current}
 check(['set','forget','learn'].filter(k=>k in change).length===1&&change.reset===undefined)
 if(change.forget){
  check(Array.isArray(change.forget)&&change.forget.length)
  for(const k of change.forget){check(Object.hasOwn(styleBounds,k));delete next[k]}
  return next
 }
 let patch=change.set
 if(change.learn){
  assemblyFields(change.learn,['id','property'])
  const {id,property}=change.learn,c=p.clips.find(x=>x.id===id)
  check(c?.type==='media')
  let value
  if(property==='zoom'&&c.keys?.zm){
   const values=c.keys.zm.filter(([u])=>u>=0&&u<=1).map(x=>x[1])
   value=Math.max(...values)-Math.min(...values)
  }
  if(property==='ramp'&&c.curve)value=Math.max(...c.curve.points.map(x=>Math.abs(x-1)))
  if(property==='musicVolume'&&p.media[c.src].kind==='aud'&&!c.keys?.vol)value=c.vol??1
  if(property==='transitionDuration')value=c.tr?.d
  requireEdit(Number.isFinite(value),'Contoh klip tidak memiliki pengaturan yang dipilih')
  patch={[property]:+value.toFixed(6)}
 }
 assemblyFields(patch,Object.keys(styleBounds))
 check(Object.keys(patch).length>0)
 for(const [k,v] of Object.entries(patch)){
  const [min,max]=styleBounds[k]
  check(Number.isFinite(v)&&v>=min&&v<=max);next[k]=v
 }
 return next
}
function applyStyle(plan,assembly,values){
 const used={}
 if(plan.direction?.pace===undefined&&plan.direction&&values.pace!=null)plan.direction.pace=used.pace=values.pace
 if(!assembly)return used
 if(assembly.musicVolume===undefined&&['music','mix'].includes(assembly.audio)&&values.musicVolume!=null)assembly.musicVolume=used.musicVolume=values.musicVolume
 for(const t of assembly.treatments||[]){
  for(const k of ['zoom','ramp'])if(t[k]==='auto'&&values[k]!=null)t[k]=used[k]=values[k]
  if(t.transition?.d==='auto')t.transition.d=values.transitionDuration!=null?(used.transitionDuration=values.transitionDuration):.35
 }
 return used
}
