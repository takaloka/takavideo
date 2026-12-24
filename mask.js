const maskKeys=['ms','mx','my','mw','mh','mr','mf','radius','invertMask','unlockMask','maskCol']
function maskGeometry(c,b,t){
 const k=c.crop||{},l=k.l||0,r=k.r||0,top=k.t||0,bot=k.b||0
 const w=b.w*(1-l-r),h=b.h*(1-top-bot),m=Math.min(w,h),s=c.ms??1
 const round=['circle','heart','star'].includes(c.mask)
 const width=(round?m:w)*s*(c.unlockMask?c.mw??1:1)
 const height=(round?m:h)*s*(c.unlockMask?c.mh??1:1)
 const a=anim(c,t),angle=a.rot+(c.rot||0)*Math.PI/180
 const x=b.w*(l-r)/2+(c.mx||0)*w,y=b.h*(top-bot)/2+(c.my||0)*h
 return {cx:b.cx+a.dx+a.s*(x*Math.cos(angle)-y*Math.sin(angle)),cy:b.cy+a.dy+a.s*(x*Math.sin(angle)+y*Math.cos(angle)),
  w:w*a.s,h:h*a.s,angle,theta:angle+(c.mr||0)*Math.PI/180,
  rx:width*a.s/2,ry:height*a.s/2,f:(c.mf||0)*m*a.s*.12,unit:m*a.s*.12}
}
function traceMask(g,c,d){
 g.translate(d.cx,d.cy);g.rotate(d.theta);g.beginPath()
 const x=d.rx,y=d.ry,far=4*(W+H+d.w+d.h+x+y)
 if(c.mask==='circle')g.ellipse(0,0,x,y,0,0,Math.PI*2)
 else if(c.mask==='linear')g.rect(-far,-far,2*far,far)
 else if(c.mask==='mirror')g.rect(-far,-y/2,2*far,y)
 else if(c.mask==='star'){
  for(let i=0;i<10;i++){
   const a=i*Math.PI/5,r=i%2?.44:1
   g.lineTo(x*r*Math.sin(a),-y*r*Math.cos(a))
  }
 }else if(c.mask==='heart'){
  g.moveTo(0,y);g.bezierCurveTo(-2*x,-.4*y,-.5*x,-1.5*y,0,-.6*y)
  g.bezierCurveTo(.5*x,-1.5*y,2*x,-.4*y,0,y)
 }else if(c.mask==='sobek'){
  // Torn paper: a rectangle whose edges wander by a fixed, per-clip pattern, so the
  // tear stays the same on every frame and every export. radius sets how rough it is.
  const rough=Math.min(x,y)*.06*Math.max(0,Math.min(1,c.radius??.5))
  let s=0;for(const ch of String(c.id||'sobek'))s=Math.imul(s^ch.codePointAt(0),16777619)>>>0
  const rnd=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
  const side=(ax,ay,bx,by,nx,ny)=>{
   const n=Math.max(8,Math.round(Math.hypot(bx-ax,by-ay)/Math.max(6,rough*2.2)))
   let drift=0
   for(let i=0;i<n;i++){const u=i/n;drift=drift*.55+(rnd()-.5)*1.6;const o=rough*(drift+(rnd()-.5)*.8);g.lineTo(ax+(bx-ax)*u+nx*o,ay+(by-ay)*u+ny*o)}
  }
  g.moveTo(-x,-y);side(-x,-y,x,-y,0,-1);side(x,-y,x,y,1,0);side(x,y,-x,y,0,1);side(-x,y,-x,-y,-1,0)
 }else if(g.roundRect)g.roundRect(-x,-y,2*x,2*y,Math.min(x,y)*(c.radius??.24))
 else g.rect(-x,-y,2*x,2*y)
 g.closePath()
}
// Cache alpha only. Never cache a source frame or bake in inversion or colour.
const featherCache=new Map()
function featherMatte(c,d){
 const key=[W,H,c.mask,c.mask==='sobek'?c.id:'',c.radius??.24,d.cx,d.cy,d.theta,d.rx,d.ry,d.f,d.w,d.h].join('|')
 let layer=featherCache.get(key)
 if(layer)featherCache.delete(key)
 else{
  // Two sides of a transition, with a 32 MiB cap on retained RGBA pixels.
  const limit=Math.min(2,Math.floor(32*1024*1024/(4*W*H)))
  if(!limit)return null
  while(featherCache.size>=limit){
   const oldest=featherCache.keys().next().value
   layer=featherCache.get(oldest);featherCache.delete(oldest)
  }
  layer??=document.createElement('canvas')
  if(layer.width!==W||layer.height!==H){layer.width=W;layer.height=H}
  const g=layer.getContext('2d')
  g.clearRect(0,0,W,H);g.save()
  paintMatte(g,c,d);g.restore()
 }
 layer.matteKey=key
 featherCache.set(key,layer)
 return layer
}
// Cache the actual blurred shape, including very narrow mirror edges.
function paintMatte(g,c,d){
 if(d.f>.1)g.filter='blur('+d.f+'px)'
 g.fillStyle='#000';traceMask(g,c,d);g.fill()
}
function applyMask(c,b,t){
 const d=maskGeometry(c,b,t)
 sx.save();sx.globalCompositeOperation=c.invertMask?'destination-out':'destination-in'
 const layer=d.f>.1&&featherMatte(c,d)
 if(layer)sx.drawImage(layer,0,0)
 else paintMatte(sx,c,d)
 sx.restore()
}
const maskFill=document.createElement('canvas'),maskFillCtx=maskFill.getContext('2d')
function captureMaskSource(){
 if(maskFill.width!==W||maskFill.height!==H){maskFill.width=W;maskFill.height=H}
 maskFillCtx.setTransform(1,0,0,1,0,0)
 maskFillCtx.globalCompositeOperation='source-over'
 maskFillCtx.clearRect(0,0,W,H)
 maskFillCtx.drawImage(sc,0,0)
}
function fillMaskColor(c){
 const color=typeof c.maskCol==='string'&&/^#[0-9a-f]{6}$/i.test(c.maskCol)?c.maskCol:''
 if(!color)return
 maskFillCtx.globalCompositeOperation='destination-out'
 maskFillCtx.drawImage(sc,0,0)
 maskFillCtx.globalCompositeOperation='source-in'
 maskFillCtx.fillStyle=color
 maskFillCtx.fillRect(0,0,W,H)
 maskFillCtx.globalCompositeOperation='source-over'
 sx.save();sx.globalCompositeOperation='destination-over';sx.drawImage(maskFill,0,0);sx.restore()
}
function maskEditing(c){
 return c?.mask&&hasInspector.matches&&propertySub==='Masker'&&!workspace.classList.contains('noProps')&&!transitionId
}
const maskHud=document.createElement('canvas')
maskHud.id='maskHud'
maskHud.setAttribute('aria-hidden','true')
$('stage').append(maskHud)
const maskHudCtx=maskHud.getContext('2d')
function maskUnit(){
 const r=cv.getBoundingClientRect()
 return 1/Math.max(.001,Math.min(r.width/W,r.height/H))
}
function maskHudFit(){
 const host=$('stage'),box=cv.getBoundingClientRect(),root=host.getBoundingClientRect()
 maskHud.style.left=(box.left-root.left)+'px'
 maskHud.style.top=(box.top-root.top)+'px'
 maskHud.style.width=box.width+'px'
 maskHud.style.height=box.height+'px'
 const dpr=Math.min(2,devicePixelRatio||1),w=Math.max(1,Math.round(box.width*dpr)),h=Math.max(1,Math.round(box.height*dpr))
 if(maskHud.width!==w||maskHud.height!==h){maskHud.width=w;maskHud.height=h}
 const s=Math.min(box.width/W,box.height/H)
 return {dpr,s,ox:(box.width-W*s)/2,oy:(box.height-H*s)/2,w:box.width,h:box.height}
}
let maskHudDirty=false
function maskHudClear(){
 if(!maskHudDirty)return
 maskHudDirty=false
 maskHudCtx.setTransform(1,0,0,1,0,0)
 maskHudCtx.clearRect(0,0,maskHud.width,maskHud.height)
}
function maskKeep(p){
 const v=maskHudFit(),pad=16
 const x=clamp(v.ox+p.x*v.s,pad,v.w-pad),y=clamp(v.oy+p.y*v.s,pad,v.h-pad)
 return {x:(x-v.ox)/v.s,y:(y-v.oy)/v.s}
}
function maskPoint(d,x,y){
 return {x:d.cx+x*Math.cos(d.theta)-y*Math.sin(d.theta),y:d.cy+x*Math.sin(d.theta)+y*Math.cos(d.theta)}
}
function maskLocal(d,p){
 const x=p.x-d.cx,y=p.y-d.cy
 return {x:x*Math.cos(d.theta)+y*Math.sin(d.theta),y:-x*Math.sin(d.theta)+y*Math.cos(d.theta)}
}
function maskBox(d,c){
 if(c.mask==='linear')return {x:Math.max(d.rx,d.w*.5),y:0}
 if(c.mask==='mirror')return {x:Math.max(d.rx,d.w*.5),y:d.ry/2}
 return {x:d.rx,y:d.ry}
}
function maskHandles(d,c){
 const u=maskUnit(),box=maskBox(d,c),gap=(c.mask==='linear'||c.mask==='mirror'?44:36)*u,items=[]
 const add=(k,x,y)=>items.push({k,...maskKeep(maskPoint(d,x,y))})
 add('mr',0,box.y+gap)
 if(c.mask==='linear'){
  add('move',0,0)
  return items
 }
 if(c.mask==='mirror'){
  add('move',0,0)
  add('ms',0,-box.y)
  add('ms',0,box.y)
  return items
 }
 for(const x of [-1,1])for(const y of [-1,1])add('ms',x*box.x,y*box.y)
 if(c.mask!=='mirror'){
  add('mw',-box.x,0);add('mw',box.x,0)
  add('mh',0,-box.y);add('mh',0,box.y)
 }
 const feather=Math.max(d.f,22*u)
 for(const a of [-1,1])for(const b of [-1,1])add('mf',a*(box.x+feather),b*(box.y+feather))
 if(c.mask==='rrect')add('radius',-box.x+Math.min(box.x,box.y)*(c.radius??.24),-box.y)
 add('move',0,0)
 return items
}
function maskInside(d,c,p){
 const q=maskLocal(d,p),pad=18*maskUnit()
 if(c.mask==='linear')return Math.abs(q.y)<=pad
 if(c.mask==='mirror')return Math.abs(q.y)<=d.ry/2+pad
 if(c.mask==='circle')return d.rx>0&&d.ry>0&&(q.x*q.x)/(d.rx*d.rx)+(q.y*q.y)/(d.ry*d.ry)<=1.08
 return Math.abs(q.x)<=d.rx+pad*.25&&Math.abs(q.y)<=d.ry+pad*.25
}
function maskPick(d,c,p){
 const u=maskUnit(),hit=16*u,handles=maskHandles(d,c)
 let best=null,bestD=Infinity
 for(const h of handles){
  const dist=Math.hypot(h.x-p.x,h.y-p.y)
  if(dist<bestD){best=h;bestD=dist}
 }
 const inside=maskInside(d,c,p),center=Math.hypot(p.x-d.cx,p.y-d.cy)
 if(best&&bestD<=hit){
  if(inside&&best.k!=='mr'&&best.k!=='mf'&&best.k!=='radius'&&center+8*u<bestD)return 'move'
  return best.k
 }
 return inside?'move':null
}
function maskPill(g,x,y,alongX,u){
 const w=(alongX?18:8)*u,h=(alongX?8:18)*u
 g.beginPath()
 if(g.roundRect)g.roundRect(x-w/2,y-h/2,w,h,4*u)
 else g.rect(x-w/2,y-h/2,w,h)
 g.fill()
}
function maskOverlay(c,b,t){
 const d=maskGeometry(c,b,t),u=maskUnit(),box=maskBox(d,c),ink=getComputedStyle(document.documentElement).getPropertyValue('--ink').trim()||'#fff'
 const v=maskHudFit(),g=maskHudCtx
 maskHudClear();maskHudDirty=true
 g.setTransform(v.dpr,0,0,v.dpr,0,0)
 g.save()
 g.beginPath();g.rect(0,0,v.w,v.h);g.clip()
 g.translate(v.ox,v.oy);g.scale(v.s,v.s)
 g.strokeStyle=ink
 g.fillStyle=ink
 g.lineWidth=1.5*u
 g.save();traceMask(g,c,d);g.stroke();g.restore()
 if(c.mask==='linear'||c.mask==='mirror'){
  const span=Math.max(W,H)*4
  g.beginPath()
  for(const y of c.mask==='mirror'?[-box.y,box.y]:[0]){
   const a=maskPoint(d,-span,y),z=maskPoint(d,span,y)
   g.moveTo(a.x,a.y);g.lineTo(z.x,z.y)
  }
  g.stroke()
 }else{
  g.setLineDash([7*u,5*u])
  g.save();g.translate(d.cx,d.cy);g.rotate(d.theta);g.strokeRect(-box.x,-box.y,box.x*2,box.y*2);g.restore()
  g.setLineDash([])
  if(c.mask==='circle'&&d.f>1){
   g.save();g.globalAlpha=.7;g.beginPath()
   g.ellipse(d.cx,d.cy,box.x+d.f,box.y+d.f,d.theta,0,Math.PI*2)
   g.stroke();g.restore()
  }
 }
 for(const h of maskHandles(d,c)){
  g.save();g.translate(h.x,h.y);g.rotate(d.theta)
  g.fillStyle=ink
  g.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--stage').trim()||'#000'
  g.globalAlpha=1
  g.lineWidth=u
  if(h.k==='mr'){
   g.beginPath();g.arc(0,0,13*u,0,Math.PI*2);g.fill();g.stroke()
   g.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--on-clip').trim()||'#163a47';g.lineWidth=1.6*u
   g.beginPath();g.arc(0,0,6.5*u,.4,Math.PI*1.6);g.stroke()
   g.beginPath();g.moveTo(5.2*u,-4.2*u);g.lineTo(7.4*u,-1.2*u);g.lineTo(3.4*u,-1.4*u);g.stroke()
  }else if(h.k==='mw'||h.k==='mh'||c.mask==='mirror'&&h.k==='ms')maskPill(g,0,0,h.k==='mh'||c.mask==='mirror'&&h.k==='ms',u)
  else if(h.k==='mf'){g.beginPath();g.arc(0,0,3.2*u,0,Math.PI*2);g.fill()}
  else if(h.k==='radius'){g.beginPath();g.arc(0,0,4.5*u,0,Math.PI*2);g.fill();g.stroke()}
  else if(h.k==='move'&&(c.mask==='linear'||c.mask==='mirror')){g.beginPath();g.arc(0,0,11*u,0,Math.PI*2);g.fill();g.stroke()}
  else if(h.k==='ms'){g.beginPath();g.arc(0,0,7*u,0,Math.PI*2);g.fill();g.stroke()}
  g.restore()
 }
 g.restore()
}
function maskCursor(k){
 cv.style.cursor=!k?'':k==='move'?'move':k==='mr'?'grab':k==='mf'?'crosshair':k==='radius'?'pointer':'nwse-resize'
}
cv.addEventListener('pointermove',e=>{
 const c=cur()
 if(!maskEditing(c)||playing||rec||e.buttons)return
 const b=mbox(c)
 if(!b)return
 maskCursor(maskPick(maskGeometry(keyedClip(c,S.t),b,S.t),c,cpt(e)))
})
cv.addEventListener('pointerdown',e=>{
 const c=cur()
 if(!maskEditing(c)||playing||rec||pickC||e.button!==0||S.t<c.start||S.t>=c.start+c.dur)return
 const b=mbox(c)
 if(!b)return
 const o=keyedClip(c,S.t),d=maskGeometry(o,b,S.t),p=cpt(e),k=maskPick(d,o,p)
 if(!k)return
 e.stopImmediatePropagation();e.preventDefault()
 try{cv.setPointerCapture(e.pointerId)}catch{}
 const start=maskLocal(d,p)
 let saved=false
 function move(ev){
  if(cur()!==c||playing||rec||ev.pointerId!==e.pointerId)return
  const q=cpt(ev),x=q.x-p.x,y=q.y-p.y,now=maskLocal(d,q)
  if(!saved){if(Math.hypot(x,y)<1)return;save();saved=true}
  if(k==='move'){
   putKey(c,'mx',clamp((o.mx||0)+(x*Math.cos(d.angle)+y*Math.sin(d.angle))/d.w,-1.5,1.5))
   putKey(c,'my',clamp((o.my||0)+(y*Math.cos(d.angle)-x*Math.sin(d.angle))/d.h,-1.5,1.5))
  }else if(k==='mr'){
   const angle=a=>Math.atan2(a.y-d.cy,a.x-d.cx)
   const v=angle(q)-angle(p)
   putKey(c,k,clamp((o.mr||0)+Math.atan2(Math.sin(v),Math.cos(v))*180/Math.PI,-360,360))
  }else if(k==='mf')putKey(c,k,clamp((o.mf||0)+(Math.hypot(now.x,now.y)-Math.hypot(start.x,start.y))/Math.max(1,d.unit),0,1))
  else if(k==='mw'||k==='mh'){
   const axis=k==='mw'?'x':'y',base=k==='mw'?(o.unlockMask?o.mw??1:1):(o.unlockMask?o.mh??1:1)
   const from=Math.max(1,Math.abs(start[axis])|| (k==='mw'?d.rx:d.ry))
   c.unlockMask=true
   if(k==='mw'&&o.mh==null)c.mh=o.mh??1
   if(k==='mh'&&o.mw==null)c.mw=o.mw??1
   putKey(c,k,clamp(base*Math.abs(now[axis])/from,.01,5))
  }else if(k==='radius')putKey(c,k,clamp((o.radius??.24)+(now.x-start.x)/Math.max(1,d.rx),0,1))
  else putKey(c,'ms',clamp((o.ms||1)*Math.hypot(q.x-d.cx,q.y-d.cy)/Math.max(1,Math.hypot(p.x-d.cx,p.y-d.cy)),.01,5))
  queuePreview()
 }
 function end(){cv.removeEventListener('pointermove',move);maskCursor('');draw();render();insp()}
 cv.addEventListener('pointermove',move)
 cv.addEventListener('lostpointercapture',end,{once:true})
},true)
