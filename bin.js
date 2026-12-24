const binIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 15l5-5 5 5 3-3 5 5"/><circle cx="16" cy="8" r="1"/></svg>'
menu.querySelector('[data-up]').insertAdjacentHTML('afterend','<button id="openBin">'+binIcon+'Media<small id="binStatus"></small></button>')
const libraryImport=$('binImport')
libraryImport.classList.remove('ev-ic')
libraryImport.classList.add('studioAction')
libraryImport.innerHTML=bAdd.innerHTML+'<span>Impor</span>'
const libraryTypes={Video:{kind:'vid',accept:'video/*'},Foto:{kind:'img',accept:'image/*'},Audio:{kind:'aud',accept:'audio/*'}}
function currentLibraryType(){
 if(!workspace.classList.contains('docked'))return null
 return libraryTypes[assetKind==='Audio'?assetKind:assetFilter]||null
}
libraryImport.onclick=()=>{
 if(!ready||loading||rec||conflict)return say('Tunggu hingga editor siap.')
 const file=$('file'),original=file.accept
 file.accept=currentLibraryType()?.accept||original
 try{file.click()}finally{file.accept=original}
}
function chooseOriginals(ids){
 if(!ready||loading||rec||conflict)return say('Tunggu hingga editor siap.')
 const targets=new Map(ids.map(id=>[id,mInfo[id]?.key]))
 const picker=document.createElement('input')
 picker.type='file'
 picker.multiple=ids.length>1
 const kinds=new Set(ids.map(id=>mInfo[id]?.kind))
 picker.accept=Object.values(libraryTypes).filter(t=>kinds.has(t.kind)).map(t=>t.accept).join(',')
 picker.onchange=()=>restoreOriginals([...picker.files],targets)
 picker.click()
}
// The project already ships an instrumental: the AI can place it with
// score:studio-lights-v1, but no human control ever reached it, so the Audio tab
// showed nothing but an Impor button. fileDB() synthesises the file on any
// machine, so this needs no download and no server round trip.
const SCORE_KEY='studio-lights-v1'
async function addScore(){
 if(!ready||loading||rec||conflict)return say('Tunggu hingga editor siap.')
 const had=Object.keys(mInfo).find(id=>mInfo[id].key===SCORE_KEY)
 if(had){openBin();return say('Studio Lights sudah ada di panel Media.')}
 loading=true
 let failed=false
 try{
  const file=await fileDB(SCORE_KEY)
  const id='m'+uid++
  save()
  mInfo[id]={kind:'aud',dur:8,name:'Studio Lights',key:SCORE_KEY,size:file.size}
  localFiles[SCORE_KEY]=file
  const el=await loadFile(id,file,'aud')
  upload(id,file,'aud',el.duration||8,true)
  mInfo[id].name='Studio Lights'
 }catch{failed=true}
 finally{loading=false;organize();draw();render();renderLibrary();sync()}
 if(failed)return say('Studio Lights gagal dimuat.')
 openBin()
 say('Studio Lights siap di panel Media.')
}
// Built-in sound effects (sfx.js): put one on the timeline at the playhead. The media
// entry is created once per effect and reused, so the Media panel does not fill up.
async function addSfx(fxId){
 if(!ready||loading||rec||conflict)return say('Tunggu hingga editor siap.')
 const fx=sfxById(fxId);if(!fx)return
 const key=sfxKey(fx.id)
 let id=Object.keys(mInfo).find(k=>mInfo[k].key===key)
 loading=true
 let failed=false
 try{
  if(!id||!media[id]){
   const file=await fileDB(key)
   if(!id){id='m'+uid++;save();mInfo[id]={kind:'aud',dur:fx.dur,name:fx.name,key,size:file.size}}
   localFiles[key]=file
   const el=await loadFile(id,file,'aud')
   upload(id,file,'aud',el.duration||fx.dur,true)
   mInfo[id].name=fx.name
  }
 }catch{failed=true}
 finally{loading=false}
 if(failed){organize();draw();render();renderLibrary();sync();return say(fx.name+' gagal dimuat.')}
 add({type:'media',src:id,name:fx.name},Math.min(fx.dur,mInfo[id].dur||fx.dur))
 organize();renderLibrary();sync()
 say(fx.name+' ditambahkan di playhead.')
}
// Listen before adding. One sound plays at a time; pressing again stops it.
let soundPreview=null
function listenFace(button,on){
 if(!button)return
 button.setAttribute('aria-pressed',String(on));button.innerHTML=on?I.pause:I.play
}
function stopSound(){
 const now=soundPreview;soundPreview=null
 if(!now)return
 now.audio?.pause();listenFace(now.button,false);if(now.url)URL.revokeObjectURL(now.url)
}
async function previewSound(key,button){
 const same=soundPreview?.key===key
 stopSound()
 if(same)return
 const mine=soundPreview={key,button}
 listenFace(button,true)
 try{
  const file=localFiles[key]||await fileDB(key)
  if(soundPreview!==mine)return
  if(!file)throw Error('missing')
  mine.url=URL.createObjectURL(file);mine.audio=new Audio(mine.url)
  mine.audio.onended=()=>{if(soundPreview===mine)stopSound()}
  await mine.audio.play()
 }catch{if(soundPreview===mine){stopSound();say('Suara ini tidak bisa diputar.')}}
}
function listenButton(parent,key,name){
 const b=elementAt(parent,'button','trackAdd listen')
 b.type='button';b.dataset.key=key;b.title='Dengarkan';b.setAttribute('aria-label','Dengarkan '+name)
 listenFace(b,false)
 b.onclick=e=>{e.stopPropagation();previewSound(key,b)}
 return b
}
// A redrawn list takes over the sound that is playing; without a button to stop it, it stops.
function settleSound(){
 if(!soundPreview)return
 const b=assetKind==='Audio'&&[...document.querySelectorAll('#libraryPanel .listen')].find(b=>b.dataset.key===soundPreview.key&&!b.closest('[hidden]'))
 if(!b)return stopSound()
 soundPreview.button=b;listenFace(b,true)
}
let pendingRemoval=null
// Nothing could remove an inventory entry before, so project.media only ever
// grew and the server-side sample collector had no orphans to reclaim.
function removeMedia(row,expected){
 if(!ready||loading||rec||conflict)return say('Tunggu hingga editor siap.')
 const ids=new Set(row.ids)
 // Extracted audio points back at its source and never gets a tile of its own.
 for(const [id,m] of Object.entries(mInfo))if(m.from&&ids.has(m.from))ids.add(id)
 const doomed=S.clips.filter(c=>c.type==='media'&&ids.has(c.src))
 const run=()=>{
  setPlay(false);save()
  if(doomed.length){
   const gone=new Set(doomed.map(c=>c.id))
   S.clips=S.clips.filter(c=>!gone.has(c.id))
   if(gone.has(sel))sel=null
   grp.clear()
  }
  const keys=new Set()
  for(const id of ids){const key=releaseMedia(id);if(key)keys.add(key)}
  // Duplicate imports share a key, so only reclaim the stored copy once nothing
  // points at it. localFiles keeps the bytes for the rest of the session so an
  // undo can re-attach; a reload is what makes the removal final.
  const live=new Set(Object.values(mInfo).map(m=>m.key))
  for(const key of keys)if(!live.has(key))for(const k of [key,'last-render:'+key])dropFile(k).catch(()=>{})
  organize();draw();render();upd();insp();renderLibrary();sync()
  say(doomed.length?'Media dan '+doomed.length+' klip dihapus.':'Media dihapus.')
 }
 if(expected){
  const dlg=$('binConfirm')
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>dlg.close(),120000)
   dlg.addEventListener('close',()=>{clearTimeout(timer);reject(Error('Penghapusan dibatalkan'))},{once:true})
   pendingRemoval=()=>{
    if(revision!==expected||project()!==baseline||conflict||rec||loading)return reject(Error('Proyek berubah'))
    try{run();resolve()}catch(e){reject(e)}
   }
   $('binConfirmText').textContent='Hapus '+row.m.name+' dan '+doomed.length+' klip dari proyek ini?'
   dlg.showModal()
  })
 }
 if(!doomed.length)return run()
 pendingRemoval=run
 $('binConfirmText').textContent='"'+row.m.name+'" dipakai '+doomed.length+' klip. Hapus media beserta klipnya?'
 $('binConfirm').showModal()
}
$('binConfirmGo').onclick=()=>{const go=pendingRemoval;$('binConfirm').close();go?.()}
$('binConfirm').onclose=()=>{pendingRemoval=null}
function mediaGroups(){
 const groups=new Map()
 for(const [id,m] of Object.entries(mInfo)){
  if(m.from)continue
  const key=JSON.stringify([m.kind,m.name,m.size,m.dur])
  if(!groups.has(key))groups.set(key,{id,m,ids:[]})
  const row=groups.get(key);row.ids.push(id)
  if(media[id]&&!media[row.id])row.id=id
 }
 const list=[...groups.values()]
 for(const row of list)row.clip=S.clips.find(c=>row.ids.includes(c.src))
 return list
}
function fitClips(){
 if(!total())return
 zoom(Math.min(40,(tl.clientWidth-GUT-24)/total()),false)
 tl.scrollLeft=0
}
function appendUnused(rows){
 if(loading||rec||conflict||!ready)return
 const pending=rows.filter(r=>!r.clip&&media[r.id])
 if(!pending.length)return
 setPlay(false);save();grp.clear();S.t=total()
 for(const {id,m} of pending){
  const c=mk({type:'media',src:id,name:m.name,start:total(),dur:m.dur||4})
  c.track=freeTrack(c.start,c.dur,[],kindOf(c));S.clips.push(c)
  if(c.start===S.t)sel=c.id
 }
 organize();fitClips();render();sync()
}
function openBin(){
 if(rec||loading||!ready)return
 setPlay(false)
 assetKind='Media';assetFilter='Semua';showAssets()
 setPanel('media',true)
 $('binImport').focus({preventScroll:true})
}
function renderLibrary(){
 const rows=libraryRows(),grid=$('binGrid')
 if(assetKind==='Audio')updateAudioShelf(rows)
 if(assetKind==='Media')updateMediaShelf(rows)
 const view=assetKind+'/'+assetFilter
 const priorScroll=grid.dataset.view===view?grid.scrollTop:0
 grid.dataset.view=view
 const missing=rows.filter(row=>row.ids.some(id=>!media[id]))
 const reconnect=$('binReconnect')
 reconnect.hidden=missing.length<2
 reconnect.textContent='Hubungkan ('+missing.length+')'
 reconnect.title='Pilih beberapa file asli sekaligus'
 reconnect.onclick=()=>chooseOriginals(missing.flatMap(row=>row.ids))
 $('binCount').textContent=rows.length
 grid.replaceChildren()
 for(const row of rows){
  const {id,m,clip}=row,src=media[id],b=document.createElement('button')
  const thumb=src?.poster||src?.thumb
  const action=!src?'Hubungkan':clip?'Ke klip':'Tambahkan'
  b.title=action+' · '+m.name;b.setAttribute('aria-label',b.title)
  const mark=clip?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m4 12 5 5L20 6"/></svg>':bAdd.innerHTML
  b.innerHTML='<span class="still">'+(!src?'<small>Hubungkan</small>':thumb?'<img alt="">':m.kind==='aud'?'♪':binIcon)+(src?'<i>'+mark+'</i>':'')+(m.dur?'<b>'+fmt(m.dur).slice(0,-3)+'</b>':'')+'</span><span class="filename"><bdi dir="auto"></bdi></span>'
  if(thumb)b.querySelector('img').src=thumb
  b.querySelector('bdi').textContent=m.name
  b.onclick=()=>{
   if(!src)return chooseOriginals(row.ids)
   returnToPreview()
   if(!clip){appendUnused([row]);return}
   grp.clear();sel=clip.id;S.t=clip.start;draw();render();upd();insp()
   tl.scrollLeft=Math.max(0,S.t*S.pps-32)
  }
  const cell=document.createElement('div')
  cell.className='binCell'
  const kill=document.createElement('button')
  kill.type='button'
  kill.className='binRemove'
  kill.innerHTML=bDel.innerHTML
  kill.title='Hapus '+m.name+' dari media'
  kill.setAttribute('aria-label',kill.title)
  kill.onclick=e=>{e.stopPropagation();removeMedia(row)}
  cell.append(b)
  if(m.kind==='aud'&&src)listenButton(cell,m.key,m.name)
  cell.append(kill)
  grid.append(cell)
 }
 grid.scrollTop=priorScroll
 settleSound()
}
