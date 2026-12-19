// The export pipeline reads the original fields. Only Studio menu buttons are interactive.
function studioChoice(field,label){
 const dialog=field.closest('dialog'),row=document.createElement('button'),list=document.createElement('div')
 const wrap=field.closest('label')
 if(wrap)wrap.replaceWith(field)
 field.classList.add('choice-data');field.tabIndex=-1;field.setAttribute('aria-hidden','true')
 field.after(row);dialog.append(list)
 row.type='button';row.className='studio-choice'
 row.innerHTML='<span></span><span class="choice-value"></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m4 8 8 8 8-8"/></svg>'
 row.firstChild.textContent=wrap?label:''
 list.id=field.id+'Menu';list.className='ev-pop studio-options';list.hidden=true
 list.setAttribute('role','menu');list.setAttribute('aria-label',label)
 row.setAttribute('aria-haspopup','menu');row.setAttribute('aria-controls',list.id)
 row.setAttribute('aria-expanded','false')
 const floating=typeof list.showPopover==='function'
 if(floating)list.popover='manual'
 function refresh(){
  row.hidden=field.hidden
  const value=field.selectedOptions[0]?.textContent||'—'
  row.children[1].textContent=value;row.setAttribute('aria-label',label+' '+value)
  row.disabled=field.disabled||!field.options.length
 }
 function close(restore=false){
  if(floating&&list.matches(':popover-open'))list.hidePopover()
  row.setAttribute('aria-expanded','false');list.hidden=true
  if(restore&&dialog.open&&!row.hidden)row.focus({preventScroll:true})
 }
 function place(){
  if(list.hidden)return
  const r=row.getBoundingClientRect(),gap=parseFloat(getComputedStyle(row).getPropertyValue('--space-2'))||4
  const below=innerHeight-r.bottom-gap*2,above=r.top-gap*2
  const up=below<list.scrollHeight&&above>below
  list.style.maxHeight=Math.max(0,up?above:below)+'px'
  list.style.top=(up?r.top-gap-list.offsetHeight:r.bottom+gap)+'px'
  list.style.left=Math.max(gap,Math.min(r.right-list.offsetWidth,innerWidth-list.offsetWidth-gap))+'px'
 }
 function open(){
  if(!list.hidden){close(true);return}
  list.replaceChildren()
  for(const opt of field.options){
   const item=document.createElement('button')
   item.type='button';item.setAttribute('role','menuitemradio');item.setAttribute('aria-checked',String(opt.selected))
   item.disabled=opt.disabled;item.tabIndex=-1;item.textContent=opt.textContent
   item.onclick=()=>{
    field.selectedIndex=opt.index;close(true);refresh()
    field.dispatchEvent(new Event('input',{bubbles:true}))
    field.dispatchEvent(new Event('change',{bubbles:true}))
   }
   list.append(item)
  }
  list.hidden=false;if(floating)list.showPopover()
  row.setAttribute('aria-expanded','true');place()
  const active=list.querySelector('[aria-checked=true]')||list.firstElementChild
  active?.focus({preventScroll:true});active?.scrollIntoView({block:'nearest'})
 }
 row.onclick=open
 row.onkeydown=e=>{if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();if(list.hidden)open()}}
 list.onkeydown=e=>{
  if(e.key==='Escape'||e.key==='Tab'){
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation()}
   close(true);return
  }
  const items=[...list.querySelectorAll('button:enabled')],n=items.length,i=items.indexOf(document.activeElement)
  const k={ArrowDown:(i+1)%n,ArrowUp:(i+n-1)%n,Home:0,End:n-1}[e.key]
  if(k!==undefined){e.preventDefault();items[k]?.focus()}
 }
 list.addEventListener('toggle',e=>{if(e.newState==='closed'&&!list.matches(':popover-open'))close()})
 document.addEventListener('pointerdown',e=>{if(!list.hidden&&!row.contains(e.target)&&!list.contains(e.target))close()},true)
 dialog.addEventListener('close',()=>close())
 dialog.addEventListener('scroll',place);window.addEventListener('resize',place)
 field.addEventListener('change',refresh)
 new MutationObserver(refresh).observe(field,{childList:true,attributes:true,attributeFilter:['hidden','disabled']})
 new MutationObserver(refresh).observe(dialog,{attributes:true,attributeFilter:['open']})
 refresh()
}
for(const [id,label] of Object.entries({resolution:'Resolusi',rate:'FPS',format:'Format',speechSource:'Sumber transkrip'}))studioChoice($(id),label)
