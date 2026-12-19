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
 speechStart.textContent='Draf lokal'+(pending?' · '+pending:'')
 speechNote.textContent=message||(pending?'Whisper Base · Draf lokal disimpan di proyek privat.':speechList.length?'Pilih kata untuk dipotong.'+(marks.size?' Garis titik menandai saran.':''):'Belum ada dialog di timeline.')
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
 setPlay(false);$('speechSource').hidden=true;speechSubs.checked=false;paintSpeech();speechPanel.showModal()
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
  a.currentTime=Math.max(0,c.in+(r.start-c.start)*sp-.65);a.playbackRate=sp
  const end=c.in+(Math.max(...[...speechPick].map(i=>speechList[i]).filter(v=>v.id===c.id).map(v=>v.end))-c.start)*sp+.65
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
 if(j){j.reject?.(Error('Dibatalkan'));j.worker.terminate();URL.revokeObjectURL(j.url)}
}
speechPanel.onclose=cancelSpeech
speechStart.onclick=async()=>{
 if(speechJob){cancelSpeech();paintSpeech('Dihentikan.');return}
 stopListen()
 const targets=speechTargets(),url=URL.createObjectURL(new Blob([WORKER_SOURCE],{type:'text/javascript'}))
 let worker
 try{worker=new Worker(url,{type:'module'})}catch{URL.revokeObjectURL(url);speechNote.textContent='Browser memblokir transkripsi lokal.';return}
 const job=speechJob={worker,url}
 speechStart.textContent='Stop';speechState()
 let failures=0
 for(const [i,{id,m,ids}] of targets.entries()){
  const prefix=(i+1)+'/'+targets.length+' · '
  if(speechJob!==job)return
  speechNote.textContent=prefix+'Membaca audio…'
  try{
   const file=localFiles[m.key]||await fileDB(m.key)
   if(!file||m.dur>1800||file.size>1024**3)throw Error('Media tidak tersedia atau terlalu besar.')
   const ctx=new OfflineAudioContext(1,16000,16000),decoded=await ctx.decodeAudioData(await file.arrayBuffer())
   if(speechJob!==job)return
   const data=new Float32Array(decoded.length)
   for(let j=0;j<decoded.numberOfChannels;j++){
    const ch=decoded.getChannelData(j)
    for(let k=0;k<data.length;k++)data[k]+=ch[k]/decoded.numberOfChannels
   }
   speechNote.textContent=prefix+'Memuat model…'
   const chunks=await new Promise((resolve,reject)=>{
    job.reject=reject
    worker.onerror=()=>reject(Error('Model tidak tersedia.'))
    worker.onmessage=({data:d})=>{
     if(d.error)reject(Error(d.error))
     else if(d.chunks)resolve(d.chunks)
     else speechNote.textContent=prefix+(d.working?'Menyalin dialog…':'Memuat model · '+d.progress+'%')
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
  }catch(e){if(speechJob!==job)return;failures++;console.warn(e.message)}
 }
 if(speechJob!==job)return
 cancelSpeech();paintSpeech(failures?failures+' media gagal. Cek koneksi model dan file sumber.':undefined)
}
$('speechImport').onclick=()=>{
 const pick=$('speechSource')
 if(speechJob)return
 if(!pick.hidden){pick.hidden=true;return}
 pick.replaceChildren(new Option('Pilih video atau audio…',''))
 for(const {id,m} of mediaGroups())if(m.kind!=='img')pick.add(new Option(m.name,id))
 pick.hidden=false
}
$('speechSource').onchange=()=>{if($('speechSource').value)$('speechFile').click()}
$('speechFile').onchange=async e=>{
 const file=e.target.files[0],id=$('speechSource').value
 e.target.value=''
 if(!file||!id||speechJob)return
 try{
  const m=mInfo[id],words=[]
  if(file.size>2000000)throw Error()
  const time=s=>s.replace(',','.').split(':').reduce((v,x)=>v*60+Number(x),0)
  const raw=await file.text()
  if(!speechPanel.open||speechJob)return
  for(const block of raw.replace(/\r/g,'').split(/\n\s*\n/)){
   const match=block.match(/([\d:]+[.,]\d+)\s*-->\s*([\d:]+[.,]\d+).*\n([\s\S]+)/)
   if(!match)continue
   let a=time(match[1]),b=time(match[2]),txt=match[3].replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim()
   if(txt)words.push([a,Math.min(b,m.dur),txt])
  }
  if(!words.length)throw Error()
  const p=JSON.parse(project());p.media[id].words=words;validate(p)
  m.words=words;$('speechSource').hidden=true;paintSpeech('Waktu mengikuti segmen subtitle.');sync()
 }catch{speechNote.textContent='Cek format dan waktu subtitle sumber.'}
}
