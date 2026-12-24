// Motion graphics for `gen` clips. Shared by the server (validation) and the
// browser (layout and drawing). Drawing is a pure function of clip-local time,
// so preview, export and review frames produce the same picture.
// See docs/plans/2026-12-21-motion-graphics-design.md.
const GSTYLES={
 garis:{paper:'#0d0d0c',ink:'#f0eee6',muted:'#6f6d66',accent:'#acdcec',
  stroke:{hair:.0016,base:.0028,bold:.0045,heavy:.012},
  type:{face:'-apple-system,BlinkMacSystemFont,Segoe UI,system-ui,sans-serif',weight:500,size:.04,track:.06},
  motion:{enter:.45,stagger:.08}}
}
const G_LIMITS={layers:12,behave:3,textLayers:2,words:8,accent:3,points:16,count:24}
const G_SHAPES=['dot','ring','arc','line','path','grid','text','number','box']
const G_INKS=['ink','muted','accent','paper']
const G_STROKES=['hair','base','bold','heavy']
const G_PLACES=['full','over','side','free']
const G_EASES=['linear','in','out','smooth']
// [min,max] per behaviour parameter.
const G_BEHAVE={
 enter:{scale:[.3,1.5]},
 draw:{},
 orbit:{radius:[0,1.5],turns:[-4,4],phase:[-360,360]},
 sweep:{width:[5,180],turns:[-8,8]},
 swing:{angle:[0,80],damping:[0,3],period:[.3,6]},
 trail:{copies:[0,12]},
 count:{from:[0,1e9]},
 pulse:{amount:[0,.5],rate:[.1,4]},
 spring:{dx:[-1,1],dy:[-1,1],stiffness:[.2,3]}
}
// Content area and caption band per ratio, as fractions of the frame.
// 9:16 keeps clear of the right rail and lower fifth that platform UI covers.
const G_SAFE={
 '9:16':{x:[.06,.88],y:[.13,.60],caption:[.62,.79]},
 '4:5':{x:[.06,.94],y:[.10,.62],caption:[.64,.80]},
 '1:1':{x:[.06,.94],y:[.08,.64],caption:[.66,.82]},
 '16:9':{x:[.05,.95],y:[.08,.66],caption:[.68,.84]}
}
function graphicWords(g){
 return (g.layers||[]).filter(l=>l.shape==='text').reduce((n,l)=>n+String(l.text||'').trim().split(/\s+/).filter(Boolean).length,0)
}
const graphicReadSeconds=g=>.6+.3*graphicWords(g)
function validateGraphic(g,check,dur){
 let at='grafik'
 const num=(v,l,h,name='nilai')=>check(Number.isFinite(v)&&v>=l&&v<=h,at+': '+name+' harus '+l+'–'+h)
 const keys=(o,allowed)=>check(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k)),at+': isian yang dikenal '+allowed.join(', '))
 const point=p=>{check(Array.isArray(p)&&p.length===2,at+': titik harus [x,y]');num(p[0],-1.5,1.5,'x');num(p[1],-1.5,1.5,'y')}
 keys(g,['v','concept','place','style','accent','avoid','layers'])
 check(g.v===1&&typeof g.concept==='string'&&g.concept.trim().length>0&&g.concept.length<=200&&G_PLACES.includes(g.place))
 if(g.style!=null)check(Object.hasOwn(GSTYLES,g.style))
 if(g.accent!=null)check(typeof g.accent==='string'&&/^#[0-9a-f]{6}$/i.test(g.accent))
 if(g.avoid!=null){check(Array.isArray(g.avoid)&&g.avoid.length===4);for(const v of g.avoid)num(v,0,1);check(g.avoid[0]+g.avoid[2]<=1.0001&&g.avoid[1]+g.avoid[3]<=1.0001)}
 check(Array.isArray(g.layers)&&g.layers.length>0&&g.layers.length<=G_LIMITS.layers)
 const ids=new Set()
 const anchor=a=>{
  keys(a,['s','frac','word','beat','t'])
  const kinds=['s','frac','word','beat'].filter(k=>k in a)
  check(kinds.length===1)
  if('s' in a)num(a.s,0,dur)
  if('frac' in a)num(a.frac,0,1)
  if('word' in a)check(Number.isInteger(a.word)&&a.word>=0)
  if('beat' in a)check(Number.isInteger(a.beat)&&a.beat>=0)
  // Word and beat anchors only resolve on the server, so the time must be stored.
  if('word' in a||'beat' in a)check('t' in a)
  if('t' in a)num(a.t,0,dur)
 }
 for(const l of g.layers){
  keys(l,['id','shape','at','to','size','ink','stroke','text','points','count','angle','span','behave','color','fill','w','h','radius','shadow','turn'])
  check(typeof l.id==='string'&&/^l\d{1,3}$/.test(l.id)&&!ids.has(l.id),'id lapisan grafik harus l1, l2, … dan tidak berulang');at=l.id;check(G_SHAPES.includes(l.shape),at+': shape harus '+G_SHAPES.join(', '));ids.add(l.id)
  point(l.at??[0,0])
  if(l.to!=null){check(l.shape==='line');point(l.to)}
  // Text sizes are multiples of the style's base size, so display type can go larger.
  if(l.size!=null)num(l.size,0,['text','number'].includes(l.shape)?6:2,'size')
  if(l.ink!=null)check(G_INKS.includes(l.ink))
  if(l.stroke!=null)check(G_STROKES.includes(l.stroke))
  if(l.color!=null)check(typeof l.color==='string'&&/^#[0-9a-f]{6}$/i.test(l.color),at+': color harus #rrggbb')
  if(l.fill!=null)check(typeof l.fill==='boolean'&&['box','ring','arc','path'].includes(l.shape),at+': fill true atau false hanya untuk box, ring, arc, path')
  for(const k of ['w','h','radius'])if(l[k]!=null){check(l.shape==='box',at+': '+k+' hanya untuk box');num(l[k],k==='radius'?0:.005,k==='radius'?1:3,k)}
  if(l.shadow!=null)num(l.shadow,0,1,'shadow')
  if(l.turn!=null)num(l.turn,-360,360,'turn')
  if(l.text!=null)check(['text','number'].includes(l.shape)&&typeof l.text==='string'&&l.text.length<=40)
  if(['text','number'].includes(l.shape))check(typeof l.text==='string'&&l.text.trim().length>0)
  if(l.shape==='number')check(Number.isFinite(+l.text))
  // A dot can follow points with a trail behaviour.
  if(l.points!=null){check(['path','dot'].includes(l.shape)&&Array.isArray(l.points)&&l.points.length>=2&&l.points.length<=G_LIMITS.points,at+': 2–'+G_LIMITS.points+' points untuk path atau dot');l.points.forEach(point)}
  if(l.shape==='path')check(Array.isArray(l.points),at+': path butuh points')
  if((l.behave||[]).some(b=>b?.kind==='trail'))check(l.shape==='dot'&&Array.isArray(l.points))
  if(l.count!=null)check(['ring','grid'].includes(l.shape)&&Number.isInteger(l.count)&&l.count>=1&&l.count<=G_LIMITS.count)
  if(l.angle!=null)num(l.angle,-360,360)
  if(l.span!=null)num(l.span,0,360)
  check(l.behave==null||Array.isArray(l.behave)&&l.behave.length<=G_LIMITS.behave)
  for(const b of l.behave||[]){
   check(b&&Object.hasOwn(G_BEHAVE,b.kind),at+': behave.kind harus '+Object.keys(G_BEHAVE).join(', '))
   const spec=G_BEHAVE[b.kind]
   keys(b,['kind','from','to','ease',...Object.keys(spec)])
   anchor(b.from)
   if(b.to!=null){anchor(b.to);check(anchorTime(b.to,dur)>=anchorTime(b.from,dur))}
   if(b.ease!=null)check(G_EASES.includes(b.ease))
   for(const [k,[lo,hi]] of Object.entries(spec))if(k in b)num(b[k],lo,hi,k)
  }
 }
 check(g.layers.filter(l=>l.shape==='text').length<=G_LIMITS.textLayers,'maksimal '+G_LIMITS.textLayers+' lapisan teks per grafik')
 check(graphicWords(g)<=G_LIMITS.words,'maksimal '+G_LIMITS.words+' kata per grafik')
 check(g.layers.filter(l=>l.ink==='accent').length<=G_LIMITS.accent,'maksimal '+G_LIMITS.accent+' lapisan bertinta accent per grafik')
 check(dur>=graphicReadSeconds(g)-1e-9,'grafik ini butuh minimal '+ +graphicReadSeconds(g).toFixed(1)+' detik agar terbaca')
}
function anchorTime(a,dur){
 if(!a)return 0
 if(Number.isFinite(a.t))return a.t
 if('s' in a)return a.s
 if('frac' in a)return a.frac*dur
 return 0
}
function safeArea(ar,W,H){
 const s=G_SAFE[ar]||G_SAFE['16:9']
 return {x:W*s.x[0],y:H*s.y[0],w:W*(s.x[1]-s.x[0]),h:H*(s.y[1]-s.y[0]),caption:{y:H*s.caption[0],h:H*(s.caption[1]-s.caption[0])}}
}
// Boxes in pixels that a phone app's own buttons and captions would cover.
function outsideSafe(boxes,ar,W,H){
 const s=G_SAFE[ar]||G_SAFE['16:9'],out=[]
 for(const b of boxes){
  const over=[['atas',s.y[0]-b.t/H],['bawah',b.b/H-s.caption[1]],['kiri',s.x[0]-b.l/W],['kanan',b.r/W-s.x[1]]].filter(([,v])=>v>=.015)
  if(over.length)out.push('"'+b.name.replace(/\s+/g,' ').slice(0,30)+'" '+over.map(([k,v])=>k+' '+Math.round(v*100)+'%').join(', '))
 }
 return out
}
// The box a graphic is laid out in, in pixels, with warnings for the editor.
function graphicLayout(g,ar,W,H){
 const area=safeArea(ar,W,H),warnings=[]
 let box={x:area.x,y:area.y,w:area.w,h:area.h}
 if(g.place==='free')return {box:{x:0,y:0,w:W,h:H},area,warnings}
 const avoid=g.avoid&&{x:g.avoid[0]*W,y:g.avoid[1]*H,w:g.avoid[2]*W,h:g.avoid[3]*H}
 if(g.place==='side'){
  const right=!avoid||avoid.x+avoid.w/2<W/2
  box={x:right?area.x+area.w/2:area.x,y:area.y,w:area.w/2,h:area.h}
 }else if(g.place==='over'&&avoid){
  const cands=[
   {x:area.x,y:area.y,w:area.w,h:avoid.y-area.y},
   {x:area.x,y:avoid.y+avoid.h,w:area.w,h:area.y+area.h-(avoid.y+avoid.h)},
   {x:area.x,y:area.y,w:avoid.x-area.x,h:area.h},
   {x:avoid.x+avoid.w,y:area.y,w:area.x+area.w-(avoid.x+avoid.w),h:area.h}
  ].filter(r=>r.w>0&&r.h>0)
  box=cands.sort((a,b)=>Math.min(b.w,b.h)-Math.min(a.w,a.h))[0]||{x:area.x,y:area.y,w:0,h:0}
 }
 if(Math.min(box.w,box.h)<Math.min(W,H)*.25)warnings.push('Ruang grafik terlalu sempit')
 return {box,area,warnings}
}
const gEase={linear:p=>p,in:p=>p*p,out:p=>1-(1-p)*(1-p)*(1-p),smooth:p=>p*p*(3-2*p)}
const gClamp=(v,a,b)=>Math.max(a,Math.min(b,v))
function gProgress(b,lt,dur,len){
 const from=anchorTime(b.from,dur),to=b.to?anchorTime(b.to,dur):from+len
 if(to<=from)return lt>=from?1:0
 return gEase[b.ease||'out'](gClamp((lt-from)/(to-from),0,1))
}
// Layer state at a moment: opacity, scale, offset, rotation, stroke reveal and value.
function layerState(l,lt,dur,st){
 const s={a:1,k:1,dx:0,dy:0,rot:0,draw:1,value:null,sweep:null,swing:null,trail:null}
 for(const b of l.behave||[]){
  const from=anchorTime(b.from,dur),tau=lt-from
  if(b.kind==='enter'){const p=gProgress(b,lt,dur,st.motion.enter);s.a*=p;s.k*=(b.scale??.85)+(1-(b.scale??.85))*p}
  else if(b.kind==='draw'){s.draw*=gProgress(b,lt,dur,st.motion.enter*2)}
  else if(b.kind==='orbit'){const p=gProgress({...b,ease:b.ease||'linear'},lt,dur,4),r=b.radius??.5,a=((b.phase||0)*Math.PI/180)+(b.turns??.25)*2*Math.PI*p;s.dx+=Math.cos(a)*r;s.dy+=Math.sin(a)*r}
  else if(b.kind==='sweep'){const p=gProgress({...b,ease:b.ease||'linear'},lt,dur,4);s.sweep={a:(b.turns??1)*2*Math.PI*p,w:(b.width??60)*Math.PI/180,on:tau>=0}}
  else if(b.kind==='swing'){const T=b.period??1.6,A=(b.angle??30)*Math.PI/180;s.swing=tau<0?A:A*Math.exp(-(b.damping??.35)*tau)*Math.cos(2*Math.PI*tau/T)}
  else if(b.kind==='trail'){s.trail={p:gProgress(b,lt,dur,1.2),copies:b.copies??6}}
  else if(b.kind==='count'){const p=gProgress(b,lt,dur,1.2);s.value=(b.from??0)+((+l.text)-(b.from??0))*p}
  else if(b.kind==='pulse'&&tau>=0){const w=Math.sin(2*Math.PI*(b.rate??1)*tau);s.k*=1+(b.amount??.12)*w;s.a*=1-.25*(b.amount??.12)*(1-w)}
  else if(b.kind==='spring'){const k=(b.stiffness??1)*6,e=tau<0?1:Math.exp(-k*.5*tau)*Math.cos(k*tau);s.dx+=(b.dx??0)*e;s.dy+=(b.dy??.2)*e;if(tau<0)s.a*=0}
 }
 return s
}
function pathLength(pts){let n=0;for(let i=1;i<pts.length;i++)n+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);return n}
function pointAlong(pts,p){
 const total=pathLength(pts);let left=total*p
 for(let i=1;i<pts.length;i++){
  const d=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1])
  if(left<=d||i===pts.length-1){const f=d?gClamp(left/d,0,1):0;return [pts[i-1][0]+(pts[i][0]-pts[i-1][0])*f,pts[i-1][1]+(pts[i][1]-pts[i-1][1])*f]}
  left-=d
 }
 return pts[0]
}
function paintGraphic(ctx,c,lt,W,H,ar){
 const g=c.g,st=GSTYLES[g.style]||GSTYLES.garis,dur=c.dur
 const inks={ink:st.ink,muted:st.muted,accent:g.accent||st.accent,paper:st.paper}
 const S=Math.min(W,H),{box}=graphicLayout(g,ar,W,H)
 const cx=box.x+box.w/2,cy=box.y+box.h/2,u=Math.min(box.w,box.h)/2
 // Positions follow the box per axis; motion offsets use one unit so orbits stay round.
 const P=(p,s)=>[cx+p[0]*box.w/2+s.dx*u,cy+p[1]*box.h/2+s.dy*u]
 ctx.save()
 if(g.place==='full'){ctx.fillStyle=st.paper;ctx.fillRect(0,0,W,H)}
 ctx.lineCap='round';ctx.lineJoin='round'
 for(const l of g.layers){
  const s=layerState(l,lt,dur,st)
  // Round line ends would leave a dot where nothing is drawn yet.
  if(s.a<=0.001||s.draw<=0&&['ring','arc','line','path'].includes(l.shape))continue
  const col=l.color||inks[l.ink||'ink'],lw=S*st.stroke[l.stroke||'hair'],[x,y]=P(l.at||[0,0],s),r=(l.size??.3)*u
  ctx.save()
  ctx.globalAlpha*=gClamp(s.a,0,1)
  ctx.strokeStyle=ctx.fillStyle=col;ctx.lineWidth=lw
  ctx.translate(x,y);if(l.turn)ctx.rotate(l.turn*Math.PI/180);ctx.scale(s.k,s.k);ctx.translate(-x,-y)
  if(l.shadow){ctx.shadowColor='rgba(0,0,0,'+.5*l.shadow+')';ctx.shadowBlur=S*.05*l.shadow;ctx.shadowOffsetY=S*.014*l.shadow}
  const reveal=len=>{if(s.draw<1)ctx.setLineDash([len*s.draw,len+1])}
  if(l.shape==='box'){
   // Without w and h, size gives a square. Drawn part way, it grows from its left or lower edge.
   const side=2*(l.size??.3)*u,w=l.w!=null?l.w*box.w:l.h!=null?l.h*box.h:side,h=l.h!=null?l.h*box.h:l.w!=null?w:side
   const wide=w>=h,bw=wide&&l.fill!==false?w*s.draw:w,bh=!wide&&l.fill!==false?h*s.draw:h
   ctx.beginPath();ctx.roundRect(x-w/2,y+h/2-bh,bw,bh,(l.radius??0)*Math.min(bw,bh)/2)
   if(l.fill===false){reveal(2*(w+h));ctx.stroke()}else ctx.fill()
  }else if(l.shape==='dot'){
   const rr=(l.size??.04)*u
   if(s.trail&&l.points){
    const pts=l.points.map(p=>P(p,{dx:0,dy:0}))
    for(let i=s.trail.copies;i>=0;i--){
     const q=s.trail.p-i*.035;if(q<0)continue
     const [px,py]=pointAlong(pts,q)
     ctx.globalAlpha=gClamp(s.a,0,1)*(i?.5*(1-i/(s.trail.copies+1)):1)
     ctx.beginPath();ctx.arc(px,py,i?rr*.45:rr,0,2*Math.PI);ctx.fill()
    }
   }else{ctx.beginPath();ctx.arc(x,y,rr,0,2*Math.PI);ctx.fill()}
  }else if(l.shape==='ring'){
   const n=l.count||1
   for(let i=0;i<n;i++){const rad=r*(i+1)/n;reveal(2*Math.PI*rad);ctx.beginPath();ctx.arc(x,y,rad,-Math.PI/2,1.5*Math.PI);l.fill?ctx.fill():ctx.stroke()}
  }else if(l.shape==='arc'){
   const a0=(l.angle??-90)*Math.PI/180,span=(l.span??90)*Math.PI/180
   if(s.sweep){
    if(s.sweep.on){
     const head=a0+s.sweep.a,steps=24
     for(let i=0;i<steps;i++){
      const f=i/steps
      ctx.globalAlpha=gClamp(s.a,0,1)*.38*(1-f)*(1-f)
      ctx.beginPath();ctx.moveTo(x,y);ctx.arc(x,y,r,head-s.sweep.w*(f+1/steps),head-s.sweep.w*f);ctx.closePath();ctx.fill()
     }
     ctx.globalAlpha=gClamp(s.a,0,1);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(head)*r,y+Math.sin(head)*r);ctx.stroke()
    }
   }else if(l.fill){ctx.beginPath();ctx.moveTo(x,y);ctx.arc(x,y,r,a0,a0+span*s.draw);ctx.closePath();ctx.fill()
   }else{reveal(r*span);ctx.beginPath();ctx.arc(x,y,r,a0,a0+span);ctx.stroke()}
  }else if(l.shape==='line'){
   // A line swings around its first point like a pendulum; size draws the bob.
   let [x2,y2]=P(l.to||[0,0],s)
   if(s.swing){const a=Math.atan2(y2-y,x2-x)+s.swing,len=Math.hypot(x2-x,y2-y);x2=x+Math.cos(a)*len;y2=y+Math.sin(a)*len}
   reveal(Math.hypot(x2-x,y2-y))
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke()
   if(l.size!=null&&s.draw>=1){ctx.setLineDash([]);ctx.beginPath();ctx.arc(x2,y2,l.size*u,0,2*Math.PI);ctx.fill()}
  }else if(l.shape==='path'){
   const pts=l.points.map(p=>P(p,s));let len=0
   for(let i=1;i<pts.length;i++)len+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1])
   reveal(len);ctx.beginPath();ctx.moveTo(...pts[0]);for(const p of pts.slice(1))ctx.lineTo(...p)
   if(l.fill){ctx.globalAlpha*=s.draw;ctx.closePath();ctx.fill()}else ctx.stroke()
  }else if(l.shape==='grid'){
   const n=l.count||8;ctx.lineWidth=S*st.stroke.hair
   for(let i=0;i<=n;i++){
    const fx=box.x+box.w*i/n,fy=box.y+box.h*i/n
    ctx.beginPath();ctx.moveTo(fx,box.y);ctx.lineTo(fx,box.y+box.h*s.draw);ctx.stroke()
    ctx.beginPath();ctx.moveTo(box.x,fy);ctx.lineTo(box.x+box.w*s.draw,fy);ctx.stroke()
   }
  }else{
   const size=S*st.type.size*(l.size??1)
   const txt=l.shape==='number'&&s.value!=null?Math.round(s.value).toLocaleString('id-ID'):String(l.text)
   ctx.font=`${st.type.weight} ${size}px ${st.type.face}`;ctx.textAlign='center';ctx.textBaseline='middle'
   if('letterSpacing' in ctx)ctx.letterSpacing=(size*st.type.track).toFixed(1)+'px'
   ctx.fillText(txt,x,y)
  }
  ctx.restore()
 }
 ctx.restore()
}
