/* ---------- sequential video reader for export ----------
 * Seeking a <video> element decodes again from the last keyframe for every frame,
 * which made frame-by-frame export take most of a second per frame. Here the MP4
 * is indexed once (mp4box reads only ftyp and moov), and each clip decodes its
 * samples forward with VideoDecoder, so the next export frame costs one decode.
 * A reader jumps to the nearest keyframe only when time goes backwards or far ahead
 * (reverse, speed curves, a new clip deep into the source).
 */
const mp4IndexCache=new WeakMap()
async function mp4Index(file){
 if(mp4IndexCache.has(file))return mp4IndexCache.get(file)
 const parts=[]
 for(let pos=0;pos+8<=file.size;){
  const h=new DataView(await file.slice(pos,pos+16).arrayBuffer())
  let size=h.getUint32(0)
  const type=String.fromCharCode(h.getUint8(4),h.getUint8(5),h.getUint8(6),h.getUint8(7))
  if(size===1)size=Number(h.getBigUint64(8));else if(size===0)size=file.size-pos
  if(size<8)break
  if(size>file.size-pos)throw Error('Kotak MP4 tidak lengkap')
  // Keep box headers so MP4Box can skip mdat and reach a trailing moov.
  parts.push([pos,type==='ftyp'||type==='moov'?size:Math.min(size,16),type])
  pos+=size
 }
 if(!parts.some(p=>p[2]==='moov'))throw Error('moov tidak ditemukan')
 const mp4=MP4BoxLib.MP4Box.createFile()
 let info=null,err=null
 mp4.onReady=i=>{info=i};mp4.onError=e=>{err=e}
 for(const [pos,size] of parts){const buf=await file.slice(pos,pos+size).arrayBuffer();buf.fileStart=pos;mp4.appendBuffer(buf)}
 mp4.flush()
 if(err||!info?.videoTracks?.length)throw Error('Video tidak bisa dibaca')
 const track=info.videoTracks[0],trak=mp4.getTrackById(track.id)
 const samples=mp4.getTrackSamplesInfo(track.id)
 if(!samples?.length)throw Error('Video tanpa sampel')
 const entry=trak.mdia.minf.stbl.stsd.entries[0]
 const box=entry.avcC||entry.hvcC||entry.vpcC||entry.av1C
 let description
 if(box){const ds=new MP4BoxLib.DataStream(undefined,0,MP4BoxLib.DataStream.BIG_ENDIAN);box.write(ds);description=new Uint8Array(ds.buffer,8)}
 // The first edit with media says where it sits in the media timeline; an empty
 // edit before it is a late start. More edits than that are left to the player.
 const edits=trak.edts?.elst?.entries||[],first=edits.findIndex(e=>e.media_time>=0),edit=edits[first]
 const late=edits.slice(0,Math.max(0,first)).reduce((n,e)=>n+e.segment_duration,0)/(mp4.moov.mvhd.timescale||1)
 const timescale=trak.mdia.mdhd.timescale,shift=edit?edit.media_time:Math.min(...samples.slice(0,30).map(s=>s.cts))
 const m=track.matrix||[65536,0,0,0,65536,0,0,0,1073741824]
 const a=m[0]|0,b=m[1]|0,rotation=((Math.round(Math.atan2(b,a)*180/Math.PI)%360)+360)%360
 const index={useElement:!!entry.vpcC&&entry.vpcC.matrixCoefficients!==1||edits.filter(e=>e.media_time>=0).length>1,codec:track.codec,width:track.video?.width||entry.width,height:track.video?.height||entry.height,description,timescale,shift,rotation,
  samples:samples.map(s=>({offset:s.offset,size:s.size,ts:Math.round(((s.cts-shift)/timescale+late)*1e6),sync:!!s.is_sync}))}
 mp4IndexCache.set(file,index)
 return index
}
async function videoReaderSupported(index){
 // VP9 without an explicit BT.709 matrix can decode with different colours
 // in VideoDecoder and <video>. Match the preview using the original player.
 if(index.useElement)return false
 try{return (await VideoDecoder.isConfigSupported({codec:index.codec,codedWidth:index.width,codedHeight:index.height,description:index.description})).supported}catch{return false}
}
class FrameReader{
 constructor(file,index){
  this.file=file;this.ix=index;this.next=0;this.out=[];this.cur=null;this.err=null;this.dec=null;this.flushed=false
  this.cache={from:0,to:0,buf:null};this.canvas=null
 }
 reset(at){
  for(const f of this.out)f.close();this.out=[]
  if(this.dec&&this.dec.state!=='closed')this.dec.close()
  this.dec=new VideoDecoder({output:f=>{this.out.push(f);this.thin()},error:e=>{this.err=e}})
  const cfg={codec:this.ix.codec,codedWidth:this.ix.width,codedHeight:this.ix.height}
  if(this.ix.description)cfg.description=this.ix.description
  this.dec.configure(cfg);this.next=at;this.flushed=false
 }
 syncBefore(ts){
  const s=this.ix.samples;let k=0
  for(let i=0;i<s.length;i++){if(s[i].sync&&s[i].ts<=ts)k=i;if(s[i].ts>ts&&s[i].sync&&i>k)break}
  // a keyframe can be presented after frames that depend on it (B-frames): step back one sync if needed
  return k
 }
 async data(i){
  const s=this.ix.samples[i]
  if(!(s.offset>=this.cache.from&&s.offset+s.size<=this.cache.to)){
   let end=s.offset+s.size
   for(let j=i+1;j<this.ix.samples.length&&j<i+90;j++){const n=this.ix.samples[j];if(n.offset<s.offset||n.offset+n.size-s.offset>8e6)break;end=Math.max(end,n.offset+n.size)}
   this.cache={from:s.offset,to:end,buf:new Uint8Array(await this.file.slice(s.offset,end).arrayBuffer())}
  }
  return this.cache.buf.subarray(s.offset-this.cache.from,s.offset-this.cache.from+s.size)
 }
 // On the way to the target only the newest frame matters. Each open one holds
 // megabytes, and decoders stop when too many are out.
 thin(){while(this.out.length>1&&this.out[1].timestamp<=this.target)this.out.shift().close()}
 // A decoder can stall for good. Give up on cancel, or after 15 seconds.
 async drain(){
  let timer
  const stalled=new Promise((ok,no)=>{
   const end=performance.now()+15000
   timer=setInterval(()=>{if(rec?.cancel||performance.now()>end)no(Error('Pembaca video berhenti'))},100)
  })
  try{await Promise.race([this.dec.flush(),stalled])}finally{clearInterval(timer)}
 }
 // The frame a <video> element would show at time t (seconds): the last one presented at or before t.
 async frameAt(t){
  const target=this.target=Math.round(t*1e6)+50,s=this.ix.samples
  const nextSync=()=>{for(let i=this.next;i<s.length;i++)if(s[i].sync)return s[i].ts;return Infinity}
  if(!this.dec||(this.cur&&target<this.cur.timestamp)||(!this.out.some(f=>f.timestamp<=target)&&target>nextSync()+2e6)){
   if(this.cur){this.cur.close();this.cur=null}
   this.reset(this.syncBefore(target))
  }
  for(let guard=0;guard<100000;guard++){
   if(this.err)throw this.err
   if(rec?.cancel)throw Error('Ekspor dibatalkan')
   this.out.sort((a,b)=>a.timestamp-b.timestamp)
   this.thin()
   const done=this.flushed||this.out.some(f=>f.timestamp>target)
   if(done){
    let best=null
    for(const f of this.out)if(f.timestamp<=target)best=f
    if(best){
     if(this.cur&&this.cur!==best)this.cur.close()
     this.out=this.out.filter(f=>{if(f===best)return false;if(f.timestamp<best.timestamp){f.close();return false}return true})
     this.cur=best
    }
    if(!this.cur&&this.out.length){this.cur=this.out.shift()} // before the first frame: show the first
    return this.drawable()
   }
   if(this.next<s.length){
    const d=await this.data(this.next),x=s[this.next]
    this.dec.decode(new EncodedVideoChunk({type:x.sync?'key':'delta',timestamp:x.ts,data:d}))
    this.next++
    if(this.dec.decodeQueueSize>3||this.out.length===0&&this.next%8===0)await nextTask()
   }else if(!this.flushed){await this.drain();this.flushed=true}
   else return this.drawable()
  }
  throw Error('Frame tidak ditemukan')
 }
 // A source recorded upright with a rotation flag needs the same turn the <video> element applies.
 drawable(){
  const f=this.cur
  if(!f)return null
  if(!this.ix.rotation)return {kind:'frame',el:f}
  const r=this.ix.rotation,side=r===90||r===270,w=f.displayWidth,h=f.displayHeight
  if(!this.canvas)this.canvas=document.createElement('canvas')
  const cw=side?h:w,ch=side?w:h
  if(this.canvas.width!==cw||this.canvas.height!==ch){this.canvas.width=cw;this.canvas.height=ch}
  const g=this.canvas.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cw,ch)
  g.translate(cw/2,ch/2);g.rotate(r*Math.PI/180);g.drawImage(f,-w/2,-h/2);g.setTransform(1,0,0,1,0,0)
  return {kind:'gen',el:this.canvas}
 }
 close(){
  for(const f of this.out)f.close();this.out=[]
  if(this.cur){this.cur.close();this.cur=null}
  try{if(this.dec&&this.dec.state!=='closed')this.dec.close()}catch{}
 }
}
// During export, render() takes each visible clip's frame from here instead of its <video> element.
let exportFrames=null
async function exportReaders(){
 const readers=new Map()
 for(const c of S.clips){
  if(c.type!=='media'||!isVis(c)||media[c.src]?.kind!=='vid'||c.stab)continue
  const m=mInfo[c.src];if(!m)continue
  const f=localFiles[m.key]||await fileDB(m.key)
  if(!f)continue
  try{
   const ix=await mp4Index(f)
   if(!(await videoReaderSupported(ix)))continue
   readers.set(c.id,new FrameReader(f,ix))
  }catch{continue}
 }
 return readers.size?readers:null
}
async function exportPrepareFrame(readers,t){
 const frames=new Map(),active=new Set(S.clips.filter(c=>t>=c.start&&t<c.start+c.dur))
 const aliases=[]
 for(const {a,b} of joinsAt(t)){
  if(continuousCut(a,b)&&readers.has(a.id)&&readers.has(b.id)){
   aliases.push(active.has(a)?[a,b]:[b,a])
  }else{active.add(a);active.add(b)}
 }
 const activeIds=new Set(Array.from(active,c=>c.id))
 for(const [id,r] of readers)if(r.dec&&!activeIds.has(id)){
  r.close();readers.set(id,new FrameReader(r.file,r.ix))
 }
 for(const c of active){
  if(!readers.has(c.id))continue
  const d=await readers.get(c.id).frameAt(srcT(c,clamp(t,c.start,c.start+c.dur-.000001)))
  if(d)frames.set(c.id,d)
 }
 for(const [from,to] of aliases)if(frames.has(from.id))frames.set(to.id,frames.get(from.id))
 return frames
}
// Self-check used by tests: the same timeline time drawn from <video> seeking and from
// FrameReader; returns the largest per-channel difference over the frame.
async function exportFrameCheck(times){
 const prior=S.t,out=[],readers=await exportReaders()
 if(!readers)return 'no readers'
 const grab=()=>{const g=document.createElement('canvas');g.width=W;g.height=H;g.getContext('2d').drawImage(cv,0,0);return g.getContext('2d').getImageData(0,0,W,H).data}
 rec={offline:true,r:{state:'inactive',stop(){}},vs:{getTracks:()=>[]},expected:total(),cancel:false}
 try{
  for(const t of times.filter(t=>t<total())){
   S.t=t;exportFrames=null
   const limit=performance.now()+8000
   while(render(true)===false){if(performance.now()>limit)throw Error("Seek timeout");await sleep(10)}
   await sleep(50);render(true);const a=grab()
   exportFrames=await exportPrepareFrame(readers,t);const used=[...exportFrames.keys()];if(render(true)===false)throw Error("Reader frame unavailable");const b=grab();exportFrames=null
   let max=0,sum=0
   for(let i=0;i<a.length;i+=4)for(let k=0;k<3;k++){const d=Math.abs(a[i+k]-b[i+k]);sum+=d;if(d>max)max=d}
   let moved=0;if(out.prev)for(let i=0;i<a.length;i+=4*101)if(Math.abs(a[i]-out.prev[i])>8)moved++
   out.prev=a
   out.push({t,max,mean:+(sum/(a.length/4*3)).toFixed(3),used,moved})
  }
 }finally{exportFrames=null;rec=null;S.t=prior;for(const r of readers.values())r.close();render()}
 delete out.prev
 return out
}
window.__exportFrameCheck=t=>exportFrameCheck(t)
