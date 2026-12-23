let stabJob=null,stabNote=''
const stabButton=document.createElement('button')
stabButton.id='bStab';stabButton.className='ev-ic ic';stabButton.type='button'
stabButton.setAttribute('aria-label','Stabilkan');stabButton.title='Stabilkan'
stabButton.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 14c2.2-4 4.2-4 6.4 0s4.2 4 6.4 0 4.2-4 3.2-1"/><path d="M4 9c2.2-3 4.2-3 6.4 0"/></svg>'
$('bMask')?.before(stabButton)
/* Layar kecil: bilah klip satu baris, sisanya di menu Lainnya */
const moreM=document.createElement('div'),bMore=document.createElement('button')
moreM.id='moreMenu';moreM.className='ev-pop pop';moreM.hidden=true
moreM.setAttribute('role','menu');moreM.setAttribute('aria-label','Alat lainnya')
bMore.id='bMore';bMore.className='ev-ic ic';bMore.type='button';bMore.title='Lainnya'
for(const [k,v] of [['aria-label','Lainnya'],['aria-haspopup','menu'],['aria-expanded','false'],['aria-controls','moreMenu']])bMore.setAttribute(k,v)
bMore.innerHTML='<svg viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>'
for(const id of ['bFlt','bAni','bNr','bBl','bStab','bMask','bKey','bRep','bFit']){const el=$(id);if(el)moreM.append(toCommand(el))}
dockTools.push(moreM);$('cbar').append(bMore);arrange()
popFor(bMore,moreM,()=>{})
moreM.addEventListener('click',e=>{if(e.target.closest('#bRep,#bFit,#bStab'))showMenu(false)})

function stabLive(c){
 return !!(c?.stab?.on&&c.stab.sig===stabSig(c)&&c.stab.path?.length)
}
function stabClip(){
 const c=cur()
 return c&&c.type==='media'&&media[c.src]?.kind==='vid'?c:null
}
function stabStatus(text){
 stabNote=text||''
 for(const node of document.querySelectorAll('[data-stab-status]')){
  node.textContent=stabNote
  node.hidden=!stabNote
  if(stabJob&&/^\d+%$/.test(stabNote)){
   node.setAttribute('role','progressbar')
   node.setAttribute('aria-label','Stabilkan')
   node.setAttribute('aria-valuemin','0')
   node.setAttribute('aria-valuemax','100')
   node.setAttribute('aria-valuenow',String(parseInt(stabNote,10)))
  }else{
   node.removeAttribute('role')
   node.removeAttribute('aria-valuenow')
   node.setAttribute('aria-live','polite')
  }
 }
 if(stabJob)refreshStabUi()
}
function stabPercent(done,total){
 stabStatus(Math.round(done/Math.max(1,total)*100)+'%')
}
function stabWatch(el){
 if(!el||el.stabWatch||typeof el.requestVideoFrameCallback!=='function')return
 el.stabWatch=true
 const tick=(now,meta)=>{
  el.stabMediaTime=meta.mediaTime
  if(!el.paused)el.requestVideoFrameCallback(tick)
  else el.stabWatch=false
 }
 el.requestVideoFrameCallback(tick)
}
function stabSource(el){
 // A presented frame can lead currentTime, and currentTime keeps moving while that frame stays on screen.
 if(!el.paused&&Number.isFinite(el.stabMediaTime)&&el.currentTime-el.stabMediaTime<.08&&el.stabMediaTime-el.currentTime<.05)return el.stabMediaTime
 return el.currentTime
}
function stabShown(c,t,m){
 const el=m?.el
 if(el&&Number.isFinite(el.currentTime)&&typeof beatOffset==='function'){
  if(!el.paused)stabWatch(el)
  const local=beatOffset(c,stabSource(el)-(c.in||0))
  if(Number.isFinite(local))return Math.max(0,Math.min(c.dur,local))
 }
 return t-c.start
}
function stabDraw(c,b,t,m){
 if(!stabLive(c)||!b)return b
 const fix=stabAt(c.stab.path,stabShown(c,t,m)/Math.max(1e-6,c.dur))
 const dx=fix.x/c.stab.aw*b.w,dy=fix.y/c.stab.ah*b.h
 const fitted=stabFit(b,{x:dx,y:dy,rot:fix.rot},{l:b.vl,t:b.vt,r:b.vr,b:b.vb})
 const w=b.w*fitted.zm,h=b.h*fitted.zm,cx=b.cx+fitted.x,cy=b.cy+fitted.y
 return {...b,cx,cy,w,h,l:cx-w/2,t:cy-h/2,vl:Math.max(0,cx-w/2),vt:Math.max(0,cy-h/2),vr:Math.min(W,cx+w/2),vb:Math.min(H,cy+h/2),stabRot:fitted.rot}
}
function grayFrame(data,w,h){
 const out=new Uint8Array(w*h)
 for(let i=0,p=0;i<out.length;i++,p+=4)out[i]=(data[p]*54+data[p+1]*183+data[p+2]*19)>>8
 return out
}
function waitEvent(target,name,ms){
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{cleanup();reject(Error('Frame video belum siap.'))},ms)
  const done=()=>{cleanup();resolve()}
  const fail=()=>{cleanup();reject(Error('Video tidak dapat dibaca.'))}
  const cleanup=()=>{clearTimeout(timer);target.removeEventListener(name,done);target.removeEventListener('error',fail)}
  target.addEventListener(name,done,{once:true})
  target.addEventListener('error',fail,{once:true})
 })
}
async function openSampler(url){
 const video=document.createElement('video')
 video.muted=true;video.playsInline=true;video.preload='auto';video.src=url
 if(video.readyState<1)await waitEvent(video,'loadedmetadata',8000)
 return video
}
async function seekSample(video,time){
 const target=Math.max(0,Math.min(Math.max(0,(video.duration||0)-.001),time))
 // Seeking exactly onto a frame boundary can present the previous frame.
 const shown=Math.min(Math.max(0,(video.duration||0)-.001),target+.001)
 if(video.readyState>=2&&Math.abs(video.currentTime-shown)<.001)return
 const pending=waitEvent(video,'seeked',5000)
 video.currentTime=shown
 await pending
}
function stabGray(video){
 const scale=Math.min(1,192/Math.max(video.videoWidth,video.videoHeight))
 const w=Math.max(24,Math.round(video.videoWidth*scale)),h=Math.max(24,Math.round(video.videoHeight*scale))
 const canvas=stabGray.el||(stabGray.el=document.createElement('canvas'))
 canvas.width=w;canvas.height=h
 const g=canvas.getContext('2d',{willReadFrequently:true})
 g.drawImage(video,0,0,w,h)
 return {w,h,gray:grayFrame(g.getImageData(0,0,w,h).data,w,h)}
}
function refreshStabUi(){
 const c=stabClip(),on=stabLive(c)
 stabButton.hidden=!c
 stabButton.disabled=!c||!ready||!!rec||loading||!!stabJob
 stabButton.setAttribute('aria-pressed',String(on))
 const progress=stabJob&&/^\d+%$/.test(stabNote)
 stabButton.title=progress?stabNote:stabJob?'Batalkan':on?'Matikan stabilisasi':'Stabilkan'
 stabButton.setAttribute('aria-label',progress?'Stabilkan '+stabNote:stabButton.title)
 if(progress){
  stabButton.textContent=stabNote
  stabButton.classList.add('t')
 }else if(stabButton.dataset.icon!=='1'||stabButton.classList.contains('t')){
  stabButton.classList.remove('t')
  stabButton.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 14c2.2-4 4.2-4 6.4 0s4.2 4 6.4 0 4.2-4 3.2-1"/><path d="M4 9c2.2-3 4.2-3 6.4 0"/></svg>'
  stabButton.dataset.icon='1'
 }
}
async function runStab(c){
 if(!c||stabJob||rec||loading||!ready)return
 const url=media[c.src]?.url
 if(!url){stabStatus('Media belum terhubung.');say(stabNote);return}
 if(stabLive(c)){
  save();c.stab={...c.stab,on:false}
  stabStatus('')
  draw();render();refreshStabUi();refreshPanels()
  return
 }
 if(c.stab?.path?.length&&c.stab.sig===stabSig(c)){
  save();c.stab={...c.stab,on:true}
  stabStatus('')
  draw();render();refreshStabUi();refreshPanels()
  return
 }
 const job=stabJob={cancel:false,video:null}
 const sig=stabSig(c)
 stabPercent(0,1)
 refreshStabUi();refreshPanels()
 try{
  const video=job.video=await openSampler(url)
  const times=stabTimes(c.dur)
  const motions=[]
  let prev=null,aw=0,ah=0
  for(let i=0;i<times.length;i++){
   if(job.cancel||stabClip()!==c)throw Error('cancelled')
   stabPercent(i,times.length)
   await seekSample(video,srcT(c,c.start+times[i]))
   const frame=stabGray(video)
   aw=frame.w;ah=frame.h
   if(prev)motions.push(stabShift(prev,frame.gray,aw,ah))
   prev=frame.gray
   if(i%2===1)await new Promise(resolve=>requestAnimationFrame(resolve))
  }
  if(job.cancel)throw Error('cancelled')
  stabPercent(times.length,times.length)
  const raw=stabTrajectory(motions)
  const radius=Math.max(2,Math.round(times.length/Math.max(8,c.dur*2)))
  const corrected=stabCorrect(raw,stabSmooth(raw,radius))
  const path=corrected.map((point,i)=>[+(times[i]/c.dur).toFixed(4),+point.x.toFixed(3),+point.y.toFixed(3),+point.rot.toFixed(5)])
  if(stabSig(c)!==sig)throw Error('Klip berubah. Nyalakan lagi.')
  save()
  c.stab={on:true,sig,aw,ah,path}
  stabStatus('')
 }catch(error){
  if(job.cancel||error.message==='cancelled')stabStatus('')
  else{
   stabStatus(error.message||'Gagal. Coba lagi.')
   say(stabNote)
  }
 }finally{
  job.video?.removeAttribute('src');job.video?.load()
  if(stabJob===job)stabJob=null
  draw();render();refreshStabUi();refreshPanels()
 }
}
function paintStabPanel(c,section){
 if(media[c.src]?.kind!=='vid')return
 const p=section('Stabilkan')
 const on=stabLive(c)
 const toggle=panelButton(p.head,'',()=>stabJob?stabJob.cancel=true:runStab(c))
 toggle.classList.remove('studioAction')
 toggle.setAttribute('role','switch')
 toggle.setAttribute('aria-label','Stabilkan')
 toggle.setAttribute('aria-checked',String(on))
 toggle.disabled=!!rec||loading||!ready
 const note=elementAt(p.head,'span','stabNote',stabNote)
 p.head.querySelector('span').after(note)
 note.dataset.stabStatus=''
 note.hidden=!stabNote
 if(stabJob&&/^\d+%$/.test(stabNote)){
  note.hidden=false
  note.setAttribute('role','progressbar')
  note.setAttribute('aria-label','Stabilkan')
  note.setAttribute('aria-valuemin','0')
  note.setAttribute('aria-valuemax','100')
  note.setAttribute('aria-valuenow',String(parseInt(stabNote,10)||0))
 }else note.setAttribute('aria-live','polite')
}
stabButton.onclick=()=>{
 const c=stabClip()
 if(stabJob){stabJob.cancel=true;return}
 if(c)runStab(c)
}
refreshStabUi()
