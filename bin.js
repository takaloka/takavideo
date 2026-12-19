const binIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 15l5-5 5 5 3-3 5 5"/><circle cx="16" cy="8" r="1"/></svg>'
menu.querySelector('[data-up]').insertAdjacentHTML('afterend','<button id="openBin">'+binIcon+'Media<small id="binStatus"></small></button>')
$('binImport').innerHTML=bAdd.innerHTML
$('binImport').onclick=()=>{$('mediaBin').close();$('file').click()}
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
 const rows=mediaGroups(),grid=$('binGrid'),dlg=$('mediaBin')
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
   dlg.close()
   if(!src){$('file').click();return}
   if(!clip){appendUnused([row]);return}
   grp.clear();sel=clip.id;S.t=clip.start;draw();render();upd();insp()
   tl.scrollLeft=Math.max(0,S.t*S.pps-32)
  }
  grid.append(b)
 }
 dlg.showModal()
}
