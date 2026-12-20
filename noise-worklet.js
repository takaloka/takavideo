// Holds playback briefly so the RNNoise worker can return cleaned samples.
// If a cleaned sample is late, the delayed original voice is played instead of silence.
const RN_LIMIT=10**(-16/20)
const LATENCY=2880
const RN_DELAY=1408
const RING=8192
class TakalokaNoise extends AudioWorkletProcessor{
 static get parameterDescriptors(){
  return [{name:'amount',defaultValue:.6,minValue:0,maxValue:1,automationRate:'k-rate'}]
 }
 constructor(options){
  super()
  this.id=options.processorOptions.id
  this.inCount=0
  this.outCount=0
  this.misses=0
  this.dryL=new Float32Array(RING)
  this.dryR=new Float32Array(RING)
  this.wetL=new Float32Array(RING)
  this.wetR=new Float32Array(RING)
  this.have=new Uint8Array(RING)
  this.port.onmessage=event=>{
   const msg=event.data
   if(msg.type!=='wet'||!Number.isFinite(msg.start))return
   for(let i=0;i<msg.left.length;i++){
    const at=(msg.start+i)%RING
    this.wetL[at]=msg.left[i]
    this.wetR[at]=msg.right[i]
    this.have[at]=1
   }
  }
 }
 process(inputs,outputs,params){
  const input=inputs[0], output=outputs[0]
  if(!output.length)return true
  const n=output[0].length
  const inL=input[0], inR=input[1]||input[0]
  const left=new Float32Array(n), right=new Float32Array(n)
  const start=this.inCount
  for(let i=0;i<n;i++){
   const l=inL?inL[i]:0, r=inR?inR[i]:l
   left[i]=l; right[i]=r
   const at=(start+i)%RING
   this.dryL[at]=l; this.dryR[at]=r; this.have[at]=0
  }
  this.inCount+=n
  this.port.postMessage({type:'chunk',start,left,right},[left.buffer,right.buffer])
  const amount=params.amount[0]
  for(let i=0;i<n;i++){
   if(this.inCount<LATENCY||(this.outCount===0&&!this.have[RN_DELAY%RING]&&this.inCount<LATENCY+1920)){
    if(output[0])output[0][i]=0
    if(output[1])output[1][i]=0
    continue
   }
   const at=this.outCount%RING
   const wetAt=(this.outCount+RN_DELAY)%RING
   const dryL=this.dryL[at], dryR=this.dryR[at]
   const ready=this.have[wetAt]
   if(!ready)this.misses++
   const wetL=ready?this.wetL[wetAt]:dryL
   const wetR=ready?this.wetR[wetAt]:dryR
   const mixedL=dryL*(1-amount)+(wetL*(1-RN_LIMIT)+dryL*RN_LIMIT)*amount
   const mixedR=dryR*(1-amount)+(wetR*(1-RN_LIMIT)+dryR*RN_LIMIT)*amount
   if(output[0])output[0][i]=mixedL
   if(output[1])output[1][i]=mixedR
   this.have[wetAt]=0
   this.outCount++
  }
  return true
 }
}
registerProcessor('takaloka-noise',TakalokaNoise)
