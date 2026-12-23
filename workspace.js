// A rebuilt control can inherit :focus-visible after a pointer click.
const pointerMode=()=>document.documentElement.hasAttribute('data-pointer-input')
addEventListener('pointerdown',()=>document.documentElement.setAttribute('data-pointer-input',''),true)
addEventListener('keydown',e=>{
 if(['Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter',' ','Escape','Home','End'].includes(e.key))
  document.documentElement.removeAttribute('data-pointer-input')
},true)
const workspace=document.createElement('main'),viewer=$('stage'),libraryPanel=$('libraryPanel'),inspector=document.createElement('aside')
workspace.id='workspace'
viewer.before(workspace)
const dockKey='takalokaDock'
const dockMin={media:220,properties:240}
const dockSplit=side=>{
 const el=document.createElement('div')
 el.className='dockSplit'
 el.dataset.dock=side
 el.tabIndex=0
 el.setAttribute('role','separator')
 el.setAttribute('aria-orientation','vertical')
 el.setAttribute('aria-label',side==='media'?'Lebar panel media':'Lebar panel properti')
 el.title=side==='media'?'Geser untuk mengubah lebar media':'Geser untuk mengubah lebar properti'
 return el
}
const mediaSplit=dockSplit('media'),propsSplit=dockSplit('properties')
workspace.append(libraryPanel,mediaSplit,viewer,propsSplit,inspector)
inspector.id='properties'
inspector.setAttribute('aria-label','Properti')
inspector.innerHTML='<header>Properti</header><div id="clipInfo"></div><div id="controls"></div>'
const dockTools=[...viewer.querySelectorAll('#tbar,#cbar,.pop')]
const rail=document.createElement('header')
rail.id='previewHead'
rail.innerHTML='<button class="ev-ic" id="toggleMedia" title="Tampilkan atau sembunyikan media" aria-label="Media">'+binIcon+'</button><span>Pratinjau</span><button id="health" title="Status editor dan proyek"></button>'
viewer.prepend(rail)
const toggleProps=document.createElement('button')
toggleProps.className='ev-ic';toggleProps.id='toggleProps';toggleProps.title='Properti';toggleProps.setAttribute('aria-label','Properti')
toggleProps.innerHTML=$('bAdj').innerHTML
rail.append(toggleProps)
$('health').onclick=openProject
const wideScreen=matchMedia('(min-width: 1100px)'),hasInspector=matchMedia('(min-width: 640px)')
const singleView=matchMedia('(max-width: 639px)')
let sheetOpen=false,sheetPinned=false,sheetPress=false,sheetFor
let dockVisible=wideScreen.matches,propsVisible=true,preferredPanel='properties',binSignature=''
function panelState(wide,inspectorAvailable,mediaWanted,propsWanted,priority){
 const props=inspectorAvailable&&propsWanted
 return {
  dock:mediaWanted&&(wide||!props||priority==='media'),
  properties:props&&(wide||!mediaWanted||priority==='properties')
 }
}
function setPanel(panel,visible){
 if(panel==='media')dockVisible=visible
 else propsVisible=visible
 if(visible)preferredPanel=panel
 arrange()
}
function returnToPreview(){
 if(singleView.matches&&workspace.classList.contains('docked'))setPanel('media',false)
}
function dockPanel(side){return side==='media'?libraryPanel:inspector}
function dockVar(side){return side==='media'?'--library-width':'--properties-width'}
function dockOpen(side){
 if(side==='media')return workspace.classList.contains('docked')&&!singleView.matches
 return !workspace.classList.contains('noProps')&&hasInspector.matches
}
function readDock(){
 try{
  const saved=JSON.parse(localStorage.getItem(dockKey)||'null')
  return saved&&typeof saved==='object'?saved:{}
 }catch{return {}}
}
function writeDock(saved){
 try{localStorage.setItem(dockKey,JSON.stringify(saved))}catch{}
}
function dockWidth(side){return Math.round(dockPanel(side).getBoundingClientRect().width)}
function dockRoom(){
 const style=getComputedStyle(workspace)
 const pad=parseFloat(style.paddingLeft)+parseFloat(style.paddingRight)
 const gap=parseFloat(style.getPropertyValue('--panel-gap'))||6
 return workspace.clientWidth-pad-(dockOpen('media')?gap:0)-(dockOpen('properties')?gap:0)
}
function clampDock(side,next){
 const other=side==='media'?'properties':'media'
 const taken=dockOpen(other)?dockWidth(other):0
 const min=dockMin[side]
 const max=Math.max(min,dockRoom()-taken-280)
 return Math.round(Math.min(max,Math.max(min,next)))
}
function paintDock(side,width){
 const split=side==='media'?mediaSplit:propsSplit
 workspace.style.setProperty(dockVar(side),width+'px')
 split.setAttribute('aria-valuemin',String(dockMin[side]))
 split.setAttribute('aria-valuemax',String(clampDock(side,10000)))
 split.setAttribute('aria-valuenow',String(width))
}
function setDock(side,next,save){
 const width=clampDock(side,next)
 paintDock(side,width)
 if(save){
  const saved=readDock()
  saved[side]=width
  writeDock(saved)
 }
 if(typeof draw==='function')draw()
}
function syncDock(){
 if(singleView.matches)return
 const saved=readDock()
 for(const side of ['media','properties']){
  if(!dockOpen(side))continue
  const current=Number(saved[side])
  if(current>0)paintDock(side,clampDock(side,current))
  else{
   const split=side==='media'?mediaSplit:propsSplit
   const width=dockWidth(side)
   split.setAttribute('aria-valuemin',String(dockMin[side]))
   split.setAttribute('aria-valuemax',String(clampDock(side,10000)))
   split.setAttribute('aria-valuenow',String(width))
  }
 }
}
function bindDock(split){
 const side=split.dataset.dock
 let drag=null
 split.onpointerdown=e=>{
  if(e.button||!dockOpen(side))return
  drag={x:e.clientX,w:dockWidth(side)}
  split.dataset.drag='1'
  split.setPointerCapture(e.pointerId)
 }
 split.onpointermove=e=>{
  if(!drag)return
  const delta=side==='media'?e.clientX-drag.x:drag.x-e.clientX
  setDock(side,drag.w+delta,false)
 }
 const end=()=>{
  if(!drag)return
  drag=null
  delete split.dataset.drag
  setDock(side,dockWidth(side),true)
  split.blur()
 }
 split.onpointerup=end
 split.onpointercancel=end
 split.ondblclick=()=>{
  const saved=readDock()
  delete saved[side]
  writeDock(saved)
  workspace.style.removeProperty(dockVar(side))
  syncDock()
  if(typeof draw==='function')draw()
 }
 split.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)||!dockOpen(side))return
  e.preventDefault()
  e.stopPropagation()
  const step=e.shiftKey?48:16
  const grow=side==='media'?e.key==='ArrowRight':e.key==='ArrowLeft'
  if(e.key==='Home')setDock(side,dockMin[side],true)
  else if(e.key==='End')setDock(side,10000,true)
  else setDock(side,dockWidth(side)+(grow?step:-step),true)
 }
}
bindDock(mediaSplit)
bindDock(propsSplit)
addEventListener('resize',syncDock)
function arrange(){
 showMenu(false)
 const {dock,properties}=panelState(wideScreen.matches,hasInspector.matches,dockVisible,propsVisible,preferredPanel)
 workspace.classList.toggle('docked',dock)
 workspace.classList.toggle('noProps',!properties)
 syncDock()
 toggleProps.setAttribute('aria-expanded',String(singleView.matches?sheetOpen:properties))
 $('toggleMedia').setAttribute('aria-expanded',String(dock))
 if(dock)binSignature=''
 for(const el of dockTools){
  const parent=hasInspector.matches?(el.classList.contains('pop')?inspector:$('controls')):viewer
  parent.append(el)
 }
 refreshPanels()
}
$('toggleMedia').onclick=()=>setPanel('media',!workspace.classList.contains('docked'))
toggleProps.onclick=()=>singleView.matches?pinSheet(!sheetOpen):setPanel('properties',workspace.classList.contains('noProps'))
/* Layar kecil: properti tampil sebagai panel bawah. Efek dan grafik membukanya sendiri karena tidak punya bilah klip. */
const sheetClose=document.createElement('button')
sheetClose.className='ev-ic';sheetClose.id='sheetClose';sheetClose.type='button';sheetClose.title='Tutup properti';sheetClose.setAttribute('aria-label','Tutup properti')
sheetClose.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
sheetClose.onclick=()=>pinSheet(false)
inspector.append(sheetClose)
function pinSheet(on){sheetPinned=on;showSheet(on)}
function showSheet(on){
 on=on&&singleView.matches
 const changed=on!==sheetOpen
 sheetOpen=on
 document.body.classList.toggle('sheet',on)
 if(singleView.matches)toggleProps.setAttribute('aria-expanded',String(on))
 if(!changed)return
 if(on){propertyKey='';paintProperties()}
 sizeSheet()
 if(on)tl.querySelector('.clip.sel')?.scrollIntoView({block:'nearest',inline:'nearest'})
}
function sizeSheet(){document.body.style.setProperty('--sheet',(sheetOpen?Math.ceil(inspector.getBoundingClientRect().height):0)+'px')}
new ResizeObserver(sizeSheet).observe(inspector)
/* Tunggu jari diangkat supaya tata letak tidak bergeser saat klip sedang ditarik */
function syncSheet(){
 if(!singleView.matches){if(sheetOpen)showSheet(false);sheetFor=undefined;return}
 const c=cur(),id=c?.id||''
 if(sheetPress||id===sheetFor)return
 sheetFor=id
 showSheet(sheetPinned||c?.type==='fx'||c?.type==='gen')
}
addEventListener('pointerdown',()=>{sheetPress=true},true)
for(const name of ['pointerup','pointercancel'])addEventListener(name,()=>{sheetPress=false;setTimeout(syncSheet)},true)
singleView.addEventListener('change',()=>{sheetFor=undefined;syncSheet()})
for(const q of [wideScreen,hasInspector,singleView])q.addEventListener('change',arrange)
const extractAudio=$('bExt')
extractAudio.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M3 10v4m4-7v10m4-14v18m4-15v8m4-6v3m0 4v6m-3-3 3 3 3-3"/></svg>'
const beatTool=$('bBeat')
/* Alat klip berkumpul di satu menu, jadi toolbar hanya berisi yang sering dipakai */
function toCommand(el){el.className='cmd';el.setAttribute('role','menuitem');return el}
clipM.prepend(toCommand($('bDup')))
clipM.append(toCommand(extractAudio),toCommand(beatTool))
function updateBeatTool(){
 const clip=cur()
 const available=!!clip&&isAV(clip)
 const marked=!!available&&beatsOf(clip).length>0
 const label=beatBusy?'Mencari ketukan…':marked?'Hapus tanda ketukan':'Tandai ketukan'
 beatTool.disabled=!ready||!!rec||loading||beatBusy||!available
 beatTool.title=label
 beatTool.setAttribute('aria-label',label)
 beatTool.setAttribute('aria-pressed',String(marked))
}
function refreshPanels(){
 syncSheet()
 updateBeatTool()
 if(typeof refreshStabUi==='function')refreshStabUi()
 paintProperties()
 const clip=S.clips.find(c=>c.id===sel)
 extractAudio.disabled=!ready||!!rec||loading||clip?.type!=='media'||media[clip.src]?.kind!=='vid'||hasExt(clip)
 const label=clip?.type==='text'?'Teks':clip?clip.name:'Pilih klip di timeline'
 const info=$('clipInfo')
 if(info.textContent!==label)info.textContent=info.title=label
 if(!clip||clip.type==='fx'||(clip.type==='media'&&!media[clip.src])){
  const msg=clip?.type==='fx'?'Atur durasi di timeline':clip?'Hubungkan media asli':label
  if(info.textContent!==msg)info.textContent=msg
 }
 if(!workspace.classList.contains('docked'))return
 const rows=mediaGroups()
 const key=JSON.stringify(rows.map(({id,m,clip})=>[id,m.key,clip?.id,clip?.start,!!media[id],!!media[id]?.poster,!!media[id]?.thumb]))
 if(key===binSignature)return
 binSignature=key
 renderLibrary()
}
function updateHealth(){
 const health=$('health')
 const msg=!navigator.onLine?'Offline':syncError||bridgeError||(!ready?'Memuat…':loading?'Memuat media…':rec?'Ekspor…':commandBusy?'Memproses…':project()!==baseline?'Menyimpan…':S.clips.some(c=>c.type==='media'&&!media[c.src])?'Media hilang':notStored()?'Media belum tersimpan di browser':onlyHere?'Tersimpan di browser ini saja':pending?'Analisis…':editorPaused()?'Tersimpan':!lastPoll?'Menghubungkan…':Date.now()-lastPoll>16000?'Menunggu editor':'Tersimpan')
 health.textContent=msg
 health.title='Proyek · '+msg+(lastPoll?' · Respons editor '+Math.floor((Date.now()-lastPoll)/1000)+' dtk lalu':'')
 health.classList.toggle('warn',!!(syncError||bridgeError||!navigator.onLine))
}
arrange();updateHealth();setInterval(()=>{updateHealth();refreshPanels()},1200)
