let commandBusy=false,exportResult=null
async function audioSample(src,start,duration){
 const m=mInfo[src],file=localFiles[m.key]||await fileDB(m.key)
 if(!file||file.size>1024**3)throw Error('Media tidak tersedia atau terlalu besar')
 const rate=16000,ctx=new OfflineAudioContext(1,rate,rate)
 const sound=await ctx.decodeAudioData(await file.arrayBuffer())
 const offset=Math.round(start*rate),n=Math.min(sound.length-offset,Math.round(duration*rate))
 if(n<1)throw Error('Waktu audio di luar sumber')
 const wav=new Uint8Array(44+2*n),v=new DataView(wav.buffer)
 const tag=(i,s)=>wav.set(new TextEncoder().encode(s),i)
 tag(0,'RIFF');v.setUint32(4,wav.length-8,true);tag(8,'WAVEfmt ');v.setUint32(16,16,true)
 v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true)
 v.setUint16(32,2,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,n*2,true)
 const channels=Array.from({length:sound.numberOfChannels},(_,i)=>sound.getChannelData(i))
 for(let i=0;i<n;i++){
  let a=0;for(const ch of channels)a+=ch[offset+i]
  v.setInt16(44+2*i,Math.round(32767*clamp(a/channels.length,-1,1)),true)
 }
 let binary=''
 for(let i=0;i<wav.length;i+=8192)binary+=String.fromCharCode(...wav.subarray(i,i+8192))
 return btoa(binary)
}
// Where the letters really are; the box around a font is taller than most words.
function textInkBox(c){
 const b=tbox(c)
 if(!b.lines||!b.font||c.motion||c.autoCaption)return b
 oc.save();oc.font=b.font;oc.textAlign='left';oc.textBaseline='alphabetic';textSpacing(oc,c,b.fs)
 const up=oc.measureText(b.lines[0]).actualBoundingBoxAscent,down=oc.measureText(b.lines.at(-1)).actualBoundingBoxDescent
 oc.restore()
 return {...b,t:b.y-up,b:b.y+b.lead*(b.lines.length-1)+down}
}
async function runStudio(j){
 const a=j.action,c=S.clips.find(x=>x.id===j.id)
 let missing=[]
 const outside=new Set()
 const seen=()=>{for(const note of outsideSafe(S.clips.filter(x=>x.type==='text'&&S.t>=x.start&&S.t<x.start+x.dur&&(keyedClip(x,S.t).op??1)>.05).map(x=>({...textInkBox(x),name:x.name})),S.ar,cv.width,cv.height))outside.add(note)}
 const noted=r=>r?.detail?{...r,detail:r.detail+(missing.length?' · Huruf tidak tersedia, digambar dengan pengganti: '+missing.join(', '):'')+(outside.size?' · Di luar area aman (controls.frame): '+[...outside].slice(0,12).join('; '):'')}:r
 if(j.revision!==revision||baseline!==project()||loading||rec||conflict||drag||tdrag||speechJob||stabJob)throw Error('Editor berubah atau sedang digunakan')
 if(a==='review_frames'||a==='frame'&&!j.src){
  if(playing)setPlay(false)
  const times=a==='frame'?[j.time]:j.schedule.samples.map(s=>s.time)
  await fontsFor(S.clips,times)
  missing=fontsMissing(S.clips,times)
  await personReady(personAround(times),()=>j.revision!==revision||rec)
  if(j.revision!==revision||baseline!==project()||loading||rec||drag||tdrag)throw Error('Editor berubah atau sedang digunakan')
 }
 if(a==='review_frames')return noted(await reviewFrames(j,seen))
 if(a==='scan_source'){
  const m=mInfo[j.src],f=localFiles[m.key]||await fileDB(m.key)
  if(!f||!media[j.src]||pending)throw Error('Tunggu impor selesai dan hubungkan media')
  localFiles[m.key]=f
  const count=await indexSource(j.src,f,m.kind,m.dur,m.key,false)
  return count+' sampel visual tersimpan'
 }
 if(a==='browser_info')return JSON.stringify({build:BUILD,formats:[...$('format').options].map(o=>o.text),available:Object.keys(media).slice(0,16),total:Object.keys(media).length,active:!document.hidden,perf:perfReport()})
 if(a==='export_probe')return exportProbe(j)
 if(a==='review_pace')return reviewPace(j)
 if(a==='export_check'){const ix=[];for(const k in mInfo){const m=mInfo[k];if(m.kind!=='vid')continue;const f=localFiles[m.key]||await fileDB(m.key);if(!f)continue;try{const x=await mp4Index(f);ix.push({src:k,codec:x.codec,size:[x.width,x.height],rotation:x.rotation,samples:x.samples.length,decodable:await videoReaderSupported(x)})}catch(e){ix.push({src:k,error:String(e.message||e)})}}return JSON.stringify({sources:ix,frames:await exportFrameCheck([0.5,2.25,4.4,8.1,12.3,19.95,24.1,30.2,35.5])})}
 if(a==='pause'){setPlay(false);return 'Dijeda'}
 if(a==='frame'&&j.src)return sourcePreview(j)
 if(a==='listen')return {audio:await audioSample(j.src,j.time,j.duration),detail:'Cuplikan suara sumber'}
 if(a==='transcribe'){
  const count=speechTargets().length
  if(!count)return 'Transkrip sudah tersedia'
  await speechStart.onclick()
  if(speechTargets().length)throw Error(speechNote.textContent||'Transkripsi belum lengkap')
  return 'Transkrip lokal selesai'
 }
 if(a==='backup'){$('backup').click();return 'Unduhan JSON diminta'}
 if(a==='fit'){fitClips();return 'Timeline disesuaikan'}
 if(a==='zoom'){zoom(j.zoom);return 'Skala '+S.pps}
 if(playing||playPending)setPlay(false)
 if(a==='freeze')return freezeClip(c,j.time,j.duration)
 if(a==='remove_media'){
  const row=mediaGroups().find(row=>row.ids.includes(j.src))
  if(!row)throw Error('Media tidak ditemukan')
  await removeMedia({...row,id:j.src,ids:[j.src]},j.revision)
  return 'Media dihapus'
 }
 if(['import_media','reconnect','restore_project'].includes(a))return requestLocalFiles(j)
 if(a==='select_clip'||a==='select_left'||a==='select_right'){
  if(a==='select_clip'){grp.clear();sel=c.id;S.t=c.start}
  else{S.t=j.time;selSide(a==='select_left'?-1:1)}
  upd();draw();insp();render()
  return 'Pilihan: '+(grp.size?[...grp].join(', '):sel||'kosong')
 }
 if(a==='undo'||a==='redo'){
  if(!(a==='undo'?undo:redo).length)throw Error('Riwayat kosong')
  if(a==='undo')doUndo();else doRedo()
  return 'Riwayat diterapkan'
 }
 if(a==='beats'){
  const beats=await getBeats(c.src)
  if(!beats||!beats.length||!S.clips.includes(c)||baseline!==project())throw Error('Ketukan tidak tersedia atau proyek berubah')
  const times=beats.filter(t=>t>=c.in&&t<c.in+c.dur*sp(c)).map(t=>c.start+beatOffset(c,t-c.in))
  if(!times.length)throw Error('Ketukan tidak terdeteksi')
  save();for(const t of times)if(!S.markers.some(m=>Math.abs(m.t-t)<.05))S.markers.push({id:'k'+crypto.randomUUID(),t,label:BEAT})
  S.markers.sort((a,b)=>a.t-b.t);draw();return 'Ketukan ditandai'
 }
 if(a==='stabilize'){
  if(!c||c.type!=='media'||media[c.src]?.kind!=='vid')throw Error('Pilih klip video')
  if(!media[c.src]?.url)throw Error('Media belum terhubung')
  sel=c.id
  if(!stabLive(c))await runStab(c)
  const saved=S.clips.find(x=>x.id===c.id)
  if(!stabLive(saved))throw Error(stabNote||'Stabilkan belum selesai')
  return 'Stabilkan aktif'
 }
 if(a==='export'){
  if(finishPending||writingFile)throw Error('Ekspor sedang berlangsung')
  if(document.hidden)throw Error('Tab Studio perlu aktif untuk ekspor')
  const f=[...$('format').options].find(x=>!j.format||x.value.startsWith('video/'+j.format))
  if(!f)throw Error('Format tidak didukung')
  $('format').value=f.value;$('rate').value=j.fps||30;$('resolution').value=j.resolution||1080
  exportResult=null
  try{await exportVideo()}catch(e){stopRec(true);throw e}
  while(rec)await sleep(300)
  if(!exportResult)throw Error(toast.textContent||'Ekspor tidak selesai')
  return 'Hasil ekspor · '+exportResult
 }
 if(!['play','frame','seek'].includes(a))throw Error('Perintah tidak valid')
 if(j.time!=null)S.t=j.time
 if(c)sel=c.id
 if(a==='frame')sel=null
 upd();draw();insp();render()
 if(a==='play'){
  if(S.clips.some(x=>x.type==='media'&&x.start<=S.t&&x.start+x.dur>S.t&&!media[x.src]))throw Error('Media belum terhubung')
  const start=S.t,until=Date.now()+10000
  setPlay(true)
  while((playPending||playing&&S.t===start)&&Date.now()<until)await sleep(40)
  if(playPending||S.t===start){setPlay(false);throw Error('Pemutaran belum berjalan')}
  return 'Playhead bergerak hingga '+S.t.toFixed(3)+' s'
 }
 if(a==='frame'){
  const end=Date.now()+6000
  if(S.clips.some(x=>x.type==='media'&&x.start<=S.t&&x.start+x.dur>S.t&&!media[x.src]))throw Error('Media belum terhubung')
  while(render()===false){if(Date.now()>end)throw Error('Frame belum tersedia');await sleep(40)}
  if(S.t!==j.time||playing||baseline!==project())throw Error('Pratinjau berubah')
  seen()
  const canvas=document.createElement('canvas'),ratio=Math.min(1,800/Math.max(cv.width,cv.height))
  canvas.width=Math.round(cv.width*ratio);canvas.height=Math.round(cv.height*ratio)
  canvas.getContext('2d').drawImage(cv,0,0,canvas.width,canvas.height)
  return noted({detail:'Pratinjau pada '+S.t,image:canvas.toDataURL('image/jpeg',.84).split(',')[1]})
 }
 return 'Posisi '+S.t
}
let bridgeRetryAt=0,bridgeFailures=0
function editorPaused(){
 return finishPending||writingFile||loading||rec||speechJob||stabJob||drag||tdrag||beatBusy||!!document.querySelector('dialog[open]')||!!document.activeElement?.closest('input,select,textarea,[contenteditable]:not([contenteditable="false"])')
}
async function commandTick(){
 if(!navigator.onLine||Date.now()<bridgeRetryAt||commandBusy||!ready||updating||conflict||syncError||editorPaused()||project()!==baseline)return
 commandBusy=true
 let interval
 try{
  const {job}=await post('/browser',{type:'poll',revision,available:Object.keys(media),hasMedia:!!Object.keys(media).length,hidden:document.hidden})
  lastPoll=Date.now();bridgeError='';bridgeFailures=bridgeRetryAt=0;if(!job)return
  let chain=Promise.resolve()
  const report=(state,payload)=>chain=chain.catch(()=>{}).then(async()=>{
   for(let attempt=0;;attempt++){
    try{await post('/browser',{token:job.token,state,...payload});lastPoll=Date.now();bridgeError='';return}
    catch(e){bridgeError=e.message==='Periksa login Studio'?e.message:'Gagal mengirim status'
     if(state==='running'||attempt>=3||['HTTP 400','Periksa login Studio'].includes(e.message))throw e
     await sleep(600*2**attempt)}
   }
  })
  let sending=false;interval=setInterval(()=>{if(sending)return;sending=true;report('running',{detail:['import_media','reconnect'].includes(job.action)?(loading?'Memuat file':'Pilih file di panel Media'):rec?'Ekspor '+rec.pct+'%':speechJob?speechNote.textContent:stabJob?'Stabilkan '+(stabNote||''):personNote||'Memproses'}).catch(()=>console.warn('Studio heartbeat failed')).finally(()=>sending=false)},18000)
  let result
  try{
   result=await runStudio(job)
   if(['undo','redo','transcribe','beats','stabilize','freeze','import_media','reconnect','restore_project','remove_media'].includes(job.action)){
    for(let n=0;n<25&&!conflict&&(updating||project()!==baseline);n++){await sync();await sleep(180)}
    if(conflict||project()!==baseline)throw Error('Belum tersimpan')
   }
  }catch(e){clearInterval(interval);await report('failed',{detail:e.message});return}
  clearInterval(interval)
  await report('done',typeof result==='string'?{detail:result}:result)
  }catch(e){
   bridgeRetryAt=Date.now()+Math.min(30000,4000*2**Math.min(3,bridgeFailures++))
   bridgeError=e.message==='Periksa login Studio'?e.message:'Koneksi editor terputus';console.warn('Studio bridge',bridgeError)}finally{clearInterval(interval);commandBusy=false}
}
setInterval(commandTick,4000)

// Use a separate decoder so source inspection never seeks the timeline player.
async function withSourceVideo(src,read){
 const url=media[src]?.url
 if(!url)throw Error('Hubungkan video sumber')
 const v=document.createElement('video')
 v.muted=true
 try{
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Video belum siap')),10000)
   v.onloadeddata=()=>{clearTimeout(timer);resolve()}
   v.onerror=()=>{clearTimeout(timer);reject(Error('Gagal membaca video'))}
   v.src=url
  })
  return await read(v,url)
 }finally{v.removeAttribute('src');v.load()}
}
async function sourcePreview(j){
 return withSourceVideo(j.src,async(v,url)=>{
  const count=j.duration?6:1,cols=count===1?1:3,w=count===1?720:320,h=count===1?480:240
  const canvas=document.createElement('canvas')
  canvas.width=w*cols;canvas.height=h*count/cols
  const g=canvas.getContext('2d'),scale=Math.min(w/v.videoWidth,h/v.videoHeight)
  const width=v.videoWidth*scale,height=v.videoHeight*scale,times=[]
  for(let i=0;i<count;i++){
   const t=j.time+(j.duration||0)*i/count
   await seek(v,t)
   if(v.seeking||v.readyState<2||Math.abs(v.currentTime-t)>.05||media[j.src]?.url!==url)throw Error('Frame sumber belum siap')
   const x=i%cols*w,y=Math.floor(i/cols)*h
   g.drawImage(v,x+(w-width)/2,y+(h-height)/2,width,height)
   times.push(t.toFixed(3))
  }
  return {detail:'Detik sumber, kiri ke kanan: '+times.join(', '),image:canvas.toDataURL('image/jpeg',.83).split(',')[1]}
 })
}

// A file picker needs a real user gesture. Keep the request within the media panel.
async function requestLocalFiles(j){
 const relink=j.action==='reconnect',restore=j.action==='restore_project'
 const ids=j.src?[j.src]:Object.keys(mInfo)
 const targets=new Map()
 if(relink)for(const id of ids){
  const original=mInfo[id]?.from||id
  if(mInfo[original]&&(!media[id]||!media[original]))targets.set(original,mInfo[original].key)
 }
 if(relink&&!targets.size)throw Error('Tidak ada media yang perlu dihubungkan')
 openBin()
 const files=await new Promise((resolve,reject)=>{
  const bar=document.createElement('div'),input=document.createElement('input')
  bar.className='tools'
  const pick=document.createElement('button'),cancel=document.createElement('button')
  pick.className=cancel.className='studioAction'
  pick.textContent=restore?'Pulihkan':relink?'File asli':'Pilih file'
  pick.title=restore?'Pilih cadangan JSON':relink?'Hubungkan media asli':'Pilih file untuk diimpor'
  cancel.textContent='Batal'
  input.type='file';input.accept=restore?'.json':'video/*,audio/*,image/*';input.multiple=!restore;input.hidden=true
  const tools=$('binImport').parentElement
  tools.style.display="none"
  bar.append(pick,cancel,input);tools.before(bar)
  const finish=items=>{
   clearTimeout(timer);bar.remove();tools.style.removeProperty("display")
   if(items?.length)resolve(items)
   else reject(Error('Pemilihan file dibatalkan atau kedaluwarsa'))
  }
  const timer=setTimeout(()=>finish(),120000)
  cancel.onclick=input.oncancel=()=>finish()
  input.onchange=()=>finish([...input.files])
  pick.onclick=()=>input.click()
 })
 if(j.revision!==revision||project()!==baseline||conflict||rec||loading)throw Error('Proyek berubah sebelum impor')
 if(restore){
  await restoreBackup(files[0],j.revision)
  return 'Proyek dipulihkan'
 }
 if(relink){
  const r=await restoreOriginals(files,targets)
  if(!r?.restored)throw Error('File asli tidak cocok atau tidak terbaca')
  return r.restored+' terhubung, '+r.failed+' gagal, '+r.skipped+' tidak cocok'
 }
 const r=await addFiles(files)
 if(!r||!(r.added+r.relinked))throw Error('File tidak dapat diimpor')
 return r.added+' ditambahkan, '+r.relinked+' terhubung, '+r.failed+' gagal'
}

// Capture the composited preview including text, FX and transition blending.
// Restore the playhead only if the user did not move it during sampling.
async function reviewFrames(job,seen){
 const {samples,page,pages}=job.schedule,prior=S.t,selection=sel
 const sheet=document.createElement('canvas'),tall=cv.height>cv.width,w=tall?300:360,h=tall?500:220
 sheet.width=w*3;sheet.height=h*Math.ceil(samples.length/3)
 const g=sheet.getContext('2d',{willReadFrequently:true}),flags=[]
 g.fillStyle='#161616';g.fillRect(0,0,sheet.width,sheet.height)
 let at=prior
 function unchanged(){return revision===job.revision&&baseline===project()&&S.t===at&&!playing&&!playPending&&!drag&&!tdrag&&!loading&&!rec&&sel===null}
 sel=null
 try{
  for(const [i,{time}] of samples.entries()){
   if(!unchanged())throw Error('Pratinjau berubah')
   S.t=at=time
   const until=Date.now()+6000
   if(S.clips.some(c=>c.type==='media'&&c.start<=at&&at<c.start+c.dur&&!media[c.src]))throw Error('Hubungkan media yang belum tersedia')
   if(joinsAt(at).some(j=>!media[j.a.src]||!media[j.b.src]))throw Error('Hubungkan media transisi')
   while(render()===false){
    if(Date.now()>until)throw Error('Frame belum tersedia')
    await sleep(35)
    if(!unchanged())throw Error('Pratinjau berubah')
   }
   seen()
   const scale=Math.min((w-4)/cv.width,(h-24)/cv.height)
   const dw=Math.round(cv.width*scale),dh=Math.round(cv.height*scale)
   const x=i%3*w,y=Math.floor(i/3)*h,left=x+Math.floor((w-dw)/2)
   g.drawImage(cv,left,y,dw,dh)
   const {metrics}=frameMetrics(g.getImageData(left,y,dw,dh).data,dw,dh)
   if(metrics.darkPercent>96||metrics.brightPercent>96)flags.push((i+1)+(metrics.darkPercent>96?' gelap':' terang'))
   g.fillStyle='#fafafa';g.font='13px sans-serif'
   g.fillText((i+1)+'   '+time.toFixed(3)+' s',x+8,y+h-7)
  }
  if(!unchanged())throw Error('Pratinjau berubah')
  return {detail:'Halaman '+(page+1)+'/'+pages+' · '+(flags.length?'Cek sampel '+flags.join(', '):'Tidak ada sampel hampir hitam atau putih'),image:sheet.toDataURL('image/jpeg',.85).split(',')[1]}
 }finally{
  if(unchanged()){S.t=prior;sel=selection;upd();draw();render()}
 }
}
