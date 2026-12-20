const speechPanel=$('speechPanel'),speechStart=$('speechStart'),speechNote=$('speechNote'),speechWords=$('speechWords'),speechSubs=$('speechSubs'),speechApply=$('speechApply')
$('openBin').insertAdjacentHTML('afterend','<button id="openSpeech"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M6 11h5m2 0h5M6 15h3m2 0h7"/></svg>Dialog</button>')
let speechJob=null,listenAudio=null,listenTimer,speechList=[],speechPick=new Set()
function stopListen(){clearTimeout(listenTimer);listenAudio?.pause();listenAudio=null}
function speechState(){
 $('speechPlay').disabled=$('speechReset').disabled=!speechPick.size
 speechApply.disabled=!!speechJob||(!speechPick.size&&!speechSubs.checked)||conflict
 speechApply.textContent=speechPick.size?'Potong ('+speechPick.size+')':'Terapkan'
}
function speechTargets(){return mediaGroups().filter(r=>r.m.kind!=='img'&&!r.m.words?.length)}
function paintSpeech(message){
 speechList=speechRows(JSON.parse(project()));speechPick.clear();speechWords.replaceChildren()
 const hints=speechHints(speechList),marks=new Map()
 for(const h of hints)for(let j=h.i;j<h.i+h.n;j++)marks.set(j,h.label)
 const pending=speechTargets().length
 speechStart.hidden=!pending
 speechStart.textContent=pending>1?'Kenali ucapan · '+pending:'Kenali ucapan'
 speechNote.textContent=message||(pending?'Ucapan dikenali di perangkat ini.':speechList.length?'Pilih kata untuk dipotong.'+(marks.size?' Garis titik menandai saran.':''):'Belum ada ucapan di timeline.')
 $('speechTools').hidden=!speechList.length
 let prev
 speechList.forEach((r,i)=>{
  if(!prev||r.id!==prev.id||r.start-prev.end>.85){
   const s=document.createElement('small');s.textContent=fmt(r.start).slice(0,-3)+' · '+mInfo[r.src].name;speechWords.append(s)
  }
  const b=document.createElement('button');b.textContent=r.text;b.setAttribute('aria-pressed','false')
  if(marks.has(i))b.className='hint'
  b.title=(marks.get(i)||'Pilih')+' · '+fmt(r.start)
  b.onclick=()=>{if(speechPick.has(i))speechPick.delete(i);else speechPick.add(i);b.setAttribute('aria-pressed',String(speechPick.has(i)));speechState()}
  speechWords.append(b);prev=r
 })
 speechState()
}
function openSpeech(){
 if(rec||!ready||loading)return
 setPlay(false);speechSubs.checked=false;paintSpeech();speechPanel.showModal()
}
speechSubs.onchange=speechState
$('speechReset').onclick=()=>{stopListen();paintSpeech()}
$('speechPlay').onclick=()=>{
 stopListen()
 const r=speechList[Math.min(...speechPick)],c=S.clips.find(c=>c.id===r.id),url=media[c.src]?.url
 if(!url){speechNote.textContent='Hubungkan media dahulu.';return}
 const a=listenAudio=new Audio(url),sp=c.sp||1
 a.onloadedmetadata=()=>{
  if(a!==listenAudio)return
  a.currentTime=Math.max(0,srcT(c,r.start)-.65);a.playbackRate=sp
  const end=srcT(c,Math.max(...[...speechPick].map(i=>speechList[i]).filter(v=>v.id===c.id).map(v=>v.end)))+.65
  a.ontimeupdate=()=>{if(a===listenAudio&&a.currentTime>=end)stopListen()}
  a.play().catch(()=>{if(a===listenAudio)speechNote.textContent='Audio tidak dapat diputar.'})
 }
}
speechApply.onclick=()=>{
 if(speechJob||conflict)return
 try{
  const ranges=[...speechPick].map(i=>[speechList[i].start,speechList[i].end])
  const p=speechEdit(JSON.parse(project()),ranges,speechSubs.checked)
  save();speechPanel.close();apply(p);fitClips();sync()
 }catch(e){speechNote.textContent=e.message}
}
function cancelSpeech(){
 stopListen();const j=speechJob;speechJob=null
 if(j){j.reject?.(Error('Dibatalkan'));j.worker.terminate()}
}
speechPanel.onclose=cancelSpeech
speechStart.onclick=async()=>{
 if(speechJob){cancelSpeech();paintSpeech('Dihentikan.');return}
 return transcribeTargets(speechTargets())
}
async function transcribeTargets(targets){
 stopListen()
 // Served from its own route rather than a blob: URL. A blob worker inherits this
 // document's Content-Security-Policy, and transformers.js needs eval; a
 // same-origin worker script carries its own, narrower policy instead.
 let worker
 try{worker=new Worker(RECOGNITION_URL,{type:'module'})}catch{speechNote.textContent='Browser ini memblokir pengenalan suara.';return}
 const job=speechJob={worker}
 speechStart.textContent='Berhenti';speechState()
 let failures=0,lastError=''
 for(const [i,{id,m,ids}] of targets.entries()){
  const prefix=targets.length>1?(i+1)+' dari '+targets.length+' · ':''
  if(speechJob!==job)return
  speechNote.textContent=prefix+'Membaca suara…'
  try{
   const file=localFiles[m.key]||await fileDB(m.key)
   if(!file)throw Error('Hubungkan kembali file asli di panel Media pada browser ini.')
   if(m.dur>1800||file.size>1024**3)throw Error('Gunakan media maksimal 30 menit dan 1 GB.')
   const ctx=new OfflineAudioContext(1,16000,16000),decoded=await ctx.decodeAudioData(await file.arrayBuffer())
   if(speechJob!==job)return
   const data=new Float32Array(decoded.length)
   for(let j=0;j<decoded.numberOfChannels;j++){
    const ch=decoded.getChannelData(j)
    for(let k=0;k<data.length;k++)data[k]+=ch[k]/decoded.numberOfChannels
   }
   speechNote.textContent=prefix+'Menyiapkan pengenalan suara. Pertama kali bisa beberapa menit.'
   const chunks=await new Promise((resolve,reject)=>{
    job.reject=reject
    worker.onerror=()=>reject(Error('Pengenalan suara tidak dapat dimuat. Periksa koneksi, lalu coba lagi.'))
    worker.onmessage=({data:d})=>{
     if(d.error){console.warn(d.error);reject(Error('Pengenalan suara gagal. Coba lagi.'))}
     else if(d.chunks)resolve(d.chunks)
     else speechNote.textContent=prefix+(d.working?'Mengenali ucapan…':'Mengunduh pengenalan suara · '+d.progress+'. Biarkan jendela ini terbuka.')
    }
    worker.postMessage(data,[data.buffer])
   })
   if(speechJob!==job)return
   let words=[],last=0
   for(const {timestamp:[a,b],text} of chunks){
    const start=Math.max(last,Math.round(a*1000)/1000),end=Math.min(m.dur,Math.round((b??(start+.35))*1000)/1000)
    if(text.trim()&&end-start>.005){words.push([start,end,text.trim()]);last=end}
   }
   if(!words.length)throw Error('Tidak ada ucapan.')
   const p=JSON.parse(project())
   for(const k of ids)p.media[k].words=words
   validate(p)
   for(const k of ids)mInfo[k].words=words
   await sync()
  }catch(e){if(speechJob!==job)return;failures++;lastError=e.message;console.warn(e.message)}
 }
 if(speechJob!==job)return
 cancelSpeech();paintSpeech(failures?(failures>1?failures+' media gagal. ':'')+lastError:undefined)
 return !failures
}
function subtitleSources(p){
 const sources=new Set()
 for(const c of p.clips){
  if(c.type!=='media'||p.tracks[c.track]?.m||p.master===0||(p.tracks.some(t=>t.s)&&!p.tracks[c.track]?.s)||(c.vol===0&&!c.keys?.vol))continue
  const id=p.media[c.src].from||c.src,m=p.media[id]
  if(m&&m.kind!=='img'&&m.key!==SCORE_KEY)sources.add(id)
 }
 return sources
}
function subtitlePrompt(button){
 return button.querySelector('svg')?(button.getAttribute('aria-label')||''):button.textContent
}
function setSubtitlePrompt(button,label){
 button.title=label
 button.setAttribute('aria-label',label)
 if(!button.querySelector('svg'))button.textContent=label
}
async function createSubtitles(button){
 if(conflict||speechJob)return say('Tunggu hingga editor siap.')
 const p=JSON.parse(project()),sources=subtitleSources(p)
 if(!sources.size&&!speechRows(p).length)return say('Tambahkan video atau audio berisi ucapan ke timeline dan aktifkan suaranya.')
 if(p.clips.some(c=>c.autoCaption)&&subtitlePrompt(button)!=='Ganti subtitle otomatis'){
  setSubtitlePrompt(button,'Ganti subtitle otomatis')
  if(button.querySelector('svg'))say('Klik lagi untuk mengganti subtitle otomatis.')
  return
 }
 setSubtitlePrompt(button,'Buat subtitle')
 setPlay(false)
 const pending=[...sources].filter(id=>!p.media[id].words?.length)
 if(pending.length){
  speechWords.replaceChildren();$('speechTools').hidden=true;speechStart.hidden=true
  speechPanel.querySelector('h2').textContent='Membuat subtitle'
  speechPanel.showModal()
  const ok=await transcribeTargets(pending.map(id=>({id,m:p.media[id],ids:[id]})))
  speechPanel.querySelector('h2').textContent='Dialog'
  if(!ok||!speechPanel.open)return
  speechPanel.close()
 }
 if(conflict||loading||rec)return say('Editor berubah. Coba lagi.')
 try{
  const next=speechEdit(JSON.parse(project()),[],true)
  const captions=next.clips.filter(c=>c.autoCaption)
  save();S.t=captions[0].start;apply(next);sync();returnToPreview()
  say(captions.length+' subtitle ditambahkan ke timeline.')
 }catch(e){say(e.message)}
}
$('bSubs').onclick=()=>createSubtitles($('bSubs'))
