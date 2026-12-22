"""Regression check for text focus and sequential reads across a continuous split."""
import os
from pathlib import Path
import subprocess
import tempfile
from playwright.sync_api import sync_playwright

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    video = Path(tmp) / 'cut.mp4'
    subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','testsrc2=size=320x180:rate=24:duration=2',
                    '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:v','libvpx-vp9','-threads','2','-speed','6',str(video)],check=True)
    untagged = Path(tmp) / 'untagged.mp4'
    subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','testsrc2=size=320x180:rate=24:duration=1',
                    '-c:v','libvpx-vp9','-threads','2','-speed','6',str(untagged)],check=True)
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=['--disable-gpu'])
    page = browser.new_page()
    html = Path('editor.html').read_text().replace('\nstart()\n}', """
 ready=true;loading=false;window.calls=[]
 togglePlayback=()=>calls.push('play');del=()=>calls.push('delete')
 window.verifyCut=async()=>{
  const file=await (await fetch('/cut.mp4')).blob()
  const el=document.createElement('video'),url=URL.createObjectURL(file)
  el.src=url;await new Promise((ok,no)=>{el.onloadeddata=ok;el.onerror=no})
  media.m1={kind:'vid',url,el,dur:el.duration}
  localFiles.first=file;mInfo.m1={name:'test.mp4',key:'first',kind:'vid',dur:el.duration}
  S.ar='16:9';sizeCanvas(320,180)
  S.clips=[0,1].map(i=>({id:'c'+i,type:'media',src:'m1',track:0,in:i,start:i,dur:1,
    mask:'linear',mf:.25,tr:{n:'Cross Dissolve',d:.4}}))
  S.t=.25
  const ix=await mp4Index(file);if(!await videoReaderSupported(ix))throw Error("Unsupported "+ix.codec)
  const unknown=await mp4Index(await (await fetch('/untagged.mp4')).blob())
  if(await videoReaderSupported(unknown))throw Error('Expected original player for untagged VP9')
  const result=await exportFrameCheck([.52,.93,1.02,1.13,1.55])
  if(S.t!==.25||rec||exportFrames)throw Error('Diagnostic did not restore the playhead')
  return result
 }
}""")
    page.route('**/*',lambda r:r.fulfill(path=untagged if 'untagged' in r.request.url else video,content_type='video/mp4') if r.request.url.endswith('.mp4') else r.fulfill(body=html,content_type='text/html'))
    page.goto('https://studio.test/')
    page.evaluate("""document.body.insertAdjacentHTML('beforeend','<textarea id=sample></textarea><div contenteditable=true id=sample2></div>')""")
    for sel in ['#sample','#sample2']:
        page.focus(sel)
        page.keyboard.type('Tes teks!')
        page.keyboard.press('Backspace')
        assert page.eval_on_selector(sel,'x=>x.value||x.innerText')=='Tes teks'
    assert page.evaluate('calls')==[]
    page.evaluate('document.activeElement.blur()')
    page.keyboard.press('Space')
    assert page.evaluate('calls')==['play']
    print('Text input and timeline shortcuts passed',flush=True)
    result=page.evaluate('verifyCut()')
    print(result)
    assert len(result)==5 and all(row['mean']<3 for row in result)
    assert all(len(row['used'])==2 for row in result[1:4])
    assert result[-1]['moved']>0
    browser.close()
