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
// Apply trim-relative automation and dB gain in both preview and export.
function clipGain(c){return 10**((c.gainDb||0)/20)}
function clipLevel(c,t,gain=clipGain(c)){
 const volume=c.keys?.vol?keyValue(c,'vol',t/c.dur):c.vol??1
 return volume*gain*((c.fadeIn||c.fadeOut)?audioEnvelope(c,t):1)
}
// dst covers the timeline from sample `from`. A buffer may hold only part of its
// source, starting at sample `base`.
function mixSamples(plan,dst,channel,from=0){
 for(const x of plan){
  const base=x.buffer.base||0,lead=x.start-x.pre-from
  const data=x.buffer.getChannelData(Math.min(channel,x.buffer.numberOfChannels-1))
  const gain=clipGain(x.c)
  // StereoPanner equal-power law, with mono sources centred at -3 dB.
  const pan=x.c.pan||0,mono=x.buffer.numberOfChannels===1
  const other=pan&&!mono?x.buffer.getChannelData(1-channel):null
  const angle=(mono?(pan+1)/2:Math.abs(pan))*Math.PI/2
  const toward=channel===(pan>0?1:0)
  const direct=!pan&&!mono?1:mono?(channel?Math.sin(angle):Math.cos(angle)):toward?1:Math.cos(angle)
  const cross=other&&toward?Math.sin(angle):0
  const count=x.pre+x.length+x.post
  for(let j=Math.max(0,-lead),stop=Math.min(count,dst.length-lead);j<stop;j++){
   let level=clipLevel(x.c,(j-x.pre)/x.rate,gain)
   // Complementary raised cosines avoid a boost on correlated room tone.
   if(j<x.head)level*=.5-.5*Math.cos(Math.PI*j/Math.max(1,x.head-1))
   else if(j>=count-x.tail)level*=.5-.5*Math.cos(Math.PI*(count-1-j)/Math.max(1,x.tail-1))
   const index=x.offset-x.pre+j-base
   dst[lead+j]+=((data[index]||0)*direct+(cross?(other[index]||0)*cross:0))*level
  }
 }
 // Smooth only exceptional peaks above -3 dBFS.
 for(let i=0;i<dst.length;i++){
  const a=Math.abs(dst[i])
  if(a>.707)dst[i]=Math.sign(dst[i])*(.707+.182*Math.tanh((a-.707)/.182))
 }
}
