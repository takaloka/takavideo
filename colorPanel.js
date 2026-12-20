const gradeBusy=new WeakMap()
const gradeLabels={autoAdjust:'Sesuaikan otomatis',colorMatch:'Samakan warna',colorCorrect:'Koreksi warna'}
const gradeRefs=c=>S.clips.filter(x=>x!==c&&x.type==='media'&&isVis(x)&&media[x.src])
function gradeSignature(c){return JSON.stringify([c.src,c.in,c.dur,c.sp,c.curve,c.crop,mInfo[c.src]?.key])}
async function analyzeColor(c){
 const m=media[c.src]
 if(!m)throw Error('Hubungkan media terlebih dahulu.')
 const video=m.kind==='vid',el=video?document.createElement('video'):m.el
 const canvas=document.createElement('canvas')
 canvas.width=128;canvas.height=72
 const g=canvas.getContext('2d',{willReadFrequently:true}),samples=[]
 try{
  if(video){
   el.muted=true;el.playsInline=true;el.preload='auto'
   await new Promise((resolve,reject)=>{
    const fail=()=>reject(Error('Video belum dapat dibaca.'))
    const timer=setTimeout(fail,6000)
    el.onloadeddata=()=>{clearTimeout(timer);resolve()}
    el.onerror=()=>{clearTimeout(timer);fail()}
    el.src=m.url
   })
  }
  const w=el.videoWidth||el.naturalWidth,h=el.videoHeight||el.naturalHeight
  const {l=0,r=0,t=0,b=0}=c.crop||{}
  const count=video?Math.min(7,Math.max(1,Math.ceil(c.dur))):1
  for(let i=0;i<count;i++){
   if(video){
    const at=Math.min(el.duration-.001,c.in+sourceDelta(c,c.dur*(i+.5)/count))
    await seek(el,Math.max(0,at))
    if(el.seeking||el.readyState<2||Math.abs(el.currentTime-at)>.05)continue
   }
   g.clearRect(0,0,128,72)
   g.drawImage(el,w*l,h*t,w*(1-l-r),h*(1-t-b),0,0,128,72)
   samples.push(colorStats(g.getImageData(0,0,128,72).data))
  }
  return averageGrade(samples)
 }finally{if(video){el.removeAttribute('src');el.load()}}
}
function gradePanel(body,c,{keyed,dropdown,change,repaint}){
 const refs=gradeRefs(c).sort((a,b)=>a.start-b.start)
 const preferred=refs.filter(x=>x.start<c.start).at(-1)||refs[0]
 const task=gradeBusy.get(c)
 async function analyze(k,ref){
  if(gradeBusy.has(c)||cur()!==c)return
  const token={k,ref:ref?.id}
  const signature=gradeSignature(c),refSignature=ref&&gradeSignature(ref)
  gradeBusy.set(c,token);repaint()
  try{
   const source=await analyzeColor(c),target=ref&&await analyzeColor(ref)
   if(gradeBusy.get(c)!==token||cur()!==c||rec||loading||signature!==gradeSignature(c)||ref&&(!S.clips.includes(ref)||refSignature!==gradeSignature(ref)))return
   const params=autoRecipe(k,source,target)
   change(()=>setGrade(c,k,true,params,ref?.id))
  }catch(e){if(cur()===c&&gradeBusy.get(c)===token)say(e.message)}
  finally{if(gradeBusy.get(c)===token){gradeBusy.delete(c);if(cur()===c)repaint()}}
 }
 for(const k of autoModes){
  const label=gradeLabels[k],g=c.grades?.[k],on=!!g?.enabled
  const head=elementAt(body,'div','textSplit')
  elementAt(head,'span','',label)
  const note=elementAt(head,'span','stabNote','Menganalisis…')
  note.hidden=task?.k!==k
  const matching=k==='colorMatch'
  const ref=matching?(refs.find(x=>x.id===(task?.ref||g?.ref))||preferred):null
  const b=panelButton(head,'',()=>{
   if(task?.k===k){gradeBusy.delete(c);repaint();return}
   if(on){change(()=>setGrade(c,k,false));return}
   if(matching&&!ref){say('Tambahkan satu klip video atau gambar lain sebagai acuan.');return}
   analyze(k,ref)
  })
  b.setAttribute('role','switch');b.setAttribute('aria-checked',String(on));b.setAttribute('aria-label',label)
  if(task){
   b.disabled=task.k!==k
   if(task.k===k)b.setAttribute('aria-busy','true')
  }
  if(!on||task?.k===k)continue
  const p=elementAt(body,'div','fields textBlock flatFields gradeBlock')
  if(matching){
   const options=refs.map(x=>[x.id,fmt(x.start)+' · '+x.name])
   if(!refs.some(x=>x.id===g.ref))options.unshift(['','Acuan tidak tersedia'])
   dropdown(p,'gradeRef','Acuan',options,g.ref&&refs.some(x=>x.id===g.ref)?g.ref:'',id=>{
    const next=refs.find(x=>x.id===id)
    if(next)analyze(k,next)
   },true)
  }
  keyed(p,'Intensitas',k)
  const row=p.lastElementChild
  row.querySelectorAll('[aria-label]').forEach(el=>el.setAttribute('aria-label',el.getAttribute('aria-label')+' · '+label))
 }
}
