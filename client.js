const mInfo={},localFiles={},players=new Map()
let revision='0',baseline='',ready=false,updating=false,conflict=false,queue=Promise.resolve(),pending=0,loading=false
const status=t=>{const el=$('status');if(el.textContent!==t){el.title=el.textContent=t;if(conflict)say('Konflik versi. Buka + lalu Proyek.')}}
// The inventory belongs in the snapshot: undoing a media removal has to bring
// the entry back with its clips, or the restored timeline references media that
// no longer exists and the project stops being saveable.
function snapshot(){const out={clips:S.clips,tracks:S.tracks,markers:S.markers,ar:S.ar||'16:9',media:inOrder(mInfo)};if(S.master!=null&&S.master!==1)out.master=S.master;return JSON.stringify(out)}
// Media is listed in id order, so two tabs holding the same project agree on its text.
function inOrder(media){return Object.fromEntries(Object.entries(media).sort((a,b)=>a[0].slice(1)-b[0].slice(1)))}
function project(){return snapshot()}
// prune reconciles the media inventory against p. Only time travel asks for it:
// a remote project can legitimately lag behind a local import, so pruning there
// would discard media the server has not stored yet.
function apply(p,prune){
 if(playing)setPlay(false)
 sel=null;grp.clear();showMenu(false)
 if(prune&&p.media){
  // A transcript describes the file, not an edit: going back in time keeps it.
  for(const [id,m] of Object.entries(p.media)){const now=mInfo[id];if(now?.words&&!m.words&&now.key===m.key){m.words=now.words;if(now.transcriptSource)m.transcriptSource=now.transcriptSource}}
  for(const id of Object.keys(mInfo))if(!p.media[id])releaseMedia(id)
  for(const [id,m] of Object.entries(p.media))mInfo[id]=m
  // Undoing a removal re-attaches from the file still held in memory. The removal
  // also dropped the stored copy, so put that back for the next reload.
  for(const [id,m] of Object.entries(p.media))if(!media[id]&&localFiles[m.key])storeFile(m.key,localFiles[m.key]),loadFile(id,localFiles[m.key],m.kind).then(()=>{draw();render()},()=>{})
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
function releaseCopy(key,m){
 players.delete(key)
 stopRevAudio(m)
 m.el.onloadeddata=m.el.onseeked=null
 m.el.pause();m.el.removeAttribute('src');m.el.load()
 m.wantNr=0
 for(const node of [m.source,m.f?.node,m.g,m.pan])node?.disconnect()
 if(m.f)for(const [id,node] of noiseNodes)if(node===m.f.node){
  node.port.close();noiseNodes.delete(id);noiseWorker?.postMessage({type:'close',id})
 }
}
function releaseMedia(id){
 discardProxy(id)
 const m=media[id]
 if(m){m.el?.pause?.();URL.revokeObjectURL(m.url);delete media[id]}
 for(const [k,copy] of players)if(k.endsWith('-'+id))releaseCopy(k,copy)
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
 // Built-in effects are synthesised (or, for the classic three, embedded): same bytes everywhere.
 const fx=!file&&sfxFromKey(key)
 if(fx)return fx.cat==='Klasik'?new File([sfxClassicBytes(fx.id)],fx.name+'.m4a',{type:'audio/mp4'}):new File([sfxWav(fx.id)],fx.name+'.wav',{type:'audio/wav'})
 let db=await cache;if(!db)throw Error('Penyimpanan browser tidak tersedia');return new Promise((ok,no)=>{let tx=db.transaction('files',file?'readwrite':'readonly'),s=tx.objectStore('files'),r=file?s.put(file,key):s.get(key);tx.oncomplete=()=>ok(r.result);tx.onabort=tx.onerror=()=>no(Error('Penyimpanan lokal penuh'))})}
// Removing a media entry has to release its cached original too, otherwise the
// bytes outlive every reference to them.
async function dropFile(key){
 const db=await cache
 if(!db)return
 return new Promise(ok=>{const tx=db.transaction('files','readwrite');for(const k of [key,'orang-v1:'+key])tx.objectStore('files').delete(k);tx.oncomplete=tx.onabort=tx.onerror=()=>ok()})
}
// Files this browser failed to keep. They play until the tab closes, then need
// reconnecting, so the status says so for as long as that is true.
const unstored=new Set()
function storeFile(key,file){
 return fileDB(key,file).then(()=>{unstored.delete(key)},e=>{unstored.add(key);say(e.message+'. Simpan media asli.')})
}
const notStored=()=>Object.values(mInfo).some(m=>unstored.has(m.key))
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
// The last project sent without an answer. If the server turns out to hold it,
// the reply was lost, not the save, and the next change builds on it.
let unconfirmed=''
async function post(path,data){
 const opts={method:'POST',headers:{'Content-Type':'application/json','X-Studio':'1'},body:JSON.stringify(data)}
 try{const r=await requestJSON(path,opts);if(path==='/project')unconfirmed='';return r}
 catch(e){
  if(path!=='/project'||e.message==='Periksa login Studio')throw e
  const sent=JSON.stringify(data.project),before=unconfirmed
  if(e.message!=='Konflik versi')unconfirmed=sent
  const remote=await requestJSON(path,{cache:'no-store'}),held=JSON.stringify(remote.project)
  if(held===sent){unconfirmed='';return remote}
  if(remote.revision===data.revision)throw e
  if(!before||held!==before)throw Error('Konflik versi')
  const r=await requestJSON(path,{...opts,body:JSON.stringify({...data,revision:remote.revision})})
  unconfirmed='';return r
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
// Bound memory even when hashing multi-GB originals. The identity is a digest
// of ordered 4 MiB chunk digests, independent of file name or import order.
const fileIdentities=new WeakMap()
async function mediaIdentity(file){
 if(fileIdentities.has(file))return fileIdentities.get(file)
 const chunks=[],size=4*1024*1024
 for(let i=0;i<file.size;i+=size)chunks.push(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.slice(i,i+size).arrayBuffer())))
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',await new Blob(chunks).arrayBuffer()))
 const id=[...digest].map(v=>v.toString(16).padStart(2,'0')).join('')
 fileIdentities.set(file,id)
 return id
}
function imageShift(a,b,w,h){
 if(!a)return null
 let best=Infinity,still,dx=0,dy=0
 for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++){
  let error=0
  for(let j=4;j<h-4;j+=2)for(let i=4;i<w-4;i+=2)error+=Math.abs(a[j*w+i]-b[(j+y)*w+i+x])
  if(!x&&!y)still=error
  if(error<best){best=error;dx=x;dy=y}
 }
 return still&&best<still*.72?{dx,dy,improvement:+(1-best/still).toFixed(2)}:null
}
async function scanVisual(v,kind,dur,active){
 const canvas=document.createElement('canvas'),w=64,h=40
 canvas.width=w;canvas.height=h
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 const count=kind==='img'?1:Math.min(64,Math.max(3,Math.ceil(dur*2)))
 let prev,failures=0
 const scan=[]
 for(let i=0;i<count;i++){
  if(!active())throw Error('Sumber berubah')
  const t=(i+.5)*dur/count
  if(kind==='vid'){
   await seek(v,t)
   if(v.seeking||v.readyState<2||Math.abs(v.currentTime-t)>.05){if(++failures>=3)break;continue}
  }
  ctx.drawImage(v,0,0,w,h)
  const {y,metrics}=frameMetrics(ctx.getImageData(0,0,w,h).data,w,h,prev)
  scan.push({t,...metrics,shift:imageShift(prev,y,w,h)})
  prev=y;failures=0
 }
 return scan
}
async function indexSource(id,f,kind,dur,key,allowCache){
 const active=()=>mInfo[id]?.key===key&&media[id]&&localFiles[key]===f
 if(!active())throw Error('Media tidak tersedia')
 const identity=kind==='aud'?undefined:await mediaIdentity(f)
 if(allowCache&&identity){
  const cache=await post('/sample-check',{key,identity})
  if(cache.hit&&(kind==='img'||cache.musicVersion===1)&&active()){
   ana[id]={v:2,loud:cache.loud,hening:cache.silence,bicara:cache.estimatedSpeech}
   beatC[id]=cache.beats;buildWave(id);draw()
   return cache.count
  }
 }
 if(!active())throw Error('Sumber berubah')
 delete ana[id];delete beatC[id]
 await analyze(id,f,kind)
 if(!active())throw Error('Sumber berubah')
 const notes=ana[id],frames=[]
 let scan=[]
 if(kind!=='aud'){
  const capture=async v=>{
   const w=v.videoWidth||v.naturalWidth,h=v.videoHeight||v.naturalHeight
   if(!w||!h)throw Error('Frame belum siap')
   scan=await scanVisual(v,kind,dur,active)
   const canvas=document.createElement('canvas'),scale=Math.min(1,384/Math.max(w,h))
   canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale))
   const ctx=canvas.getContext('2d',{willReadFrequently:true})
   let previous
   // Retain one representative per time bin, favoring legible frames near changes.
   const count=Math.min(12,scan.length)
   for(let i=0;i<count;i++){
    const bin=scan.slice(Math.floor(i*scan.length/count),Math.floor((i+1)*scan.length/count))
    const score=x=>(x.detail+.12*(x.change||0))*(1-(x.darkPercent+x.brightPercent)/100)
    const {t}=bin.sort((a,b)=>score(b)-score(a))[0]
    if(kind==='vid'){
     await seek(v,t)
     if(v.seeking||v.readyState<2||Math.abs(v.currentTime-t)>.05)continue
    }
    ctx.drawImage(v,0,0,canvas.width,canvas.height)
    const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data
    const {y,metrics}=frameMetrics(rgba,canvas.width,canvas.height,previous)
    previous=y
    frames.push({t,metrics,color:colorStats(rgba),data:canvas.toDataURL('image/jpeg',.72).split(',')[1]})
   }
  }
  if(kind==='vid')await withSourceVideo(id,capture)
  else await capture(media[id].el)
  if(!frames.length)throw Error('Frame belum siap')
 }
 if(!active())throw Error('Sumber berubah')
 await post('/sample',{key,identity,scan,frames,musicVersion:1,accents:notes?.accents,loud:notes?.loud||[],beats:beatC[id]||[],stepSeconds:.25,silence:notes?.hening||[],estimatedSpeech:notes?.bicara||[]})
 return scan.length
}
function upload(id,f,kind,dur,old=false){
 let key=old?mInfo[id].key:crypto.randomUUID()
 mInfo[id]={...(old?mInfo[id]:{}),kind,dur,name:old&&mInfo[id].name||f.name,key,size:f.size};localFiles[key]=f
 storeFile(key,f)
 navigator.storage?.persist?.().catch(()=>{})
 pending++;queue=queue.then(async()=>{
 try{
 if(!media[id]||mInfo[id]?.key!==key)return
 if(kind==='vid')scheduleProxy(id,f)
 await indexSource(id,f,kind,dur,key,old)
 }catch{say('Analisis belum terkirim.')}finally{pending--}
 })
}
function loadFile(id,f,kind){return new Promise((ok,no)=>{
 const url=URL.createObjectURL(f);let ended=false
 const fail=reason=>{
  if(ended)return
  ended=true;clearTimeout(timer);URL.revokeObjectURL(url);delete media[id]
  const err=Error(f.name+' tidak dapat dibaca.')
  err.noPicture=reason==='no-picture'
  no(err)
 }
 const timer=setTimeout(fail,20000)
 makeMedia(id,kind,url,el=>{if(ended||kind!=='img'&&(!Number.isFinite(el.duration)||el.duration<=0||el.duration>86400)){fail();return}ended=true;clearTimeout(timer);media[id].url=url;ok(el)},fail)
})}
function matchesOriginal(m,file,kind){
 return !!m&&!m.from&&m.name===file.name&&m.size===file.size&&m.kind===kind
}
async function sameOriginal(m,f){
 if(m.kind==='aud'||typeof f.slice!=='function')return true
 const identity=await mediaIdentity(f)
 if(localFiles[m.key])return identity===await mediaIdentity(localFiles[m.key])
 const cache=await post('/sample-check',{key:m.key,identity})
 return !cache.mismatch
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
     if(!await sameOriginal(m,f)){failed++;continue}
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
 loading=true;setPlay(false);let first=true,failed=[],added=0,relinked=0,noPicture=false
 try{for(let f of Array.from(files)){
 let kind=({'image':'img','video':'vid','audio':'aud'})[f.type.split('/')[0]]
 if(!kind||ov&&kind==='aud'){failed.push(f.name);continue}
 status('Mengimpor…')
 const matches=[]
 try{
  for(const k of Object.keys(mInfo))if(matchesOriginal(mInfo[k],f,kind)&&await sameOriginal(mInfo[k],f))matches.push(k)
 }catch{failed.push(f.name);continue}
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
 }catch(err){failed.push(f.name);if(err.noPicture)noPicture=true}
 }}finally{
 loading=false;organize();draw();render();renderLibrary();sync()
 // Import has no visible result on the timeline any more, so show where the
 // media landed instead of leaving the click looking like it did nothing.
 if(!ov&&(added||relinked))openBin()
 if(noPicture)say('Browser tidak dapat membaca gambar video. Coba MP4 H.264.')
 else if(failed.length)say(failed.length+' file gagal diimpor.')
 else if(!ov&&added)say(added+' media siap di panel Media.')
 else if(!ov&&relinked)say(relinked+' media terhubung kembali.')
 }
 return {added,relinked,failed:failed.length}
}
// A clip that runs past the end of its source makes validate() reject the whole project,
// which used to leave Studio stuck on "Belum sinkron". Trim such clips to what the file
// holds (or drop one that starts past its end) and report which ones changed.
// Settings that only make sense for another kind of source. validate() refuses
// them, so a clip whose source changes kind has to let go of them.
const foreign={img:['rev','pan','stab','curve'],aud:['flip','wheels','stab','person'],vid:[]}
function fitKind(c,kind){
 let changed=false
 for(const k of foreign[kind]||[])if(c[k]!=null){delete c[k];changed=true}
 return changed
}
function repairProject(p){
 const fixed=[]
 p.clips=(p.clips||[]).filter(c=>{
  if(c.type!=='media')return true
  const m=p.media?.[c.src];if(m&&fitKind(c,m.kind))fixed.push(c.name||c.id)
  if(!m||m.kind==='img'||!(m.dur>0))return true
  const k=c.sp||1
  if(c.curve||c.in+c.dur*k<=m.dur+.035)return true
  if(c.in>=m.dur-.05){c.in=0}
  const room=(m.dur-c.in)/k
  fixed.push(c.name||c.id)
  if(room<.05)return false
  c.dur=+Math.min(c.dur,room).toFixed(4);return true
 })
 return fixed
}
function validOrRepaired(p){
 try{validate(p);return []}catch(e){const fixed=repairProject(p);validate(p);return fixed}
}
// Returns the project text this tab now shares with the server. It is taken
// before the media loads: what the user edits meanwhile is a change to send.
async function receive(p,initial){
 const theirs=JSON.stringify({clips:p.clips,tracks:p.tracks,markers:p.markers,ar:p.ar,media:inOrder(p.media||{}),...(p.master!=null&&p.master!==1?{master:p.master}:{})})
 const fixed=validOrRepaired(p);loading=true
 let shared=theirs
 if(fixed.length)setTimeout(()=>say('Klip melewati panjang file dan dirapikan: '+fixed.join(', ')),0)
 try{
 if(!initial)save()
 // Media this tab had already saved and the server no longer lists was removed elsewhere.
 if(ready&&baseline)for(const id of Object.keys(JSON.parse(baseline).media||{}))if(!p.media[id]&&mInfo[id])releaseMedia(id)
 for(let [id,m] of Object.entries(p.media)){
 if(media[id]&&mInfo[id]?.key!==m.key){discardProxy(id);media[id].el.pause?.();URL.revokeObjectURL(media[id].url);delete media[id]}
 mInfo[id]=m
 }
 apply(p)
 if(!fixed.length)shared=JSON.stringify({...JSON.parse(snapshot()),media:inOrder(p.media)})
 for(let [id,m] of Object.entries(p.media))if(!media[id]){
 try{const f=localFiles[m.key]||await fileDB(m.key);if(f){await loadFile(id,f,m.kind);if(!m.from)upload(id,f,m.kind,m.dur,true)}}catch{}
 }
 fitClips();draw();render()
 }finally{loading=false}
 return shared
}
const busy=()=>beatBusy||pickC||playing||playPending||drag||tdrag||rec||scrub||loading||document.activeElement?.closest('input,select,textarea,[contenteditable]:not([contenteditable="false"])')||document.querySelector('dialog[open]')
let poll=0,onlyHere=false
// What the user made, without the facts each tab measures from the file itself.
function madeByHand(text){
 const p=JSON.parse(text)
 for(const m of Object.values(p.media||{})){delete m.dur;delete m.size}
 return JSON.stringify(p)
}
async function sync(){
 if(!navigator.onLine||updating||conflict||loading||rec||drag||tdrag||Date.now()<retryAt)return
 updating=true
 try{
 let now=project()
 if(ready&&now!==baseline){
 const proj=JSON.parse(now)
 let fixed;try{fixed=validOrRepaired(proj)}catch{throw Error('Perubahan terakhir tidak bisa disimpan. Urungkan, atau unduh cadangan.')}
 if(fixed.length){apply(proj);draw();render();now=project();say('Klip melewati panjang file dan dirapikan: '+fixed.join(', '))}
 status('Menyimpan…');const result=await post('/project',{project:JSON.parse(now),revision});revision=result.revision;baseline=now;onlyHere=!!result.local
 }else if(!ready||(!busy()&&Date.now()>poll)){
 poll=Date.now()+3500
 let data=await requestJSON('/project',{headers:ready?{'If-None-Match':revision}:{},cache:'no-store'})
 if(data){
 if(ready&&(now!==project()||busy()||data.revision===revision))return
 onlyHere=!!data.local
 let shared=null
 if(data.project){shared=await receive(data.project,!ready);if(ready)say('Timeline diperbarui.')}
 revision=data.revision;baseline=shared??project();ready=true;document.body.inert=false
 }}else return
 retryAt=failures=0;syncError=''
 status(pending?'Analisis…':S.clips.some(c=>c.type==='media'&&!media[c.src])?'Media hilang':notStored()?'Media belum tersimpan di browser':onlyHere?'Tersimpan di browser ini saja':project()===baseline?'Tersimpan':'Menyimpan…')
 }catch(e){
 // Two open tabs measure a new file at the same time. Losing that race loses no
 // work, so follow the newer version instead of stopping this tab for good.
 const mine=project()
 if(e.message==='Konflik versi'&&ready&&madeByHand(mine)===madeByHand(baseline)){baseline=mine;poll=0;return}
 conflict=e.message==='Konflik versi';retryAt=Date.now()+Math.min(30000,1000*2**Math.min(5,failures++))
 syncError=conflict?'Konflik versi':e.message==='Periksa login Studio'||/tidak bisa disimpan/.test(e.message)?e.message:'Belum sinkron'
 if(syncError===e.message&&failures===1)say(syncError)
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
 if(conflict)throw Error('Muat ulang versi terbaru dulu, baru pulihkan cadangan.')
 const p=validate(JSON.parse(await f.text()))
 if(expected&&(expected!==revision||project()!==baseline))throw Error('Proyek berubah sebelum pemulihan')
 if(Object.entries(p.media).some(([k,m])=>mInfo[k]&&mInfo[k].key!==m.key))throw Error('Cadangan tidak cocok')
 $('settings').close();await receive(p,false);await sync()
}
$('jsonFile').onchange=async e=>{let f=e.target.files[0];e.target.value='';if(!f)return;try{await restoreBackup(f)}catch(e){$('syncInfo').hidden=false;$('syncInfo').textContent=conflict?e.message:'Cadangan tidak cocok.'}}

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
 try{await exportVideo()}
 catch{stopRec(true);say('Ekspor gagal. Coba resolusi lebih rendah.')}
}
function resetSize(){FPS=30;setAR(S.ar);draw()}
function sizeCanvas(w,h){W=w;H=h;cv.width=off.width=W;cv.height=off.height=H}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&rec){stopRec(true);say('Ekspor dibatalkan karena tab tidak aktif.')}})

for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('click',e=>{if(e.target!==dialog)return;let r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()})

// Compare short band envelopes to their decaying baselines. Keep timings and
// relative strengths only, never the decoded waveform. Channels add in power.
function musicAccents(buffer){
 const rate=buffer.sampleRate,hop=Math.max(1,Math.round(rate*.02)),n=Math.ceil(buffer.length/hop)
 const bands=Array.from({length:3},()=>new Float32Array(n))
 const low=1-Math.exp(-2*Math.PI*160/rate),mid=1-Math.exp(-2*Math.PI*2400/rate)
 for(let k=0;k<buffer.numberOfChannels;k++){
  const ch=buffer.getChannelData(k)
  let bass=0,body=0
  for(let j=0;j<n;j++){
   let l=0,m=0,h=0
   const end=Math.min(ch.length,(j+1)*hop)
   for(let i=j*hop;i<end;i+=1){
    const x=ch[i]
    bass+=low*(x-bass);body+=mid*(x-body)
    l+=bass*bass;m+=(body-bass)**2;h+=(x-body)**2
   }
   const scale=1/(hop*buffer.numberOfChannels)
   bands[0][j]+=l*scale;bands[1][j]+=m*scale;bands[2][j]+=h*scale
  }
 }
 const base=[0,0,0],events=[]
 for(let j=0;j<n;j++){
  let strongest=0,band=0
  for(let k=0;k<3;k++){
   const v=Math.sqrt(bands[k][j])
   const rise=Math.max(0,v-base[k]*1.18)
   const strength=rise/(.025+v)*Math.sqrt(v)
   if(strength>strongest){strongest=strength;band=k}
   base[k]=Math.max(v,.8*base[k]+.2*v)
  }
  if(strongest<.025)continue
  const at=+(j*hop/rate).toFixed(3),last=events.at(-1)
  if(last&&at-last[0]<.1){
   if(last[1]>=strongest)continue
   events.pop()
  }
  events.push([at,strongest,band])
 }
 const sorted=events.map(e=>e[1]).sort((a,b)=>a-b),ref=sorted[Math.floor(sorted.length*.95)]||1
 return events.map(([t,v,k])=>[t,Math.min(100,Math.round(100*v/ref)),k])
}

// Cross-check the autocorrelation grid against independent attacks. Only
// replace a grid if a repeating phase also holds across the entire source.
function refinePulse(original,events,duration){
 const hits=events.filter(x=>x[1]>=20)
 if(hits.length<6||duration<3)return original
 const start=hits[0][0],stop=Math.min(start+30,duration)
 const windowHits=hits.filter(x=>x[0]<stop)
 let best=0,period,phase
 for(let bpm=55;bpm<=190;bpm+=.25){
  const step=60/bpm,n=Math.round(step/.02),bins=new Float32Array(n)
  for(const [t,value] of windowHits){
   const k=Math.round((t-start)/step*n)%n
   bins[k]+=Math.sqrt(value/100)
  }
  for(let k=0;k<n;k++){
   const support=bins[k]+.82*(bins[(k+n-1)%n]+bins[(k+1)%n])+.4*(bins[(k+n-2)%n]+bins[(k+2)%n])
   const score=support/Math.sqrt((stop-start)/step)
   if(score>best){best=score;period=step;phase=start+k*step/n}
  }
 }
 if(!period)return original
 const grid=[]
 for(let t=phase;t<duration;t+=period)grid.push(+t.toFixed(3))
 const quality=times=>{
  let j=0,matched=0,total=0
  for(const t of times){
   while(j<hits.length&&hits[j][0]<t-.055)j++
   if(j<hits.length&&hits[j][0]<=t+.055){
    total+=Math.sqrt(hits[j][1]/100)*(1-8*Math.abs(hits[j][0]-t));matched++;j++
   }
  }
  return {coverage:matched/Math.max(1,times.length),score:total/Math.sqrt(Math.max(1,times.length))}
 }
 const next=quality(grid)
 return grid.length>=6&&next.coverage>=.65&&next.score>quality(original).score*1.08?grid:original
}
