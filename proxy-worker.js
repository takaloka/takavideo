// The bundled Mediabunny module is MPL-2.0. Source and license:
// https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.8.tgz
import {Input, MP4, QTFF, WEBM, MATROSKA, BlobSource, Conversion,
 Output, WebMOutputFormat, BufferTarget} from './mediabunny.mjs'

let paused=false,controller,resume
onmessage=event=>{
 const {file,pause}=event.data
 if(file){convert(file).catch(err=>postMessage({error:String(err)}));return}
 paused=pause
 if(paused)controller?.abort()
 else resume?.()
}
async function convert(file){
 const input=new Input({formats:[MP4,QTFF,WEBM,MATROSKA],source:new BlobSource(file)})
 try{
  const track=await input.getPrimaryVideoTrack()
  if(!track||await track.hasHighDynamicRange()||await track.canBeTransparent())throw Error('Use original colour or alpha')
  const w=await track.getDisplayWidth(),h=await track.getDisplayHeight()
  const scale=Math.min(1,960/Math.max(w,h))
  const target=new BufferTarget()
  const output=new Output({format:new WebMOutputFormat(),target})
  const audio=await input.getPrimaryAudioTrack()
  const conversion=await Conversion.init({input,output,tracks:'primary',
   video:{width:2*Math.round(w*scale/2),height:2*Math.round(h*scale/2),fit:'fill',
    codec:'vp8',bitrate:1800000,keyFrameInterval:.5,forceTranscode:true,allowTransformationMetadata:false},
   audio:{codec:'opus',bitrate:128000,sampleRate:48000}})
  if(!conversion.isValid||!conversion.utilizedTracks.includes(track)||
   (audio&&!conversion.utilizedTracks.includes(audio)))throw Error('Incomplete proxy')
  do{
   if(paused)await new Promise(resolve=>resume=resolve)
   resume=null
   controller=new AbortController()
   await conversion.execute({pauseSignal:controller.signal})
  }while(conversion.state!=='done')
  postMessage({buffer:target.buffer},[target.buffer])
 }finally{input.dispose()}
}
