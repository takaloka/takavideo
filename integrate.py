def integrate(s):
 s=s.replace('class="ev-pop" id="speechPanel" class="ev-pop"','class="ev-pop" id="speechPanel"')
 import json
 speech=open('speech.js').read().replace('WORKER_SOURCE',json.dumps(open('recognition.js').read()))
 s=s.replace('function openProject(){',speech+'\nfunction openProject(){').replace("if(b.id==='openBin')","if(b.id==='openSpeech'){openSpeech();return}if(b.id==='openBin')")
 s=s.replace("a=own?1:(playing||rec)","a=own||c.autoCaption?1:(playing||rec)").replace("oc.fillText(c.name,0,0);","if(c.autoCaption){oc.lineJoin='round';oc.strokeStyle='#000b';oc.lineWidth=b.fs*.12;oc.strokeText(c.name,0,0,W*.88);oc.fillText(c.name,0,0,W*.88)}else oc.fillText(c.name,0,0);")
 s=s.replace('function start(d){',open('bridge.js').read()+'\nfunction start(d){')
 s=s.replace('function start(d){',open('choices.js').read()+'\nfunction start(d){')
 s=s.replace('const fmt=t=>{const f=Math.round(t*FPS),s=Math.floor(f/FPS);return[Math.floor(s/60),s%60,f%FPS]', 'const fmt=(t,fps=FPS)=>{const f=Math.round(t*fps),s=Math.floor(f/fps);return[Math.floor(s/60),s%60,f%fps]')
 s=s.replace('function start(d){',open('result.js').read()+'\nfunction start(d){')
 s=s.replace("if(rec||aiBusy||loading)return;", "if(rec||aiBusy||loading||writingFile||finishPending)return;")
 s=s.replace("if(rec||loading||ready&&project()!==baseline)", "if(rec||writingFile||loading||ready&&project()!==baseline)")
 from mixpatch import audio
 s=audio(s)
 return s
