from patch import Src

# Route that serves recognition.js to the transcription worker. The client and
# the server must agree on it, so compile.py asserts server.js uses the same path.
RECOGNITION_PATH='/recognition.js'

def integrate(s):
 s=Src(s)
 s=s.replace('function tbox(c){',open('kinetic.js').read()+'\nfunction tbox(c){')
 s=s.replace(".map(c=>c.ff||'biasa')",".flatMap(c=>c.motion?motionFonts(c):[c.ff||'biasa'])")
 # panel.html no longer carries its own ev-pop class on the speech dialog, so the
 # duplicate-attribute cleanup that used to run here has nothing left to fix.
 s.require('<dialog class="ev-pop" id="speechPanel"')
 import json
 # recognition.js is no longer inlined as a blob: worker body. The server serves
 # it at RECOGNITION_PATH with a policy scoped to transcription.
 speech=open('speech.js').read().replace('RECOGNITION_URL',json.dumps(RECOGNITION_PATH))
 s=s.replace('function openProject(){',speech+'\nfunction openProject(){').replace("if(b.id==='openBin')","if(b.id==='openSpeech'){openSpeech();return}if(b.id==='openBin')")
 s=s.replace("a=own?1:(playing||rec)","a=own||c.autoCaption?1:(playing||rec)").replace("oc.fillText(c.name,0,0);","if(c.autoCaption){oc.lineJoin='round';oc.strokeStyle='#000b';oc.lineWidth=b.fs*.12;oc.strokeText(c.name,0,0,W*.88);oc.fillText(c.name,0,0,W*.88)}else oc.fillText(c.name,0,0);")
 s=s.replace('function start(d){',open('bridge.js').read()+'\nfunction start(d){')
 s=s.replace('function start(d){',open('choices.js').read()+'\nfunction start(d){')
 s=s.replace('const fmt=t=>{const f=Math.round(t*FPS),s=Math.floor(f/FPS);return[Math.floor(s/60),s%60,f%FPS]', 'const fmt=(t,fps=FPS)=>{const f=Math.round(t*fps),s=Math.floor(f/fps);return[Math.floor(s/60),s%60,f%fps]')
 s=s.replace('function start(d){',open('result.js').read()+'\nfunction start(d){')
 s=s.replace("if(rec||aiBusy||loading)return;", "if(rec||aiBusy||loading||writingFile||finishPending)return;")
 s=s.replace("if(rec||loading||ready&&project()!==baseline)", "if(rec||writingFile||loading||ready&&project()!==baseline)")
 from mixpatch import audio
 s=Src(audio(s))
 return s
