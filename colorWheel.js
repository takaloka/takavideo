const wheelBands=[['sh','Bayangan'],['md','Midtone'],['hi','Sorotan']]
let wheelDrag=false
function wheelValue(c,band){
 const w=c.wheels?.[band]
 return {x:w?.x||0,y:w?.y||0,l:w?.l||0}
}
function writeWheel(c,band,next){
 const mag=Math.hypot(next.x,next.y),scale=mag>1?1/mag:1
 const x=+(next.x*scale).toFixed(4),y=+(next.y*scale).toFixed(4),l=+clamp(next.l,-1,1).toFixed(4)
 const wheels={...c.wheels}
 if(Math.abs(x)<.001&&Math.abs(y)<.001&&Math.abs(l)<.001)delete wheels[band]
 else wheels[band]={x,y,l}
 if(Object.keys(wheels).length)c.wheels=wheels
 else delete c.wheels
}
function paintWheel(canvas,value){
 const size=canvas.width,g=canvas.getContext('2d'),cx=size/2,cy=size/2
 const ring=size*.08,radius=size/2-ring-size*.04
 g.clearRect(0,0,size,size)
 const style=getComputedStyle(canvas)
 const disk=g.createImageData(size,size)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const dx=x+.5-cx,dy=cy-(y+.5),mag=Math.hypot(dx,dy)
  if(mag>radius)continue
  const h=(Math.atan2(dy,dx)+Math.PI*2)%(Math.PI*2),sat=mag/radius
  const rgb=wheelPush(Math.cos(h)*sat,Math.sin(h)*sat)
  const i=(y*size+x)*4
  disk.data[i]=Math.round(128+rgb[0]*110)
  disk.data[i+1]=Math.round(128+rgb[1]*110)
  disk.data[i+2]=Math.round(128+rgb[2]*110)
  disk.data[i+3]=255
 }
 g.putImageData(disk,0,0)
 g.beginPath();g.arc(cx,cy,radius+ring*.55,0,Math.PI*2)
 g.strokeStyle=style.getPropertyValue('--ink-muted').trim()
 g.lineWidth=ring;g.stroke()
 const lift=Math.max(0,value.l),drop=Math.max(0,-value.l)
 if(lift||drop){
  g.beginPath();g.arc(cx,cy,radius+ring*.55,-Math.PI/2,-Math.PI/2+(lift||drop)*Math.PI*2*(lift?1:-1),!lift)
  g.strokeStyle=style.color
  g.lineWidth=ring;g.stroke()
 }
 g.beginPath();g.arc(cx,cy,radius,0,Math.PI*2)
 g.strokeStyle=style.getPropertyValue('--border').trim()
 g.lineWidth=1;g.stroke()
 const px=cx+value.x*radius,py=cy-value.y*radius
 g.beginPath();g.arc(px,py,Math.max(5,size*.045),0,Math.PI*2)
 g.fillStyle=style.color
 g.fill()
 g.lineWidth=2;g.strokeStyle=style.getPropertyValue('--surface').trim()
 g.stroke()
}
function wheelText(value){
 const mag=Math.hypot(value.x,value.y)
 if(mag<.001&&!value.l)return 'Netral'
 const hue=Math.round((Math.atan2(value.y,value.x)*180/Math.PI+360)%360)
 return 'Arah '+hue+'°, kekuatan '+Math.round(mag*100)+', terang '+Math.round(value.l*100)
}
function wheelPanel(body,c,{range}){
 const root=elementAt(body,'div','colorWheels')
 for(const [band,label] of wheelBands){
  const block=elementAt(root,'div','colorWheelBlock')
  const head=elementAt(block,'div','textSplit')
  elementAt(head,'span','',label)
  const value=wheelValue(c,band)
  const reset=panelButton(head,'↺',()=>{
   if(rec||loading||!ready||cur()!==c)return
   save();writeWheel(c,band,{x:0,y:0,l:0});draw();render();paintProperties()
  })
  reset.title='Atur ulang '+label;reset.setAttribute('aria-label',reset.title)
  const canvas=elementAt(block,'canvas','colorWheel')
  const size=160,dpr=Math.min(2,devicePixelRatio||1)
  canvas.width=Math.round(size*dpr);canvas.height=Math.round(size*dpr)
  canvas.style.width=size+'px';canvas.style.height=size+'px'
  canvas.tabIndex=0
  canvas.setAttribute('role','slider')
  canvas.setAttribute('aria-label','Roda '+label)
  canvas.setAttribute('aria-valuemin','0')
  canvas.setAttribute('aria-valuemax','100')
  canvas.setAttribute('aria-valuenow',String(Math.round(Math.hypot(value.x,value.y)*100)))
  canvas.setAttribute('aria-valuetext',wheelText(value))
  paintWheel(canvas,value)
  const radius=()=>{
   const ring=canvas.width*.08
   return canvas.width/2-ring-canvas.width*.04
  }
  let start=null
  const point=e=>{
   const box=canvas.getBoundingClientRect()
   return {x:(e.clientX-box.left)/box.width*canvas.width,y:(e.clientY-box.top)/box.height*canvas.height}
  }
  const applyPoint=(p,ring)=>{
   const cx=canvas.width/2,cy=canvas.height/2,dx=p.x-cx,dy=cy-p.y
   const current=wheelValue(c,band)
   if(ring){
    const next=clamp(current.l+(start.y-p.y)/canvas.height*2,-1,1)
    writeWheel(c,band,{...current,l:next})
   }else{
    const r=radius(),mag=Math.hypot(dx,dy),scale=mag>r?r/mag:1
    writeWheel(c,band,{...current,x:dx*scale/r,y:dy*scale/r})
   }
   paintWheel(canvas,wheelValue(c,band))
   canvas.setAttribute('aria-valuetext',wheelText(wheelValue(c,band)))
   render()
  }
  canvas.onpointerdown=e=>{
   if(e.button||rec||loading||!ready||cur()!==c)return
   const p=point(e),cx=canvas.width/2,cy=canvas.height/2
   const ring=Math.hypot(p.x-cx,p.y-cy)>radius()
   start={x:p.x,y:p.y,l:wheelValue(c,band).l,ring,saved:false}
   wheelDrag=true
   canvas.setPointerCapture(e.pointerId)
   canvas.focus({preventScroll:true})
   if(!ring){
    if(!start.saved){save();start.saved=true}
    applyPoint(p,false)
   }
  }
  canvas.onpointermove=e=>{
   if(!start||cur()!==c)return
   const p=point(e)
   if(!start.saved){
    if(Math.hypot(p.x-start.x,p.y-start.y)<2)return
    save();start.saved=true
   }
   applyPoint(p,start.ring)
   if(start.ring)start.y=p.y
  }
  const end=()=>{
   if(!start)return
   const moved=start.saved
   start=null;wheelDrag=false
   if(moved){canvas.blur();draw();paintProperties()}
  }
  canvas.onpointerup=end
  canvas.onpointercancel=end
  canvas.ondblclick=()=>{
   if(rec||loading||!ready||cur()!==c)return
   save();writeWheel(c,band,{...wheelValue(c,band),x:0,y:0});draw();render();paintProperties()
  }
  canvas.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return
   if(rec||loading||!ready||cur()!==c)return
   e.preventDefault()
   e.stopPropagation()
   const step=e.shiftKey?.08:.02,current=wheelValue(c,band)
   save()
   if(e.key==='Home')writeWheel(c,band,{x:0,y:0,l:current.l})
   else writeWheel(c,band,{
    ...current,
    x:current.x+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0),
    y:current.y+(e.key==='ArrowUp'?step:e.key==='ArrowDown'?-step:0)
   })
   canvas.blur()
   draw();render();paintProperties()
   propertyView.querySelector('.colorWheel[aria-label="Roda '+label+'"]')?.focus({preventScroll:true})
  }
  const fields=elementAt(block,'div','fields textBlock flatFields')
  range(fields,'Terang',Math.round(value.l*100),-100,100,v=>{
   writeWheel(c,band,{...wheelValue(c,band),l:v/100})
   paintWheel(canvas,wheelValue(c,band))
   canvas.setAttribute('aria-valuetext',wheelText(wheelValue(c,band)))
  },'',1)
  fields.querySelector('[aria-label="Terang"]')?.setAttribute('aria-label','Terang '+label)
  fields.querySelector('[aria-label="Nilai Terang"]')?.setAttribute('aria-label','Nilai Terang '+label)
 }
}
