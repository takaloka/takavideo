// Existing projects can contain entire sentences in one caption clip.
// Resolve the visible phrase from the playhead, including during seek/export.
const captionCache=new WeakMap()
function captionLayout(g,c,w,h,elapsed){
 let cache=captionCache.get(c)
 if(!cache||cache.name!==c.name||cache.dur!==c.dur){
  const rows=captionWords(0,c.dur,c.name).map(([start,end,text])=>({start,end,text}))
  const pages=c.name.length<=26?[{text:c.name,start:0,end:c.dur}]:captionPages(rows)
  cache={name:c.name,dur:c.dur,pages}
  captionCache.set(c,cache)
 }
 const page=cache.pages.find(r=>elapsed<r.end)||cache.pages.at(-1)
 const face=textFont(c.ff),max=w*.8,align=textAlignOf(c)
 let fs=Math.min(w,h)*(c.sz||.057)
 const font=()=>textFaceCss(c,face,fs)
 g.save();g.font=font();textSpacing(g,c,fs)
 const width=s=>g.measureText(s).width
 const words=page.text.trim().split(/\s+/)
 let lines=[page.text],widest=width(page.text)
 if(widest>max){
  for(let i=1;i<words.length;i++){
   const pair=[words.slice(0,i).join(' '),words.slice(i).join(' ')]
   const size=Math.max(...pair.map(width))
   if(size<widest){widest=size;lines=pair}
  }
 }
 g.restore()
 const fit=Math.min(1,max/Math.max(1,widest),h*.16/(fs*1.2*lines.length))
 fs*=fit
 const span=widest*fit,half=span/2,height=fs*1.2*lines.length
 const pad=c.bg?fs*.22:0
 let x=w*(c.x??.5)
 if(align==='left')x=Math.max(w*.1,Math.min(w*.9-span,x))
 else if(align==='right')x=Math.max(w*.1+span,Math.min(w*.9,x))
 else x=Math.max(w*.1+half,Math.min(w*.9-half,x))
 const preferredY=c.y===.81 ? .73 : (c.y??.73)
 const y=Math.max(h*.1+height/2,Math.min(h*.79-height/2,h*preferredY))
 const edge=textEdges(align,x,span)
 return {x,y,w:span,align,l:edge.l-pad,r:edge.r+pad,t:y-height/2-pad,b:y+height/2+pad,fs,font:font(),lines,start:page.start,end:page.end}
}
function paintCaption(g,c,b,elapsed,A,moving){
 const ramp=Math.min(.1,(b.end-b.start)/4)
 const opacity=moving?motionUnit(Math.min(elapsed-b.start,b.end-elapsed)/ramp):1
 g.save()
 g.translate(b.x+A.dx,b.y+A.dy);g.rotate(A.rot);g.scale(A.s,A.s)
 if(A.blur)g.filter=withBlur(g.filter,A)
 g.globalAlpha=opacity*A.a*(c.op??1)
 g.font=b.font;textSpacing(g,c,b.fs);g.textAlign=b.align||'center';g.textBaseline='middle'
 g.lineJoin='round';g.strokeStyle='#000c';g.lineWidth=b.fs*.11;g.fillStyle=c.col||'#fff'
 const align=b.align||'center'
 b.lines.forEach((line,i)=>{
  const y=(i-(b.lines.length-1)/2)*b.fs*1.2
  paintTextPlate(g,c,line,0,y,b.fs,align,'middle')
  g.strokeText(line,0,y);g.fillStyle=c.col||'#fff';g.fillText(line,0,y)
  paintTextMarks(g,c,line,0,y,b.fs,align,'middle')
 })
 g.restore()
}
// Styles set in two contrasting faces: the stressed word, then the words around it.
// focus and rest are sizes, lead is the room a script needs, as a share of its size.
const MOTION_PAIRS={
 Editorial:{faces:['Pinyon Script','DM Serif Display'],focus:1.7,lead:1.08,rest:.66},
 Keynote:{faces:['biasa','playfair'],focus:1.25,rest:.68,italic:true},
 Dynamic:{faces:['bebas','Yellowtail'],focus:1.6,lead:.9,rest:.8},
 Cinematic:{faces:['playfair','Instrument Sans'],focus:1.35,rest:.42,caps:true,spacing:.2}
}
// Both the tile and the video use clip-local time. No wall clock during export.
function motionFonts(c){
 const pair=MOTION_PAIRS[c.motion]
 return [c.ff||pair?.faces[0]||({Impact:'anton',Punch:'anton'}[c.motion]||'biasa'),pair?.faces[1]||'biasa']
}
function motionWords(c){
 const words=c.name.trim().split(/\s+/)
 const focus=c.focusWord<words.length?c.focusWord:motionFocus(words)
 const times=c.wordTimes?.length===words.length?c.wordTimes:words.map((_,i)=>i*c.dur/words.length)
 return {words,focus,times}
}
const motionUnit=x=>Math.max(0,Math.min(1,x))
function cameraScale(c,elapsed){
 if(!c.motion||!c.camera||elapsed<=0||elapsed>=c.dur)return 1
 const {focus,times}=motionWords(c)
 const peak=Math.min(.78,Math.max(.22,times[focus]/c.dur+.08))
 const p=elapsed/c.dur
 const u=p<peak?p/peak:(1-p)/(1-peak)
 return 1+(c.motion==='Impact'?.095:.055)*u*u*(3-2*u)
}
function kineticLayout(g,c,w,h,thumbnail=false){
 const {words,focus,times}=motionWords(c),style=c.motion
 const faces=motionFonts(c).map(textFont)
 const fs=Math.min(w,h)*(c.sz||.092),lines=[]
 const uniform=['Highlight','Minimal'].includes(style),pair=MOTION_PAIRS[style]
 const addLine=(start,end,size,face,align=0,{italic=false,caps=style==='Impact',lead=1.16,spacing}={})=>{
  if(start>=end)return
  const px=fs*size,font=textFaceCss(c,face,px,italic),track={spacing:c.spacing??spacing}
  g.font=font;textSpacing(g,track,px)
  const gap=g.measureText(' ').width
  // Highlight scales the spoken word up to 8% from its centre; reserve that room
  // so a long word does not run into its neighbours.
  const grow=style==='Highlight'?.04:0
  let width=0
  const runs=[]
  for(let i=start;i<end;i++){
   const text=caps?words[i].toUpperCase():words[i]
   const length=g.measureText(text).width*(1+2*grow)
   if(i>start)width+=gap
   runs.push({i,text,x:width+length/2})
   width+=length
  }
  lines.push({font,px,runs,width,align,track,tall:px*lead})
 }
 g.save()
 if(uniform){
  const mid=words.length>2?Math.ceil(words.length/2):words.length
  addLine(0,mid,.78,faces[0])
  addLine(mid,words.length,.78,faces[0])
 }else{
  const edge=['Editorial','Punch','Dynamic'].includes(style)?1:0
  // A face the person picked has ordinary proportions, so it takes the ordinary size.
  const own=c.ff||!pair,rest=pair?.rest||.52
  addLine(0,focus,rest,faces[1],-edge,pair&&{...pair,lead:undefined})
  addLine(focus,focus+1,style==='Impact'?1.52:own?1.25:pair.focus,faces[0],0,own?{}:{lead:pair.lead})
  addLine(focus+1,words.length,rest,faces[1],edge,pair&&{...pair,lead:undefined})
 }
 g.restore()
 const width=Math.max(1,...lines.map(l=>l.width)),height=lines.reduce((v,l)=>v+l.tall,0)
 const fit=Math.min(1,w*(thumbnail?.86:.78)/width,h*(thumbnail?.82:.36)/height)
 const x=w*(c.x??.5),y=h*(c.y??.72),halfW=width*fit/2,halfH=height*fit/2,pad=c.bg?fs*fit*.16:0
 return {lines,fs,focus,times,width,height,fit,x,y,w:2*halfW,l:x-halfW-pad,r:x+halfW+pad,t:y-halfH-pad,b:y+halfH+pad}
}
function paintKinetic(g,c,b,elapsed,A={a:1,s:1,dx:0,dy:0,rot:0}){
 const style=c.motion,p=motionUnit(elapsed/c.dur)
 const active=Math.max(0,b.times.findLastIndex(t=>t<=elapsed))
 const entry=motionUnit(elapsed/Math.min(.32,c.dur*.28))
 const exit=motionUnit((1-p)*7)
 const fade=style==='Cinematic'?motionUnit(p*5):.35+.65*entry
 const zoom=style==='Cinematic'?.91+.15*p:style==='Impact'?1.17-.17*entry-.1*(1-exit):1
 g.save()
 g.translate(b.x+A.dx,b.y+A.dy)
 g.rotate(A.rot)
 if(A.blur)g.filter=withBlur(g.filter,A)
 g.scale(b.fit*zoom*A.s,b.fit*zoom*A.s)
 g.textAlign='center';g.textBaseline='middle';g.lineJoin='round'
 g.shadowColor='rgba(0,0,0,'+.667*(c.shadow??1)+')';g.shadowBlur=b.fs*.09;g.shadowOffsetY=b.fs*.035
 let y=-b.height/2
 for(const line of b.lines){
  const placed=c.align==='left'?-b.width/2:c.align==='right'?b.width/2-line.width:c.align==='center'?-line.width/2:-line.width/2+line.align*(b.width-line.width)/2
  const x0=placed
  g.font=line.font;textSpacing(g,line.track,line.px)
  if(c.bg){
   g.save();g.shadowColor='transparent';g.shadowBlur=0;g.fillStyle=c.bg
   g.fillRect(x0-line.px*.16,y+line.tall/2-line.px*.5,line.width+line.px*.32,line.px*1.02)
   g.restore()
  }
  for(const {i,text,x} of line.runs){
   const key=i===b.focus,now=i===active
   const age=elapsed-b.times[i]
   const u=motionUnit(age/Math.min(.22,c.dur*.23))
   const bounce=Math.sin(Math.PI*u)
   let size=1,dy=0,dx=0,opacity=1,color=c.col||'#ffffff'
   switch(style){
    case 'Editorial':
     dy=line.px*(1-u)*.28;opacity=.22+.78*u;break
    case 'Punch':
     if(key)size=.86+.14*u+.22*bounce
     else opacity=.75
     break
    case 'Keynote':
     if(!key)opacity=.53
     else size=.88+.12*u
     break
    case 'Highlight':
     if(now){color=c.col&&c.col!=='#ffffff'?c.col:'#ffd461';size=1+.08*bounce}
     else{color='#fff';opacity=age<0?.6:1}
     break
    case 'Minimal':
     dy=(1-entry)*line.px*.52;opacity=i>=b.lines[0].runs.length?.68:1;break
    case 'Impact':
     if(key)size=1+.12*bounce
     else opacity=.8
     break
    case 'Dynamic':
     dx=(i%2?1:-1)*(1-u)*line.px*.35
     size=.8+.2*u+.12*bounce;opacity=.32+.68*u;break
    case 'Cinematic':
     dy=(.5-p)*line.px*.22;break
   }
   g.save()
   g.translate(x0+x+dx,y+line.tall/2+dy);g.scale(size,size)
   g.globalAlpha=motionUnit(fade*exit*opacity*A.a*(c.op??1))
   g.strokeStyle='#0009';g.lineWidth=line.px*.048;g.strokeText(text,0,0)
   g.fillStyle=color;g.fillText(text,0,0)
   paintTextMarks(g,{under:c.under,strike:c.strike},text,0,0,line.px,'center','middle')
   g.restore()
  }
  y+=line.tall
 }
 g.restore()
}
