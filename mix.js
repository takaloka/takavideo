// Time is relative to the clip on the timeline, including at non-unit playback speeds.
function audioEnvelope(c,t){
 const rise=Math.min(c.fadeIn||0,c.dur),fall=Math.min(c.fadeOut||0,c.dur)
 return Math.max(0,Math.min(1,rise?t/rise:1,fall?(c.dur-t)/fall:1))
}
// Render a linked dialogue stem at the audio sample rate. Video edits stay frame-independent.
function joinPlan(clips,buffers,rate){
 const sorted=clips.slice().sort((a,b)=>a.track-b.track||a.start-b.start)
 const plan=sorted.map(c=>{
  const buffer=buffers.get(c.src),start=Math.round(c.start*rate),end=Math.round((c.start+c.dur)*rate)
  const offset=Math.round(c.in*rate),length=end-start
  const fade=Math.min(Math.round(c.joinMs*rate/1000),Math.floor(length/3))
  return {c,buffer,rate,start,end,offset,length,fade,pre:0,post:0,head:fade,tail:fade}
 })
 for(let i=1;i<plan.length;i++){
  const a=plan[i-1],b=plan[i]
  if(a.c.track!==b.c.track||a.end!==b.start)continue
  const half=Math.min(Math.floor(Math.min(a.fade,b.fade)/2),b.offset,a.buffer.length-a.offset-a.length)
  if(half<=0)continue
  a.post=b.pre=half
  a.tail=b.head=2*half
 }
 return plan
}
function mixSamples(plan,dst,channel){
 for(const x of plan){
  const data=x.buffer.getChannelData(Math.min(channel,x.buffer.numberOfChannels-1))
  const gain=(x.c.keys?.vol?1:x.c.vol??1)*10**((x.c.gainDb||0)/20)
  const count=x.pre+x.length+x.post
  for(let j=0;j<count;j++){
   let level=x.c.keys?.vol?gain*keyValue(x.c,"vol",(j-x.pre)/(x.rate*x.c.dur)):gain
   if(x.c.fadeIn||x.c.fadeOut)level*=audioEnvelope(x.c,(j-x.pre)/x.rate)
   // Complementary raised cosines avoid a boost on correlated room tone.
   if(j<x.head)level*=.5-.5*Math.cos(Math.PI*j/Math.max(1,x.head-1))
   else if(j>=count-x.tail)level*=.5-.5*Math.cos(Math.PI*(count-1-j)/Math.max(1,x.tail-1))
   dst[x.start-x.pre+j]+=(data[x.offset-x.pre+j]||0)*level
  }
 }
 // Smooth only exceptional peaks above -3 dBFS.
 for(let i=0;i<dst.length;i++){
  const a=Math.abs(dst[i])
  if(a>.707)dst[i]=Math.sign(dst[i])*(.707+.182*Math.tanh((a-.707)/.182))
 }
}
