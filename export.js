/* ---------- frame-accurate export ----------
 * The real-time recorder captured whatever the canvas showed while the timeline
 * played, so any frame that took longer than 1/fps to draw was dropped or repeated
 * and the file stuttered. Here every frame is drawn completely at export size, then
 * encoded with its own timestamp (WebCodecs) and written to MP4. Sound is mixed
 * offline from the same timeline. A heavy frame makes the export slower; it cannot
 * make the file choppy.
 */
function offlineExportSupported(){
 return !!(window.VideoEncoder&&window.AudioEncoder&&window.VideoFrame&&window.AudioData&&typeof Mp4Muxer!=='undefined'&&window.OfflineAudioContext)
}
// Noise reduction runs in a live worklet and worker; it has no offline twin yet.
function offlineExportBlocker(){
 if(!offlineExportSupported())return 'browser'
 if(S.clips.some(c=>c.type==='media'&&isAV(c)&&+c.nr>0&&trackHeard(c.track)))return 'nr'
 return ''
}
async function exportVideoConfig(w,h,fps){
 // High profile first; the level must allow the frame size and rate.
 for(const codec of ['avc1.640033','avc1.640032','avc1.64002a','avc1.640028','avc1.4d0033','avc1.42e033']){
  const config={codec,width:w,height:h,bitrate:Math.round(w*h*fps*.2),framerate:fps,latencyMode:'quality',avc:{format:'avc'}}
  try{const r=await VideoEncoder.isConfigSupported(config);if(r.supported)return r.config}catch{}
 }
 return null
}
// AAC plays everywhere (Instagram, iPhone, QuickTime); Chrome encodes it on Mac and
// Windows. Opus in MP4 is the fallback where no AAC encoder exists (Linux).
async function exportAudioConfig(){
 for(const [codec,mux] of [['mp4a.40.2','aac'],['opus','opus']]){
  const config={codec,sampleRate:48000,numberOfChannels:2,bitrate:192000}
  try{const r=await AudioEncoder.isConfigSupported(config);if(r.supported)return {config:r.config,mux}}catch{}
 }
 return null
}
const exportAudioCache=new Map()
async function exportSourceAudio(ctx,m){
 if(exportAudioCache.has(m.key))return exportAudioCache.get(m.key)
 const f=localFiles[m.key]||await fileDB(m.key)
 if(!f)throw Error('Media '+m.name+' belum tersedia di perangkat ini')
 let buffer=null
 try{buffer=await ctx.decodeAudioData(await f.arrayBuffer())}catch{buffer=null} // a video without a sound track
 exportAudioCache.set(m.key,buffer)
 return buffer
}
// The same rules the live graph applies: volume keys × fade envelope, stereo pan,
// lane mute/solo, master, speed and reverse through the clip's source-time map,
// and the dialogue stem for clips it covers.
async function mixTimeline(rate){
 const len=Math.max(1,Math.ceil(total()*rate)),L=new Float32Array(len),R=new Float32Array(len)
 if(voicePlan())await prepareStem()
 const useStem=!!(stem&&voicePlan()?.signature===stem.signature)
 if(useStem){
  const b=stem.buffer,n=Math.min(len,b.length),l=b.getChannelData(0),r=b.getChannelData(Math.min(1,b.numberOfChannels-1))
  for(let i=0;i<n;i++){L[i]+=l[i];R[i]+=r[i]}
 }
 const ctx=new OfflineAudioContext(2,1,rate)
 for(const key of exportAudioCache.keys())if(!Object.values(mInfo).some(m=>m.key===key))exportAudioCache.delete(key)
 for(const c of S.clips){
  if(!isAV(c)||!trackHeard(c.track)||(useStem&&stem.ids.has(c.id)))continue
  if(!c.keys?.vol&&(c.vol??1)===0)continue
  const buf=await exportSourceAudio(ctx,mInfo[c.src])
  if(!buf)continue
  const d0=buf.getChannelData(0),d1=buf.getChannelData(Math.min(1,buf.numberOfChannels-1)),last=d0.length-1
  const pan=clamp(+c.pan||0,-1,1),x=pan<=0?pan+1:pan,gl=Math.cos(x*Math.PI/2),gr=Math.sin(x*Math.PI/2)
  const a=Math.max(0,Math.round(c.start*rate)),b=Math.min(len,Math.round((c.start+c.dur)*rate))
  let g=0
  for(let i=a;i<b;i++){
   const t=i/rate,lt=t-c.start
   if(((i-a)&31)===0)g=clamp(keyValue(c,'vol',lt/c.dur),0,1)*audioEnvelope(c,lt)
   if(!g)continue
   const s=srcT(c,t)*buf.sampleRate,j=Math.floor(s)
   if(j<0||j>=last)continue
   const u=s-j,l=(d0[j]+(d0[j+1]-d0[j])*u)*g,r=(d1[j]+(d1[j+1]-d1[j])*u)*g
   if(pan<=0){L[i]+=l+r*gl;R[i]+=r*gr}else{L[i]+=l*gl;R[i]+=r+l*gr}
  }
 }
 const master=clamp(Number.isFinite(+S.master)?+S.master:1,0,1)
 for(let i=0;i<len;i++){L[i]=clamp(L[i]*master,-1,1);R[i]=clamp(R[i]*master,-1,1)}
 return {L,R,len}
}
async function exportOffline(){
 if(playing)setPlay(false)
 stopStem()
 const fps=+$('rate').value||30,[w,h]=dims(),rate=48000
 const vcfg=await exportVideoConfig(w,h,fps),acfg=await exportAudioConfig()
 if(!vcfg||!acfg)return false
 await Promise.all([...new Set(S.clips.filter(c=>c.type==='text').flatMap(c=>c.motion?motionFonts(c):[c.ff||'biasa']))].map(key=>faceReady(textFont(key))))
 await Promise.all(S.clips.filter(c=>c.type==='text'&&(c.bold||c.italic)).flatMap(c=>(c.motion?motionFonts(c):[c.ff||'biasa']).map(key=>faceReady(textFont(key),c))))
 const session={offline:true,r:{state:'inactive',stop(){}},vs:{getTracks:()=>[]},expected:total(),cancel:false,pct:-1}
 rec=session;document.body.classList.add('rec');sel=null;draw()
 const alive=()=>rec===session&&!session.stopping
 let venc=null,aenc=null,failed=null,readers=null
 try{
  say('Ekspor · menyiapkan suara',true)
  const mix=await mixTimeline(rate)
  if(!alive())return true
  const muxer=new Mp4Muxer.Muxer({target:new Mp4Muxer.ArrayBufferTarget(),fastStart:'in-memory',firstTimestampBehavior:'offset',
   video:{codec:'avc',width:w,height:h,frameRate:fps},audio:{codec:acfg.mux,numberOfChannels:2,sampleRate:rate}})
  aenc=new AudioEncoder({output:(chunk,meta)=>muxer.addAudioChunk(chunk,meta),error:e=>{failed=e}})
  aenc.configure(acfg.config)
  for(let o=0;o<mix.len;o+=4800){
   const n=Math.min(4800,mix.len-o),data=new Float32Array(n*2)
   data.set(mix.L.subarray(o,o+n),0);data.set(mix.R.subarray(o,o+n),n)
   const ad=new AudioData({format:'f32-planar',sampleRate:rate,numberOfFrames:n,numberOfChannels:2,timestamp:Math.round(o*1e6/rate),data})
   aenc.encode(ad);ad.close()
  }
  await aenc.flush()
  if(failed)throw failed
  venc=new VideoEncoder({output:(chunk,meta)=>muxer.addVideoChunk(chunk,meta),error:e=>{failed=e}})
  venc.configure(vcfg)
  sizeCanvas(w,h)
  say('Ekspor · membaca video',true)
  readers=await exportReaders()
  const frames=Math.max(1,Math.round(total()*fps)),step=1e6/fps
  for(let i=0;i<frames;i++){
   if(!alive())return true
   if(failed)throw failed
   S.t=Math.min(i/fps,Math.max(0,total()-1e-5))
   if(readers)exportFrames=await exportPrepareFrame(readers,S.t)
   // Wait until every visible video has decoded the frame at this time.
   const limit=performance.now()+10000
   while(render()===false){
    if(!alive())return true
    if(performance.now()>limit)throw Error('Frame '+i+' tidak bisa dibaca')
    await sleep(4)
   }
   const frame=new VideoFrame(cv,{timestamp:Math.round(i*step),duration:Math.round(step)})
   venc.encode(frame,{keyFrame:i%(fps*2)===0});frame.close()
   while(venc.encodeQueueSize>6)await sleep(2)
   const q=Math.floor(i/frames*100)
   if(q!==session.pct){session.pct=q;say(`Ekspor ${q}% · frame ${i+1}/${frames} · Esc untuk batal`,true)}
  }
  await venc.flush()
  if(failed)throw failed
  if(!alive())return true
  muxer.finalize()
  const blob=new Blob([muxer.target.buffer],{type:'video/mp4'})
  const d=new Date(),p=n=>String(n).padStart(2,'0'),name=`video-${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.mp4`
  rec=null;document.body.classList.remove('rec');resetSize();render();insp()
  offerOutput(blob,name,'mp4',session.expected)
  return true
 }catch(e){
  if(rec===session){rec=null;document.body.classList.remove('rec');resetSize();render()}
  say('Ekspor gagal: '+(e?.message||e))
  return true
 }finally{
  exportFrames=null
  if(readers)for(const r of readers.values())r.close()
  try{venc?.state!=='closed'&&venc?.close()}catch{}
  try{aenc?.state!=='closed'&&aenc?.close()}catch{}
  if(session.cancel)say('Penyimpanan dibatalkan.')
 }
}
