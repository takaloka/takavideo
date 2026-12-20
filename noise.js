// RNNoise keeps the voice and turns down noise the model does not hear as speech.
// The model runs in a worker because the editor policy cannot compile WebAssembly.
// Preview and export share this graph. If the model cannot load, the clip stays dry.
let noiseLoad=null,noiseReady=false,noiseFailed=false,noiseWorker=null,noiseSeq=0
const noiseNodes=new Map()
function loadNoiseWorklet(){
 if(!AC||noiseFailed)return Promise.resolve(false)
 if(!AC.audioWorklet||typeof Worker!=='function'){noiseFailed=true;return Promise.resolve(false)}
 if(!noiseLoad)noiseLoad=(async()=>{
  await AC.audioWorklet.addModule('/noise-worklet.js')
  noiseWorker=new Worker('/noise-worker.js')
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Redam bising belum siap.')),8000)
   noiseWorker.onmessage=event=>{
    const msg=event.data
    if(msg.type==='ready'){clearTimeout(timer);resolve();return}
    if(msg.type==='fail'){clearTimeout(timer);reject(Error(msg.error||'Redam bising gagal.'));return}
    if(msg.type==='wet'){
     const node=noiseNodes.get(msg.id)
     if(node)node.port.postMessage(msg,[msg.left.buffer,msg.right.buffer])
    }
   }
   noiseWorker.onerror=()=>{clearTimeout(timer);reject(Error('Redam bising gagal dimuat.'))}
   noiseWorker.postMessage({type:'boot'})
  })
  noiseWorker.onerror=()=>{noiseFailed=true}
  noiseReady=true
  return true
 })().catch(()=>{noiseFailed=true;say('Redam bising gagal dimuat.');return false})
 return noiseLoad
}
function noiseStage(ctx,source,output){
 const id=++noiseSeq
 const node=new AudioWorkletNode(ctx,'takaloka-noise',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit',channelInterpretation:'discrete',processorOptions:{id}})
 noiseNodes.set(id,node)
 node.port.onmessage=event=>{
  const msg=event.data
  if(msg.type==='chunk'&&noiseWorker)noiseWorker.postMessage({type:'chunk',id,start:msg.start,left:msg.left,right:msg.right},[msg.left.buffer,msg.right.buffer])
 }
 node.connect(output)
 function adjust(v){node.parameters.get('amount').setValueAtTime(v,ctx.currentTime)}
 return {hp:node,adjust,node}
}
let mixNode=null
function mixOut(){
 if(!AC||!dest)return null
 if(!mixNode||mixNode.context!==AC){
  mixNode=AC.createGain()
  mixNode.gain.value=clamp(S.master??1,0,1)
  mixNode.connect(AC.destination)
  mixNode.connect(dest)
 }
 return mixNode
}
function trackHeard(i){
 const lane=S.tracks[i]
 if(!lane||lane.m)return false
 return !S.tracks.some(t=>t.s)||!!lane.s
}
function setMaster(v){
 const node=mixOut()
 if(!node)return
 const n=clamp(Number.isFinite(+v)?+v:1,0,1)
 if(node.gain.value!==n)node.gain.value=n
}
function setPan(m,v){
 if(!m.pan)return
 const p=clamp(Number.isFinite(+v)?+v:0,-1,1)
 if(m.pan.pan.value!==p)m.pan.pan.value=p
}
function route(m){
 if(!AC||m.g||m.kind==='img')return
 try{
  const source=AC.createMediaElementSource(m.el),g=AC.createGain(),pan=AC.createStereoPanner(),bus=mixOut()
  source.connect(g);g.connect(pan);pan.connect(bus||AC.destination)
  if(!bus)pan.connect(dest)
  m.g=g;m.pan=pan;m.source=source;m.nr=0
 }catch{say('Jalur audio gagal diaktifkan.')}
}
function setNr(m,v){
 if(!m.source)return
 m.wantNr=v
 if(m.nr===v&&(!v||m.f))return
 if(v&&!noiseReady&&!noiseFailed){
  loadNoiseWorklet().then(()=>{if(m.wantNr===v)setNr(m,v)})
  return
 }
 if(v&&noiseReady){
  if(!m.f)m.f=noiseStage(AC,m.source,m.g)
  m.f.adjust(v)
  if(!m.nr){m.source.disconnect();m.source.connect(m.f.hp)}
 }else{m.source.disconnect();m.source.connect(m.g)}
 m.nr=v
}
function enableNoiseAudio(){
 audioGraph()
 if(!AC){say('Audio belum tersedia.');return false}
 loadNoiseWorklet()
 if(AC.state!=='running')AC.resume().catch(()=>say('Tekan Putar untuk mengaktifkan audio.'))
 return true
}
