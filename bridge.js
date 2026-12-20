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
async function runStudio(j){
 const a=j.action,c=S.clips.find(x=>x.id===j.id)
 if(j.revision!==revision||baseline!==project()||loading||rec||conflict||drag||tdrag||speechJob||stabJob)throw Error('Editor berubah atau sedang digunakan')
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
 if(a==='undo'||a==='redo'){
  if(!(a==='undo'?undo:redo).length)throw Error('Riwayat kosong')
  if(a==='undo')doUndo();else doRedo()
  return 'Riwayat diterapkan'
 }
 if(a==='beats'){
  const beats=await getBeats(c.src)
  if(!beats||!beats.length||!S.clips.includes(c)||baseline!==project())throw Error('Ketukan tidak tersedia atau proyek berubah')
  const times=beats.filter(t=>t>=c.in&&t<c.in+c.dur*sp(c)).map(t=>c.start+elapsedFor(c,t-c.in))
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
  const canvas=document.createElement('canvas'),ratio=Math.min(1,800/Math.max(cv.width,cv.height))
  canvas.width=Math.round(cv.width*ratio);canvas.height=Math.round(cv.height*ratio)
  canvas.getContext('2d').drawImage(cv,0,0,canvas.width,canvas.height)
  return {detail:'Pratinjau pada '+S.t,image:canvas.toDataURL('image/jpeg',.84).split(',')[1]}
 }
 return 'Posisi '+S.t
}
let bridgeRetryAt=0,bridgeFailures=0
function editorPaused(){
 return finishPending||writingFile||loading||rec||speechJob||stabJob||drag||tdrag||beatBusy||!!document.querySelector('dialog[open]')||!!document.activeElement?.matches('input,select')
}
async function commandTick(){
 if(!navigator.onLine||Date.now()<bridgeRetryAt||commandBusy||!ready||updating||conflict||syncError||editorPaused()||project()!==baseline)return
 commandBusy=true
 let interval
 try{
  const {job}=await post('/browser',{type:'poll',revision,available:Object.keys(media),hasMedia:!!Object.keys(media).length})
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
  let sending=false;interval=setInterval(()=>{if(sending)return;sending=true;report('running',{detail:rec?'Ekspor '+rec.pct+'%':speechJob?speechNote.textContent:stabJob?'Stabilkan '+(stabNote||''):'Memproses'}).catch(()=>console.warn('Studio heartbeat failed')).finally(()=>sending=false)},18000)
  let result
  try{
   result=await runStudio(job)
   if(['undo','redo','transcribe','beats','stabilize'].includes(job.action)){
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
async function sourcePreview(j){
 const url=media[j.src]?.url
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
 }finally{v.removeAttribute('src');v.load()}
}
