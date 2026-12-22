"""Use synthetic video only. Requires ffmpeg, ffprobe, Chromium and Playwright."""
import base64, pathlib, sys, tempfile, subprocess, json, os
from playwright.sync_api import sync_playwright
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
 src=pathlib.Path(tmp)/"input.webm"
 subprocess.run(["ffmpeg","-loglevel","error","-f","lavfi","-i","testsrc2=size=640x360:rate=24:duration=2","-f","lavfi","-i","sine=frequency=440:duration=2","-c:v","libvpx","-deadline","realtime","-threads","2","-c:a","libopus",str(src)],check=True)
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--disable-gpu'])
 p=b.new_page()
 p.on('pageerror',lambda e:print('error',str(e)[:150],flush=True))
 p.on('console',lambda m:print(m.text[:190],flush=True))
 html=pathlib.Path('editor.html').read_text().replace('\nstart()\n}', '\nwindow.run=async code=>eval(code)\n}')
 p.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body=html))
 for script in ['noise-worker.js','noise-worklet.js']:
  p.route('**/'+script,lambda route:route.fulfill(path=pathlib.Path(route.request.url.split('/')[-1]),content_type='text/javascript'))
 p.goto('https://studio.test/')
 p.evaluate('v=>window.data=v',base64.b64encode(src.read_bytes()).decode())
 mp4=os.getenv('CHECK_MP4')=='1'
 p.evaluate('mp4=>window.targetType=mp4?"video/mp4":"video/webm"',mp4)
 for fps in sys.argv[1:] or [24,25,30]:
  data=p.evaluate('''fps=>run(`(async()=>{
   const f=new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],"qa.webm",{type:"video/webm"})
   const el=document.createElement('video'),url=URL.createObjectURL(f)
   el.src=url;await new Promise((ok,no)=>{el.onloadeddata=ok;el.onerror=no})
   media.m1={kind:"vid",url,el,dur:el.duration}
   localFiles.first=f;mInfo.m1={name:"qa.webm",key:"first",kind:"vid",dur:el.duration}
   S.ar="16:9";S.clips=[0,1].map(i=>({id:"c"+i,type:"media",src:"m1",track:0,in:i,start:i,dur:1,mask:'circle',mf:.15,tr:{n:"Cross Dissolve",d:.4}}))
   if(${fps}===25){
    Object.assign(S.clips[0],{nr:.6,rev:true,pan:-1})
    Object.assign(S.clips[1],{curve:{span:1,offset:0,points:[.5,1.5,.5,1.5,.5]},pan:1})
   }
   if(${fps}===30)Object.assign(S.clips[0],{sp:1.5,pan:-1})
   S.clips.push({type:"fx",track:1,id:"c3",name:"Dorong pelan",start:0,dur:2})
   $('rate').value=${fps};$('resolution').value=720
   let file
   offerOutput=b=>file=b
   $('format').value=[...$('format').options].find(o=>o.value.startsWith(targetType)).value
   await exportVideo();if(!file)throw Error("offline failed")
   return await new Promise(ok=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.readAsDataURL(file)})
  })()`)''',int(fps))
  out=pathlib.Path(tmp)/('out.mp4' if mp4 else 'out.webm')
  out.write_bytes(base64.b64decode(data))
  info=json.loads(subprocess.check_output(['ffprobe','-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames:format=duration','-of','json',str(out)]))
  counts={x['codec_name']:int(x['nb_read_frames']) for x in info['streams']}
  assert counts['h264' if mp4 else 'vp8']==2*int(fps) and counts.get('aac',counts.get('opus',0))>0,counts
  assert abs(float(info['format']['duration'])-2)<1/int(fps)
  if int(fps)==25:
   from array import array
   samples=array('f',subprocess.check_output(['ffmpeg','-v','error','-i',str(out),'-f','f32le','-ac','2','-ar','48000','-']))
   def rms(ch,sec):
    x=samples[2*(sec*48000+4800)+ch:2*(sec*48000+43200):2]
    return (sum(v*v for v in x)/len(x))**.5
   assert rms(0,0)>.005 and rms(0,0)>rms(1,0)*100
   assert rms(1,1)>.005 and rms(1,1)>rms(0,1)*100
   print("Exported stereo levels",[[rms(ch,i) for ch in (0,1)] for i in (0,1)])
  print(fps,counts)
 b.close()
