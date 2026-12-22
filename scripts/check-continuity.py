"""Check real seeking and pixel continuity around source cuts with Chromium."""
import os
import subprocess
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

TEST = """
window.verify=async()=>{
 const el=document.createElement('video')
 el.muted=true
 const url=URL.createObjectURL(await (await fetch('/clip.webm')).blob())
 el.src=url
 await new Promise((ok,no)=>{el.onloadeddata=ok;el.onerror=no})
 media.m1={el,url,kind:'vid',dur:el.duration}
 S.ar='16:9';sizeCanvas(320,180);rec={offline:true}
 const a={type:'media',track:0,src:'m1',in:0,id:'c9',start:0,dur:1}
 const b={...a,start:1,in:1,id:'c10'}
 async function frame(time){
  S.t=time
  const limit=performance.now()+4000
  while(render(true)===false){
   if(performance.now()>limit)throw Error('Seek timeout')
   await sleep(5)
  }
  return ctx.getImageData(0,0,W,H).data
 }
 let delta=0,checks=0
 for(const time of [1.16,.82,.94,1,1.08,.86]){
  S.clips=[{...a,dur:2}]
  const expected=await frame(time)
  for(const n of ['Cross Dissolve','Wipe']){
   a.tr={n,d:.5};S.clips=[a,b]
   const pixels=await frame(time)
   if(playerFor(a)!==playerFor(b))throw Error('Unexpected decoder swap')
   // Ignore the single antialiased wipe edge by comparing interior regions.
   for(let i=0;i<expected.length;i+=4){
    const x=(i/4)%W
    if(n==='Wipe'&&x>4&&x<W-5)continue
    for(let j=0;j<3;j++)delta=Math.max(delta,Math.abs(expected[i+j]-pixels[i+j]))
   }
   checks++
  }
 }
 b.in=1.5
 for(const time of [.9,1.1,.92]){
  await frame(time)
  if(playerFor(a)===playerFor(b))throw Error('A trim shared the decoder')
  if(playerFor(a).el.currentTime>1||playerFor(b).el.currentTime<1.5)throw Error('Trim crossed')
 }
 return {checks,delta}
}
"""
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    clip=Path(tmp)/'clip.webm'
    subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','testsrc2=size=320x180:rate=24:duration=3','-c:v','libvpx','-deadline','realtime','-threads','2',str(clip)],check=True)
    html=Path('editor.html').read_text().replace('\nstart()\n}',TEST+'\n}')
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--disable-gpu'])
    page=browser.new_page()
    page.route('**/*',lambda route:route.fulfill(path=clip,content_type='video/webm') if route.request.url.endswith('clip.webm') else route.fulfill(status=200,body=html,content_type='text/html'))
    page.goto('https://studio.test/')
    result=page.evaluate('verify()')
    print(result)
    assert result['delta']<=2
    browser.close()
