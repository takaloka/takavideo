from patch import Src
def audio(s):
 s=Src(s)
 s=s.replace('function setPlay(p){if(p&&!total())return;',open('mix.js').read()+'\n'+open('voice.js').read()+"""
function setPlay(p){
 const request=++playRequest
 playPending=false
 if(p&&!total())return
 if(!p)stopStem()
 if(p&&S.clips.some(c=>c.gainDb||c.rev)){audioGraph();AC?.resume?.().catch(()=>{})}
 if(p&&voicePlan()){
  audioGraph();AC?.resume?.().catch(()=>{})
  const key=voicePlan().signature
  if(!rec&&key!==stem?.signature&&key!==stemFailed){
   const from=S.t
   playPending=true;upd()
   prepareStem().then(()=>{
    if(request!==playRequest)return
    playPending=false
    if(from!==S.t||rec||!total()){upd();return}
    const end=previewEnd
    setPlay(true)
    previewEnd=end
   })
   return
  }
 }
 """)
 s=s.replace('if(!p&&rec)stopRec(false);','if(p)startStem();if(!p&&rec)stopRec(false);')
 s=s.replace('if(playing){S.t+=dt;', 'if(playing){samplePreview(dt);S.t=stemTime(dt);')
 s=s.replace('function syncPlayers(act,t,joins=[]){','function syncPlayers(act,t,joins=[]){\n followStem()')
 s=s.replace('setVol(m,!trackHeard(c.track)?0:', 'setVol(m,stemRun?.ids.has(c.id)||!trackHeard(c.track)?0:')
 s=s.replace("const type=$('format').value;FPS=", """if(voicePlan()){
  await prepareStem()
  // Without a stem the clips play their own sound, so only a changed plan stops here.
  const plan=voicePlan()?.signature
  if(plan!==stem?.signature&&plan!==stemFailed)return say('Audio belum siap. Coba ekspor lagi.')
 }
 const type=$('format').value;FPS=""")
 s=s.replace('rec.stopping=true;rec.cancel=cancel;', 'stopStem();rec.stopping=true;rec.cancel=cancel;')
 return s
