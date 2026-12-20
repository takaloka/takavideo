from patch import Src
def apply(s):
 s=Src(s)
 def span(a,b,repl):
  nonlocal s
  s=s.splice(a,b,repl)
 span(' fillTr();draw();render();if(trC.tr)', '/* ---------- stage 1',""" fillTr();draw();
 if(trC.tr){const e=trC.start+trC.dur,d=trC.tr.d;previewRange(e-d/2-.15,e+d/2+.15)}
 else{setPlay(false);render()}});
""")
 span('function anim(c,t){','function looks(c)',open('animation.js').read())
 span('function fillAni(){','function fillCrop(){',open('compactAnimation.js').read())
 span('function render(){',' if(!S.clips.length){oc.',open('playback.js').read())
 span(' // video sync',' // compose with effects','')
 # The effect compositing moved into composeFx() so the library tiles can render
 # through the same code; the span now ends at the call that replaced it.
 span(' for(const c of S.clips){if(!c.tr',' composeFx(ctx,cv,off','')
 span('  const k=1-Math.abs(f.p-.5)*2;', ' ctx.save();ctx.fillStyle=', ' }\n')
 span("  if(f.n==='Flash'", "  if(f.n==='Cahaya bocor'",'')
 s=s.replace('oc.globalAlpha=op;', 'oc.globalAlpha*=op;').replace('a.start<c.start+c.dur&&c.start<a.start+a.dur','a.start<c.start+c.dur+.95&&c.start<a.start+a.dur+.95')
 s=s.replace('playing=p;if(p&&','previewEnd=null;playing=p;if(p&&').replace('S.t+=dt;if(S.t>=total())','S.t+=dt;if(previewEnd!==null&&S.t>=previewEnd){S.t=previewEnd;setPlay(false)}else if(S.t>=total())')
 s=s.replace("function seekX(x){","function seekX(x){if(previewEnd!==null)setPlay(false);")
 s=s.replace('if(!playing&&st&&','if(!playing&&!rec&&st&&').replace('own?1:playing?', 'own?1:(playing||rec)?')
 s=s.replace('zoomWave(f.p,fxTune(f,\'peak\',50)/100)','zoomWave(f.p,fxTune(f,\'peak\',50)/100)').replace('easeMix(Math.min(inn?Math.min(1,f.p/inn):1,out?Math.min(1,(1-f.p)/out):1))','easeMix(Math.min(inn?Math.min(1,f.p/inn):1,out?Math.min(1,(1-f.p)/out):1))')
 s=s.replace('sc*=1+Math.max(60/W,34/H)+.04','sc*=1+Math.max(60/W,34/H)+.04').replace('if(tw<=0)continue','if(tw<=0)continue').replace('tw*tw','tw*tw')
 s=s.replace(' S.t=0;render();await sleep(400);render();\n if(!rec)return;',""" S.t=0;const session=rec,limit=performance.now()+6000;
 while(rec===session&&render()===false){
  if(performance.now()>limit){stopRec(true);say('Frame awal belum siap.');return}
  await sleep(30)
 }
 if(rec!==session)return;""")
 s=s.replace(" if(!S.clips.length||total()<.1)", " if(S.clips.some(c=>c.type==='media'&&(!media[c.src]||media[c.src].el.error)))return say('Hubungkan kembali media sebelum ekspor.')\n if(!S.clips.length||total()<.1)")
 s=s.replace("const dt=Math.min(.1,(now-last)/1000);last=now;", "now=performance.now();const dt=Math.max(0,(now-last)/1000);last=now;").replace("previewEnd=null;playing=p;", "previewEnd=null;if(p)last=performance.now();playing=p;")
 s=s.replace('[title="${esc(lbl)}" data-id=','[data-id=').replace(".25,4);const m=media", ".25,3);const m=media")
 s=s.replace("if(sel)insp();","if(sel&&!playing)insp();")
 s=s.replace("...(dest?dest.stream.getAudioTracks():[])", "...(dest&&S.clips.some(isAV)?dest.stream.getAudioTracks():[])")
 s=s.replace("rec={r,vs,cancel:false","rec={r,vs,expected:total(),cancel:false")
 s=s.replace("r.start(500);setPlay(true);", """r.start()
 vs.getVideoTracks()[0].requestFrame?.()
 setPlay(true);""")
 s=s.replace("offerOutput(blob,name,ext)","offerOutput(blob,name,ext,R.expected)")
 s=s.replace('vs.getVideoTracks()[0].requestFrame?.()',"""vs.getVideoTracks()[0].requestFrame?.()
 // A backgrounded or slow preview must not extend a real-time recording.
 session.deadline=setTimeout(()=>{
  if(rec===session&&!session.stopping){
   S.t=Math.max(0,session.expected-.00001)
   setPlay(false)
  }
 },session.expected*1000)""")
 s=s.replace("rec.stopping=true;rec.cancel=cancel;","rec.stopping=true;rec.cancel=cancel;clearTimeout(rec.deadline);")
 return s
