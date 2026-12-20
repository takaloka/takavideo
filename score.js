// Original four-bar instrumental. Render to a standard local WAV for playback and offline export.
function studioLights(){
 const hz=44100,n=hz*8,out=new Float32Array(n),tau=2*Math.PI
 let seed=913
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648-1)
 function hit(beat,duration,voice){
  const start=Math.round(hz*beat/2),end=Math.min(n,start+Math.round(hz*duration))
  for(let i=start;i<end;i++)out[i]+=voice((i-start)/hz)*Math.min(1,(end-i)/360)
 }
 function note(beat,pitch,len,level,bass=false){
  const f=tau*440*2**((pitch-69)/12)
  hit(beat,len,t=>{
   const a=f*t
   return level*Math.min(1,t/.006)*Math.exp(-t*(bass?2:3.8))*(Math.sin(a+.44*Math.sin(2*a)*Math.exp(-10*t))+.22*Math.sin(2*a)+.09*Math.sin(3*a))
  })
 }
 const chords=[[38,53,57,60,64],[33,52,55,59,60],[34,53,57,60,62],[36,52,55,58,62]]
 chords.forEach(([root,...notes],bar)=>{
  const b=bar*4
  for(const off of [0,1.55,2.75]){
   if(bar===3&&off>1)continue
   notes.forEach((p,k)=>note(b+off+k*.018,p,off?.43:.74,off?.066:.098))
   note(b+off,root+(off===2.75?12:0),off?.36:.6,.31,true)
  }
 })
 for(const [b,p] of [[.55,76],[1,72],[2.55,69],[3,72],[4.55,71],[5.55,67],[7,64],[8,77],[8.55,76],[9,72],[10.55,69],[11.5,65],[12,67],[13,72],[14,74]]){
  note(b,p,.62,.115);note(b+.75,p,.47,.031)
 }
 for(const b of [0,1.5,2.75,4,6,6.75,8,9.5,10.75,12,13.5,14]){
  hit(b,.33,t=>.77*Math.exp(-14*t)*Math.sin(tau*(51*t+2.55*(1-Math.exp(-46*t))))+.065*rand()*Math.exp(-160*t))
 }
 for(const b of [1,3,5,7,9,11,13]){
  hit(b,.2,t=>.22*Math.sin(tau*184*t)*Math.exp(-34*t)+rand()*.28*Math.exp(-21*t))
  for(const delay of [.018,.036])hit(b+delay,.06,t=>rand()*.125*Math.exp(-47*t))
 }
 for(let i=0;i<30;i++){
  let prev=0
  hit(i*.5+(i%2?.034:0),.14,t=>{const x=rand(),v=x-prev;prev=x;return v*(i%2?.074:.038)*Math.exp(-t*(i%8===7?24:65))})
 }
 const bytes=new Uint8Array(44+n*2),v=new DataView(bytes.buffer)
 const tag=(i,s)=>bytes.set(new TextEncoder().encode(s),i)
 tag(0,'RIFF');v.setUint32(4,bytes.length-8,true);tag(8,'WAVEfmt ');v.setUint32(16,16,true)
 v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,hz,true);v.setUint32(28,hz*2,true)
 v.setUint16(32,2,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,n*2,true)
 for(let i=0;i<n;i++)v.setInt16(44+2*i,Math.round(29800*Math.tanh(out[i]*1.55)*Math.min(1,(n-i)/12000,i/45)),true)
 return bytes
}
