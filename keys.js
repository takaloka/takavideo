const keyFrame=(c,u)=>Math.round(u*c.dur*FPS)
function keyTime(c,t=S.t){
 return clamp(Math.round((t-c.start)*FPS),0,Math.ceil(c.dur*FPS)-1)/(c.dur*FPS)
}
function keyAt(c,k,u){return c.keys?.[k]?.find(p=>p[0]>=0&&p[0]<1&&keyFrame(c,p[0])===keyFrame(c,u))}
function keyShown(c,k,u){
 if(c.keys?.[k]?.length||c.type!=='text'||!['sz','x','y'].includes(k))return keyValue(c,k,u)
 if(k==='sz')return c.sz||(c.autoCaption?.057:c.motion?.092:.08)
 if(k==='x')return c.x??.5
 return c.autoCaption?(c.y===.81?.73:c.y??.73):c.motion?(c.y??.72):(c.y??.88)
}
function baseValue(c,k,v){
 if(colorKeys.includes(k))c.adj={...c.adj,[k]:v}
 else c[k]=v
}
function putKey(c,k,v,u=keyTime(c),force=false){
 if(!force&&!c.keys?.[k])return baseValue(c,k,v)
 const a=[...(c.keys?.[k]||[])],old=keyAt(c,k,u)
 if(old)a[a.indexOf(old)]=[old[0],v,old[2]]
 else a.push([u,v,k==='vol'?'linear':'smooth'])
 c.keys={...c.keys,[k]:a.sort((a,b)=>a[0]-b[0])}
}
function dropKey(c,k,p){
 const a=c.keys[k].filter(q=>q!==p)
 c.keys={...c.keys}
 if(a.length)c.keys[k]=a
 else{delete c.keys[k];baseValue(c,k,p[1])}
}
function keySeek(c,u){
 if(playing||playPending)setPlay(false)
 S.t=c.start+u*c.dur;render();upd()
}
function keyButtons(host,c,ks,name,change){
 const nav=elementAt(host,'div','keyNav')
 function button(label,path,action){
  const b=panelButton(nav,'',action)
  b.setAttribute('aria-label',label+' · '+name)
  b.innerHTML='<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="'+path+'"/></svg>'
  b.addEventListener('click',e=>{e.stopPropagation();e.preventDefault()})
  return b
 }
 let before,after,active
 const prev=button('Keyframe sebelumnya','M10 3 5 8l5 5',()=>keySeek(c,before))
 const dot=button('Keyframe','M8 1 15 8 8 15 1 8Z',()=>{
  const u=keyTime(c)
  keySeek(c,u)
  change(()=>{for(const k of ks){
   const p=keyAt(c,k,u)
   if(active&&p)dropKey(c,k,p)
   else if(!p)putKey(c,k,keyShown(c,k,u),u,true)
  }})
 })
 const next=button('Keyframe berikutnya','M6 3 11 8 6 13',()=>keySeek(c,after))
 nav.updateKey=()=>{
  const u=keyTime(c),f=keyFrame(c,u)
  active=ks.every(k=>keyAt(c,k,u))
  before=after=undefined
  for(const k of ks)for(const [x] of c.keys?.[k]||[]){
   if(x<0||x>=1)continue
   if(keyFrame(c,x)<f&&x>(before??-1))before=x
   if(keyFrame(c,x)>f&&x<(after??2))after=x
  }
  prev.disabled=before==null;next.disabled=after==null
  if(dot.getAttribute('aria-pressed')!==String(active))dot.setAttribute('aria-pressed',active)
 }
 nav.updateKey()
}
function keySync(){
 const c=cur()
 if(!c||propertyView.dataset.clip!==c.id||rec||playing&&!c.keys)return
 for(const n of propertyView.querySelectorAll('.keyNav'))n.updateKey?.()
 for(const b of lay.querySelectorAll('.keyMark'))b.classList.toggle('atKey',keyFrame(c,+b.dataset.u)===keyFrame(c,keyTime(c)))
}
function keyMarks(c){
 if(!c.keys||sel!==c.id)return ''
 const seen=new Set()
 let html=''
 for(const a of Object.values(c.keys))for(const [u] of a){
  const f=keyFrame(c,u)
  if(u<0||u>=1||seen.has(f))continue
  seen.add(f)
  html+='<button class="keyMark" data-u="'+u+'" aria-label="Keyframe '+fmt(c.start+c.dur*u)+'" style="top:'+(c.track*RH+29)+'px;left:'+(GUT+(c.start+u*c.dur)*S.pps)+'px"></button>'
 }
 return html
}
function keysAt(c,u){return Object.keys(c.keys).filter(k=>keyAt(c,k,u))}
lay.addEventListener('pointerdown',e=>{
 const b=e.target.closest('.keyMark'),c=cur()
 if(!b||!c||rec||loading)return
 e.stopImmediatePropagation()
 if(e.button!==0||e.ctrlKey)return
 e.preventDefault()
 const u=+b.dataset.u,ks=keysAt(c,u),original=c.keys
 keySeek(c,u)
 b.focus({preventScroll:true})
 let moved=false
 function move(ev){
  if(cur()!==c||rec||Math.abs(ev.clientX-e.clientX)<3&&!moved)return
  const v=keyTime(c,c.start+u*c.dur+(ev.clientX-e.clientX)/S.pps)
  if(ks.some(k=>original[k].some(p=>keyFrame(c,p[0])===keyFrame(c,v)&&keyFrame(c,p[0])!==keyFrame(c,u))))return
  if(!moved){save();moved=true}
  c.keys={...original}
  for(const k of ks){
   const point=keyAt(c,k,u)
   c.keys[k]=original[k].map(p=>p===point?[v,p[1],p[2]]:p).sort((a,b)=>a[0]-b[0])
  }
  keySeek(c,v);draw()
  lay.querySelector('.keyMark.atKey')?.focus({preventScroll:true})
 }
 function end(){removeEventListener('pointermove',move);removeEventListener('pointerup',end);removeEventListener('pointercancel',end)}
 addEventListener('pointermove',move);addEventListener('pointerup',end);addEventListener('pointercancel',end)
},true)
lay.addEventListener('contextmenu',e=>{
 const b=e.target.closest('.keyMark'),c=cur()
 if(!b||!c||rec||loading)return
 e.stopImmediatePropagation();e.preventDefault()
 const u=+b.dataset.u,ks=keysAt(c,u)
 keySeek(c,u);clipActions.replaceChildren()
 for(const [mode,label] of Object.entries({linear:'Linear',smooth:'Ease In-Out',in:'Ease In',out:'Ease Out',remove:'Hapus keyframe'})){
  panelButton(clipActions,label,()=>{
   clipActions.hidePopover()
   if(c!==cur())return
   save()
   for(const k of ks){
    const p=keyAt(c,k,u)
    if(!p)continue
    if(mode==='remove')dropKey(c,k,p)
    else c.keys={...c.keys,[k]:c.keys[k].map(q=>p===q?[p[0],p[1],mode]:q)}
   }
   draw();render()
  })
 }
 clipActions.showPopover()
 clipActions.style.left=clamp(e.clientX,6,innerWidth-clipActions.offsetWidth-6)+'px'
 clipActions.style.top=clamp(e.clientY,6,innerHeight-clipActions.offsetHeight-6)+'px'
},true)

lay.addEventListener('keydown',e=>{
 const b=e.target.closest('.keyMark'),c=cur()
 if(!b||!c||rec||loading)return
 const u=+b.dataset.u
 if(['Delete','Backspace','Enter',' '].includes(e.key)){
  e.preventDefault();e.stopImmediatePropagation()
  if(e.repeat)return
  keySeek(c,u)
  if(e.key==='Delete'||e.key==='Backspace'){
   save()
   for(const k of keysAt(c,u))dropKey(c,k,keyAt(c,k,u))
   draw();render()
  }
 }
},true)
