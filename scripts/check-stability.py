"""Exercise compiled preview and offline paths using local synthetic media."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

TEST = """
window.stability=async()=>{
 const check=(v,msg)=>{if(!v)throw Error(msg)}
 S.ar='16:9';S.t=.25;S.tracks=[{m:false},{m:false}];S.master=1
 const src=document.createElement('canvas');src.width=320;src.height=180
 const g=src.getContext('2d')
 async function image(id,color,width){
  g.clearRect(0,0,320,180);g.fillStyle=color;g.fillRect(0,0,width,180)
  const el=new Image();el.src=src.toDataURL();await el.decode()
  media[id]={kind:'img',el}
 }
 await image('m1','red',320);await image('m2','white',80)
 const a={type:'media',src:'m1',id:'c1',start:0,in:0,dur:1,track:1,frozen:true}
 const b={...a,src:'m2',id:'c2',track:0}
 S.clips=[a,b]
 for(const mode of ['pause','play','export']){
  playing=mode==='play';rec=mode==='export'?{offline:true}:null
  render(true)
  const rgb=x=>ctx.getImageData(x,H/2,1,1).data.slice(0,3).join()
  check(rgb(W/2)==='255,0,0'&&rgb(W/8)==='255,255,255','Alpha '+mode)
 }
 rec=null;playing=false
 const box=mbox(a,S.t)
 const ref=document.createElement('canvas');ref.width=W;ref.height=H
 const rg=ref.getContext('2d')
 for(const mask of ['mirror','linear'])for(const mf of [.01,.32]){
  const c={...a,mask,mf,mr:17,mx:.07},d=maskGeometry(c,box,S.t)
  rg.clearRect(0,0,W,H);rg.save();rg.filter='blur('+d.f+'px)';traceMask(rg,c,d);rg.fill();rg.restore()
  const matte=featherMatte(c,d)
  check(matte===featherMatte(c,d),'Matte cache miss')
  const actual=matte.getContext('2d').getImageData(0,0,W,H).data
  const expected=rg.getImageData(0,0,W,H).data
  for(let i=3;i<expected.length;i+=4)if(Math.abs(expected[i]-actual[i])>1)throw Error(mask+' edge '+mf)
 }
 const c={...a,track:0,src:'m3',vol:1}
 const sound=new AudioBuffer({numberOfChannels:2,length:48000,sampleRate:48000})
 for(const n of [0,1]){const ch=sound.getChannelData(n);ch.fill(.1,0,24000);ch.fill(.3,24000)}
 const el={readyState:4,paused:true,duration:1,currentTime:.25,playbackRate:1}
 media.m3={kind:'aud',el};mInfo.m3={kind:'aud',key:'qa',dur:1}
 localFiles.qa=new Blob();stemCache.set('qa',sound);S.clips=[c]
 const job={expected:1,check(){}}
 const mix=async()=> (await offlineMix(job)).getChannelData(0)[12000]
 const original=setVol
 let level
 setVol=(m,v)=>{level=v}
 for(const gain of [-12,0,6]){
  c.gainDb=gain;syncPlayers([c],.25)
  check(Math.abs(level-10**(gain/20))<1e-6&&Math.abs(level*.1-await mix())<1e-6,'Gain '+gain)
 }
 c.keys={vol:[[0,0,'linear'],[1,1,'linear']]};c.fadeIn=.5;syncPlayers([c],.25)
 check(Math.abs(level*.1-await mix())<1e-6,'Fade and volume keys')
 delete c.keys;delete c.fadeIn;setVol=original;c.gainDb=0;c.joinMs=30
 for(const rev of [false,true,false]){
  c.rev=rev;await prepareStem()
  const preview=stem.buffer.getChannelData(0)[12000]
  check(Math.abs(preview-(rev?.3:.1))<1e-6&&Math.abs(preview-await mix())<1e-6,'Reverse '+rev)
 }
 delete media.m3;S.clips=[a,b]
 $('format').value=[...$('format').options].find(o=>o.value.startsWith('video/webm')).value
 $('rate').value=24;$('resolution').value=720
 let inputs=0,outputs=0
 const encoder=fixedFrameExport
 fixedFrameExport=async type=>{inputs++;return encoder(type)}
 offerOutput=blob=>{check(blob.size>0,'Empty output');outputs++}
 await Promise.all([exportVideo(),exportVideo()])
 check(inputs===1&&outputs===1&&!finishPending&&!rec,'Concurrent export')
 fixedFrameExport=async()=>{throw Error('injected')}
 try{await exportVideo()}catch(e){check(e.message==='injected','Unexpected failure')}
 check(!finishPending&&!rec,'Failed export locked')
 fixedFrameExport=encoder
 await exportVideo()
 check(outputs===2&&!finishPending&&!rec,'Retry failed')
 return 'Alpha, mask edges, gain, fades, keyframes, reverse, duplicate export and retry passed'
}
"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--disable-gpu'])
    page=browser.new_page()
    html=Path('editor.html').read_text().replace('\nstart()\n}',TEST+'\n}')
    page.route('**/*',lambda r:r.fulfill(body=html,content_type='text/html'))
    page.route('**/noise-worklet.js',lambda r:r.fulfill(path='noise-worklet.js',content_type='text/javascript'))
    page.goto('https://studio.test/')
    print(page.evaluate('stability()'))
    browser.close()
