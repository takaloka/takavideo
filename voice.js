let stem=null,stemRun=null,stemPending=null,stemFailed='',stemCache=new Map()
function voicePlan(){
 const clips=S.clips.filter(c=>c.type==='media'&&c.joinMs>0&&(c.keys?.vol||c.vol!==0)&&trackHeard(c.track)&&!c.pan&&!c.curve&&sp(c)===1&&!c.nr&&mInfo[c.src]?.kind!=='img')
 if(!clips.length||total()>480)return null
 const keys=new Map(clips.map(c=>[c.src,mInfo[c.src]?.key]))
 if([...keys.values()].some(k=>!k||!localFiles[k])||[...keys.keys()].reduce((n,k)=>n+mInfo[k].dur,0)>600)return null
 return {clips,keys,signature:JSON.stringify([total(),...keys,...clips.map(c=>[c.id,c.src,c.track,c.start,c.in,c.dur,!!c.rev,c.joinMs,c.gainDb,c.vol,c.keys?.vol,c.fadeIn,c.fadeOut])])}
}
async function prepareStem(){
 const p=voicePlan()
 if(!p||p.signature===stem?.signature||p.signature===stemFailed)return
 if(stemPending){await stemPending;return}
 const rate=48000
 stemPending=(async()=>{
  try{
   const ctx=new OfflineAudioContext(2,1,rate),buffers=new Map()
   for(const key of stemCache.keys())if(![...p.keys.values()].includes(key))stemCache.delete(key)
   for(const [src,key] of p.keys){
    if(!stemCache.has(key))stemCache.set(key,await ctx.decodeAudioData(await localFiles[key].arrayBuffer()))
    buffers.set(src,stemCache.get(key))
   }
   if(voicePlan()?.signature!==p.signature)return
   // Check the timeline once after preparing the plan. Rebuilding its full
   // signature per clip would make a long dialogue edit quadratic.
   const plan=await prepareAudioPlan(p.clips,buffers,{check(){}})
   if(voicePlan()?.signature!==p.signature)return
   if(plan.some(x=>x.offset+x.length>x.buffer.length+rate*.08))throw Error('Audio sumber tidak lengkap')
   const buffer=ctx.createBuffer(2,Math.ceil(total()*rate),rate)
   for(let ch=0;ch<2;ch++)mixSamples(plan,buffer.getChannelData(ch),ch)
   stem={signature:p.signature,buffer,ids:new Set(p.clips.map(c=>c.id))}
   stemFailed=''
  }catch(e){if(voicePlan()?.signature!==p.signature)return;stemFailed=p.signature;say('Audio memakai pemutaran standar.')}
 })()
 try{await stemPending}finally{stemPending=null}
}
function stopStem(){
 const r=stemRun;stemRun=null
 if(!r)return
 const t=AC.currentTime
 r.gain.gain.cancelScheduledValues(t);r.gain.gain.setValueAtTime(r.gain.gain.value,t);r.gain.gain.linearRampToValueAtTime(0,t+.006)
 r.node.stop(t+.007)
}
function startStem(){
 stopStem()
 if(!AC||!stem||voicePlan()?.signature!==stem.signature||S.t>=stem.buffer.duration)return
 const node=AC.createBufferSource(),gain=AC.createGain(),t=AC.currentTime
 node.buffer=stem.buffer;node.connect(gain);const bus=mixOut();if(bus)gain.connect(bus);else{gain.connect(AC.destination);gain.connect(dest)}
 gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(1,t+.005)
 node.onended=()=>{node.disconnect();gain.disconnect()}
 node.start(t,S.t)
 stemRun={node,gain,origin:t-S.t,ids:stem.ids,signature:stem.signature}
}
function stemTime(dt){
 if(!stemRun)return S.t+dt
 return AC.currentTime-stemRun.origin
}
function followStem(){
 if(!playing||!stemRun)return
 if(voicePlan()?.signature!==stemRun.signature){stopStem();return}
 if(Math.abs(S.t-(AC.currentTime-stemRun.origin))>.09)startStem()
}
let playRequest=0,playPending=false
function togglePlayback(){setPlay(!(playing||playPending))}
function warmStem(){if(!playing&&!loading&&ready&&!rec&&!stemPending)prepareStem()}
setInterval(warmStem,1500)
