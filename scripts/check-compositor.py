"""Run after compile.py with Playwright and Chromium. Optional baseline HTML."""
import os
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright


def render_cases(browser, filename):
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    html = Path(filename).read_text()
    # Avoid project sync, network and user storage. Exercise production compositing.
    assert html.count("\nstart()\n}") == 1
    page.set_content(html.replace("\nstart()\n}", "\nwindow.checkPixels=async()=>{" + CASES + "}\n}"))
    result = page.evaluate("checkPixels()")
    page.close()
    assert not errors, errors
    return result


CASES = """
 const src=document.createElement('canvas')
 src.width=1280;src.height=720
 const g=src.getContext('2d'),grad=g.createLinearGradient(0,0,1250,700)
 grad.addColorStop(0,'red');grad.addColorStop(.5,'lime');grad.addColorStop(1,'blue')
 g.fillStyle=grad;g.fillRect(0,0,1280,720)
 const el=new Image();el.src=src.toDataURL();await el.decode()
 media.m1={kind:'img',el};S.t=1.9;S.ar='16:9'
 const a={type:'media',src:'m1',id:'c2',start:0,in:0,dur:2,track:0,frozen:true}
 const b={...a,id:'c3',start:2,flip:true}
 const hashes={}
 async function sample(name){
  if(render()===false)throw Error(name)
  const bytes=ctx.getImageData(0,0,W,H).data
  let h=2166136261
  for(const x of bytes)h=Math.imul(h^x,16777619)
  hashes[name]=(h>>>0).toString(16).padStart(8,'0')
 }
 for(const mask of Object.keys(MK))for(const invertMask of [false,true]){
  S.clips=[{...a,mask,mf:.32,mx:.07,mr:17,invertMask}]
  render()
  await sample(mask+'-'+invertMask)
 }
 for(const n of TR){
  S.clips=[{...a,tr:{n,d:.6}},b]
  for(const t of [1.9,2.1]){S.t=t;await sample(n+'-'+t)}
 }
 S.t=1.85
 for(const name of FX){
  S.clips=[a,{type:'fx',name,start:0,dur:4,track:1}]
  await sample(name)
 }
 S.clips=[{...a,ck:{c:'#00ff00',t:.25},mask:'circle',mf:.4,adj:{br:.1,ct:.15}}]
 await sample('chroma-and-mask')
 return hashes
"""
if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"), args=["--disable-gpu"])
        result = render_cases(browser, "editor.html")
        print(len(result), "render cases")
        if len(sys.argv) > 1:
            before = render_cases(browser, sys.argv[1])
            assert result == before, [k for k in result if before.get(k) != result[k]]
            print("All pixel checksums match")
        browser.close()
