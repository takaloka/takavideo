// Mattes (which pixels are the person), shared by the worker that finds them,
// the editor that draws them and the tests. 16 levels, run-length packed: a
// 288x512 matte takes a few kilobytes, so a whole shot fits in memory.
function packMatte(a){
 const out=[]
 for(let i=0;i<a.length;){
  const v=a[i];let n=1
  while(i+n<a.length&&a[i+n]===v)n++
  i+=n
  if(n<16)out.push(v<<4|n)
  else{out.push(v<<4);for(;n>127;n>>>=7)out.push(n&127|128);out.push(n)}
 }
 return Uint8Array.from(out)
}
function unpackMatte(bytes,size){
 const a=new Uint8Array(size)
 for(let i=0,at=0;i<bytes.length;){
  const v=bytes[i]>>4;let n=bytes[i++]&15
  if(!n)for(let s=0;;s+=7){const b=bytes[i++];n|=(b&127)<<s;if(b<128)break}
  a.fill(v,at,at+=n)
 }
 return a
}
// Someone's elbow at the edge is not the subject. Keep the largest connected
// person and anyone at least a quarter of that size.
function mainPeople(a,w,h){
 const seen=new Int32Array(a.length),queue=new Int32Array(a.length),sizes=[0]
 for(let s=0;s<a.length;s++){
  if(seen[s]||a[s]<.25)continue
  const id=sizes.length;let from=0,to=0
  queue[to++]=s;seen[s]=id
  while(from<to){
   const k=queue[from++],x=k%w
   if(x&&!seen[k-1]&&a[k-1]>=.25){seen[k-1]=id;queue[to++]=k-1}
   if(x<w-1&&!seen[k+1]&&a[k+1]>=.25){seen[k+1]=id;queue[to++]=k+1}
   if(k>=w&&!seen[k-w]&&a[k-w]>=.25){seen[k-w]=id;queue[to++]=k-w}
   if(k+w<a.length&&!seen[k+w]&&a[k+w]>=.25){seen[k+w]=id;queue[to++]=k+w}
  }
  sizes.push(to)
 }
 const least=Math.max(...sizes)/4
 const out=new Float32Array(a.length)
 for(let k=0;k<a.length;k++)if(seen[k]&&sizes[seen[k]]>=least)out[k]=a[k]
 return out
}
// Small changes between frames are the model wavering; large ones are movement.
function steadyMatte(a,before){
 if(before?.length!==a.length)return a
 const out=new Float32Array(a.length)
 for(let k=0;k<a.length;k++)out[k]=Math.abs(a[k]-before[k])<.35?.6*a[k]+.4*before[k]:a[k]
 return out
}
function matteAdd(m,time,row){
 let i=m.times.length
 while(i&&m.times[i-1]>time)i--
 if(i&&m.times[i-1]===time){m.rows[i-1]=row;return}
 m.times.splice(i,0,time);m.rows.splice(i,0,row)
}
// The matte of the frame on screen at a source time: the last one that started.
function matteIndex(m,t){
 let lo=0,hi=m.times.length
 while(lo<hi){const mid=lo+hi>>1;if(m.times[mid]<=t+.002)lo=mid+1;else hi=mid}
 const inside=m.done.some(([a,b])=>t>=a-.05&&t<=b+.05)
 if(lo&&(inside||t-m.times[lo-1]<=.12))return lo-1
 return !lo&&m.times.length&&(inside||m.times[0]-t<=.05)?0:-1
}
function matteCovers(m,from,to){return m.done.some(([a,b])=>a<=from+.001&&b>=to-.001)}
// Source stretches the timeline needs, merged, so copies of a shot are cut out once.
function personRanges(clips,media,length){
 const out=[]
 for(const c of clips.filter(c=>c.person&&c.type==='media'&&media[c.src]&&media[c.src].kind!=='aud').sort((a,b)=>a.in-b.in)){
  const m=media[c.src],img=m.kind==='img',from=img?0:c.in,to=img?0:Math.min(m.dur||Infinity,c.in+length(c))
  const near=out.find(r=>r.key===m.key&&from<=r.to+.1&&to>=r.from-.1)
  if(near){near.from=Math.min(near.from,from);near.to=Math.max(near.to,to)}
  else out.push({src:c.src,key:m.key,kind:m.kind,from,to})
 }
 return out
}
