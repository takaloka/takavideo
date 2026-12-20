// A rebuilt control can inherit :focus-visible after a pointer click.
const pointerMode=()=>document.documentElement.hasAttribute('data-pointer-input')
addEventListener('pointerdown',()=>document.documentElement.setAttribute('data-pointer-input',''),true)
addEventListener('keydown',e=>{
 if(['Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter',' ','Escape','Home','End'].includes(e.key))
  document.documentElement.removeAttribute('data-pointer-input')
},true)
const workspace=document.createElement('main'),viewer=$('stage'),libraryPanel=document.createElement('aside'),inspector=document.createElement('aside')
workspace.id='workspace'
viewer.before(workspace)
workspace.append(libraryPanel,viewer,inspector)
libraryPanel.id='libraryPanel';inspector.id='properties'
libraryPanel.setAttribute('aria-label','Media')
inspector.setAttribute('aria-label','Properti')
inspector.innerHTML='<header>Properti</header><div id="clipInfo"></div><div id="controls"></div>'
const dockTools=[...viewer.querySelectorAll('#tbar,#cbar,.pop')]
const mediaParts=[...$('mediaBin').children]
const rail=document.createElement('header')
rail.id='previewHead'
rail.innerHTML='<button class="ev-ic" id="toggleMedia" title="Tampilkan atau sembunyikan media" aria-label="Media">'+binIcon+'</button><span>Pratinjau</span><button id="health" title="Status editor dan proyek"></button>'
viewer.prepend(rail)
const toggleProps=document.createElement('button')
toggleProps.className='ev-ic';toggleProps.id='toggleProps';toggleProps.title='Properti';toggleProps.setAttribute('aria-label','Properti')
toggleProps.innerHTML=$('bAdj').innerHTML
toggleProps.onclick=()=>{workspace.classList.toggle('noProps');toggleProps.setAttribute('aria-expanded',String(!workspace.classList.contains('noProps')))}
toggleProps.setAttribute('aria-expanded','true')
rail.append(toggleProps)
$('health').onclick=openProject
const wideScreen=matchMedia('(min-width: 1100px)'),hasInspector=matchMedia('(min-width: 800px)')
let dockVisible=true,binSignature=''
function arrange(){
 showMenu(false)
 if($('mediaBin').open)$('mediaBin').close()
 const dock=wideScreen.matches&&dockVisible
 workspace.classList.toggle('docked',dock)
 $('toggleMedia').setAttribute('aria-expanded',String(dock))
 if(dock){
  libraryPanel.append(...mediaParts)
  libraryPanel.querySelector('[data-close]').onclick=()=>{dockVisible=false;arrange()}
  binSignature=''
 }else{
  $('mediaBin').append(...mediaParts)
  $('mediaBin').querySelector('[data-close]').onclick=()=>$('mediaBin').close()
 }
 for(const el of dockTools){
  const parent=hasInspector.matches?(el.classList.contains('pop')?inspector:$('controls')):viewer
  parent.append(el)
 }
 refreshPanels()
}
$('toggleMedia').onclick=()=>{if(!wideScreen.matches)return openBin();dockVisible=!dockVisible;arrange()}
for(const q of [wideScreen,hasInspector])q.addEventListener('change',arrange)
const extractAudio=$('bExt')
$('bDup').after(extractAudio)
extractAudio.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M3 10v4m4-7v10m4-14v18m4-15v8m4-6v3m0 4v6m-3-3 3 3 3-3"/></svg>'
const beatTool=$('bBeat')
extractAudio.after(beatTool)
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
 updateBeatTool()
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
 const msg=!navigator.onLine?'Offline':syncError||bridgeError||(!ready?'Memuat…':loading?'Memuat media…':rec?'Ekspor…':commandBusy?'Memproses…':project()!==baseline?'Menyimpan…':S.clips.some(c=>c.type==='media'&&!media[c.src])?'Media hilang':pending?'Analisis…':editorPaused()?'Tersimpan':!lastPoll?'Menghubungkan…':Date.now()-lastPoll>16000?'Menunggu editor':'Tersimpan')
 health.textContent=msg
 health.title='Proyek · '+msg+(lastPoll?' · Respons editor '+Math.floor((Date.now()-lastPoll)/1000)+' dtk lalu':'')
 health.classList.toggle('warn',!!(syncError||bridgeError||!navigator.onLine))
}
arrange();updateHealth();setInterval(()=>{updateHealth();refreshPanels()},1200)
