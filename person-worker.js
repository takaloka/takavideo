// Finds the people in a picture on this device. Only the model and its engine
// are downloaded; no frame ever leaves the browser.
// MediaPipe Tasks Vision and the selfie multiclass model are Apache-2.0, Google.
const PERSON_FILES={
 bundle:'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/vision_bundle.mjs',
 loader:'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm/vision_wasm_internal.js',
 wasm:'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm/vision_wasm_internal.wasm',
 model:'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite'
}
const PERSON_MODEL_SHA='c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0'
let segmenter,before=null,clock=0
async function download(url,size){
 const r=await fetch(url)
 if(!r.ok)throw Error('Model pemisah orang gagal diunduh')
 const parts=[],reader=r.body.getReader();let loaded=0,shown=-1
 for(;;){
  const {done,value}=await reader.read()
  if(done)break
  parts.push(value);loaded+=value.length
  const pct=Math.min(99,Math.floor(loaded/size*100))
  if(pct!==shown)postMessage({loading:shown=pct})
 }
 return new Uint8Array(await new Blob(parts).arrayBuffer())
}
async function boot(){
 const model=await download(PERSON_FILES.model,16371837)
 const sum=[...new Uint8Array(await crypto.subtle.digest('SHA-256',model))].map(x=>x.toString(16).padStart(2,'0')).join('')
 if(sum!==PERSON_MODEL_SHA)throw Error('Model pemisah orang tidak cocok')
 const {ImageSegmenter}=await import(PERSON_FILES.bundle)
 const files={wasmLoaderPath:new URL(PERSON_FILES.loader,location.href).href,wasmBinaryPath:new URL(PERSON_FILES.wasm,location.href).href}
 const make=delegate=>ImageSegmenter.createFromOptions(files,{baseOptions:{modelAssetBuffer:model.slice(),delegate},canvas:new OffscreenCanvas(1,1),runningMode:'VIDEO',outputConfidenceMasks:true,outputCategoryMask:false})
 return make('GPU').catch(()=>make('CPU'))
}
let queue=Promise.resolve()
onmessage=({data})=>{queue=queue.then(()=>cut(data))}
async function cut({id,bitmap,fresh}){
 try{
  const seg=await(segmenter??=boot().catch(e=>{segmenter=null;throw e}))
  const result=seg.segmentForVideo(bitmap,clock+=33),back=result.confidenceMasks[0],w=back.width,h=back.height
  // The first mask is the background; everything else is hair, skin and clothes.
  const raw=back.getAsFloat32Array().slice()
  for(let k=0;k<raw.length;k++)raw[k]=1-raw[k]
  result.close()
  before=steadyMatte(mainPeople(raw,w,h),fresh?null:before)
  const levels=new Uint8Array(before.length)
  for(let k=0;k<levels.length;k++)levels[k]=Math.round(Math.max(0,Math.min(1,(before[k]-.2)/.6))*15)
  const row=packMatte(levels)
  postMessage({id,w,h,row},[row.buffer])
 }catch(e){postMessage({id,error:String(e?.message||e)})}
 finally{bitmap?.close()}
}
