const propertyView=document.createElement('div')
propertyView.id='propertyView'
inspector.prepend(propertyView)
const assetView=document.createElement('div')
assetView.id='assetView'
libraryPanel.prepend(assetView)
let assetKind='Media',assetFilter='Semua',propertyKind='',propertySub='',propertyKey='',lastType='',transitionId=null,forcePropertyPaint=false
const foldedGroups=new Map()
const noiseStrength=new WeakMap()
function elementAt(parent,tag,cls='',label=''){
 const node=document.createElement(tag)
 node.className=cls;node.textContent=label;parent.append(node);return node
}
function panelButton(parent,label,action){
 const b=elementAt(parent,'button','',label)
 if(parent.matches('.actionList,.fields'))b.classList.add('studioAction')
 b.type='button';b.onclick=()=>{if(!rec&&!loading&&ready)action()};return b
}
const textIcons={
 transcript:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M6 4.5h9l3.5 3.5V19.5H6z"/><path d="M15 4.5V8h3.5"/><path d="M9 12h6M9 15.5h4"/></svg>',
 emphasize:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h8M4 12h6M4 17h8"/><path d="m13.2 16.4 5-8.6 2.2 1.3-5 8.6-2.6.7z"/></svg>'
}
function iconAction(parent,label,icon,action){
 const b=panelButton(parent,'',action)
 b.classList.add('iconAction')
 b.setAttribute('aria-label',label)
 b.title=label
 b.innerHTML=textIcons[icon]
 return b
}
function tabsAt(parent,labels,value,onPick,sub=false){
 const nav=elementAt(parent,'nav',sub?'segments':'categories')
 for(const label of labels){
  const b=panelButton(nav,label,()=>onPick(label))
  b.setAttribute('aria-pressed',String(value===label))
 }
}
const textPresets=[
 {"name":"Judul","ff":"anton","sz":0.16,"col":"#ffffff","y":0.54},
 {"name":"Sorotan","ff":"bebas","sz":0.14,"col":"#ffd65c","y":0.54},
 {"name":"Kutipan","ff":"playfair","sz":0.10,"col":"#ffead1","y":0.48},
 {"name":"Catatan","ff":"pacifico","sz":0.09,"col":"#ffbbca","y":0.68},
 {"name":"Lokasi","ff":"mono","sz":0.07,"col":"#9fe5da","y":0.18},
 {"name":"Nama","ff":"biasa","sz":0.08,"col":"#ffffff","y":0.82}
]
function filterAudioRows(rows,category,query){
 if(category==='Musik')return []
 const term=query.trim().toLowerCase()
 return rows.filter(r=>(category!=='Terpakai'||r.clip)&&r.m.name.toLowerCase().includes(term))
}
function updateAudioShelf(rows){
 const query=$('audioSearch').value.trim().toLowerCase()
 const score=$('audioShelf').querySelector('.trackRow')
 score.hidden=assetFilter!=='Musik'||!score.textContent.toLowerCase().includes(query)
 $('audioHeading').textContent=assetFilter
 for(const b of $('audioCategories').children)b.setAttribute('aria-pressed',String(b.textContent===assetFilter))
 const empty=$('audioEmpty')
 empty.hidden=!!rows.length||!score.hidden
 empty.textContent=query?'Audio tidak ditemukan.':assetFilter==='Terpakai'?'Belum ada audio di timeline.':'Impor audio untuk mengisi koleksi.'
}
function motionPanel(content){
 const box=elementAt(content,'div','motionOptions')
 const label=elementAt(box,'label','','Gaya per frasa')
 const select=elementAt(label,'select')
 select.add(new Option('Pilih otomatis','auto'))
 for(const style of motionStyles())select.add(new Option(style,style))
 const zoom=elementAt(box,'label','','Zoom kamera ')
 const camera=elementAt(zoom,'input')
 camera.type='checkbox';camera.checked=true
 const actions=elementAt(box,'div','actionList')
 panelButton(actions,'Buka transkripsi',openSpeech)
 const button=panelButton(actions,'Buat dari transkrip',()=>{
  if(conflict||speechJob)return say('Tunggu hingga editor siap.')
  const p=JSON.parse(project())
  if(!speechRows(p).length){openSpeech();return}
  if(p.clips.some(c=>c.autoCaption)&&button.textContent!=='Ganti subtitle otomatis'){
   button.textContent='Ganti subtitle otomatis'
   return
  }
  try{
   const next=speechEdit(p,[],true,{style:select.value,camera:camera.checked})
   save();apply(next);sync()
   button.textContent='Buat dari transkrip'
   const captions=next.clips.filter(c=>c.autoCaption)
   returnToPreview()
   previewRange(captions[0].start,captions.at(-1).start+captions.at(-1).dur)
  }catch(e){say(e.message)}
 })
 return box
}
function motionTile(grid,motion){
 const preset={type:'text',name:'yang paling penting itu konsisten',motion,focusWord:2,sz:.092,y:.72}
 const tile=panelButton(grid,'',()=>{returnToPreview();add({...preset},3,[1,0])})
 tile.className='fxTile motionTile';tile.title=motion
 const canvas=elementAt(elementAt(tile,'span','still'),'canvas')
 canvas.width=360;canvas.height=225
 elementAt(tile,'span','filename',motion)
 const g=canvas.getContext('2d'),demo={...preset,x:.5,y:.5,dur:2,sz:.31}
 function paint(t){
  g.fillStyle='#202126';g.fillRect(0,0,360,225)
  paintKinetic(g,demo,kineticLayout(g,demo,360,225,true),t)
 }
 let frame=0
 const reset=()=>{cancelAnimationFrame(frame);frame=0;paint(motion==='Highlight'?1.08:1.7)}
 const play=()=>{
  if(stillMotion.matches||frame)return
  const start=performance.now()
  function tick(now){
   if(!tile.isConnected||!tile.getClientRects().length){reset();return}
   paint(((now-start)/1000)%2)
   frame=requestAnimationFrame(tick)
  }
  frame=requestAnimationFrame(tick)
 }
 tile.onpointerenter=tile.onfocus=play
 tile.onpointerleave=tile.onblur=reset
 reset()
 Promise.all(motionFonts(demo).map(key=>faceReady(textFont(key)))).then(()=>{if(tile.isConnected&&!frame)reset()})
}
function showAssets(){
 assetView.replaceChildren()
 tabsAt(assetView,['Media','Audio','Teks','Efek','Transisi','Subtitle'],assetKind,k=>{
  assetKind=k;assetFilter='Semua';showAssets();binSignature='';refreshPanels()
 })
 const files=['Media','Audio'].includes(assetKind)
 libraryPanel.classList.toggle('assetActions',!files)
 if(assetKind==='Media')tabsAt(assetView,['Semua',...Object.keys(libraryTypes).filter(k=>k!=='Audio')],assetFilter,k=>{assetFilter=k;showAssets();renderLibrary()},true)
 const shelf=$('audioShelf'),categories=$('audioCategories'),audio=assetKind==='Audio'
 libraryPanel.classList.toggle('audioMode',audio)
 shelf.hidden=categories.hidden=!audio
 if(audio&&assetFilter==='Semua'){
  assetFilter='Musik'
  $('audioSearch').value=''
 }
 if(audio&&!categories.childElementCount){
  for(const label of ['Milik saya','Musik','Terpakai'])panelButton(categories,label,()=>{
   assetFilter=label;$('audioSearch').value='';renderLibrary()
  })
  $('audioSearch').oninput=()=>renderLibrary()
  const row=elementAt(shelf,'button','trackRow')
  row.type='button'
  const text=elementAt(row,'span','trackText')
  elementAt(text,'span','trackName','Studio Lights')
  elementAt(text,'span','trackMeta','120 BPM · 00:08')
  elementAt(row,'span','trackAdd','+').setAttribute('aria-hidden','true')
  row.title='Tambahkan Studio Lights ke Media'
  row.onclick=()=>{if(!rec&&!loading&&ready)addScore()}
 }
 if(files)return
 if(assetKind==='Subtitle'){
  const actions=elementAt(assetView,'div','actionList')
  const button=panelButton(actions,'Buat subtitle',()=>createSubtitles(button))
  return
 }
 const split=elementAt(assetView,'div','assetSplit')
 const rail=elementAt(split,'div','assetRail')
 rail.setAttribute('role','group')
 rail.setAttribute('aria-label','Kategori '+assetKind)
 const content=elementAt(split,'div','assetResults')
 const search=elementAt(content,'input','assetSearch')
 search.type='search';search.placeholder='Cari '+assetKind.toLowerCase()
 search.setAttribute('aria-label',search.placeholder)
 const grid=elementAt(content,'div','fxGrid')
 const empty=elementAt(content,'span','assetEmpty','Tidak ada hasil.')
 empty.setAttribute('role','status')
 const isText=assetKind==='Teks'
 const groups=isText?{Gerak:motionStyles(),...assetGroups.Teks}:assetGroups[assetKind]
 const auto=isText?motionPanel(content):null
 let category=isText?'Gerak':'Semua'
 function filterTiles(){
  const term=search.value.trim().toLowerCase()
  for(const b of rail.querySelectorAll('[aria-pressed]'))b.setAttribute('aria-pressed',String(b.textContent===category))
  const automatic=category==='Otomatis'
  if(auto)auto.hidden=!automatic
  search.hidden=grid.hidden=automatic
  let count=0
  for(const tile of grid.children){
   tile.hidden=!!(groups[category]&&!groups[category].includes(tile.title))||!tile.textContent.toLowerCase().includes(term)
   if(!tile.hidden)count++
  }
  empty.hidden=automatic||count>0
  content.scrollTop=0
 }
 search.oninput=filterTiles
 if(assetKind==='Teks'){
  const addText=panelButton(rail,'+ Teks',()=>{returnToPreview();menu.querySelector('[data-tx]').click()})
  addText.setAttribute('aria-label','Tambah teks')
  for(const style of motionStyles())motionTile(grid,style)
  for(const preset of textPresets){
   const face=textFont(preset.ff)
   const tile=panelButton(grid,'',()=>{returnToPreview();add({type:'text',...preset},4,[1,0])})
   tile.className='fxTile'
   tile.title=preset.name
   const sample=elementAt(tile,'span','still textSample',preset.name)
   Object.assign(sample.style,{fontFamily:face.f,fontWeight:face.w,color:preset.col,fontSize:`${preset.sz*100+5}px`})
   elementAt(tile,'span','filename',face.n)
   faceReady(face)
  }
 }
 if(assetKind==='Efek'||assetKind==='Transisi'){
  const fx=assetKind==='Efek'
  for(const b of menu.querySelectorAll(fx?'[data-fx]':'[data-tr]'))fxTile(grid,b.textContent,fx,()=>{returnToPreview();b.click()})
  paintFxTiles()
 }
 for(const label of [...(isText?['Otomatis']:[]),'Semua',...Object.keys(groups)]){
  const b=panelButton(rail,label,()=>{category=label;search.value='';filterTiles()})
  b.setAttribute('aria-pressed','false')
 }
 filterTiles()
}
// A name alone says nothing about what an effect does; the only way to find out
// was to apply it and undo. Each tile previews the real thing, through the same
// composeFx() the canvas uses, so a new effect gets a preview for free.
// Transitions peak at the midpoint, where Dip hitam is solid black and Flash is
// solid white: tiles that say nothing. A quarter in, both shots are still on
// screen and the move reads.
const FX_W=240,FX_H=150,FX_CYCLE=1.2,FX_STILL=.5,TR_STILL=.25
const stillMotion=matchMedia('(prefers-reduced-motion: reduce)')
let fxFrame=0,fxPlaying=null,fxStart=0,fxSource=null,fxShotB=null,fxStage=null
// Rebuilding both stand-in shots at project resolution on every animation frame
// is pure waste: they only change when the panel is reopened or the canvas is
// resized, so build them once and reuse.
let fxDirty=true,fxStamp=0
// Several effects are written in absolute pixels — Retro Shake's scanlines and
// HUD, Diamond's sparkles, Glitch's slice offsets. Composed straight into a
// 240px tile they come out many times too large, so the tile stops describing
// what the effect does. Compose at the project's own size, then scale down.
function fxStageFor(w,h){
 if(!fxStage)fxStage=document.createElement('canvas')
 if(fxStage.width!==w||fxStage.height!==h){fxStage.width=w;fxStage.height=h}
 return fxStage
}
function fxFrameFor(w,h){
 if(!fxSource)fxSource=document.createElement('canvas')
 if(!fxDirty&&fxSource.width===w&&fxSource.height===h)return fxSource
 fxDirty=false
 fxSource.width=w;fxSource.height=h
 const g=fxSource.getContext('2d')
 // off holds the composite before effects. With nothing on the timeline it only
 // holds the empty-state notice, which previews almost nothing, so stand in a
 // frame that has the contrast and colour an effect needs to be legible.
 if(S.clips.some(c=>S.t>=c.start&&S.t<c.start+c.dur&&(c.type==='gen'||isVis(c)))&&off.width&&off.height){
  const s=Math.max(w/off.width,h/off.height),dw=off.width*s,dh=off.height*s
  g.drawImage(off,(w-dw)/2,(h-dh)/2,dw,dh)
  return fxSource
 }
 const sky=g.createLinearGradient(0,0,0,h)
 sky.addColorStop(0,'#2b3f6b');sky.addColorStop(.55,'#7c5a86');sky.addColorStop(1,'#d98f5a')
 g.fillStyle=sky;g.fillRect(0,0,w,h)
 g.fillStyle='#ffd79a';g.beginPath();g.arc(w*.7,h*.38,h*.14,0,7);g.fill()
 g.fillStyle='#1b2033';g.beginPath();g.moveTo(0,h)
 g.lineTo(w*.22,h*.55);g.lineTo(w*.43,h*.82);g.lineTo(w*.63,h*.46);g.lineTo(w,h*.78);g.lineTo(w,h)
 g.closePath();g.fill()
 return fxSource
}
// A transition needs two shots to say anything. The second is the first turned
// into a plainly different one, so a wipe reads as a wipe whatever is loaded.
function fxSecondShot(a,w,h){
 if(!fxShotB)fxShotB=document.createElement('canvas')
 if(fxShotB.width===w&&fxShotB.height===h&&fxShotB.dataset.of===String(a.width)+'x'+a.height+':'+fxStamp)return fxShotB
 fxShotB.width=w;fxShotB.height=h
 fxShotB.dataset.of=String(a.width)+'x'+a.height+':'+fxStamp
 const g=fxShotB.getContext('2d')
 g.setTransform(-1,0,0,1,w,0)
 g.filter='hue-rotate(150deg) saturate(1.3) brightness(1.1)'
 g.drawImage(a,0,0)
 return fxShotB
}
function paintFxTile(canvas,phase){
 const name=canvas.dataset.fx
 const stage=fxStageFor(W,H),s=stage.getContext('2d')
 s.setTransform(1,0,0,1,0,0);s.filter='none';s.globalAlpha=1
 const a=fxFrameFor(W,H)
 if(canvas.dataset.kind==='tr'){
  const b=fxSecondShot(a,W,H)
  s.fillStyle='#000';s.fillRect(0,0,W,H)
  const under=()=>s.drawImage(a,0,0),over=()=>s.drawImage(b,0,0)
  composeTransition(s,W,H,name,phase,under,over,phase<.5?under:over)
 }else composeFx(s,stage,a,W,H,[{n:name,p:phase,lt:phase*FX_CYCLE}],phase*FX_CYCLE)
 // Match the project's aspect so a 9:16 project is not squeezed into the tile.
 const want=Math.max(1,Math.round(canvas.width*H/W))
 if(canvas.height!==want)canvas.height=want
 const g=canvas.getContext('2d')
 g.setTransform(1,0,0,1,0,0);g.filter='none';g.globalAlpha=1
 g.clearRect(0,0,canvas.width,canvas.height)
 g.drawImage(stage,0,0,canvas.width,canvas.height)
}
const stillPhase=c=>c.dataset.kind==='tr'?TR_STILL:FX_STILL
function paintFxTiles(){fxDirty=true;fxStamp++;for(const c of assetView.querySelectorAll('canvas[data-fx]'))paintFxTile(c,stillPhase(c))}
function runFxTile(canvas){
 if(!canvas){fxPlaying=null;cancelAnimationFrame(fxFrame);fxFrame=0;return}
 fxPlaying=canvas;fxStart=performance.now()
 if(fxFrame)return
 const step=now=>{
  if(!fxPlaying||!fxPlaying.isConnected){fxFrame=0;fxPlaying=null;return}
  paintFxTile(fxPlaying,(now-fxStart)%(FX_CYCLE*1000)/(FX_CYCLE*1000))
  fxFrame=requestAnimationFrame(step)
 }
 fxFrame=requestAnimationFrame(step)
}
function fxTile(grid,name,isEffect,action){
 const cell=elementAt(grid,'button','fxTile')
 cell.type='button'
 cell.title=name
 const still=elementAt(cell,'span','still')
 const canvas=elementAt(still,'canvas')
 canvas.width=FX_W;canvas.height=FX_H;canvas.dataset.fx=name;canvas.dataset.kind=isEffect?'fx':'tr'
 elementAt(cell,'span','filename',name)
 cell.onclick=()=>{if(!rec&&!loading&&ready)action()}
 const enter=()=>{if(!stillMotion.matches)runFxTile(canvas)}
 const leave=()=>{if(fxPlaying===canvas){runFxTile(null);paintFxTile(canvas,stillPhase(canvas))}}
 cell.onpointerenter=enter;cell.onfocus=enter
 cell.onpointerleave=leave;cell.onblur=leave
 return cell
}
function libraryRows(){
 const rows=mediaGroups()
 const type=currentLibraryType()
 const filtered=type?rows.filter(({m})=>m.kind===type.kind):rows
 return assetKind==='Audio'?filterAudioRows(filtered,assetFilter,$('audioSearch').value):filtered
}
function paintProperties(){
 if(!hasInspector.matches)return
 const c=cur(),m=c&&mInfo[c.src]
 const transition=transitionId&&S.clips.find(x=>x.id===transitionId&&sel===x.id&&nextOf(x))
 if(!transition)transitionId=null
 const type=transition?'Transisi':!c?'Proyek':c.type==='text'?'Teks':c.type==='fx'?'Efek':({vid:'Video',img:'Gambar',aud:'Audio'}[m?.kind]||'Klip')
 const names=({Video:['Video','Audio','Speed','Animasi','Warna'],Audio:['Audio','Speed'],Gambar:['Gambar','Animasi','Warna'],Teks:['Teks','Animasi']})[type]||[type]
 if(type!==lastType||!names.includes(propertyKind)){propertyKind=names[0];propertySub='';lastType=type}
 const tab=propertyKind,subs=({Video:['Dasar','Latar','Masker'],Gambar:['Dasar','Latar','Masker'],Audio:['Dasar','Lanjutan'],Speed:['Standar','Curve'],Animasi:['Masuk','Keluar'],Warna:['Dasar','Filter']})[tab]||[]
 if(!subs.includes(propertySub))propertySub=subs[0]||''
 const sub=propertySub
 const key=JSON.stringify([type,tab,sub,c,tab==='Warna'&&gradeRefs(c).map(x=>[x.id,x.start,x.name]),!!media[c?.src],m?.kind==="vid"&&hasExt(c),!c&&[S.ar,total(),mediaGroups().length,S.clips.length,$('health').textContent]])
 if(propertyKey===key)return
 if(colorMenuOpen()&&propertyView.dataset.clip&&propertyView.dataset.clip!==(c?.id||''))closeColorMenu()
 if(!forcePropertyPaint&&(colorMenuOpen()||propertyView.contains(document.activeElement)&&document.activeElement.matches('input'))&&propertyView.dataset.clip===c?.id)return
 forcePropertyPaint=false
 propertyKey=key
 const scroll=propertyView.querySelector('.propertyBody')?.scrollTop||0
 propertyView.dataset.clip=c?.id||''
 propertyView.querySelectorAll('.studio-choice').forEach(row=>row.dispose?.())
 document.querySelectorAll('#textFontMenu').forEach(node=>node.remove())
 propertyView.replaceChildren()
 function repaint(){propertyKey='';paintProperties()}
 function change(fn){if(rec||loading||!ready||cur()!==c)return;save();fn();draw();render();repaint()}
 tabsAt(propertyView,names,tab,k=>{propertyKind=k;propertySub='';repaint();propertyView.lastChild.scrollTop=0;render()})
 if(subs.length)tabsAt(propertyView,subs,sub,k=>{propertySub=k;repaint();propertyView.lastChild.scrollTop=0;render()},true)
 const body=elementAt(propertyView,'div','propertyBody')
 function dropdown(parent,id,label,items,current,apply,asyncPick=false){
  const host=elementAt(parent,'div','propertyPicker')
  const field=document.createElement('select')
  field.id=id
  for(const [key,name] of items)field.add(new Option(name,key))
  if(current&&![...field.options].some(opt=>opt.value===current))field.add(new Option(current,current))
  field.value=current
  const trigger=studioChoice(field,label,host)
  trigger.id=id+'Trigger'
  field.onchange=()=>{
   const next=field.value
   if(next===current)return
   if(asyncPick){apply(next);return}
   change(()=>apply(next))
   if(!pointerMode())$(trigger.id)?.focus({preventScroll:true})
  }
 }
 function group(label,keys=[],open=true){
  const id=[tab,sub,label].join('/'),d=elementAt(body,'details'),head=elementAt(d,'summary','',label)
  d.open=foldedGroups.get(id)??open
  d.ontoggle=()=>{if(d.isConnected)foldedGroups.set(id,d.open)}
  if(keys.some(k=>(colorKeys.includes(k)?c.adj?.[k]:c[k])!=null||c.keys?.[k]||(k==='adj'&&colorKeys.some(n=>c.keys?.[n])))){
   const reset=panelButton(head,'↺',()=>change(()=>keys.forEach(k=>{if(colorKeys.includes(k)){c.adj={...c.adj};delete c.adj[k]}else delete c[k];if(c.keys){c.keys={...c.keys};for(const n of k==='adj'?colorKeys:[k])delete c.keys[n]}})))
   reset.title='Atur ulang '+label;reset.setAttribute('aria-label',reset.title)
   reset.addEventListener('click',e=>{e.stopPropagation();e.preventDefault()})
  }
  return elementAt(d,'div','fields')
 }
 function pair(p,name,value){const row=elementAt(p,'div','pair');elementAt(row,'span','',name);elementAt(row,'b','',String(value))}
 function range(p,name,val,min,max,fn,suffix='%',step=1,onCommit){
  const row=elementAt(p,'div','rangeRow')
  elementAt(row,'span','',name)
  const r=elementAt(row,'input');r.type='range';r.min=min;r.max=max;r.step='any';r.setAttribute('aria-label',name)
  const box=elementAt(row,'div','numeric')
  const field=elementAt(box,'input');field.type='text';field.inputMode='decimal';field.autocomplete='off'
  field.setAttribute('aria-label','Nilai '+name)
  field.title=name+' ('+(+min.toFixed(2))+' – '+(+max.toFixed(2))+')'
  if(suffix)elementAt(box,'span','unit',suffix)
  const arrows=elementAt(box,'div','nudges')
  let current=val,started=false,dirty=false
  const display=v=>suffix==='s'&&Number.isInteger(v)?v.toFixed(1):String(+v.toFixed(2))
  function syncValue(v){
   current=v;r.value=v;field.value=display(v);dirty=false
   r.setAttribute('aria-valuetext',field.value+suffix)
  }
  syncValue(val)
  function apply(v){
   if(cur()!==c||rec||loading||!ready||!Number.isFinite(v))return syncValue(current)
   v=clamp(v,min,max)
   if(Math.abs(current-v)>1e-9){
    if(!started){save();started=true}
    fn(v);render()
   }
   syncValue(v)
  }
  function parsed(){
   const raw=field.value.trim().replace(',','.').replace(suffix==='s'?/s$/i:/[%×x]$/i,'').trim()
   return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(raw)?Number(raw):NaN
  }
  function commit(){
   if(dirty)apply(parsed())
   if(started)onCommit?.()
   started=false
   if(tab==='Speed')draw()
  }
  function nudge(dir){
   const base=dirty&&Number.isFinite(parsed())?parsed():current
   apply(+(base+dir*step).toFixed(6));commit()
  }
  for(const dir of [1,-1]){
   const b=panelButton(arrows,'',()=>nudge(dir))
   b.setAttribute('aria-label',(dir>0?'Tambah ':'Kurangi ')+name)
   b.onmousedown=e=>e.preventDefault()
  }
  field.onfocus=()=>field.select()
  field.oninput=()=>{dirty=true}
  field.onblur=commit
  field.onkeydown=e=>{
   if(e.key==='Escape'){e.preventDefault();syncValue(current);field.blur()}
   else if(e.key==='Enter'){e.preventDefault();field.blur()}
   else if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();nudge(e.key==='ArrowUp'?1:-1);field.select()}
  }
  r.oninput=()=>apply(Math.round(+r.value/step)*step)
  r.onchange=()=>{if(started)onCommit?.();started=false;r.blur();draw();render()}
  r.onkeydown=e=>{if(['ArrowLeft','ArrowDown','ArrowRight','ArrowUp'].includes(e.key)){e.preventDefault();nudge(['ArrowUp','ArrowRight'].includes(e.key)?1:-1)}}
  return syncValue
 }
 function keyed(p,name,k,suffix='%',factor=100,offset=0,bounds){
  const [,specLo,specHi]=keySpecs[k],lo=bounds?.[0]??specLo,hi=bounds?.[1]??specHi,display=v=>(v-offset)*factor
  const get=()=>display(keyShown(c,k,clamp((S.t-c.start)/c.dur,0,1)))
  const sync=range(p,name,get(),display(lo),display(hi),v=>{
   if(c.keys?.[k])S.t=c.start+keyTime(c)*c.dur
   putKey(c,k,clamp(v/factor+offset,lo,hi))
  },suffix,1,()=>{if(c.keys?.[k]){draw();upd()}})
  const row=p.lastElementChild
  row.classList.add('keyRow')
  row.addEventListener('pointerdown',()=>{if(playing||playPending)setPlay(false)},true)
  keyButtons(row,c,[k],name,change)
  const nav=row.lastElementChild,update=nav.updateKey
  nav.updateKey=()=>{update();if(!document.activeElement?.matches('input')||!row.contains(document.activeElement))sync(get())}
 }
 function choices(p,items,value,fn){
  const box=elementAt(p,'div','choices')
  for(const [k,label] of items){const b=panelButton(box,label,()=>{if(value!==k)change(()=>fn(k))});b.setAttribute('aria-pressed',String(k===value))}
 }
 function swatches(p,items,value,fn){
  const row=elementAt(p,'div','swatchRow'),box=elementAt(row,'div','swatches')
  box.setAttribute('role','group');box.setAttribute('aria-label','Warna teks')
  for(const item of items){
   const b=panelButton(box,'',()=>{if(value!==item.c)change(()=>fn(item.c))})
   b.style.setProperty('--swatch-fill',item.c)
   b.title=item.n;b.setAttribute('aria-label',item.n);b.setAttribute('aria-pressed',String(item.c===value))
  }
  return box
 }
 function textColor(p,value,fn){
  const hex=colorHex(value)
  const box=swatches(p,TC,hex,fn)
  const custom=panelButton(box,'',()=>openColorMenu(custom,hex,k=>c.col=k))
  custom.title='Warna sendiri';custom.setAttribute('aria-label','Warna sendiri')
  custom.setAttribute('aria-haspopup','dialog');custom.setAttribute('aria-expanded','false');custom.setAttribute('aria-controls','textColorMenu')
  paintCustomSwatch(custom,hex)
 }
 function fontPicker(parent,current,apply){
  const host=elementAt(parent,'div','propertyPicker fontPicker')
  const trigger=panelButton(host,'',()=>{})
  trigger.type='button';trigger.className='studio-choice';trigger.id='textFontTrigger'
  trigger.innerHTML='<span></span><span class="choice-value"></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m4 8 8 8 8-8"/></svg>'
  const face=textFont(current)
  trigger.children[1].textContent=face.n
  trigger.children[1].style.fontFamily=face.f
  trigger.children[1].style.fontWeight=String(face.w)
  trigger.setAttribute('aria-label','Jenis huruf '+face.n)
  trigger.setAttribute('aria-haspopup','listbox');trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-controls','textFontMenu')
  const list=elementAt(host,'div','ev-pop studio-options fontMenu')
  list.id='textFontMenu';list.hidden=true;list.setAttribute('role','listbox');list.setAttribute('aria-label','Jenis huruf')
  const search=elementAt(list,'input','fontSearch');search.type='search';search.placeholder='Cari jenis huruf';search.setAttribute('aria-label','Cari jenis huruf');search.autocomplete='off';search.spellcheck=false
  const cats=elementAt(list,'div','propertyPicker fontCats')
  const catField=document.createElement('select')
  catField.id='fontCatSelect'
  for(const [key,label] of FONT_CATS)catField.add(new Option(label,key))
  catField.value=fontCat
  cats.append(catField)
  const catTrigger=studioChoice(catField,'Kelompok huruf',cats)
  catField.onchange=()=>{fontCat=catField.value;paint()}
  const rows=elementAt(list,'div','fontRows')
  const empty=elementAt(list,'p','fontEmpty','Tidak ada jenis huruf yang cocok.');empty.hidden=true
  const lifecycle=new AbortController()
  const hideCategory=()=>{if(catTrigger.getAttribute('aria-expanded')==='true')cats.querySelector('.studio-options')?.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))}
  const close=(restore=false)=>{hideCategory();list.hidden=true;trigger.setAttribute('aria-expanded','false');if(restore)trigger.focus({preventScroll:true})}
  const place=()=>{
   if(list.hidden)return
   const r=trigger.getBoundingClientRect(),gap=4
   list.style.width=Math.max(r.width,220)+'px'
   const below=innerHeight-r.bottom-gap*2,above=r.top-gap*2,up=below<220&&above>below
   list.style.maxHeight=Math.max(160,up?above:below)+'px'
   list.style.top=(up?Math.max(gap,r.top-gap-list.offsetHeight):r.bottom+gap)+'px'
   list.style.left=Math.max(gap,Math.min(r.right-list.offsetWidth,innerWidth-list.offsetWidth-gap))+'px'
  }
  const paint=()=>{
   if(catField.value!==fontCat){catField.value=fontCat;catTrigger.children[1].textContent=catField.selectedOptions[0].textContent;catTrigger.setAttribute('aria-label','Kelompok huruf '+catField.selectedOptions[0].textContent)}
   paintFontButtons(rows,empty,face.k)
   for(const b of rows.querySelectorAll('button')){b.setAttribute('role','option');b.onclick=()=>{const next=b.dataset.f;close();if(next!==face.k)change(()=>apply(next))}}
   place()
  }
  const open=()=>{
   if(!list.hidden){close(true);return}
   search.value=fontQuery;list.hidden=false;trigger.setAttribute('aria-expanded','true');paint();search.focus({preventScroll:true})
  }
  trigger.onclick=open
  trigger.dispose=()=>{close();fontWatch?.disconnect();lifecycle.abort()}
  search.oninput=()=>{fontQuery=search.value;paint()}
  search.onkeydown=e=>{
   e.stopPropagation()
   if(e.key==='Escape'){e.preventDefault();close(true)}
   else if(e.key==='ArrowDown'){e.preventDefault();rows.querySelector('button')?.focus()}
  }
  list.addEventListener('pointerdown',e=>e.stopPropagation())
  list.addEventListener('keydown',e=>{
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true)}
  })
  document.addEventListener('pointerdown',e=>{if(!list.hidden&&!host.contains(e.target)&&!list.contains(e.target))close()},{capture:true,signal:lifecycle.signal})
  const scroller=host.closest('.propertyBody')
  scroller?.addEventListener('scroll',place,{signal:lifecycle.signal})
  window.addEventListener('resize',place,{signal:lifecycle.signal})
 }
 const action=(p,label,id)=>panelButton(p,label,()=>$(id).click())
 if(!c){
  const p=group('Proyek aktif')
  pair(p,'Rasio',S.ar);pair(p,'Durasi',fmt(total()));pair(p,'Media',mediaGroups().length);pair(p,'Klip',S.clips.length);pair(p,'Status',$('health').textContent)
  panelButton(p,'Pengaturan proyek',openProject)
 }else if(m&&!media[c.src]){
  const p=group('Media belum terhubung');elementAt(p,'span','',m.name);panelButton(p,'Hubungkan media asli',()=>chooseOriginals([m.from||c.src]))
 }else if(tab==='Video'||tab==='Gambar'){
  if(sub==='Dasar'){
   const keys=['zm','x','y','rot'],p=group('Transformasi',keys)
   keyButtons(p.previousSibling,c,keys,'Transformasi',change)
   keyed(p,'Skala','zm')
   for(const k of ['x','y'])keyed(p,'Posisi '+k.toUpperCase(),k,'%',100,.5)
   keyed(p,'Rotasi','rot','°',1)
   if(c.zm!=null||c.x!=null||c.y!=null)action(p,'Pas layar','bFit')
   const crop=group('Pangkas',['crop'],false)
   for(const [k,n] of Object.entries({l:'Kiri',r:'Kanan',t:'Atas',b:'Bawah'}))range(crop,n,(c.crop?.[k]||0)*100,0,45,v=>c.crop={...c.crop,[k]:v/100})
   const mix=group('Campuran',['bl','op'],false)
   const line=elementAt(mix,'div','mixLine')
   dropdown(line,'blendMode','Mode campuran',BL,c.bl||'',k=>{if(k)c.bl=k;else delete c.bl})
   keyed(mix,'Opasitas','op')
  }else if(sub==='Latar'){
   const p=group('Chroma key',['ck'])
   dropdown(p,'chromaColor','Chroma key',[['','Mati'],...KEYC],c.ck?.c||'',k=>{if(k)c.ck={c:k,t:c.ck?.t??.4};else delete c.ck})
   panelButton(p,'Ambil dari pratinjau',()=>{fillKey();keyM.querySelector('[data-k2="pick"]').click()})
   if(c.ck)range(p,'Kekuatan',c.ck.t*100,0,100,v=>c.ck.t=v/100)
  }else{
   const p=group('Bentuk',['mask',...maskKeys])
   dropdown(p,'maskShape','Bentuk masker',[['','Tanpa masker'],...Object.entries(MK)],c.mask||'',k=>{
    if(k)c.mask=k
    else{delete c.mask;c.keys={...c.keys};for(const n of maskKeys){delete c[n];delete c.keys[n]}}
   })
   if(c.mask){
    function toggleMask(label,k,inverse=false){
     const b=panelButton(p,label,()=>change(()=>c[k]=!c[k]))
     b.classList.remove('studioAction')
     b.setAttribute('role','switch');b.setAttribute('aria-checked',String(!!c[k]!==inverse))
    }
    p.classList.add('switchFields')
    if(c.mask!=='linear'){
     keyed(p,'Skala','ms')
     if(c.mask!=='mirror'){
      toggleMask('Kunci rasio','unlockMask',true)
      if(c.unlockMask){keyed(p,'Lebar','mw');keyed(p,'Tinggi','mh')}
     }
    }
    keyed(p,'Posisi X','mx');keyed(p,'Posisi Y','my')
    keyed(p,'Rotasi','mr','°',1)
    keyed(p,'Kehalusan','mf')
    if(c.mask==='rrect')keyed(p,'Radius','radius')
    toggleMask('Balik masker','invertMask')
   }
  }
 }else if(tab==='Audio'){
  if(sub==='Dasar'){
   const p=group('Volume',['vol','fadeIn','fadeOut'])
   keyed(p,'Volume','vol')
   for(const [key,label] of [['fadeIn','Fade in'],['fadeOut','Fade out']]){
    range(p,label,Math.min(c[key]||0,c.dur),0,c.dur,v=>{
     if(v>0)c[key]=v
     else delete c[key]
    },'s',.1)
   }
  }else{
   const box=elementAt(body,'div','switchFields fields')
   const enabled=c.nr>0
   const toggle=panelButton(box,'Redam bising',()=>{
    if(!enabled&&!enableNoiseAudio())return
    change(()=>{if(enabled){noiseStrength.set(c,c.nr);delete c.nr}else c.nr=noiseStrength.get(c)??.6})
    if(!pointerMode())propertyView.querySelector('[role=switch]')?.focus({preventScroll:true})
   })
   toggle.classList.remove('studioAction')
   toggle.setAttribute('role','switch')
   toggle.setAttribute('aria-checked',String(enabled))
   const intensity=enabled?c.nr:(noiseStrength.get(c)??.6)
   range(box,'Intensitas',intensity*100,1,100,v=>c.nr=v/100)
   const row=box.querySelector('.rangeRow')
   row.id='noiseIntensity'
   toggle.setAttribute('aria-controls',row.id)
   row.setAttribute('aria-disabled',String(!enabled))
   for(const control of row.querySelectorAll('input,button'))control.disabled=!enabled
  }
 }else if(tab==='Speed'){
  if(sub==='Curve'){drawSpeedPanel(body,c,change);body.scrollTop=scroll;return}
  const p=group('Kecepatan normal')
  if(c.curve)pair(p,'Kurva aktif',c.curve.name)
  const length=c.dur*sp(c)
  const speedField=range(p,'Kecepatan',sp(c),.25,3,v=>{setSpeed(c,v);durationField(c.dur)},'×',.01)
  const durationField=range(p,'Durasi',c.dur,length/3,length/.25,v=>{setSpeed(c,clamp(length/v,.25,3));speedField(sp(c))},'s',.01)
 }else if(tab==='Animasi'){
  const side=sub==='Masuk'?'ain':'aout'
  const field=side+'Dur',other=side==='ain'?'aout':'ain'
  const p=group('Animasi '+sub.toLowerCase(),[side,field])
  const options=elementAt(p,'div','choices')
  for(const [k,label] of [['','Tidak ada'],...Object.entries(ANI)]){
   const active=(c[side]||'')===k
   const b=panelButton(options,label,()=>{
    if(!active)change(()=>selectAnimation(c,side,k))
    previewAnimation(c,side)
   })
   b.setAttribute('aria-pressed',String(active))
  }
  if(c[side]){
   const max=animationLimit(c,side),times=animationTimes(c)
   range(p,'Durasi',times[side],Math.min(.1,max),max,v=>{
    if(c[other])c[other+'Dur']=times[other]
    c[field]=v
   },'s',.1,()=>previewAnimation(c,side))
  }
 }else if(tab==='Warna'){
  if(sub==='Filter')choices(group('Preset',['flt']),[['','Tanpa filter'],...Object.entries(FLT).map(([k,v])=>[k,v.n])],c.flt||'',k=>{if(k)c.flt=k;else delete c.flt})
  else {
   gradePanel(body,c,{keyed,dropdown,change,repaint})
   for(const [title,items] of [
    ['Warna',{tp:'Suhu',tint:'Tint',sa:'Saturasi'}],
    ['Cahaya',{ev:'Eksposur',br:'Kecerahan',ct:'Kontras',hi:'Highlight',sh:'Bayangan',whites:'Putih',blacks:'Hitam',brilliance:'Brilliance'}],
    ['Efek',{sharp:'Ketajaman',clarity:'Kejernihan',grain:'Partikel',fade:'Pudar',vignette:'Vignette'}]
   ]){
    const fields=Object.keys(items),p=group(title,fields,title==='Warna')
    for(const [k,name] of Object.entries(items)){
     keyed(p,name,k,'')
     if(['tp','tint','sa'].includes(k))p.lastElementChild.dataset.tone=k
    }
   }
  }
 }else if(tab==='Teks'){
  const p=group('Isi teks'),line=elementAt(p,'div','copyLine')
  const input=elementAt(line,'input','copyField')
  input.value=c.name;input.maxLength=Math.max(60,c.name.length);input.setAttribute('aria-label','Isi teks')
  input.oninput=()=>{if(cur()!==c)return;editText(input,c);draw();render()}
  input.onkeydown=e=>{if(['Enter','Escape'].includes(e.key))input.blur()}
  if(c.autoCaption)iconAction(line,'Buka transkrip','transcript',openSpeech)
  const motion=group('Efek teks'),styleLine=elementAt(motion,'div','styleLine')
  dropdown(styleLine,'motionStyle','Gaya',[['','Tanpa efek'],...motionStyles().map(s=>[s,s])],c.motion||'',style=>{
   if(style)c.motion=style
   else{delete c.motion;delete c.camera}
  })
  if(c.motion){
   const focus=iconAction(styleLine,'Tekankan kata pilihan','emphasize',()=>{
    const pos=input.selectionStart
    const index=Math.max(0,(input.value.slice(0,pos+1).match(/\S+/g)||[]).length-1)
    change(()=>{c.focusWord=index})
   })
   focus.title='Letakkan kursor di kata yang ingin ditekankan'
   focus.addEventListener('mousedown',e=>e.preventDefault())
   motion.classList.add('switchFields')
   const zoom=panelButton(motion,'Zoom kamera',()=>change(()=>{c.camera=!c.camera}))
   zoom.classList.remove('studioAction')
   zoom.setAttribute('role','switch');zoom.setAttribute('aria-checked',String(!!c.camera))
  }
  const font=textFont(c.motion?motionFonts(c)[0]:c.ff)
  fontLoad(font)
  const face=group('Jenis huruf',['ff'])
  fontPicker(face,font.k,k=>c.ff=k)
  textColor(group('Warna',['col']),c.col||'#ffffff',k=>c.col=k)
  const keys=['sz','x','y'],place=group('Transformasi',keys)
  keyButtons(place.previousSibling,c,keys,'Transformasi',change)
  keyed(place,'Ukuran','sz','%',100,0,[.02,.3])
  keyed(place,'Posisi X','x','%',100,0,[0,1])
  keyed(place,'Posisi Y','y','%',100,0,[.03,1])
 }else if(tab==='Efek'){
  const spec=FX_TUNE[c.name]||[],p=group(c.name,c.tune?['tune']:[])
  for(const [key,label,fallback,min,max,suffix] of spec){
   range(p,label,c.tune?.[key]??fallback,min,max,v=>{c.tune={...c.tune,[key]:key==='count'||key==='bits'?Math.round(v):v}},suffix,1)
  }
  const time=group('Durasi')
  range(time,'Durasi',c.dur,.1,Math.max(60,c.dur),v=>{c.dur=v;organize();draw()},'s',.1,()=>repaint())
 }else if(tab==='Transisi'){
  const p=group('Sambungan',['tr'])
  choices(p,[['','Tidak ada'],...TR.map(k=>[k,k])],c.tr?.n||'',k=>{if(k)c.tr={n:k,d:c.tr?.d||.5};else delete c.tr})
  if(c.tr)choices(group('Durasi'),[.3,.5,.8].map(v=>[v,v+' dtk']),c.tr.d,v=>c.tr.d=v)
  panelButton(p,'Kembali ke klip',()=>{transitionId=null;repaint()})
 }
 body.scrollTop=scroll
}
showAssets()
for(const dir of [-1,1]){
 const step=document.createElement('button')
 step.className='ev-ic frameStep'
 step.title=dir<0?'Frame sebelumnya':'Frame berikutnya'
 step.setAttribute('aria-label',step.title)
 step.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path transform="'+(dir<0?'translate(24 0) scale(-1 1)':'translate(0 0)')+'" d="M18 5v14M6 6l9 6-9 6Z"/></svg>'
 step.onclick=()=>{if(rec||loading||!ready)return;setPlay(false);S.t=clamp(S.t+dir/FPS,0,total());render();upd();insp()}
 if(dir<0)$('bPlay').before(step);else $('bPlay').after(step)
}
const clipActions=elementAt(document.body,'div','ev-pop clipActions')
clipActions.popover='auto'
clipActions.setAttribute('aria-label','Tindakan klip')
lay.addEventListener('contextmenu',e=>{
 const item=e.target.closest('.clip')
 if(!item||!ready||rec||loading)return
 const clip=S.clips.find(x=>x.id===item.dataset.id)
 if(!clip||clip.type!=='media')return
 e.preventDefault()
 transitionId=null;grp.clear();sel=clip.id;setPlay(false);showMenu(false);draw();render()
 clipActions.replaceChildren()
 function addAction(label,id){
  panelButton(clipActions,label,()=>{
   clipActions.hidePopover()
   if(cur()===clip)$(id).click()
  })
 }
 addAction('Ganti media…','bRep')
 if(media[clip.src]?.kind==='vid'&&!hasExt(clip))addAction('Ekstrak audio','bExt')
 addAction('Duplikat','bDup')
 clipActions.showPopover()
 clipActions.style.left=clamp(e.clientX,6,innerWidth-clipActions.offsetWidth-6)+'px'
 clipActions.style.top=clamp(e.clientY,6,innerHeight-clipActions.offsetHeight-6)+'px'
})
