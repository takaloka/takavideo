// AAC encoders put a run-in before the first sample (about 44 ms on a Mac), and
// the MP4 has to say so or the sound plays late. The muxer writes no edit list,
// so measure the run-in once and add the list to the finished file.
const aacDelays=new Map()
async function aacDelay(config){
 const id=JSON.stringify(config)
 if(aacDelays.has(id))return aacDelays.get(id)
 let enc,dec,delay=0
 try{
  const at=6000,total=14400,chunks=[],out=[]
  let setup=null,failed=null
  const error=e=>{failed=e}
  enc=new AudioEncoder({error,output:(chunk,meta)=>{setup||=meta?.decoderConfig;chunks.push(chunk)}})
  enc.configure(config)
  const data=new Float32Array(total*2)
  for(let i=-32;i<=32;i++)for(const ch of [0,total])data[ch+at+i]=.4*(1+Math.cos(Math.PI*i/32))
  const block=new AudioData({format:'f32-planar',numberOfChannels:2,sampleRate:48000,numberOfFrames:total,timestamp:0,data})
  enc.encode(block);block.close();await enc.flush()
  dec=new AudioDecoder({error,output:d=>{const x=new Float32Array(d.numberOfFrames);d.copyTo(x,{planeIndex:0,format:'f32-planar'});out.push(x);d.close()}})
  dec.configure(setup)
  for(const c of chunks)dec.decode(c)
  await dec.flush()
  if(failed)throw failed
  let n=0,peak=0,found=0
  for(const x of out)for(const v of x){if(Math.abs(v)>peak){peak=Math.abs(v);found=n}n++}
  if(peak>.2&&found-at>=0&&found-at<=4096)delay=found-at
 }catch(e){console.warn('Jeda enkoder AAC tidak terukur',e)}
 finally{for(const c of [enc,dec])if(c&&c.state!=='closed')c.close()}
 aacDelays.set(id,delay)
 return delay
}
// For a file on disk the header comes last, so only that part is rewritten.
async function trimAudioOnDisk(handle,delay,samples){
 const file=await handle.getFile()
 for(let at=0;at+16<=file.size;){
  const h=new DataView(await file.slice(at,at+16).arrayBuffer()),size=h.getUint32(0)===1?Number(h.getBigUint64(8)):h.getUint32(0)
  if(size<8)break
  if(h.getUint32(4)===0x6d6f6f76){
   const data=trimAudioStart(await file.slice(at,at+size).arrayBuffer(),delay,samples,false)
   const out=await handle.createWritable({keepExistingData:true})
   await out.write({type:'write',position:at,data});await out.close();return
  }
  at+=size
 }
 throw Error('Kepala MP4 tidak ditemukan')
}
// Returns the MP4 with the sound track starting `delay` samples in and lasting
// `samples` samples (48 kHz). `moves` says the media follows the header, so its
// offsets shift with it.
function trimAudioStart(input,delay,samples,moves=true){
 const src=new Uint8Array(input),view=new DataView(input)
 const type=at=>String.fromCharCode(...src.subarray(at+4,at+8))
 const boxes=(from,to)=>{const list=[];for(let at=from;at+8<=to;){const size=view.getUint32(at);if(size<8)break;list.push({at,end:at+size,type:type(at)});at+=size}return list}
 const inside=(box,name)=>boxes(box.at+8,box.end).find(b=>b.type===name)
 const moov=boxes(0,src.length).find(b=>b.type==='moov'),traks=boxes(moov.at+8,moov.end).filter(b=>b.type==='trak')
 const kind=t=>{const at=inside(inside(t,'mdia'),'hdlr').at+16;return String.fromCharCode(...src.subarray(at,at+4))}
 const sound=traks.find(t=>kind(t)==='soun'),mvhd=inside(moov,'mvhd')
 const long=box=>src[box.at+8]===1
 const scale=view.getUint32(mvhd.at+(long(mvhd)?28:20)),duration=Math.round(samples*scale/48000)
 const mdhd=inside(inside(sound,'mdia'),'mdhd'),rate=view.getUint32(mdhd.at+(long(mdhd)?28:20))
 const tkhd=inside(sound,'tkhd'),cut=tkhd.end,extra=36
 const out=new Uint8Array(src.length+extra),dv=new DataView(out.buffer)
 out.set(src.subarray(0,cut));out.set(src.subarray(cut),cut+extra)
 dv.setUint32(cut,36);out.set([101,100,116,115],cut+4)          // edts
 dv.setUint32(cut+8,28);out.set([101,108,115,116],cut+12)       // elst
 dv.setUint32(cut+20,1);dv.setUint32(cut+24,duration)
 dv.setInt32(cut+28,Math.round(delay*rate/48000));dv.setUint32(cut+32,0x10000)
 dv.setUint32(moov.at,moov.end-moov.at+extra);dv.setUint32(sound.at,sound.end-sound.at+extra)
 const put=(at,wide,value)=>wide?dv.setBigUint64(at,BigInt(value)):dv.setUint32(at,value)
 const get=(at,wide)=>wide?Number(view.getBigUint64(at)):view.getUint32(at)
 put(tkhd.at+(long(tkhd)?36:28),long(tkhd),duration)
 const lengths=traks.map(t=>{const h=inside(t,'tkhd');return t===sound?duration:get(h.at+(long(h)?36:28),long(h))})
 put(mvhd.at+(long(mvhd)?32:24),long(mvhd),Math.max(...lengths))
 // Everything after the new box moved, and so did the media the tables point at.
 for(const t of traks){
  const stbl=inside(inside(inside(t,'mdia'),'minf'),'stbl'),wide=!!inside(stbl,'co64'),table=inside(stbl,wide?'co64':'stco')
  const step=wide?8:4,shift=table.at>=cut?extra:0
  for(let i=0,at=table.at+16;i<view.getUint32(table.at+12);i++,at+=step){const to=get(at,wide);put(at+shift,wide,moves&&to>=cut?to+extra:to)}
 }
 return out.buffer
}
