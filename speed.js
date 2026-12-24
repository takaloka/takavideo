// Local timeline seconds -> source seconds. Integrate each smoothstep segment
// analytically so seeking, slicing and continuous playback use the same clock.
const speedProfiles={
 Custom:[1,1,1,1,1],Montage:[1,2.8,.35,1,1],Hero:[1,2.5,.4,2.5,1],
 Bullet:[2.5,2.5,.25,2.5,2.5],'Jump cut':[.65,.65,3,.65,.65],
 'Flash in':[2.8,2.8,1.9,1,1],'Flash out':[1,1,1.9,2.8,2.8]
}
function curveRate(q,t){
 const x=Math.min(4,Math.max(0,(t+q.offset)*4/q.span)),i=Math.min(3,Math.floor(x)),u=x-i
 return q.points[i]+(q.points[i+1]-q.points[i])*u*u*(3-2*u)
}
function curveArea(q,t){
 const step=q.span/4,x=(t+q.offset)/step,v=q.points
 if(x<0)return x*step*v[0]
 let area=0
 for(let i=0;i<4&&x>i;i++){
  const u=Math.min(1,x-i)
  area+=v[i]*u+(v[i+1]-v[i])*u*u*u*(1-.5*u)
 }
 return step*(area+Math.max(0,x-4)*v[4])
}
function forwardDelta(c,t){
 return c.curve?curveArea(c.curve,t)-curveArea(c.curve,0):t*(c.sp||1)
}
function sourceDelta(c,t){
 const d=forwardDelta(c,t)
 return c.rev?forwardDelta(c,c.dur)-d:d
}
function beatOffset(c,d){
 return elapsedFor({...c,rev:false},c.rev?forwardDelta(c,c.dur)-d:d)
}
function elapsedFor(c,d){
 if(!c.curve)return d/(c.sp||1)
 let lo=Math.min(0,d*4),hi=Math.max(0,d*4)
 for(let i=0;i<40;i++){
  const mid=(lo+hi)/2
  if(sourceDelta(c,mid)<d)lo=mid
  else hi=mid
 }
 return (lo+hi)/2
}
function speedSlice(c,target,from,length){
 cutKeys(c,target,from,length)
 const q=c.curve
 if(c.rev)target.in=Math.max(0,(c.in||0)+forwardDelta(c,c.dur)-forwardDelta(c,from+length))
 else target.in=Math.max(0,(c.in||0)+forwardDelta(c,from))
 target.dur=length
 if(q){
  target.curve={...q,offset:q.offset+from}
  target.sp=Math.max(.25,Math.min(3,forwardDelta(target,length)/length))
 }
}
function speedShape(length,name,points){
 const curve={name,points:[...points],offset:0,span:1}
 const sp=curveArea(curve,1)
 curve.span=length/sp
 return {curve,sp,dur:curve.span}
}

// Clip-relative fractions retime with speed. Keep off-cut neighbours for exact easing at trims.
const keySpecs={
 zm:[1,.01,8],x:[.5,-1,2],y:[.5,-1,2],sz:[.08,.01,1],rot:[0,-360,360],op:[1,0,1],vol:[1,0,1],
 ms:[1,.01,5],mx:[0,-1.5,1.5],my:[0,-1.5,1.5],mw:[1,.01,5],mh:[1,.01,5],
 rx:[0,-360,360],ry:[0,-360,360],z:[0,-4,.8],mr:[0,-360,360],mf:[0,0,1],radius:[.24,0,1],
 br:[0,-1,1],ct:[0,-1,1],sa:[0,-1,1],tp:[0,-1,1],tint:[0,-1,1],ev:[0,-1,1],hi:[0,-1,1],sh:[0,-1,1],
 whites:[0,-1,1],blacks:[0,-1,1],brilliance:[0,-1,1],sharp:[0,0,1],clarity:[0,0,1],
 grain:[0,0,1],fade:[0,0,1],vignette:[0,-1,1],autoAdjust:[.8,0,1],colorMatch:[.8,0,1],colorCorrect:[.8,0,1]
}
const colorKeys=['br','ct','sa','tp','tint','ev','hi','sh','whites','blacks','brilliance','sharp','clarity','grain','fade','vignette']
function keyValue(c,k,u){
 const a=c.keys?.[k]
 if(!a?.length)return (colorKeys.includes(k)?c.adj?.[k]:c[k])??keySpecs[k][0]
 if(u<=a[0][0])return a[0][1]
 let l=0,r=a.length
 while(l+1<r){const i=(l+r)>>1;if(a[i][0]<=u)l=i;else r=i}
 if(r===a.length)return a[l][1]
 const [t,v,e]=a[l],f=(u-t)/(a[r][0]-t)
 const p=e==='linear'?f:e==='in'?f*f:e==='out'?f*(2-f):f*f*(3-2*f)
 return v+(a[r][1]-v)*p
}
function keyedClip(c,t){
 if(!c.keys)return c
 const d={...c,adj:{...c.adj}}
 for(const k of Object.keys(c.keys)){
  const target=colorKeys.includes(k)?d.adj:d
  target[k]=keyValue(c,k,(t-c.start)/c.dur)
 }
 return d
}
function cutKeys(c,target,from,length){
 // Caption word times count from the start of the clip, so they move with it.
 if(c.wordTimes)target.wordTimes=c.wordTimes.map(t=>Math.max(0,+(t-from).toFixed(6)))
 if(!c.keys)return
 target.keys=Object.fromEntries(Object.entries(c.keys).map(([k,a])=>[k,a.map(([t,v,e])=>[(t*c.dur-from)/length,v,e])]))
}
const cameraKeys=['x','y','z','rx','ry']
function isCamera(c){return c.type==='fx'&&c.name==='Kamera'}
function validateKeys(c,range){
 for(const k of ['ms','mx','my','mw','mh','mr','rot','rx','ry','z','radius'])if(k in c)range(c[k],keySpecs[k][1],keySpecs[k][2],k)
 for(const k of ['invertMask','unlockMask'])if(k in c)check(typeof c[k]==='boolean')
 if(!('keys' in c))return
 check(c.keys&&typeof c.keys==='object'&&!Array.isArray(c.keys)&&(['media','text','gen'].includes(c.type)||isCamera(c)))
 for(const [k,a] of Object.entries(c.keys)){
  check(Object.hasOwn(keySpecs,k)&&Array.isArray(a)&&a.length>0&&a.length<=10000)
  if(c.type==='text')check(['sz','x','y','rot','op','rx','ry','z'].includes(k),k+' tidak bisa memakai keyframe pada teks')
  else if(isCamera(c))check(cameraKeys.includes(k),'Kamera hanya bisa menggerakkan '+cameraKeys.join(', '))
  else check(k!=='sz')
  let last=-Infinity
  for(const p of a){
   check(Array.isArray(p)&&p.length===3&&Number.isFinite(p[0])&&p[0]>last&&['linear','smooth','in','out'].includes(p[2]))
   range(p[1],keySpecs[k][1],keySpecs[k][2],k);last=p[0]
  }
 }
}
