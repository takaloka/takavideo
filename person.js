// "Hanya orangnya": a clip shows only the people in it, so anything can sit
// between them and the room. Mattes belong to the source file, not the clip:
// every copy of a shot shares them, and they are kept in this browser.
const mattes=new Map(),matteFail=new Map(),matteViews=new Map(),personKey=key=>'orang-v1:'+key
let personWorker=null,personSeq=0,personNow=null,personNote='',personLoop=false
const personWaiting=new Map()
const personNeeds=clips=>personRanges(clips,mInfo,c=>forwardDelta(c,c.dur))
function matteStore(key){
 if(!mattes.has(key))mattes.set(key,{times:[],rows:[],done:[],w:0,h:0,loaded:false})
 return mattes.get(key)
}
const personMissing=r=>!matteCovers(matteStore(r.key),r.from,r.to)
function personSay(text){
 if(personNote===text)return
 personNote=text
 for(const n of document.querySelectorAll('[data-person-status]')){n.textContent=text;n.hidden=!text}
}
function personCall(message,transfer){
 if(!personWorker){
  personWorker=new Worker('/person-worker.js')
  personWorker.onmessage=({data})=>{
   if(data.loading!=null){personSay('Mengunduh model '+data.loading+'%');return}
   const wait=personWaiting.get(data.id);personWaiting.delete(data.id)
   if(data.error)wait?.reject(Error(data.error));else wait?.resolve(data)
  }
  personWorker.onerror=()=>{
   for(const w of personWaiting.values())w.reject(Error('Pemisah orang tidak bisa dimuat di sini'))
   personWaiting.clear();personWorker?.terminate();personWorker=null
  }
 }
 const id=++personSeq
 return new Promise((resolve,reject)=>{personWaiting.set(id,{resolve,reject});personWorker.postMessage({...message,id},transfer)})
}
async function personFrames(r){
 const file=localFiles[r.key]||await fileDB(r.key)
 if(!file)throw Error('Hubungkan media asli dulu')
 if(r.kind==='img')return {times:[0],read:async()=>media[r.src].el,close(){}}
 try{
  const ix=await mp4Index(file)
  if(await videoReaderSupported(ix)){
   const reader=new FrameReader(file,ix),all=ix.samples.map(s=>s.ts/1e6).sort((a,b)=>a-b)
   const first=Math.max(0,all.findLastIndex(t=>t<=r.from+.002)),times=[]
   // Thirty mattes a second are enough, whatever the camera recorded.
   for(const t of all.slice(first))if(t<=r.to+.002&&(!times.length||t-times.at(-1)>.03))times.push(t)
   if(times.length)return {times,read:async t=>(await reader.frameAt(t))?.el,close:()=>reader.close()}
  }
 }catch{}
 const video=await openSampler(media[r.src].url),times=[]
 for(let i=Math.floor(r.from*30+.01);i/30<=r.to+.002&&(i/30<video.duration||!times.length);i++)times.push(i/30)
 return {times,read:async t=>{await seekSample(video,t+.004);return video},close(){video.removeAttribute('src');video.load()}}
}
async function personLoad(key){
 const m=matteStore(key)
 if(m.loaded)return m
 m.loaded=true
 try{
  const file=await fileDB(personKey(key))
  if(!file)return m
  const buf=await file.arrayBuffer(),n=new DataView(buf).getUint32(0),head=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n)))
  let at=4+n
  head.sizes.forEach((size,i)=>{matteAdd(m,head.times[i],new Uint8Array(buf,at,size));at+=size})
  m.w=head.w;m.h=head.h;m.done.push(...head.done)
 }catch{}
 return m
}
function personSave(key){
 const m=matteStore(key),head=new TextEncoder().encode(JSON.stringify({w:m.w,h:m.h,times:m.times,sizes:m.rows.map(r=>r.length),done:m.done})),size=new DataView(new ArrayBuffer(4))
 size.setUint32(0,head.length)
 // Not being able to keep them only means cutting out again next time.
 return fileDB(personKey(key),new Blob([size,head,...m.rows])).catch(()=>{})
}
const personWanted=r=>personNeeds(S.clips).some(n=>n.key===r.key&&n.from<=r.from+.001&&n.to>=r.to-.001)
async function personCut(r){
 const m=await personLoad(r.key)
 if(matteCovers(m,r.from,r.to))return
 const frames=await personFrames(r),busy=[]
 const finish=async()=>{const {t,reply}=busy.shift(),d=await reply;m.w=d.w;m.h=d.h;matteAdd(m,t,d.row)}
 try{
  let last=-1,fresh=true
  for(const [i,t] of frames.times.entries()){
   while(playing||drag||tdrag||rec)await sleep(150)
   if(!personWanted(r))return
   if(matteCovers(m,t,t)){fresh=true;continue}
   const el=await frames.read(t)
   if(!el)throw Error('Frame video tidak terbaca')
   const w=el.displayWidth||el.videoWidth||el.naturalWidth||el.width,h=el.displayHeight||el.videoHeight||el.naturalHeight||el.height,s=Math.min(1,512/Math.max(w,h))
   const bitmap=await createImageBitmap(el,{resizeWidth:Math.max(1,Math.round(w*s)),resizeHeight:Math.max(1,Math.round(h*s)),resizeQuality:'medium'})
   const reply=personCall({bitmap,fresh},[bitmap])
   fresh=false;reply.catch(()=>{})
   busy.push({t,reply})
   if(busy.length>2)await finish()
   const pct=Math.floor(i/frames.times.length*100)
   if(i>2&&pct!==last)personSay('Memisahkan orang '+(last=pct)+'%')
  }
  while(busy.length)await finish()
  // Join stretches that touch, so a longer clip later reuses both.
  let span=[r.from,r.to]
  m.done=m.done.filter(d=>{if(d[0]>span[1]+.001||d[1]<span[0]-.001)return true;span=[Math.min(d[0],span[0]),Math.max(d[1],span[1])];return false})
  m.done.push(span)
  await personSave(r.key)
 }finally{for(const b of busy)b.reply.catch(()=>{});frames.close()}
}
// One stretch at a time. A failure is kept until the clip or the page changes.
async function personRun(){
 if(personLoop||!ready||loading)return
 personLoop=true
 try{
  for(;;){
   const r=personNeeds(S.clips).find(r=>media[r.src]&&!matteFail.has(r.key)&&personMissing(r))
   if(!r)break
   personNow=r
   try{await personCut(r)}
   catch(e){matteFail.set(r.key,e.message);say('Orang belum bisa dipisahkan: '+e.message)}
   matteViews.clear()
   if(!playing&&!rec)render()
  }
 }finally{
  personLoop=false;personNow=null
  const failed=personNeeds(S.clips).find(r=>matteFail.has(r.key))
  personSay(failed?matteFail.get(failed.key):'')
 }
}
setInterval(personRun,700)
// Resolves once every clip given can be drawn; used before previews and export.
async function personReady(clips,stop){
 for(;;){
  const wait=personNeeds(clips).filter(personMissing)
  if(!wait.length)return
  const failed=wait.find(r=>matteFail.has(r.key))
  if(failed)throw Error('Orang belum bisa dipisahkan: '+matteFail.get(failed.key))
  if(wait.some(r=>!media[r.src]))throw Error('Hubungkan media asli dulu')
  if(stop?.())throw Error('Dibatalkan')
  personRun()
  await sleep(150)
 }
}
const personAround=times=>S.clips.filter(c=>c.person&&times.some(t=>t>=c.start-.6&&t<c.start+c.dur+.6))
async function personForExport(){
 const clips=S.clips.filter(c=>c.person)
 if(!personNeeds(clips).some(personMissing))return true
 let stop=false
 const key=e=>{if(e.key==='Escape')stop=true}
 addEventListener('keydown',key,true)
 const show=setInterval(()=>say((personNote||'Memisahkan orang')+' · Esc untuk batal',true),400)
 if(playing)setPlay(false)
 try{await personReady(clips,()=>stop);return true}
 catch(e){clearInterval(show);say(stop?'Ekspor dibatalkan.':e.message);return false}
 finally{clearInterval(show);removeEventListener('keydown',key,true)}
}
// The matte for the frame being drawn, as a picture whose alpha is the person.
function matteFor(c,m,t){
 const key=mInfo[c.src]?.key,store=mattes.get(key)
 if(!store?.w)return null
 const el=m.el,live=el&&Number.isFinite(el.currentTime)
 if(live&&!el.paused)stabWatch(el)
 const i=matteIndex(store,mInfo[c.src].kind==='img'?0:live?stabSource(el):srcT(c,t))
 if(i<0)return null
 const id=key+'|'+store.times[i],hit=matteViews.get(id)
 if(hit)return hit
 const {w,h}=store,a=unpackMatte(store.rows[i],w*h),image=new ImageData(w,h)
 for(let k=0;k<a.length;k++)image.data[k*4+3]=a[k]*17
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
 canvas.getContext('2d').putImageData(image,0,0)
 while(matteViews.size>7)matteViews.delete(matteViews.keys().next().value)
 canvas.roomKey=id
 matteViews.set(id,canvas)
 return canvas
}
// The room where the people stood, filled from the pixels around them: shrink
// the picture with a hole in it again and again, and lay each step underneath.
// The fill is soft by nature, so a small canvas is enough and keeps playback smooth.
const roomParts=[]
function roomPart(i,w,h){
 const p=roomParts[i]??=(()=>{const canvas=document.createElement('canvas');return {canvas,g:canvas.getContext('2d')}})()
 if(p.canvas.width!==w||p.canvas.height!==h){p.canvas.width=w;p.canvas.height=h}
 else{p.g.globalCompositeOperation='source-over';p.g.filter='none';p.g.clearRect(0,0,w,h)}
 p.g.imageSmoothingQuality='high'
 return p
}
function roomPatch(el,matte){
 const key='ruang|'+matte.roomKey,hit=matteViews.get(key)
 if(hit)return hit
 const s=Math.min(1,160/Math.max(matte.width,matte.height)),w=Math.max(1,Math.round(matte.width*s)),h=Math.max(1,Math.round(matte.height*s))
 // A little wider than the people, so no outline of them is left.
 const hole=roomPart(0,w,h)
 hole.g.filter='blur('+Math.max(1,w*.014)+'px)';for(let i=0;i<6;i++)hole.g.drawImage(matte,0,0,w,h)
 const room=document.createElement('canvas');room.width=w;room.height=h
 const g=room.getContext('2d');g.imageSmoothingQuality='high'
 g.drawImage(el,0,0,w,h);g.globalCompositeOperation='destination-out';g.drawImage(hole.canvas,0,0)
 const steps=[]
 let from=room
 for(let n=2;;n*=2){
  const a=Math.max(1,Math.round(w/n)),b=Math.max(1,Math.round(h/n)),p=roomPart(steps.length+1,a,b)
  p.g.drawImage(from,0,0,a,b);steps.push(p.canvas);from=p.canvas
  if(a===1&&b===1)break
 }
 g.globalCompositeOperation='destination-over'
 // The last step is one average of everything, for a hole as large as half the frame.
 for(const s of steps)for(let i=0;i<(s===from?12:3);i++)g.drawImage(s,0,0,w,h)
 g.globalCompositeOperation='destination-in';g.drawImage(hole.canvas,0,0)
 while(matteViews.size>7)matteViews.delete(matteViews.keys().next().value)
 matteViews.set(key,room)
 return room
}
function paintPersonPanel(c,section){
 const p=section('Hanya orangnya',['person'])
 const toggle=(host,text,label,value)=>{
  const b=panelButton(host,text,()=>{
   save()
   if(c.person===value)delete c.person
   else{c.person=value;matteFail.delete(mInfo[c.src]?.key)}
   draw();render();refreshPanels();personRun()
  })
  b.classList.remove('studioAction')
  b.setAttribute('role','switch');b.setAttribute('aria-label',label);b.setAttribute('aria-checked',String(c.person===value))
  b.disabled=!!rec||loading||!ready
 }
 toggle(p.head,'','Hanya orangnya',true)
 p.classList.add('switchFields')
 toggle(p,'Tanpa orangnya','Tanpa orangnya','hide')
 const note=elementAt(p,'span','stabNote',c.person?personNote:'')
 note.dataset.personStatus='';note.hidden=!note.textContent;note.setAttribute('aria-live','polite')
}
