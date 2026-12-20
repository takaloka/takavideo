const speedCurveLabels={None:'Tidak ada',Custom:'Kustom',Montage:'Montase',Hero:'Dramatis',Bullet:'Sekilas','Jump cut':'Lompat','Flash in':'Kilat masuk','Flash out':'Kilat keluar'}
function speedCurveLabel(name){return speedCurveLabels[name]||name}
function drawSpeedPanel(body,c,change){
 const panel=elementAt(body,'div','curvePanel')
 const title=elementAt(panel,'div','textSplit')
 elementAt(title,'span','','Kurva')
 const grid=elementAt(panel,'div','speedPresets')
 const source=c.dur*sp(c)
 const before=c.curve?.name||'None'
 const seconds=n=>Number(n.toFixed(2))+' s'
 const y=v=>v<=1?50+(1-v)*50/.75:50-(v-1)*25
 function path(q){
  const pts=[]
  for(let i=0;i<=100;i++)pts.push(i+','+y(curveRate(q,i*q.duration/100)).toFixed(2))
  return pts.join(' ')
 }
 function svg(contents){
  return '<svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">'+contents+'</svg>'
 }
 const line=q=>'<polyline vector-effect="non-scaling-stroke" stroke-width="1.5" points="'+path(q)+'"/>'
 function apply(name,points){
  if(cur()!==c||loading||rec||!ready)return
  const next=name==='None'?null:speedShape(source,name,points)
  if(next&&(next.dur<.0001||next.dur>86400))return say('Durasi di luar batas Studio.')
  change(()=>{
   if(playing)setPlay(false)
   if(!next)setSpeed(c,1)
   else{Object.assign(c,next);organize()}
   S.t=Math.min(S.t,Math.max(0,total()-.001))
  })
 }
 for(const name of ['None',...Object.keys(speedProfiles)]){
  const preset=speedProfiles[name]
  const b=panelButton(grid,'',()=>{
   if(name===before&&(name!=='None'||sp(c)===1))return
   apply(name,name==='Custom'?Array.from({length:5},(_,i)=>c.curve?curveRate(c.curve,c.dur*i/4):sp(c)):preset)
  })
  b.setAttribute('aria-pressed',String(before===name))
  const tile=elementAt(b,'span','curveTile')
  if(name==='None')tile.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M6.4 6.4 17.6 17.6"/></svg>'
  else if(name==='Custom')tile.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M3 6h3m4 0h11M3 12h11m4 0h3M3 18h5m4 0h9"/><circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/></svg>'
  else tile.innerHTML=svg(line({points:preset,offset:0,span:1,duration:1}))
  elementAt(b,'span','',speedCurveLabel(name))
  b.setAttribute('aria-label',speedCurveLabel(name))
 }
 if(!c.curve)return
 const head=elementAt(panel,'div','curveHead')
 elementAt(head,'span','','Durasi')
 const duration=elementAt(head,'output')
 const chart=elementAt(panel,'div','curveChart')
 const plot=elementAt(chart,'div','curvePlot')
 plot.innerHTML=svg('<path d="M0 50H100" stroke-dasharray="3 4" vector-effect="non-scaling-stroke" opacity=".35"/>'+line({...c.curve,duration:c.dur}))
 for(const v of [3,1,.25]){
  const tick=elementAt(chart,'span','curveTick',v+'×')
  tick.style.top='calc(12px + (100% - 24px) * '+y(v)/100+')'
 }
 const footer=elementAt(panel,'div','curveHead')
 const value=elementAt(footer,'output')
 panelButton(footer,'Atur ulang',()=>apply(before,speedProfiles[before])).className='studioAction'
 const original=Array.from({length:5},(_,i)=>curveRate(c.curve,c.dur*i/4))
 const points=[...original]
 duration.textContent=seconds(source)+' → '+seconds(c.dur)
 const handles=[]
 function paint(i,v){
  points[i]=Math.round(clamp(v,.25,3)*100)/100
  const q=speedShape(source,'Custom',points)
  duration.textContent=seconds(source)+' → '+seconds(q.dur)
  plot.querySelector('polyline').setAttribute('points',path({...q.curve,duration:q.dur}))
  handles[i].style.top=y(points[i])+'%'
  handles[i].setAttribute('aria-valuenow',points[i])
  value.textContent=points[i].toFixed(2)+'×'
 }
 function commit(i){
  if(points[i]===original[i])return
  apply('Custom',points)
  propertyView.querySelectorAll('.curvePoint')[i]?.focus({preventScroll:true})
 }
 original.forEach((v,i)=>{
  const dot=elementAt(plot,'button','curvePoint')
  handles.push(dot)
  dot.type='button';dot.style.left=(i*25)+'%';dot.style.top=y(v)+'%'
  for(const [k,val] of Object.entries({role:'slider','aria-label':'Kecepatan titik '+(i+1),'aria-orientation':'vertical','aria-valuemin':.25,'aria-valuemax':3,'aria-valuenow':v}))dot.setAttribute(k,val)
  dot.onfocus=()=>{value.textContent=points[i].toFixed(2)+'×'}
  dot.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary)return
   dot.setPointerCapture(e.pointerId);dot.focus({preventScroll:true})
  }
  dot.onpointermove=e=>{
   if(!dot.hasPointerCapture(e.pointerId))return
   const r=plot.getBoundingClientRect(),u=(e.clientY-r.top)/r.height
   const speed=u<.5?3-u*4:1-(u-.5)*1.5
   paint(i,Math.abs(speed-1)<.04?1:speed)
  }
  dot.onpointerup=e=>{if(dot.hasPointerCapture(e.pointerId))commit(i)}
  dot.onpointercancel=()=>revert()
  function revert(){paint(i,original[i])}
  dot.onkeydown=e=>{
   e.stopPropagation()
   const delta=e.shiftKey ? .01 : .1
   const next={ArrowUp:v+delta,ArrowRight:v+delta,ArrowDown:v-delta,ArrowLeft:v-delta,Home:.25,End:3}[e.key]
   if(next!==undefined){e.preventDefault();paint(i,next);commit(i)}
  }
 })
}

// Reuse a clip-local waveform until its source range or speed shape changes.
const curveWaves=new WeakMap()
function curveWave(c,m){
 const a=ana[c.src]
 if(!a?.loud?.length)return m.wave
 const key=JSON.stringify([c.src,c.in,c.dur,c.curve])
 const cached=curveWaves.get(c)
 if(cached?.key===key&&cached.audio===a)return cached.url
 const canvas=document.createElement('canvas')
 canvas.width=Math.min(4000,Math.max(2,Math.ceil(c.dur*16)));canvas.height=32
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='rgba(220,244,252,.85)'
 for(let i=0;i<canvas.width;i++){
  const time=c.in+sourceDelta(c,c.dur*i/canvas.width)
  const h=Math.max(1,(a.loud[Math.floor(time/(a.langkah||.25))]||0)*.3)
  ctx.fillRect(i,32-h,1,h)
 }
 const url=canvas.toDataURL()
 curveWaves.set(c,{key,audio:a,url})
 return url
}
