function stabMedian(values){
 if(!values.length)return 0
 const sorted=values.slice().sort((a,b)=>a-b),mid=sorted.length>>1
 return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2
}
function stabFft(re,im,inverse=false){
 const n=re.length
 for(let i=1,j=0;i<n;i++){
  let bit=n>>1
  for(;j&bit;bit>>=1)j^=bit
  j^=bit
  if(i<j){const tr=re[i];re[i]=re[j];re[j]=tr;const ti=im[i];im[i]=im[j];im[j]=ti}
 }
 for(let len=2;len<=n;len<<=1){
  const ang=(inverse?2:-2)*Math.PI/len,wr0=Math.cos(ang),wi0=Math.sin(ang)
  for(let i=0;i<n;i+=len){
   let wr=1,wi=0
   for(let j=0;j<len/2;j++){
    const ur=re[i+j],ui=im[i+j]
    const vr=re[i+j+len/2]*wr-im[i+j+len/2]*wi
    const vi=re[i+j+len/2]*wi+im[i+j+len/2]*wr
    re[i+j]=ur+vr;im[i+j]=ui+vi
    re[i+j+len/2]=ur-vr;im[i+j+len/2]=ui-vi
    const next=wr*wr0-wi*wi0
    wi=wr*wi0+wi*wr0;wr=next
   }
  }
 }
 if(inverse)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n}
}
function stabFft2(re,im,w,h,inverse=false){
 const rowR=new Float64Array(w),rowI=new Float64Array(w)
 for(let y=0;y<h;y++){
  rowR.set(re.subarray(y*w,y*w+w));rowI.set(im.subarray(y*w,y*w+w))
  stabFft(rowR,rowI,inverse)
  re.set(rowR,y*w);im.set(rowI,y*w)
 }
 const colR=new Float64Array(h),colI=new Float64Array(h)
 for(let x=0;x<w;x++){
  for(let y=0;y<h;y++){colR[y]=re[y*w+x];colI[y]=im[y*w+x]}
  stabFft(colR,colI,inverse)
  for(let y=0;y<h;y++){re[y*w+x]=colR[y];im[y*w+x]=colI[y]}
 }
}
function stabPlane(gray,w,h,fw,fh){
 const re=new Float64Array(fw*fh),im=new Float64Array(fw*fh)
 let mean=0
 for(let i=0;i<gray.length;i++)mean+=gray[i]
 mean/=gray.length
 for(let y=0;y<h;y++){
  const wy=.5-.5*Math.cos(2*Math.PI*y/Math.max(1,h-1))
  for(let x=0;x<w;x++){
   const wx=.5-.5*Math.cos(2*Math.PI*x/Math.max(1,w-1))
   re[y*fw+x]=(gray[y*w+x]-mean)*wx*wy
  }
 }
 return {re,im}
}
function stabPeak(corr,w,h){
 let best=-Infinity,bx=0,by=0
 const limit=Math.min(24,Math.floor(Math.min(w,h)/4))
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const sx=x>w/2?x-w:x,sy=y>h/2?y-h:y
  if(Math.abs(sx)>limit||Math.abs(sy)>limit)continue
  const v=corr[y*w+x]
  if(v>best){best=v;bx=sx;by=sy}
 }
 const px=(bx+w)%w,py=(by+h)%h
 const at=(x,y)=>corr[((y+h)%h)*w+((x+w)%w)]
 const fit=(mid,left,right)=>{
  const denom=left-2*mid+right
  if(Math.abs(denom)<1e-6)return 0
  return Math.max(-.5,Math.min(.5,.5*(left-right)/denom))
 }
 return {dx:bx+fit(at(px,py),at(px-1,py),at(px+1,py)),dy:by+fit(at(px,py),at(px,py-1),at(px,py+1)),score:best}
}
function stabShift(prev,next,w,h){
 const fw=1<<Math.ceil(Math.log2(w)),fh=1<<Math.ceil(Math.log2(h))
 const a=stabPlane(prev,w,h,fw,fh),b=stabPlane(next,w,h,fw,fh)
 stabFft2(a.re,a.im,fw,fh);stabFft2(b.re,b.im,fw,fh)
 const re=new Float64Array(fw*fh),im=new Float64Array(fw*fh)
 for(let i=0;i<re.length;i++){
  const rr=a.re[i]*b.re[i]+a.im[i]*b.im[i]
  const ii=a.im[i]*b.re[i]-a.re[i]*b.im[i]
  const mag=Math.hypot(rr,ii)||1
  re[i]=rr/mag;im[i]=ii/mag
 }
 stabFft2(re,im,fw,fh,true)
 const peak=stabPeak(re,fw,fh)
 if(!Number.isFinite(peak.dx)||!Number.isFinite(peak.dy)||peak.score<.02)return {dx:0,dy:0,rot:0,ok:false}
 return {dx:-peak.dx,dy:-peak.dy,rot:0,ok:true}
}
function stabTrajectory(motions){
 const path=[{x:0,y:0,rot:0}]
 for(const motion of motions){
  const prev=path.at(-1)
  path.push({x:prev.x+motion.dx,y:prev.y+motion.dy,rot:prev.rot+motion.rot})
 }
 return path
}
function stabSmooth(path,radius){
 return path.map((point,i)=>{
  let x=0,y=0,rot=0,weight=0
  for(let j=Math.max(0,i-radius);j<=Math.min(path.length-1,i+radius);j++){
   const w=radius+1-Math.abs(i-j)
   x+=path[j].x*w;y+=path[j].y*w;rot+=path[j].rot*w;weight+=w
  }
  return {x:x/weight,y:y/weight,rot:rot/weight}
 })
}
function stabCorrect(raw,smooth){
 return raw.map((point,i)=>({
  x:smooth[i].x-point.x,
  y:smooth[i].y-point.y,
  rot:Math.max(-.14,Math.min(.14,smooth[i].rot-point.rot))
 }))
}
function stabAt(path,u){
 if(!path?.length)return {x:0,y:0,rot:0}
 if(u<=path[0][0])return {x:path[0][1],y:path[0][2],rot:path[0][3]}
 if(u>=path.at(-1)[0])return {x:path.at(-1)[1],y:path.at(-1)[2],rot:path.at(-1)[3]}
 let i=0
 while(i+1<path.length&&path[i+1][0]<u)i++
 const a=path[i],b=path[i+1],f=(u-a[0])/Math.max(1e-6,b[0]-a[0])
 return {x:a[1]+(b[1]-a[1])*f,y:a[2]+(b[2]-a[2])*f,rot:a[3]+(b[3]-a[3])*f}
}
function stabInside(px,py,box){
 return px>=box.l-.05&&px<=box.l+box.w+.05&&py>=box.t-.05&&py<=box.t+box.h+.05
}
function stabHolds(box,dx,dy,rot,scale,rect){
 const cx=box.cx+dx,cy=box.cy+dy,w=box.w*scale,h=box.h*scale
 const scaled={cx,cy,w,h,l:cx-w/2,t:cy-h/2}
 const c=Math.cos(rot),s=Math.sin(rot)
 for(const x of [rect.l,rect.r])for(const y of [rect.t,rect.b]){
  const ox=x-cx,oy=y-cy
  const px=cx+ox*c+oy*s,py=cy-ox*s+oy*c
  if(!stabInside(px,py,scaled))return false
 }
 return true
}
function stabScale(box,dx,dy,rot,rect,limit=1.25){
 if(stabHolds(box,dx,dy,rot,1,rect))return 1
 if(!stabHolds(box,dx,dy,rot,limit,rect))return limit
 let lo=1,hi=limit
 for(let i=0;i<16;i++){
  const mid=(lo+hi)/2
  if(stabHolds(box,dx,dy,rot,mid,rect))hi=mid
  else lo=mid
 }
 return hi
}
function stabFit(box,fix,rect,limit=1.25){
 let scale=stabScale(box,fix.x,fix.y,fix.rot,rect,limit),amount=1
 if(scale>=limit-.0001&&!stabHolds(box,fix.x,fix.y,fix.rot,limit,rect)){
  let lo=0,hi=1
  for(let i=0;i<14;i++){
   const mid=(lo+hi)/2
   if(stabHolds(box,fix.x*mid,fix.y*mid,fix.rot*mid,limit,rect))lo=mid
   else hi=mid
  }
  amount=lo
  scale=limit
 }
 return {x:fix.x*amount,y:fix.y*amount,rot:fix.rot*amount,zm:scale,held:amount<.999}
}
function stabTimes(dur){
 const fps=30
 const last=Math.max(0,dur-1/fps)
 const times=[]
 for(let t=0;t<last-1e-6;t+=1/fps)times.push(t)
 if(!times.length||last-times.at(-1)>.001)times.push(last)
 if(times.length>800){
  const step=(times.length-1)/799
  return Array.from({length:800},(_,i)=>times[Math.round(i*step)])
 }
 return times
}
