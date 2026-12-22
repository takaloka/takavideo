"""Run with a local high-resolution test clip, Chromium and Playwright."""
import os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
TEST = """
window.checkProxy=async()=>{
 const file=await (await fetch('/fixture')).blob()
 const el=document.createElement('video')
 const url=URL.createObjectURL(file)
 el.src=url
 await new Promise((ok,no)=>{el.onloadeddata=ok;el.onerror=no})
 console.log("Original",el.videoWidth,el.videoHeight,el.duration)
 if(!el.videoWidth){
  try{await loadFile('m1',file,'vid')}catch(err){
   if(err.noPicture&&!media.m1)return 'unsupported video rejected'
  }
  throw Error('Audio-only decode accepted as video')
 }
 const original=media.m1={el,kind:'vid',url,dur:el.duration}
 const c={id:'c1',src:'m1',type:'media',start:0,in:0,dur:el.duration,track:0}
 S.clips=[c];S.ar='16:9'
 scheduleProxy('m1',file)
 const deadline=performance.now()+60000
 while(proxyRunning&&performance.now()<deadline)await sleep(100)
 const p=proxies.get('m1')
 if(!p)throw Error('Proxy missing')
 playing=true
 if(playerFor(c)!==p)throw Error('Wrong preview')
 render()
 await sleep(250)
 if(p.el.paused||!el.paused)throw Error('Proxy playback failed')
 playing=false;render()
 if(!p.el.paused)throw Error('Proxy did not pause')
 playing=true
 rec={offline:true}
 if(playerFor(c)!==original)throw Error('Wrong export')
 rec=null;playing=false
 if(playerFor(c)!==original)throw Error('Wrong paused frame')
 const ctx=new OfflineAudioContext(2,1,48000)
 const src=await ctx.decodeAudioData(await file.arrayBuffer())
 const decoded=await ctx.decodeAudioData(await (await fetch(p.url)).arrayBuffer())
 const onset=b=>b.getChannelData(0).findIndex(x=>Math.abs(x)>.02)
 const delay=(onset(decoded)-onset(src))/48000
 if(Math.abs(delay)>.04)throw Error('Proxy audio shifted '+delay)
 const clip={...c,mask:'circle',mf:.2}
 S.clips=[clip];render();await sleep(100);render()
 const cache=renderedLayers.get(c.id)
 if(!cache)throw Error('No cached layer')
 const key=cache.key
 render()
 if(cache!==renderedLayers.get(c.id))throw Error('Cache miss')
 clip.mx=.2;render()
 if(renderedLayers.get(c.id)?.key===key)throw Error('Stale mask')
 console.log('Audio onset delta in seconds',delay)
 const info=[el.videoWidth,el.videoHeight,p.el.videoWidth,p.el.videoHeight,el.duration,p.el.duration,decoded.duration]
 discardProxy('m1')
 if(proxies.size||proxyJobs.size)throw Error('Cleanup failed')
 return info
}
"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=["--disable-gpu"])
    page=browser.new_page()
    page.on("pageerror",lambda e:print(str(e)[:180]))
    page.on('console',lambda msg:print(msg.text[:180]))
    html=Path('editor.html').read_text().replace('\nstart()\n}',TEST+'\n}').replace('catch{/* Unsupported decoders','catch(err){console.log(err);/* Unsupported decoders')
    def respond(route):
        name=route.request.url.split('/')[-1]
        if name in ('proxy-worker.js','mediabunny.mjs'):
            route.fulfill(path=Path(('vendor/' if name.endswith('.mjs') else '')+name),content_type='text/javascript',headers={'Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'none'"})
        elif name=='fixture':
            route.fulfill(path=Path(sys.argv[1]))
        else:
            route.fulfill(body=html,status=200,content_type='text/html')
    page.route('**/*',respond)
    page.goto('https://studio.test/')
    info=page.evaluate('checkProxy()')
    print(info)
    if '--unsupported' in sys.argv: assert info=='unsupported video rejected'
    else: assert max(info[2:4])<=960 and abs(info[4]-info[6])<.1
    browser.close()
