// A source's sound on the clock of its media element. decodeAudioData drops a late
// start, and decodes whole files: here a late track gets its silence back, and a
// long file can be read just where the timeline uses it.
let audioLibrary=null
function audioReader(){return audioLibrary||=import('/mediabunny.mjs').catch(()=>{audioLibrary=null;return null})}
// use() gets the sound track, or null when the file has none. Files the reader
// does not know give undefined.
async function withAudioTrack(file,use){
 const lib=await audioReader()
 if(!lib)return undefined
 const input=new lib.Input({formats:lib.ALL_FORMATS,source:new lib.BlobSource(file)})
 try{
  let track
  try{track=await input.getPrimaryAudioTrack()}catch{return undefined}
  return await use(track,lib)
 }finally{input.dispose()}
}
// The whole sound, or null when the file has none.
async function sourceAudio(ctx,file){
 const at=await withAudioTrack(file,track=>track&&track.getFirstTimestamp())
 if(at===null)return null
 const buffer=await ctx.decodeAudioData(await file.arrayBuffer())
 if(!(at>.005))return buffer
 const pad=Math.round(at*buffer.sampleRate)
 const out=ctx.createBuffer(buffer.numberOfChannels,buffer.length+pad,buffer.sampleRate)
 for(let ch=0;ch<buffer.numberOfChannels;ch++)out.getChannelData(ch).set(buffer.getChannelData(ch),pad)
 return out
}
// Seconds from..to of the sound at 48 kHz, or null when the file has none.
async function sourceAudioRange(file,from,to,job){
 const out=await withAudioTrack(file,async(track,lib)=>{
  if(!track)return null
  let raw=null,rate=0,next=0
  for await(const {buffer,timestamp} of new lib.AudioBufferSink(track).buffers(from,to)){
   job.check()
   if(!raw){rate=buffer.sampleRate;raw=Array.from({length:Math.min(2,buffer.numberOfChannels)},()=>new Float32Array(Math.ceil((to-from)*rate)))}
   let at=Math.round((timestamp-from)*rate)
   // Containers round timestamps to a millisecond; do not turn that into clicks.
   if(Math.abs(at-next)<rate*.005)at=next
   next=at+buffer.length
   const skip=Math.max(0,-at)
   for(let ch=0;ch<raw.length;ch++){
    const part=buffer.getChannelData(ch).subarray(skip,Math.max(skip,Math.min(buffer.length,raw[ch].length-at)))
    if(part.length)raw[ch].set(part,at+skip)
   }
  }
  const ctx=new OfflineAudioContext(raw?.length||1,Math.max(1,Math.ceil((to-from)*48000)),48000)
  if(raw){
   const buffer=ctx.createBuffer(raw.length,raw[0].length,rate),node=ctx.createBufferSource()
   raw.forEach((data,ch)=>buffer.copyToChannel(data,ch))
   node.buffer=buffer;node.connect(ctx.destination);node.start()
  }
  return ctx.startRendering()
 })
 if(out===undefined)throw Error('Audio terlalu panjang untuk memori')
 return out
}
