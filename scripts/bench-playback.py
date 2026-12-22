"""Stress Chromium playback. Prerequisites: ffmpeg, playwright and Chromium."""
import base64
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from playwright.sync_api import sync_playwright

BENCH = """(async()=>{
 const video=document.createElement('video')
 video.muted=true
 const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:'video/webm'}))
 video.src=url;await new Promise((ok,no)=>{video.onloadeddata=ok;video.onerror=no})
 media.m1={kind:'vid',el:video,url,dur:6}
 S.ar='16:9'
 S.clips=Array.from({length:10},(_,i)=>({id:'c'+(i+1),type:'media',track:0,src:'m1',start:i*.5,in:i*.5,dur:.5,mask:'circle',mf:.45,tr:{n:'Larut kabur',d:.4}}))
 S.clips.push({type:'fx',name:'Kabut',start:0,dur:5,track:1})
 let peak=0,late=0,draws=0,times=[],widths=new Set(),prev=0
 playing=true
 const start=performance.now()
 while(S.t<4.95){
 await new Promise(requestAnimationFrame)
 S.t=(performance.now()-start)/1000
 const dt=S.t-prev;prev=S.t;times.push(dt)
 if(typeof samplePreview==='function')samplePreview(dt)
 if(render()===false)late++;else draws++
 peak=Math.max(peak,players.size);widths.add(W)
 }
 playing=false;S.t=0
 for(let i=0;i<50&&render()===false;i++)await new Promise(r=>setTimeout(r,10))
 return {draws,late,peak,widths:[...widths],paused:W,p95:times.sort((a,b)=>a-b)[Math.floor(times.length*.95)]}
})()"""

def measure(browser, path, data):
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    html = Path(path).read_text()
    assert html.count("\nstart()\n}") == 1
    hook = "\nwindow.measure=async data=>" + BENCH + "\n}"
    page.set_content(html.replace("\nstart()\n}", hook))
    result = page.evaluate("data=>measure(data)", data)
    page.close()
    assert not errors, errors
    return result

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    src = Path(tmp) / "test.webm"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i",
                    "testsrc2=size=640x360:rate=24:duration=6", "-c:v", "libvpx",
                    "-deadline", "realtime", "-cpu-used", "8", "-threads", "3", str(src)], check=True)
    data = base64.b64encode(src.read_bytes()).decode()
    chromium = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"), args=["--disable-gpu"])
    for filename in sys.argv[1:] or ["editor.html"]:
        print(filename, measure(chromium, filename, data))
    chromium.close()
