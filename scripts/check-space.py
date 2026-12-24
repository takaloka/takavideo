"""Tilt, depth and the camera, as really drawn in Google Chrome.
Prerequisites: python3 compile.py, ffmpeg, Playwright and Google Chrome.
Usage: python3 scripts/check-space.py [folder for the pictures]"""
import base64, http.server, json, os, subprocess, sys, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

TMP = tempfile.TemporaryDirectory(); M = Path(TMP.name)
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else None
if OUT: OUT.mkdir(parents=True, exist_ok=True)
END = '\nstart()\n}'
HTML = Path('editor.html').read_text()
assert HTML.count(END) == 1
HTML = HTML.replace(END, "\nwindow.run=async code=>eval('(async()=>{'+code+'})()')\n}")
def ff(*a): subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *map(str, a)], check=True)
H264 = ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-g', '15', '-an']
ff('-f', 'lavfi', '-i', 'color=red:size=640x360:rate=30:duration=4', '-vf', 'drawbox=x=320:w=320:h=360:color=lime:t=fill', *H264, M / 'm1.mp4')
ff('-f', 'lavfi', '-i', 'color=blue:size=640x360:rate=30:duration=4', *H264, M / 'm2.mp4')


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        n = self.path.split('?')[0].split('/')[-1]
        if n and n not in ('m1.mp4', 'm2.mp4'): self.send_response(404); self.end_headers(); return
        body = (M / n).read_bytes() if n else HTML.encode()
        self.send_response(200); self.send_header('Content-Type', 'video/mp4' if n else 'text/html; charset=utf-8'); self.send_header('Content-Length', str(len(body))); self.end_headers()
        try: self.wfile.write(body)
        except OSError: pass
    do_POST = do_GET


LOAD = r"""
setAR('16:9')
for(const id of ['m1','m2']){const f=new File([await(await fetch('/'+id+'.mp4')).blob()],id+'.mp4',{type:'video/mp4'}),url=URL.createObjectURL(f),el=document.createElement('video')
 el.muted=true;el.preload='auto';el.src=url;await new Promise(o=>{el.onloadeddata=o});mInfo[id]={name:id+'.mp4',key:id,kind:'vid',dur:4,size:f.size};localFiles[id]=f;media[id]={...mInfo[id],el,url,file:f}}
S.tracks=[0,1,2,3].map(()=>({k:'video',m:false}));ready=true;loading=false
window.vid=(id,src,track,x)=>({type:'media',id,src,name:id,start:0,dur:3,in:0,vol:0,track,...x})
window.cam=x=>({type:'fx',id:'c9',name:'Kamera',start:0,dur:3,track:3,...x})
// Draw, then read colours at points measured in pixels from the frame centre.
window.look=async(clips,points)=>{S.clips=clips;S.t=1;const end=performance.now()+12000
 for(let i=0;i<4;i++){while(render()===false){if(performance.now()>end)throw Error('no picture');await sleep(40)}await sleep(90)}
 render();const g=document.createElement('canvas');g.width=W;g.height=H;const x=g.getContext('2d');x.drawImage(oc.canvas,0,0);window.shot=g
 return points.map(([u,v])=>{const [r,gr,b]=x.getImageData(Math.round(W/2+u),Math.round(H/2+v),1,1).data;return r>180&&gr<90?'red':gr>180&&r<90?'green':b>180&&r<90&&gr<90?'blue':r>180&&gr>180&&b>180?'white':r+gr+b<40?'black':[r,gr,b].join()})}
// Where the maths says a point lands.
window.to=(l,c,u,v)=>{const m=spaceMatrix({cx:0,cy:0,z:0,rx:0,ry:0,...l},{x:0,y:0,z:0,rx:0,ry:0,...c},W,H),p=m.map(r=>r[0]*u+r[1]*v+r[2]);return [p[0]/p[2],p[1]/p[2]]}
return W+'x'+H
"""
bad = 0
def same(name, got, want):
    global bad
    ok = got == want; bad += not ok
    print(('ok   ' if ok else 'FAIL ') + name + ('' if ok else f': {got} instead of {want}'), flush=True)


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', args=['--use-angle=metal']); p = b.new_page(viewport={'width': 1280, 'height': 800})
    errors = []; p.on('pageerror', lambda e: errors.append(str(e)))
    p.goto(f'http://127.0.0.1:{server.server_port}/'); p.wait_for_function('window.run')
    run = lambda code: p.evaluate('c=>run(c)', code)
    def keep(name):
        if OUT: (OUT / (name + '.jpg')).write_bytes(base64.b64decode(run("return shot.toDataURL('image/jpeg',.92)").split(',')[1]))
    print(run(LOAD))
    same('depth alone changes nothing', run("return look([vid('c1','m1',1,{z:-2,zm:.5})],[[-310,0],[310,0],[-330,0],[330,0]])"), ['red', 'green', 'black', 'black'])
    # Just inside and just outside every corner of a tilted picture (640x360 in the frame).
    corners = "[[-1,-1],[1,-1],[-1,1],[1,1]].flatMap(([a,b])=>[to(L,{},a*310,b*170),to(L,{},a*332,b*192)])"
    for name, layer in (('turned aside', '{ry:55}'), ('leaning back', '{rx:50}'), ('both', '{rx:-35,ry:-40}')):
        same('a picture ' + name + ' stands where the maths says', run(f"const L={layer};return look([vid('c1','m1',1,{{zm:.5,...L}}),vid('c2','m2',2)],{corners})"), ['red', 'blue', 'green', 'blue'] * 2)
        keep(name.replace(' ', '-'))
    same('a mask turns with its picture', run("return look([vid('c1','m1',1,{ry:50,mask:'circle',ms:.5}),vid('c2','m2',2)],[to({ry:50},{},-150,0),to({ry:50},{},150,0),to({ry:50},{},-210,0),to({ry:50},{},210,0)])"), ['red', 'green', 'blue', 'blue'])
    same('the camera parts near from far', run("const C={x:128};return look([vid('c1','m2',1,{zm:.2,z:.5}),vid('c2','m1',2,{zm:1.6,z:-2}),cam({x:.6})],[to({z:.5},C,-110,0),to({z:.5},C,110,0),to({z:.5},C,-150,0),to({z:-2},C,40,200),to({z:-2},C,-40,200)])"), ['blue', 'blue', 'red', 'green', 'red'])
    keep('paralaks')
    same('what lay outside the frame comes into view', run("return look([vid('c1','m1',1,{zm:1.4}),cam({x:.6})],[[636,0],[636,350],[-636,-350]])"), ['green', 'green', 'red'])
    same('a layer the camera passed is gone', run("return look([vid('c1','m2',1,{z:.8}),vid('c2','m1',2),cam({z:.5})],[[-100,0],[100,0]])"), ['red', 'green'])
    text = "{type:'text',id:'c3',name:'MMMMMM',start:0,dur:3,track:0,col:'#ffffff',bg:'#ffffff',sz:.2,x:.5,y:.57,"
    same('text among the layers moves with the camera, text on top stays', run(f"const n=[];for(const layered of [true,false]){{await look([{text}layered}},vid('c2','m2',2,{{zm:2}}),cam({{x:.7}})],[]);const x=shot.getContext('2d'),d=x.getImageData(0,H/2|0,W,1).data;let a=W,z=0;for(let i=0;i<W;i++)if(d[i*4]>180){{a=Math.min(a,i);z=Math.max(z,i)}}n.push(Math.round(((a+z)/2-W/2)/50))}}return n"), [-5, 0])
    same('tilted text is drawn tilted', run(f"const n=[];await look([{text}ry:60}},vid('c2','m2',2)],[]);const x=shot.getContext('2d');for(const s of [-1,1]){{let k=0;const u=Math.round(W/2+s*W*.1),d=x.getImageData(u,0,1,H).data;for(let i=0;i<H;i++)if(d[i*4]>180)k++;n.push(k)}}return n[0]>n[1]*1.15&&n[1]>20"), True)
    keep('teks')
    run("window.five=[0,1,2,3].map(i=>vid('c'+(i+1),i%2?'m1':'m2',i,{zm:.6,x:.2+i*.2,ry:20+i*10,z:-i*.5,mask:'rrect'}));return look([...five,cam({x:.55})],[])")
    same('five tilted layers stay light enough to edit', run("const f=document.createElement('canvas');f.width=f.height=1;const g=f.getContext('2d',{willReadFrequently:true}),n=[];for(let i=0;i<30;i++){const a=performance.now();render();g.drawImage(cv,0,0,1,1);g.getImageData(0,0,1,1);n.push(performance.now()-a)}n.sort((a,b)=>a-b);window.ms=n[15];return n[15]<70"), True)
    print('     ', round(run('return ms'), 1), 'ms per frame')
    same('without WebGL it is flat, and says so', run("spaceGPU=null;const G=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,o){return k==='webgl2'?null:G.call(this,k,o)};const r=await look([vid('c1','m1',1,{zm:.5,ry:60})],[[-310,0],[310,0]]);HTMLCanvasElement.prototype.getContext=G;return [...r,/3D/.test(toast.textContent)]"), ['red', 'green', True])
    same('the panel offers space for a picture, text and the camera', run(f"const n=[];S.clips=[vid('c1','m1',1),{text}}},cam()];for(const id of ['c1','c3','c9']){{sel=id;insp();n.push(/Kedalaman|Mendekat/.test(propertyView.textContent))}}return n"), [True] * 3)
    same('no page errors', errors, [])
    sys.stdout.flush(); os._exit(bool(bad))
