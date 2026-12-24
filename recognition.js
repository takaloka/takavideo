let model
function modelProgress(files,{file,loaded,total}){
 files.set(file,{loaded,total})
 // Whisper fetches encoder and decoder in parallel.
 if(files.size<2)return null
 let done=0,size=0
 for(const f of files.values()){done+=f.loaded;size+=f.total}
 return Math.min(100,Math.floor(done*100/size))
}
async function recognizeSpeech(asr,data){
 const {heard,lost}=withoutLoops(await listenTo(asr,data,['word',true]))
 for(const [from,to] of lost){
  if(to-from<1)continue
  // Alone and not allowed to repeat itself, the stretch often comes out right.
  const part=data.slice(Math.round(from*16000),Math.round(to*16000))
  const again=withoutLoops(await listenTo(asr,part,[true],{no_repeat_ngram_size:3})).heard
  heard.push(...again.map(({text,timestamp:[a,b]})=>({text,timestamp:[from+a,Math.min(to,from+(b??to-from))]})))
 }
 return heard.sort((a,b)=>a.timestamp[0]-b.timestamp[0])
}
async function listenTo(asr,data,modes,extra){
 const duration=data.length/16000
 const options={language:'indonesian',task:'transcribe',chunk_length_s:28,stride_length_s:4,...extra}
 for(const return_timestamps of modes){
  const {chunks=[]}=await asr(data,{...options,return_timestamps})
  const spoken=chunks.filter(c=>c.text?.trim())
  const valid=spoken.filter(({timestamp})=>{
   const [start,end]=timestamp||[]
   return Number.isFinite(start)&&start>=0&&Math.min(end??duration,duration)-start>.005
  })
  if(return_timestamps===true)return valid.flatMap(chunk=>alignPhrase(chunk,data))
  if(valid.length===spoken.length&&valid.length)return valid
 }
}
// A recogniser that loses the thread repeats a word or phrase, often until the
// sound ends. That is not what was said, so it is cut and its span reported.
function withoutLoops(chunks){
 const key=chunks.map(c=>c.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')),heard=[],lost=[]
 for(let i=0;i<chunks.length;){
  let until=/(.{1,4})\1{11}/u.test(key[i])?i+1:0
  for(let n=1;n<=8&&!until;n++){
   let j=i+n
   while(j<key.length&&key[j]===key[j-n])j++
   if(j-i>=n*(n===1?6:4))until=j
  }
  if(until){lost.push([chunks[i].timestamp[0],chunks[until-1].timestamp[1]]);i=until}
  else heard.push(chunks[i++])
 }
 return {heard,lost}
}
// Only estimate missing word times. Prefer a quiet 20 ms window near
// each predicted boundary and keep adjacent words in source order.
function alignPhrase(chunk,data){
 const words=chunk.text.trim().split(/\s+/)
 if(words.length<2)return [chunk]
 const start=chunk.timestamp[0],duration=data.length/16000
 const end=Math.min(chunk.timestamp[1]??duration,duration)
 const step=(end-start)/words.length,limit=Math.min(.24,step*.35)
 const bounds=[start]
 for(let i=1;i<words.length;i++){
  const center=start+step*i
  let best=center,score=Infinity
  for(let j=-Math.floor(limit*100);j<=Math.floor(limit*100);j++){
   const point=center+j*.01,at=Math.round(point*16000)
   let energy=0
   for(let k=Math.max(0,at-160);k<Math.min(data.length,at+160);k+=4)energy+=data[k]*data[k]
   const cost=Math.log(energy+1e-8)+2*(j*.01/limit)**2
   if(cost<score){score=cost;best=point}
  }
  bounds.push(best)
 }
 bounds.push(end)
 return words.map((text,i)=>({text,timestamp:[bounds[i],bounds[i+1]]}))
}
self.onmessage=async({data})=>{
 try{
  if(!model){
   const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/transformers.min.js')
   env.allowLocalModels=false
   env.backends.onnx.wasm.numThreads=1
   const files=new Map()
   let previous=''
   model=await pipeline('automatic-speech-recognition','Xenova/whisper-small',{quantized:true,progress_callback:e=>{
    if(e.status!=='progress'||e.total<=5000000||!e.total)return
    const percent=modelProgress(files,e)
    const progress=percent===null?Math.floor(e.loaded/1e6)+' MB':percent+'%'
    if(progress!==previous){previous=progress;self.postMessage({progress})}
   }})
  }
  self.postMessage({working:true})
  const chunks=await recognizeSpeech(model,data)
  self.postMessage({chunks})
 }catch(e){self.postMessage({error:String(e.message)})}
}
