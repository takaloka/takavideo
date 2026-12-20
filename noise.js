// A linked-channel downward expander. Rectify before downmixing so opposite
// phases cannot cancel in the detector. Control signals never enter the mix.
function noiseStage(ctx,source,output){
 const hp=ctx.createBiquadFilter(),shelf=ctx.createBiquadFilter(),gate=ctx.createGain()
 hp.type='highpass';hp.Q.value=-3
 shelf.type='highshelf';shelf.frequency.value=5400
 const rect=ctx.createWaveShaper(),sense=ctx.createGain(),shape=ctx.createWaveShaper()
 rect.curve=new Float32Array([1,0,1])
 sense.channelCount=1;sense.channelCountMode='explicit'
 const smooth=hz=>{
  const f=ctx.createBiquadFilter()
  f.type='lowpass';f.frequency.value=hz;f.Q.value=-6
  return f
 }
 const depth=ctx.createGain()
 // Soft knee from 20% to 100% of the detector reference level.
 shape.curve=Float32Array.from({length:513},(_,i)=>{
  const x=Math.max(0,Math.min(1,(i/256-1.2)/.8))
  return x*x*(3-2*x)
 })
 hp.connect(shelf);shelf.connect(gate);gate.connect(output)
 shelf.connect(rect);rect.connect(sense);sense.connect(smooth(32)).connect(shape)
 shape.connect(smooth(10)).connect(depth);depth.connect(gate.gain)
 function adjust(v){
  hp.frequency.value=25+105*v
  shelf.gain.value=-9*v
  sense.gain.value=1/(.006+.024*v)
  const floor=10**(-24*v/20)
  gate.gain.value=floor;depth.gain.value=1-floor
 }
 return {hp,adjust}
}
function route(m){
 if(!AC||m.g||m.kind==='img')return
 try{
  const source=AC.createMediaElementSource(m.el),g=AC.createGain()
  source.connect(g);g.connect(AC.destination);g.connect(dest)
  m.g=g;m.source=source;m.nr=0
 }catch{say('Jalur audio gagal diaktifkan.')}
}
function setNr(m,v){
 if(!m.source||m.nr===v)return
 if(v){
  if(!m.f)m.f=noiseStage(AC,m.source,m.g)
  m.f.adjust(v)
  if(!m.nr){m.source.disconnect();m.source.connect(m.f.hp)}
 }else{m.source.disconnect();m.source.connect(m.g)}
 m.nr=v
}
function enableNoiseAudio(){
 audioGraph()
 if(!AC){say('Audio belum tersedia.');return false}
 if(AC.state!=='running')AC.resume().catch(()=>say('Tekan Putar untuk mengaktifkan audio.'))
 return true
}
