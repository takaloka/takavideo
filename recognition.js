let model
self.onmessage=async({data})=>{
 try{
  if(!model){
   const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/transformers.min.js')
   env.allowLocalModels=false
   env.backends.onnx.wasm.numThreads=1
   model=await pipeline('automatic-speech-recognition','Xenova/whisper-base',{quantized:true,progress_callback:e=>{if(e.status==='progress'&&e.total>5000000)self.postMessage({progress:Math.round(e.progress)})}})
  }
  self.postMessage({working:true})
  const result=await model(data,{language:'indonesian',task:'transcribe',return_timestamps:'word',chunk_length_s:28,stride_length_s:4})
  self.postMessage({chunks:result.chunks||[]})
 }catch(e){self.postMessage({error:String(e.message)})}
}
