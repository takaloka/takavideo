const propertyView=document.createElement('div')
propertyView.id='propertyView'
inspector.prepend(propertyView)
const assetView=document.createElement('div')
assetView.id='assetView'
libraryPanel.prepend(assetView)
let assetKind='Media',assetFilter='Semua',propertyKind='',propertySub='',propertyKey='',lastType='',transitionId=null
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
function tabsAt(parent,labels,value,onPick,sub=false){
 const nav=elementAt(parent,'nav',sub?'segments':'categories')
 for(const label of labels){
  const b=panelButton(nav,label,()=>onPick(label))
  b.setAttribute('aria-pressed',String(value===label))
 }
}
function showAssets(){
 assetView.replaceChildren()
 tabsAt(assetView,['Media','Audio','Teks','Efek','Transisi','Subtitle'],assetKind,k=>{
  assetKind=k;assetFilter='Semua';showAssets();binSignature='';refreshPanels()
 })
 const files=['Media','Audio'].includes(assetKind)
 libraryPanel.classList.toggle('assetActions',!files)
 if(assetKind==='Media')tabsAt(assetView,['Semua',...Object.keys(libraryTypes).filter(k=>k!=='Audio')],assetFilter,k=>{assetFilter=k;showAssets();renderLibrary()},true)
 if(files)return
 const actions=elementAt(assetView,'div','actionList')
 if(assetKind==='Teks')panelButton(actions,'Tambah teks',()=>{returnToPreview();menu.querySelector('[data-tx]').click()})
 if(assetKind==='Subtitle')panelButton(actions,'Transkripsi dan impor SRT / VTT',openSpeech)
 if(assetKind==='Efek'||assetKind==='Transisi'){
  const fx=assetKind==='Efek'
  for(const b of menu.querySelectorAll(fx?'[data-fx]':'[data-tr]'))panelButton(actions,b.textContent,()=>{returnToPreview();b.click()})
 }
}
function libraryRows(){
 const rows=mediaGroups()
 const type=currentLibraryType()
 return type?rows.filter(({m})=>m.kind===type.kind):rows
}
function paintProperties(){
 if(!hasInspector.matches)return
 const c=cur(),m=c&&mInfo[c.src]
 const transition=transitionId&&S.clips.find(x=>x.id===transitionId&&sel===x.id&&nextOf(x))
 if(!transition)transitionId=null
 const type=transition?'Transisi':!c?'Proyek':c.type==='text'?(c.autoCaption?'Subtitle':'Teks'):c.type==='fx'?'Efek':({vid:'Video',img:'Gambar',aud:'Audio'}[m?.kind]||'Klip')
 const names=({Video:['Video','Audio','Speed','Animasi','Warna'],Audio:['Audio','Speed'],Gambar:['Gambar','Animasi','Warna'],Teks:['Teks','Animasi'],Subtitle:['Subtitle','Teks','Animasi']})[type]||[type]
 if(type!==lastType||!names.includes(propertyKind)){propertyKind=names[0];propertySub='';lastType=type}
 const tab=propertyKind,subs=({Video:['Dasar','Latar','Masker'],Gambar:['Dasar','Latar','Masker'],Audio:['Dasar','Lanjutan'],Speed:['Standar','Curve'],Animasi:['Masuk','Keluar'],Warna:['Dasar','Filter']})[tab]||[]
 if(!subs.includes(propertySub))propertySub=subs[0]||''
 const sub=propertySub
 const key=JSON.stringify([type,tab,sub,c,tab==='Warna'&&gradeRefs(c).map(x=>[x.id,x.start,x.name]),!!media[c?.src],m?.kind==="vid"&&hasExt(c),!c&&[S.ar,total(),mediaGroups().length,S.clips.length,$('health').textContent]])
 if(propertyKey===key)return
 if(propertyView.contains(document.activeElement)&&document.activeElement.matches('input')&&propertyView.dataset.clip===c?.id)return
 propertyKey=key
 const scroll=propertyView.querySelector('.propertyBody')?.scrollTop||0
 propertyView.dataset.clip=c?.id||''
 propertyView.querySelectorAll('.studio-choice').forEach(row=>row.dispose())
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
 function keyed(p,name,k,suffix='%',factor=100,offset=0){
  const [,lo,hi]=keySpecs[k],display=v=>(v-offset)*factor
  const get=()=>display(keyValue(c,k,clamp((S.t-c.start)/c.dur,0,1)))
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
 }else if(tab==='Teks'||tab==='Subtitle'){
  const p=group('Isi '+tab.toLowerCase()),input=elementAt(p,'input','copyField')
  input.value=c.name;input.maxLength=Math.max(60,c.name.length);input.setAttribute('aria-label','Isi teks')
  input.onfocus=()=>save();input.oninput=()=>{if(cur()!==c)return;c.name=input.value||' ';draw();render()}
  input.onkeydown=e=>{if(['Enter','Escape'].includes(e.key))input.blur()}
  if(tab==='Teks'){
   choices(group('Jenis huruf',['ff']),TF.map(f=>[f.k,f.n]),c.ff||'biasa',k=>c.ff=k)
   choices(group('Warna',['col']),TC.map(t=>[t.c,t.n]),c.col||'#ffffff',k=>c.col=k)
  }else panelButton(p,'Buka transkrip',openSpeech)
 }else if(tab==='Efek'){
  const p=group('Efek visual');choices(p,FX.map(k=>[k,k]),c.name,k=>c.name=k);pair(p,'Durasi',fmt(c.dur))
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
