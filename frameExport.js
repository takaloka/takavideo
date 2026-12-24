// Shared gate for the UI and AI, including asynchronous audio/font setup.
async function exportVideo(){
 if(finishPending||rec||writingFile)return
 finishPending=true
 try{return await personForExport()&&await runExport()}
 finally{finishPending=false}
}
async function exportVideoConfig(w,h,fps){
 // High profile first; the level must allow the frame size and rate.
 for(const codec of ['avc1.640033','avc1.640032','avc1.64002a','avc1.640028','avc1.4d0033','avc1.42e033']){
  const config={codec,width:w,height:h,bitrate:Math.round(w*h*fps*.2),framerate:fps,latencyMode:'quality',avc:{format:'avc'}}
  try{const r=await VideoEncoder.isConfigSupported(config);if(r.supported)return r.config}catch{}
 }
 return null
}
// Use a fixed clock. The real-time path remains available for unsupported codecs
// and very long timelines; recorderNote tells the user why it is used.
let recorderNote=''
async function offlineMix(job){
 const audible=S.clips.filter(c=>isAV(c)&&trackHeard(c.track)&&(c.vol!==0||c.keys?.vol))
 if(!audible.length||S.master===0)return null
 const processed=audible.reduce((n,c)=>n+(c.nr||c.rev||c.curve||sp(c)!==1?c.dur:0),0)
 const ids=[...new Set(audible.map(c=>c.src))]
 const seconds=ids.reduce((n,k)=>n+(mInfo[k]?.dur||media[k].el.duration),0)
 if(!Number.isFinite(seconds))throw Error('Durasi audio belum terbaca')
 // Long sources: decode only the stretch each clip plays.
 if(seconds+job.expected+processed>720)return mixDown(job,...await clipAudio(audible,job))
 const ctx=new OfflineAudioContext(2,1,48000),buffers=new Map()
 for(const id of ids){
  job.check()
  const m=mInfo[id],file=localFiles[m?.key]
  if(!file)throw Error('Sumber audio lokal belum siap')
  try{
   const buffer=stemCache.get(m.key)||await sourceAudio(ctx,file)
   if(buffer)buffers.set(id,buffer)
  }catch(err){
   // Only skip if the video element confirms there is no audio track.
   const el=media[id].el
   if(media[id].kind!=='vid'||el.readyState<2||!el.captureStream)throw err
   const stream=el.captureStream(),hasAudio=stream.getAudioTracks().length
   stream.getTracks().forEach(t=>t.stop())
   if(hasAudio)throw err
  }
 }
 return mixDown(job,audible.filter(c=>buffers.has(c.src)),buffers)
}
async function clipAudio(audible,job){
 const spare=.1,span=c=>[Math.max(0,(c.in||0)-spare),(c.in||0)+forwardDelta(c,c.dur)+spare]
 const used=audible.reduce((n,c)=>{const [from,to]=span(c);return n+to-from+(c.nr||c.rev||c.curve||sp(c)!==1?c.dur:0)},0)
 if(used+job.expected>1500)throw Error('Audio terlalu panjang untuk memori')
 const clips=[],buffers=new Map()
 for(const c of audible){
  job.check()
  const file=localFiles[mInfo[c.src]?.key]
  if(!file)throw Error('Sumber audio lokal belum siap')
  const [from,to]=span(c),buffer=await sourceAudioRange(file,from,to,job)
  if(!buffer)continue
  const src=Symbol(c.id)
  buffers.set(src,buffer);clips.push({...c,src,in:(c.in||0)-from})
 }
 return [clips,buffers]
}
async function mixDown(job,clips,buffers){
 if(!clips.length)return null
 const ctx=new OfflineAudioContext(2,1,48000),plan=await prepareAudioPlan(clips,buffers,job)
 const out=ctx.createBuffer(2,Math.ceil(job.expected*48000),48000)
 for(let ch=0;ch<2;ch++){
  const dst=out.getChannelData(ch)
  mixSamples(plan,dst,ch)
  if(S.master!=null&&S.master!==1)for(let i=0;i<dst.length;i++)dst[i]*=S.master
 }
 return out
}
// Timelines past ten minutes do not fit in memory. Their sound is mixed a minute
// at a time, from just the stretch of each source that minute plays, and the
// video is written to the browser's private disk.
let longExport=600,mixWindow=60
async function longMix(job){
 const audible=S.clips.filter(c=>isAV(c)&&trackHeard(c.track)&&(c.vol!==0||c.keys?.vol))
 if(!audible.length||S.master===0)return null
 const files=new Map(),clips=[],buffers=new Map()
 const changed=audible.filter(c=>c.nr||c.rev||c.curve||sp(c)!==1)
 const ready=changed.length?await clipAudio(changed,job):[[],new Map()]
 for(const c of audible){
  const file=localFiles[mInfo[c.src]?.key]
  if(!file)throw Error('Sumber audio lokal belum siap')
  if(changed.includes(c))continue
  files.set(c.src,file);buffers.set(c.src,{numberOfChannels:2,length:Math.ceil((mInfo[c.src].dur||media[c.src].el.duration)*48000)});clips.push(c)
 }
 for(const [src,buffer] of ready[1])buffers.set(src,buffer)
 clips.push(...ready[0])
 const plan=await prepareAudioPlan(clips,buffers,job),length=Math.ceil(job.expected*48000)
 let from=0,to=0,pair=null
 async function mix(at){
  from=at;to=Math.min(length,at+mixWindow*48000)
  const parts=[]
  for(const x of plan){
   const start=x.start-x.pre,end=x.end+x.post
   if(end<=from||start>=to)continue
   const file=files.get(x.c.src)
   if(!file){parts.push(x);continue}
   const first=x.offset-x.pre+Math.max(0,from-start),last=x.offset-x.pre+Math.min(end,to)-start
   // Whole seconds keep the resampler in step from one window to the next.
   const a=Math.max(0,Math.floor(first/48000-.1)),b=Math.ceil(last/48000+.1)
   const buffer=await sourceAudioRange(file,a,b,job)
   if(buffer)parts.push({...x,buffer:{numberOfChannels:buffer.numberOfChannels,length:buffer.length,base:a*48000,getChannelData:i=>buffer.getChannelData(i)}})
  }
  pair=[0,1].map(ch=>{
   const dst=new Float32Array(to-from);mixSamples(parts,dst,ch,from)
   if(S.master!=null&&S.master!==1)for(let i=0;i<dst.length;i++)dst[i]*=S.master
   return dst
  })
 }
 return {length,async read(at,n){
  const data=new Float32Array(n*2)
  for(let done=0;done<n;){
   if(!pair||at+done>=to)await mix(at+done)
   const take=Math.min(n-done,to-at-done)
   for(let ch=0;ch<2;ch++)data.set(pair[ch].subarray(at+done-from,at+done-from+take),n*ch+done)
   done+=take
  }
  return data
 }}
}
// A file on the browser's private disk, or null where the browser has none.
async function diskFile(name){
 try{
  const handle=await(await navigator.storage.getDirectory()).getFileHandle(name,{create:true})
  return {handle,out:await handle.createWritable()}
 }catch{return null}
}
async function fixedFrameExport(type){
 recorderNote='browser ini tidak mendukung ekspor per frame'
 if(!window.VideoEncoder||!window.VideoFrame||!type)return false
 const ext=type.startsWith('video/mp4')?'mp4':'webm',mp4=ext==='mp4'
 const [width,height]=dims(),fps=+$('rate').value
 const v=mp4?await exportVideoConfig(width,height,fps):{codec:'vp8',width,height,framerate:fps,bitrate:8000000,latencyMode:'quality'}
 const a={codec:mp4?'mp4a.40.2':'opus',sampleRate:48000,numberOfChannels:2,bitrate:192000}
 const prior=S.t,selected=sel
 const long=total()>longExport
 let readers,video,audio,failed,blob,disk,frames=0,samples=0
 const job={offline:true,pct:0,expected:total(),check(){
  if(job.cancel||rec!==job)throw Error('Ekspor dibatalkan')
  if(failed)throw failed
 }}
 rec=job;sel=null;upd();document.body.classList.add('rec')
 try{
  say('Menyiapkan ekspor…',true)
  if(!v||!(await VideoEncoder.isConfigSupported(v)).supported)return false
  if(long&&!(disk=await diskFile('ekspor.'+ext)))throw Error('video panjang butuh penyimpanan browser')
  const pcm=await(long?longMix(job):offlineMix(job))
  if(pcm){
   if(!window.AudioEncoder||!window.AudioData)return false
   if(!(await AudioEncoder.isConfigSupported(a)).supported){
    if(!mp4||!document.createElement('video').canPlayType('video/mp4; codecs="avc1.420028,opus"'))return false
    a.codec='opus'
    if(!(await AudioEncoder.isConfigSupported(a)).supported)return false
   }
  }
  const delay=pcm&&a.codec==='mp4a.40.2'?await aacDelay(a):0
  job.check()
  const lib=StudioMux[ext],target=disk?new lib.FileSystemWritableFileStreamTarget(disk.out):new lib.ArrayBufferTarget()
  const mux=new lib.Muxer({target,firstTimestampBehavior:'offset',
   video:{codec:mp4?'avc':'V_VP8',width,height,frameRate:fps},
   ...(pcm?{audio:{codec:mp4?(a.codec==='opus'?'opus':'aac'):'A_OPUS',sampleRate:48000,numberOfChannels:2}}:{}),
   ...(mp4?{fastStart:disk?false:'in-memory'}:{})})
  const error=e=>{failed=e}
  video=new VideoEncoder({error,output:(chunk,meta)=>{
   try{mux.addVideoChunk(chunk,meta);frames++}catch(e){error(e)}
  }})
  video.configure(v)
  if(pcm){
   audio=new AudioEncoder({error,output:(chunk,meta)=>{
    try{mux.addAudioChunk(chunk,meta);samples++}catch(e){error(e)}
   }})
   audio.configure(a)
  }
  readers=await exportReaders()
  FPS=fps;sizeCanvas(width,height)
  const count=Math.ceil(job.expected*fps-1e-7),stamp=i=>Math.round(i*1e6/fps)
  let offset=0,lastYield=performance.now()
  for(let i=0;i<count;i++){
   job.check()
   S.t=i/fps
   if(readers){
    try{exportFrames=await exportPrepareFrame(readers,S.t)}
    catch(err){
     for(const r of readers.values())r.close()
     readers=null;exportFrames=null
     console.warn('Pembaca MP4 beralih ke video sumber',err)
    }
   }
   const end=performance.now()+15000
   while(video.encodeQueueSize>4||audio?.encodeQueueSize>12||render(true)===false){
    job.check()
    if(performance.now()>end)throw Error('Frame belum siap')
    await (document.hidden?nextTask():sleep(5))
   }
   const frame=new VideoFrame(cv,{timestamp:stamp(i),duration:stamp(i+1)-stamp(i)})
   try{video.encode(frame,{keyFrame:i%(fps*2)===0})}finally{frame.close()}
   while(pcm&&offset<Math.min(pcm.length,(i+1)*48000/fps)){
    const n=Math.min(a.codec==='opus'?960:1024,pcm.length-offset),data=pcm.read?await pcm.read(offset,n):new Float32Array(n*2)
    if(!pcm.read)for(let ch=0;ch<2;ch++)data.set(pcm.getChannelData(ch).subarray(offset,offset+n),n*ch)
    const block=new AudioData({format:'f32-planar',numberOfChannels:2,sampleRate:48000,numberOfFrames:n,timestamp:Math.round(offset*1e6/48000),data})
    try{audio.encode(block)}finally{block.close()}
    offset+=n
   }
   const pct=Math.floor(100*i/count)
   if(job.pct!==pct){job.pct=pct;say('Ekspor '+pct+'% · Esc untuk batal',true);upd()}
   if(performance.now()-lastYield>40){await nextTask();lastYield=performance.now()}
  }
  await Promise.all([video.flush(),audio?.flush()])
  job.check()
  if(frames!==count||pcm&&!samples)throw Error('Frame ekspor tidak lengkap')
  mux.finalize()
  if(disk){
   await disk.out.close();disk.out=null
   if(delay)await trimAudioOnDisk(disk.handle,delay,pcm.length)
   blob=await disk.handle.getFile()
  }else blob=new Blob([delay?trimAudioStart(target.buffer,delay,pcm.length):target.buffer],{type:'video/'+ext})
 }catch(e){
  recorderNote=e.message
  if(!job.cancel)console.warn('Ekspor per frame tidak tersedia',e)
 }finally{
  exportFrames=null
  if(disk?.out)await disk.out.abort().catch(()=>{})
  if(readers)for(const r of readers.values())r.close()
  for(const enc of [video,audio])if(enc&&enc.state!=='closed')enc.close()
  rec=null;S.t=prior;sel=selected;document.body.classList.remove('rec')
  resetSize();upd();insp()
 }
 if(job.cancel){say('Ekspor dibatalkan.');return true}
 if(!blob)return false
 offerOutput(blob,'video-'+Date.now()+'.'+ext,ext,job.expected)
 return true
}
