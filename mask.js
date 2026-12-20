const maskKeys=['ms','mx','my','mw','mh','mr','mf','radius','invertMask','unlockMask']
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
 }else if(g.roundRect)g.roundRect(-x,-y,2*x,2*y,Math.min(x,y)*(c.radius??.24))
 else g.rect(-x,-y,2*x,2*y)
 g.closePath()
}
function applyMask(c,b,t){
 const d=maskGeometry(c,b,t)
 sx.save();sx.globalCompositeOperation=c.invertMask?'destination-out':'destination-in'
 if(d.f>.1)sx.filter='blur('+d.f+'px)'
 sx.fillStyle='#000';traceMask(sx,c,d);sx.fill();sx.restore()
}
function maskEditing(c){
 return c?.mask&&hasInspector.matches&&propertySub==='Masker'&&!workspace.classList.contains('noProps')&&!transitionId
}
function maskHandles(d,c){
 const z=Math.min(W,H)*.065,x=d.rx,y=c.mask==='mirror'?d.ry/2:c.mask==='linear'?0:d.ry
 const items=[['move',0,0],['mr',0,-y+z],['mf',-Math.min(x*.5,z),y-z-d.f]]
 if(c.mask==='circle'){
  for(const a of [-1,1])for(const b of [-1,1])items.push(['ms',a*x*.705,b*y*.705])
 }else if(c.mask!=='linear'){
  for(const a of [-1,1])for(const b of [-1,1])items.push(['ms',a*x*.97,b*y*.97])
 }else items[1]=['mr',z*2,0]
 return items.map(([k,a,b])=>({k,x:d.cx+a*Math.cos(d.theta)-b*Math.sin(d.theta),y:d.cy+a*Math.sin(d.theta)+b*Math.cos(d.theta)}))
}
function maskOverlay(c,b,t){
 const d=maskGeometry(c,b,t),u=Math.min(W,H)
 ctx.save();ctx.strokeStyle=getComputedStyle(propertyView).getPropertyValue('--clip').trim()||'#fff'
 ctx.lineWidth=u*.004;ctx.save();traceMask(ctx,c,d);ctx.stroke();ctx.restore()
 for(const h of maskHandles(d,c)){
  ctx.beginPath();ctx.fillStyle=h.k==='mf'?ctx.strokeStyle:'#fff'
  if(h.k==='mr')ctx.rect(h.x-u*.009,h.y-u*.009,u*.018,u*.018)
  else ctx.arc(h.x,h.y,u*.011,0,Math.PI*2)
  ctx.fill();ctx.stroke()
 }
 ctx.restore()
}
cv.addEventListener('pointerdown',e=>{
 const c=cur()
 if(!maskEditing(c)||playing||rec||pickC||e.button!==0||S.t<c.start||S.t>=c.start+c.dur)return
 const b=mbox(c)
 if(!b)return
 e.stopImmediatePropagation();e.preventDefault()
 const o=keyedClip(c,S.t),d=maskGeometry(o,b,S.t),p=cpt(e)
 const dist=q=>Math.hypot(q.x-p.x,q.y-p.y)
 const handle=maskHandles(d,o).sort((a,b)=>dist(a)-dist(b))[0]
 const k=dist(handle)<Math.min(W,H)*.04?handle.k:'move'
 cv.setPointerCapture(e.pointerId)
 let saved=false
 function move(ev){
  if(cur()!==c||playing||rec||ev.pointerId!==e.pointerId)return
  const q=cpt(ev),x=q.x-p.x,y=q.y-p.y
  if(!saved){if(dist(q)<1)return;save();saved=true}
  if(k==='move'){
   putKey(c,'mx',clamp((o.mx||0)+(x*Math.cos(d.angle)+y*Math.sin(d.angle))/d.w,-1.5,1.5))
   putKey(c,'my',clamp((o.my||0)+(y*Math.cos(d.angle)-x*Math.sin(d.angle))/d.h,-1.5,1.5))
  }else if(k==='mr'){
   const angle=a=>Math.atan2(a.y-d.cy,a.x-d.cx)
   const v=angle(q)-angle(p)
   putKey(c,k,clamp((o.mr||0)+Math.atan2(Math.sin(v),Math.cos(v))*180/Math.PI,-360,360))
  }else if(k==='mf')putKey(c,k,clamp((o.mf||0)+(x*Math.sin(d.theta)-y*Math.cos(d.theta))/d.unit,0,1))
  else putKey(c,k,clamp((o.ms||1)*Math.hypot(q.x-d.cx,q.y-d.cy)/Math.max(1,Math.hypot(p.x-d.cx,p.y-d.cy)),.01,5))
  render()
 }
 function end(){cv.removeEventListener('pointermove',move);draw();render()}
 cv.addEventListener('pointermove',move)
 cv.addEventListener('lostpointercapture',end,{once:true})
},true)
