// All indices here are PCM samples at 48 kHz. Prevent slice boundaries from
// introducing speech that was cut from the timeline.
const mixRate=48000
function offlineLength(c){
 return Math.round((c.start+c.dur)*mixRate)-Math.round(c.start*mixRate)
}
function audioSlice(c,buffer){
 const start=Math.round((c.in||0)*mixRate)
 const n=Math.round(forwardDelta(c,c.dur)*mixRate)
 if(n<1||start<0)throw Error('Audio sumber tidak lengkap')
 return Array.from({length:Math.min(2,buffer.numberOfChannels)},(_,i)=>{
  const data=new Float32Array(n)
  data.set(buffer.getChannelData(i).subarray(start,start+n))
  return data
 })
}
// Let the browser work without a timer: hidden tabs hold timers for a second.
function nextTask(){
 return new Promise(ok=>{const {port1,port2}=new MessageChannel();port1.onmessage=()=>{port1.close();ok()};port2.postMessage(0)})
}
// Overlap-add with a shared alignment for both channels. Search near the
// integrated time rather than accumulating rounded hops on variable curves.
async function retimeAudio(c,src,job){
 const length=offlineLength(c)
 const last=src[0].length-1
 if(c.rev){
  // Preview uses a reversed AudioBufferSource with playbackRate.
  return src.map(x=>Float32Array.from({length},(_,i)=>{
   const at=Math.max(0,last-forwardDelta(c,i/mixRate)*mixRate)
   const k=Math.floor(at)
   return x[k]+(at-k)*(x[Math.min(last,k+1)]-x[k])
  }))
 }
 if(!c.curve&&sp(c)===1&&last+1===length)return src
 if(!last)return src.map(x=>new Float32Array(length).fill(x[0]))
 const dst=src.map(()=>new Float32Array(length))
 const hop=Math.max(1,Math.min(720,Math.floor((last+1)/2)))
 for(let i=0;i<length;i+=hop){
  if(i%(hop*64)===0){await nextTask();job.check()}
  const size=Math.min(2*hop,length-i),overlap=Math.min(hop,size)
  const target=Math.max(0,Math.min(last+1-size,Math.round(forwardDelta(c,i/mixRate)*mixRate)))
  let best=target,score=-Infinity
  if(i&&overlap>=32){
   const radius=Math.min(360,hop)
   const compare=at=>{
    let dot=0,energy=0
    for(let ch=0;ch<src.length;ch++){
     const a=src[ch],b=dst[ch]
     for(let k=0;k<overlap;k+=6){
      const u=a[at+k],v=b[i+k]
      dot+=u*v;energy+=u*u+v*v
     }
    }
    const value=2*dot/(energy+1e-10)-.025*Math.abs(at-target)/radius
    if(value>score){best=at;score=value}
   }
   compare(target)
   const lo=Math.max(0,target-radius),hi=Math.min(last+1-size,target+radius)
   for(let at=lo;at<=hi;at+=6)compare(at)
   const center=best
   for(let at=Math.max(lo,center-5);at<=Math.min(hi,center+5);at++)compare(at)
  }
  for(let k=0;k<size;k++){
   const mix=i&&k<hop ? .5-.5*Math.cos(Math.PI*k/hop):1
   for(let ch=0;ch<src.length;ch++){
    const out=dst[ch]
    out[i+k]+=(src[ch][best+k]-out[i+k])*mix
   }
  }
 }
 return dst
}
function requestAudio(worker,msg,job){
 return new Promise((resolve,reject)=>{
  const timer=setInterval(()=>{
   if(job.cancel||rec!==job)finish(Error('Ekspor dibatalkan'))
  },100)
  let deadline=setTimeout(()=>finish(Error('Pemrosesan audio macet')),60000)
  function finish(err,data){
   clearTimeout(deadline);clearInterval(timer)
   worker.onmessage=worker.onerror=null
   if(err)reject(err);else resolve(data)
  }
  worker.onerror=()=>finish(Error('Gagal memproses audio'))
  worker.onmessage=({data})=>{
   if(data.type==='progress'){
    clearTimeout(deadline);deadline=setTimeout(()=>finish(Error('Pemrosesan audio macet')),60000)
    say('Meredam bising '+data.percent+'% · Esc untuk batal',true)
    return
   }
   if(data.type==='fail')finish(Error(data.error))
   else finish(null,data)
  }
  worker.postMessage(msg,msg.channels?.map(x=>x.buffer)||[])
 })
}
async function prepareAudioPlan(clips,buffers,job){
 const prepared=[],sources=new Map(buffers)
 let worker
 try{
  for(const c of clips){
   job.check()
   const x={...c,joinMs:c.joinMs||0}
   if(c.rev||c.curve||sp(c)!==1||c.nr){
    let channels=await retimeAudio(c,audioSlice(c,buffers.get(c.src)),job)
    if(c.nr){
     if(!worker){
      worker=new Worker('/noise-worker.js')
      await requestAudio(worker,{type:'boot'},job)
     }
     channels=(await requestAudio(worker,{type:'offline',channels,amount:c.nr},job)).channels
     job.check()
    }
    x.src=Symbol(c.id);x.in=0
    sources.set(x.src,{numberOfChannels:channels.length,length:channels[0].length,getChannelData:i=>channels[i]})
   }
   prepared.push(x)
  }
  return joinPlan(prepared,sources,mixRate)
 }finally{worker?.terminate()}
}
