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
 if($('mediaBin').open)$('mediaBin').close()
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
 if(wideScreen.matches){assetKind='Media';assetFilter='Semua';showAssets();dockVisible=true;arrange();$('binImport').focus();return}
 renderLibrary()
 $('mediaBin').showModal()
}
function renderLibrary(){
 const rows=libraryRows(),grid=$('binGrid'),dlg=$('mediaBin')
 const view=workspace.classList.contains('docked')?assetKind+'/'+assetFilter:'dialog'
 const priorScroll=grid.dataset.view===view?grid.scrollTop:0
 grid.dataset.view=view
 const missing=rows.filter(row=>row.ids.some(id=>!media[id]))
 const reconnect=$('binReconnect')
 reconnect.hidden=missing.length<2
 reconnect.textContent='Hubungkan ('+missing.length+')'
 reconnect.title='Pilih beberapa file asli sekaligus'
 reconnect.onclick=()=>chooseOriginals(missing.flatMap(row=>row.ids))
 $('binCount').textContent=rows.length
 $('binAll').hidden=!rows.some(r=>media[r.id]&&!r.clip)
 $('binAll').onclick=()=>{dlg.close();appendUnused(rows)}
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
   dlg.close()
   if(!clip){appendUnused([row]);return}
   grp.clear();sel=clip.id;S.t=clip.start;draw();render();upd();insp()
   tl.scrollLeft=Math.max(0,S.t*S.pps-32)
  }
  grid.append(b)
 }
 grid.scrollTop=priorScroll
}
