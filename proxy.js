// Session-only proxies. Originals remain the sole project, analysis and export sources.
const proxyJobs=new Map(),proxies=new Map()
const proxyBudget=128*1024*1024
let proxyRunning=false
function previewMedia(c){
 const m=media[c.src],p=proxies.get(c.src)
 return playing&&!rec&&!c.rev&&p&&p.original===m&&!p.el.error?p:m
}
function discardProxy(id){
 proxyJobs.delete(id)
 const p=proxies.get(id)
 if(!p)return
 proxies.delete(id)
 releaseCopy('proxy-'+id,p)
 URL.revokeObjectURL(p.url)
}
function scheduleProxy(id,file){
 const original=media[id],v=original?.el
 if(!window.Worker||!window.VideoEncoder||original?.kind!=='vid'||proxies.has(id)||
   proxyJobs.get(id)?.original===original||!(v.duration>0&&v.duration<=240)||
   Math.max(v.videoWidth,v.videoHeight)<=1920)return
 proxyJobs.set(id,{original,file})
 if(!proxyRunning)void processProxies()
}
function proxyBusy(){
 return playing||rec||loading||pending||document.hidden||drag||tdrag||scrub||stabJob||speechJob||personNow
}
async function processProxies(){
 proxyRunning=true
 try{
  while(proxyJobs.size){
   await sleep(350)
   if(proxyBusy())continue
   const item=proxyJobs.entries().next().value
   if(!item)break
   const [id,job]=item,{original,file}=job
   const valid=()=>proxyJobs.get(id)===job&&media[id]===original
   let worker,url,timer,el
   try{
    if(!valid())continue
    const used=[...proxies.values()].reduce((n,p)=>n+p.bytes,0)
    if(used+original.dur*250000>proxyBudget)continue
    worker=new Worker('/proxy-worker.js',{type:'module'})
    const buffer=await new Promise((resolve,reject)=>{
     let paused=false,ticks=0
     worker.onerror=()=>reject(Error('Proxy worker'))
     worker.onmessage=({data})=>data.buffer?resolve(data.buffer):reject(Error(data.error))
     timer=setInterval(()=>{
      if(!valid()||ticks>2400)return reject(Error('Proxy stopped'))
      const next=!!proxyBusy()
      if(next!==paused){paused=next;worker.postMessage({pause:paused})}
      if(!paused)ticks++
     },250)
     worker.postMessage({file})
    })
    clearInterval(timer);worker.terminate()
    if(!valid()||used+buffer.byteLength>proxyBudget)continue
    url=URL.createObjectURL(new Blob([buffer],{type:'video/webm'}))
    el=document.createElement('video');el.muted=true;el.playsInline=true
    await new Promise((resolve,reject)=>{
     const done=fn=>()=>{clearTimeout(timer);el.onloadeddata=el.onerror=null;fn()}
     timer=setTimeout(done(reject),10000)
     el.onloadeddata=done(resolve);el.onerror=done(reject);el.src=url
    })
    if(!Number.isFinite(el.duration)||Math.abs(el.duration-original.dur)>.1||
       Math.abs(el.videoWidth/el.videoHeight-original.el.videoWidth/original.el.videoHeight)>.01)continue
    while(valid()&&proxyBusy())await sleep(200)
    if(!valid())continue
    const p={el,original,url,kind:'vid',dur:original.dur,bytes:buffer.byteLength}
    proxies.set(id,p)
    el.onerror=()=>{if(proxies.get(id)===p)discardProxy(id)}
    url=null
   }catch{/* Unsupported decoders, codecs and memory limits retain the original. */}
   finally{
    clearInterval(timer);worker?.terminate()
    if(url)URL.revokeObjectURL(url)
    if(proxyJobs.get(id)===job)proxyJobs.delete(id)
   }
  }
 }finally{proxyRunning=false}
}
