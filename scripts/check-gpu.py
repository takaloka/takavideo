from playwright.sync_api import sync_playwright
from pathlib import Path
import os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 p=b.new_page()
 html=Path('editor.html').read_text().replace('\nstart()\n}', '\nwindow.run=async code=>eval(code)\n}')
 p.set_content(html)
 result=p.evaluate("""()=>run(`(()=>{
 sc.width=W;sc.height=H
 sx.fillStyle='#00ff00';sx.fillRect(0,0,W,H)
 sx.fillStyle='#ff0011';sx.fillRect(0,0,100,100)
 const draw=createGradeGPU();const ok=draw?draw(sc,null,[0,1,0,.11]):"no gl"
 const pixel=(x,y)=>[...sx.getImageData(x,y,1,1).data]
 const first=[ok,pixel(5,5),pixel(200,300)]
 renderGrade({ev:.2},0)
 return [first,pixel(5,5),pixel(200,300),!!createWheelGPU()]
 })()`)""")
 assert result[0]==[True,[255,0,17,255],[0,0,0,0]] and result[3],result
 assert result[1][2]>17 and result[2][3]==0,result
 print("WebGL grading, wheels compilation and chroma passed")
 comparison=p.evaluate("""()=>run(`(()=>{
 sizeCanvas(320,180);sc.width=W;sc.height=H
 const b={w:320,h:180,cx:160,cy:90}
 const c={mask:'circle',mf:.3,mx:.15,my:.1,wheels:{sh:{x:.03,y:.12},md:{x:.17,y:.1},hi:{l:.14}}}
 const grade={ev:.07,hi:.2}
 const init=()=>{sx.fillStyle='#638ebd';sx.fillRect(0,0,W,H)}
 const read=()=>{
  oc.fillStyle='black';oc.fillRect(0,0,W,H);oc.drawImage(sc,0,0)
  return oc.getImageData(0,0,W,H).data
 }
 let max=0
 for(const invertMask of [false,true]){
  c.invertMask=invertMask
  init();renderGrade(grade,0,c.wheels);applyMask(c,b,0)
  const ref=read()
  init();playing=true
  if(!compositeGrade(c,b,0,grade))throw Error('Fusion unavailable')
  playing=false
  const got=read()
  for(let i=0;i<ref.length;i++)max=Math.max(max,Math.abs(ref[i]-got[i]))
 }
 return max
 })()`)""")
 print("Combined pass max channel delta",comparison)
 assert comparison<=3
 b.close()
