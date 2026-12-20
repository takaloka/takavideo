const mInfo={},localFiles={},players=new Map()
let revision='0',baseline='',ready=false,updating=false,conflict=false,queue=Promise.resolve(),pending=0,loading=false
const status=t=>{const el=$('status');if(el.textContent!==t){el.title=el.textContent=t;if(conflict)say('Konflik versi. Buka + lalu Proyek.')}}
// The inventory belongs in the snapshot: undoing a media removal has to bring
// the entry back with its clips, or the restored timeline references media that
// no longer exists and the project stops being saveable.
function snapshot(){const out={clips:S.clips,tracks:S.tracks,markers:S.markers,ar:S.ar||'16:9',media:mInfo};if(S.master!=null&&S.master!==1)out.master=S.master;return JSON.stringify(out)}
function project(){return JSON.stringify({...JSON.parse(snapshot()),media:mInfo})}
// prune reconciles the media inventory against p. Only time travel asks for it:
// a remote project can legitimately lag behind a local import, so pruning there
// would discard media the server has not stored yet.
function apply(p,prune){
 if(playing)setPlay(false)
 sel=null;grp.clear();showMenu(false)
 if(prune&&p.media){
  for(const id of Object.keys(mInfo))if(!p.media[id])releaseMedia(id)
  for(const [id,m] of Object.entries(p.media))mInfo[id]=m
  // Undoing a removal within the session can re-attach from the file still held
  // in memory. After a reload only the stored copy remains, and that one is gone.
  for(const [id,m] of Object.entries(p.media))if(!media[id]&&localFiles[m.key])loadFile(id,localFiles[m.key],m.kind).then(()=>{draw();render()},()=>{})
 }
 Object.assign(S,{clips:p.clips,tracks:p.tracks,markers:p.markers})
 if(p.master!=null&&Number.isFinite(+p.master))S.master=clamp(+p.master,0,1)
 else delete S.master
 uid=Math.max(uid,...[...S.clips.map(c=>c.id),...Object.keys(mInfo)].map(id=>Number(id.slice(1))+1))
 organize();S.t=Math.min(S.t,Math.max(0,total()-.001));setAR(p.ar);draw();render()
}
function travel(a,b){if(a.length&&!loading){b.push(snapshot());apply(JSON.parse(a.pop()),true)}}
// Release the runtime handles for one entry. Whether the stored original goes
// too is the caller's call: time travel keeps it, an explicit removal reclaims it.
function releaseMedia(id){
 const m=media[id]
 if(m){m.el?.pause?.();URL.revokeObjectURL(m.url);delete media[id]}
 for(const [k,copy] of players)if(k.endsWith('-'+id)){copy.el?.pause?.();players.delete(k)}
 const key=mInfo[id]?.key
 delete mInfo[id]
 return key
}
function doUndo(){travel(undo,redo)}
function doRedo(){travel(redo,undo)}
function download(blob,name){const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(blob);document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
const cache=new Promise(resolve=>{try{let r=indexedDB.open('takaloka-media',1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onsuccess=()=>resolve(r.result);r.onerror=()=>resolve(null)}catch{resolve(null)}})
async function fileDB(key,file){
 if(!file&&key==='studio-lights-v1')return new File([studioLights()],'Studio Lights.wav',{type:'audio/wav'})
 let db=await cache;if(!db)throw Error('Penyimpanan browser tidak tersedia');return new Promise((ok,no)=>{let tx=db.transaction('files',file?'readwrite':'readonly'),s=tx.objectStore('files'),r=file?s.put(file,key):s.get(key);tx.oncomplete=()=>ok(r.result);tx.onabort=tx.onerror=()=>no(Error('Penyimpanan lokal penuh'))})}
// Removing a media entry has to release its cached original too, otherwise the
// bytes outlive every reference to them.
async function dropFile(key){
 const db=await cache
 if(!db)return
 return new Promise(ok=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').delete(key);tx.oncomplete=tx.onabort=tx.onerror=()=>ok()})
}
let retryAt=0, failures=0, lastPoll=0,bridgeError='',syncError=''
async function requestJSON(path,options){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),20000)
 try{
  const r=await fetch(path,{...options,signal:ctl.signal,redirect:'manual'})
  if(r.status===304)return null
  if(r.type==='opaqueredirect'||[401,403].includes(r.status)||(r.ok&&r.headers.get('content-type')?.includes('text/html')))throw Error('Periksa login Studio')
  if(!r.ok)throw Error(r.status===409?'Konflik versi':'HTTP '+r.status)
  return await r.json()
 }finally{clearTimeout(timer)}
}
async function post(path,data){
 const opts={method:'POST',headers:{'Content-Type':'application/json','X-Studio':'1'},body:JSON.stringify(data)}
 try{return await requestJSON(path,opts)}
 catch(e){
  if(path!=='/project'||e.message==='Periksa login Studio')throw e
  const remote=await requestJSON(path,{cache:'no-store'})
  if(JSON.stringify(remote.project)===JSON.stringify(data.project))return remote
  if(remote.revision!==data.revision)throw Error('Konflik versi')
  throw e
 }
}
async function wakeStudio(){
 if(document.hidden||!navigator.onLine||conflict)return
 retryAt=poll=bridgeRetryAt=0
 await sync()
 if(!syncError)await commandTick()
}
window.addEventListener('online',wakeStudio)
document.addEventListener('visibilitychange',wakeStudio)
// Descriptive thumbnail statistics only. Noise and texture can both increase detail.
function frameMetrics(rgba,w,h,previous){
 const y=new Uint8Array(w*h)
 let sum=0,shadows=0,highlights=0,edges=0,change=0
 for(let i=0;i<y.length;i++){
  const j=4*i,v=y[i]=Math.round(.2126*rgba[j]+.7152*rgba[j+1]+.0722*rgba[j+2])
  sum+=v
  if(v<12)shadows++
  if(v>243)highlights++
  if(i%w)edges+=Math.abs(v-y[i-1])
  if(i>=w)edges+=Math.abs(v-y[i-w])
  if(previous)change+=Math.abs(v-previous[i])
 }
 const n=y.length,pct=x=>Math.round(1000*x/n)/10
 const metrics={brightness:Math.round(sum/n),darkPercent:pct(shadows),brightPercent:pct(highlights),
  detail:+(edges/Math.max(1,2*n-w-h)).toFixed(2),change:previous?+(change/n).toFixed(2):null}
 return {y,metrics}
}
function upload(id,f,kind,dur,old=false){
 let key=old?mInfo[id].key:crypto.randomUUID()
 mInfo[id]={...(old?mInfo[id]:{}),kind,dur,name:f.name,key,size:f.size};localFiles[key]=f
 fileDB(key,f).catch(e=>say(e.message+'. Simpan media asli.'))
 pending++;queue=queue.then(async()=>{
 try{
 if(!media[id]||mInfo[id]?.key!==key)return
 await analyze(id,f,kind)
 let notes=ana[id],frames=[],v=kind==='img'?media[id].el:document.createElement('video')
 if(kind==='vid'){v.muted=true;v.src=media[id].url;await new Promise(r=>{v.onloadeddata=r;v.onerror=r;setTimeout(r,6000)})}
 if(kind!=='aud'){
 let canvas=document.createElement('canvas'),w=v.videoWidth||v.naturalWidth,h=v.videoHeight||v.naturalHeight,scale=384/Math.max(w,h)
 if(w&&h){canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale))
 let count=kind==='img'?1:Math.min(12,Math.ceil(dur/2))
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 let previous
 for(let i=0;i<count;i++){
  const t=(i+.5)*dur/count
  if(kind==='vid'){
   await seek(v,t)
   if(v.seeking||v.readyState<2||Math.abs(v.currentTime-t)>.05)continue
  }
  ctx.drawImage(v,0,0,canvas.width,canvas.height)
  const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data
  const {y,metrics}=frameMetrics(rgba,canvas.width,canvas.height,previous)
  previous=y
  frames.push({t:r2(t),metrics,color:colorStats(rgba),data:canvas.toDataURL('image/jpeg',.72).split(',')[1]})
 }}
 if(kind==='vid'){v.removeAttribute('src');v.load()}
 }
 if(mInfo[id]?.key===key)await post('/sample',{key,frames,loud:notes?.loud||[],beats:beatC[id]||[],stepSeconds:.25,silence:notes?.hening||[],estimatedSpeech:notes?.bicara||[]})
 }catch{say('Analisis belum terkirim.')}finally{pending--}
 })
}
function loadFile(id,f,kind){return new Promise((ok,no)=>{
 const url=URL.createObjectURL(f);let ended=false
 const fail=()=>{if(!ended){ended=true;clearTimeout(timer);URL.revokeObjectURL(url);delete media[id];no(Error(f.name+' tidak dapat dibaca.'))}}
 const timer=setTimeout(fail,20000)
 makeMedia(id,kind,url,el=>{if(ended||kind!=='img'&&(!Number.isFinite(el.duration)||el.duration<=0||el.duration>86400)){fail();return}ended=true;clearTimeout(timer);media[id].url=url;ok(el)},fail)
})}
function matchesOriginal(m,file,kind){
 return !!m&&!m.from&&m.name===file.name&&m.size===file.size&&m.kind===kind
}
async function restoreOriginals(files,targets){
 if(!ready||loading||rec||conflict)return say('Tunggu hingga editor siap.')
 loading=true
 setPlay(false)
 let restored=0,failed=0,skipped=0
 try{
  for(const f of files){
   const kind=({image:'img',video:'vid',audio:'aud'})[f.type.split('/')[0]]
   let matched=false
   for(const [id,key] of targets){
    const m=mInfo[id]
    if(!kind||!matchesOriginal(m,f,kind)||m.key!==key)continue
    const audio=Object.keys(mInfo).filter(k=>mInfo[k].from===id&&!media[k])
    if(media[id]&&!audio.length)continue
    matched=true
    try{
     if(!media[id])await loadFile(id,f,kind)
     upload(id,f,kind,m.dur,true)
     for(const k of audio)await loadFile(k,f,'aud')
     restored++
    }catch{failed++}
   }
   if(!matched)skipped++
  }
 }finally{
  loading=false
  draw();render();refreshPanels()
  if(restored)sync()
  say([restored&&restored+' media terhubung',failed&&failed+' gagal dibaca',skipped&&skipped+' file tidak cocok'].filter(Boolean).join(' · '))
 }
 return {restored,failed,skipped}
}
async function addFiles(files,ov=false){
 if(!ready||loading||rec||conflict)return say('Tunggu hingga editor siap.')
 loading=true;setPlay(false);let first=true,failed=[],added=0,relinked=0
 try{for(let f of Array.from(files)){
 let kind=({'image':'img','video':'vid','audio':'aud'})[f.type.split('/')[0]]
 if(!kind||ov&&kind==='aud'){failed.push(f.name);continue}
 status('Mengimpor…')
 const matches=Object.keys(mInfo).filter(id=>matchesOriginal(mInfo[id],f,kind))
 let old=matches.find(k=>media[k])||matches[0],id=old||'m'+uid++
 try{
 for(const k of matches.length?matches:[id]){
  if(media[k])continue
  const el=await loadFile(k,f,kind)
  // Snapshot before the inventory changes, so undo takes the import back.
  if(first){save();first=false}
  upload(k,f,kind,kind==='img'?0:el.duration,!!old)
  if(old)for(let j in mInfo)if(mInfo[j].from===k&&!media[j])await loadFile(j,f,'aud')
 }
 if(old)relinked++;else added++
 // An import fills the library and stops there. Placing a clip is what the
 // panel's "Tambahkan" and "Semua" are for, and appending here left both of
 // them unreachable: no import could ever leave a media entry unused.
 if(ov){const el=media[id].el;addOv({type:'media',src:id,name:f.name},kind==='img'?4:el.duration,el,kind)}
 }catch{failed.push(f.name)}
 }}finally{
 loading=false;organize();draw();render();renderLibrary();sync()
 // Import has no visible result on the timeline any more, so show where the
 // media landed instead of leaving the click looking like it did nothing.
 if(!ov&&(added||relinked))openBin()
 if(failed.length)say(failed.length+' file gagal diimpor.')
 else if(!ov&&added)say(added+' media siap di panel Media.')
 else if(!ov&&relinked)say(relinked+' media terhubung kembali.')
 }
 return {added,relinked,failed:failed.length}
}
async function receive(p,initial){
 validate(p);loading=true
 try{
 if(!initial)save()
 for(let [id,m] of Object.entries(p.media)){
 if(media[id]&&mInfo[id]?.key!==m.key){media[id].el.pause?.();URL.revokeObjectURL(media[id].url);delete media[id]}
 mInfo[id]=m
 }
 apply(p)
 for(let [id,m] of Object.entries(p.media))if(!media[id]){
 try{const f=localFiles[m.key]||await fileDB(m.key);if(f){await loadFile(id,f,m.kind);if(!m.from)upload(id,f,m.kind,m.dur,true)}}catch{}
 }
 fitClips();draw();render()
 }finally{loading=false}
}
const busy=()=>beatBusy||pickC||playing||playPending||drag||tdrag||rec||scrub||loading||document.activeElement?.matches('input,select')||document.querySelector('dialog[open]')
let poll=0
async function sync(){
 if(!navigator.onLine||updating||conflict||loading||rec||drag||tdrag||Date.now()<retryAt)return
 updating=true
 try{
 let now=project()
 if(ready&&now!==baseline){
 status('Menyimpan…');const result=await post('/project',{project:JSON.parse(now),revision});revision=result.revision;baseline=now
 }else if(!ready||(!busy()&&Date.now()>poll)){
 poll=Date.now()+3500
 let data=await requestJSON('/project',{headers:ready?{'If-None-Match':revision}:{},cache:'no-store'})
 if(data){
 if(ready&&(now!==project()||busy()||data.revision===revision))return
 if(data.project){await receive(data.project,!ready);if(ready)say('Timeline diperbarui.')}
 revision=data.revision;baseline=data.project?JSON.stringify({clips:data.project.clips,tracks:data.project.tracks,markers:data.project.markers,ar:data.project.ar,media:data.project.media,...(data.project.master!=null&&data.project.master!==1?{master:data.project.master}:{})}):project();ready=true;document.body.inert=false
 }}else return
 retryAt=failures=0;syncError=''
 status(pending?'Analisis…':S.clips.some(c=>c.type==='media'&&!media[c.src])?'Media hilang':project()===baseline?'Tersimpan':'Menyimpan…')
 }catch(e){conflict=e.message==='Konflik versi';retryAt=Date.now()+Math.min(30000,1000*2**Math.min(5,failures++))
 syncError=conflict?'Konflik versi':e.message==='Periksa login Studio'?e.message:'Belum sinkron'
 status(syncError);if(!ready)say(syncError+' · Mencoba lagi')
 console.warn('Studio sync',syncError)}finally{updating=false}
}
window.addEventListener('beforeunload',e=>{if(rec||loading||ready&&project()!==baseline){e.preventDefault();e.returnValue=''}})
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close()
function details(on){$('info').setAttribute('aria-expanded',String(on));$('details').hidden=!on}
$('info').onclick=()=>details($('details').hidden)
function openProject(){
 details(false)
 $('latest').hidden=!conflict
 $('syncInfo').hidden=!conflict
 $('syncInfo').textContent=conflict?'Unduh salinan sebelum memuat ulang.':''
 const link=document.createElement('button')
 link.innerHTML=binIcon+'Media<small>'+mediaGroups().length+'</small>'
 link.onclick=()=>{$('settings').close();openBin()}
 $('sources').replaceChildren(link)
 $('settings').showModal()
}
$('latest').onclick=()=>location.reload()

$('backup').onclick=()=>download(new Blob([project()],{type:'application/json'}),'Takaloka-Studio.json')
$('restore').onclick=()=>$('jsonFile').click()
async function restoreBackup(f,expected){
 const p=validate(JSON.parse(await f.text()))
 if(expected&&(expected!==revision||project()!==baseline))throw Error('Proyek berubah sebelum pemulihan')
 if(Object.entries(p.media).some(([k,m])=>mInfo[k]&&mInfo[k].key!==m.key))throw Error('Cadangan tidak cocok')
 $('settings').close();await receive(p,false);await sync()
}
$('jsonFile').onchange=async e=>{let f=e.target.files[0];e.target.value='';if(!f)return;try{await restoreBackup(f)}catch{$('syncInfo').hidden=false;$('syncInfo').textContent='Cadangan tidak cocok.'}}

const types=['video/mp4;codecs="avc1.640028,mp4a.40.2"','video/mp4;codecs=avc1,mp4a','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm']
for(let ext of ['mp4','webm']){let t=types.find(t=>t.startsWith('video/'+ext)&&window.MediaRecorder?.isTypeSupported(t));if(t)$('format').add(new Option(ext.toUpperCase(),t))}
function dims(){let [x,y]=AR[S.ar],s=+$('resolution').value/Math.min(x,y);return [Math.round(x*s/2)*2,Math.round(y*s/2)*2]}
function describe(){$('dimensions').textContent=dims().join(' × ')+' px · '+fmt(total(),+$('rate').value)}
$('rate').onchange=$('format').onchange=$('resolution').onchange=describe
$('bSave').onclick=()=>{
 if(rec||writingFile||finishPending)return;if(loading)return say('Impor masih berjalan.');restoreOutput();if(!S.clips.length)return say('Timeline kosong.')
 if(S.clips.some(c=>c.type==='media'&&!media[c.src]))return say('Hubungkan media yang hilang sebelum ekspor.')
 if(!$('format').value)return say('Browser tidak mendukung ekspor. Gunakan Chrome atau Edge.')
 setPlay(false);describe();$('settingsOut').showModal()
}
$('go').onclick=async()=>{
 if(rec||writingFile||finishPending)return
 $('settingsOut').close()
 try{const pendingExport=exportVideo();finishPending=true;await pendingExport}
 catch{stopRec(true);say('Ekspor gagal. Coba resolusi lebih rendah.')}
 finally{finishPending=false}
}
function resetSize(){FPS=30;setAR(S.ar);draw()}
function sizeCanvas(w,h){W=w;H=h;cv.width=off.width=W;cv.height=off.height=H}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&rec){stopRec(true);say('Ekspor dibatalkan karena tab tidak aktif.')}})

for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('click',e=>{if(e.target!==dialog)return;let r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()})
