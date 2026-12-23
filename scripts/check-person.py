"""Something between a speaker and the room, in Google Chrome.
Prerequisites: python3 compile.py, node, ffmpeg, Playwright and Google Chrome.
Usage: python3 scripts/check-person.py
       python3 scripts/check-person.py VIDEO START SECONDS OUT   (the real model on a real shot)
Without a video, a stand-in worker calls the left half of every frame a person,
so what is checked is timing, placement, export and storage, not the model."""
import base64, http.server, json, os, re, subprocess, sys, tempfile, threading, time
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, 'artifact')

TMP = tempfile.TemporaryDirectory(); M = Path(TMP.name)
REAL = len(sys.argv) > 1
END = '\nstart()\n}'
HTML = Path('editor.html').read_text()
assert HTML.count(END) == 1
HTML = HTML.replace(END, "\nwindow.run=async code=>eval('(async()=>{'+code+'})()')\n}")
MATH = Path('personMath.js').read_text()
def ff(*a): subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *map(str, a)], check=True)
H264 = ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-g', '15', '-an']
FILES = {}
if REAL:
    from person_files import person_files
    OUT = Path(sys.argv[4]); OUT.mkdir(parents=True, exist_ok=True)
    ff('-ss', sys.argv[2], '-t', sys.argv[3], '-i', sys.argv[1], '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p', '-c:a', 'aac', M / 'm1.mp4')
    WORKER = MATH + Path('person-worker.js').read_text()
    for name, (url, path) in person_files().items():
        WORKER = WORKER.replace(url, './' + name); FILES[name] = path.read_bytes()
else:
    ff('-f', 'lavfi', '-i', 'color=red:size=640x360:rate=30:duration=4', '-vf', 'drawbox=x=320:w=320:h=360:color=lime:t=fill', *H264, M / 'm1.mp4')
    WORKER = MATH + """
onmessage=({data:{id,bitmap}})=>{const w=bitmap.width,h=bitmap.height,a=new Uint8Array(w*h)
 for(let i=0;i<a.length;i++)a[i]=i%w<w/2?15:0
 self.n=(self.n||0)+1;const row=packMatte(a);if(self.broken||location.search)postMessage({id,error:'rusak'});else postMessage({id,w,h,row})}"""
FILES |= {'m1.mp4': (M / 'm1.mp4').read_bytes(), 'person-worker.js': WORKER.encode()}
TYPES = {'js': 'text/javascript', 'mjs': 'text/javascript', 'wasm': 'application/wasm', 'mp4': 'video/mp4'}
CSP = "default-src 'none'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval'; connect-src 'self'"


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        n = self.path.split('?')[0].split('/')[-1]
        body = HTML.encode() if not n else FILES.get(n)
        if body is None: self.send_response(404); self.end_headers(); return
        self.send_response(200); self.send_header('Content-Type', TYPES.get(n.split('.')[-1], 'application/octet-stream') if n else 'text/html; charset=utf-8')
        if n == 'person-worker.js': self.send_header('Content-Security-Policy', CSP)
        self.send_header('Content-Length', str(len(body))); self.end_headers()
        try: self.wfile.write(body)
        except OSError: pass
    do_POST = do_GET


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
LOAD = r"""
const f=new File([await(await fetch('/m1.mp4')).blob()],'m1.mp4',{type:'video/mp4'}),url=URL.createObjectURL(f),el=document.createElement('video')
el.muted=true;el.preload='auto';el.src=url;await new Promise(o=>{el.onloadeddata=o})
mInfo.m1={name:'m1.mp4',key:'k1',kind:'vid',dur:el.duration,size:f.size};localFiles.k1=f;media.m1={...mInfo.m1,el,url,file:f}
const portrait=el.videoHeight>el.videoWidth;setAR(portrait?'9:16':'16:9')
S.tracks=[{k:'video',m:false},{k:'text',m:false},{k:'video',m:false}]
const d=Math.floor(el.duration*30-1)/30,base={type:'media',src:'m1',name:'m1',start:0,dur:d,in:0}
S.clips=[{...base,id:'c1',track:2,vol:1},{type:'text',id:'c2',name:TEXT,track:1,start:0,dur:d,layered:true,col:'#ffffff',bg:PLATE,ff:'anton',sz:SIZE,x:.5,y:Y},{...base,id:'c3',track:0,vol:0,person:true}]
ready=true;loading=false;baseline=project();render();return d
"""
def load(p, text='MMMMMMMMMM', plate="'#ffffff'", size=.4, y=.62):
    p.goto(f'http://127.0.0.1:{server.server_port}/'); p.wait_for_function('window.run')
    return p.evaluate('c=>run(c)', LOAD.replace('TEXT', json.dumps(text)).replace('PLATE', plate).replace('SIZE', str(size)).replace('Y}', f'{y}}}'))
DRAW = r"""
S.t=%s;const end=performance.now()+15000;while(render()===false){if(performance.now()>end)throw Error('no picture');await sleep(40)}
await sleep(250);render()
const g=document.createElement('canvas');g.width=W;g.height=H;const x=g.getContext('2d');x.drawImage(oc.canvas,0,0)
return {url:g.toDataURL('image/jpeg',.92),dots:%s.map(([a,b])=>[...x.getImageData(a*W|0,b*H|0,1,1).data].slice(0,3))}
"""
def colour(v):
    r, g, b = v
    return 'red' if r > 180 and g < 90 else 'green' if g > 180 and r < 90 else 'white' if min(v) > 180 else str(v)
READY = "await personReady(S.clips);matteViews.clear();return matteStore('k1').times.length"
bad = 0
def same(name, got, want):
    global bad
    ok = got == want; bad += not ok
    print(('ok   ' if ok else 'FAIL ') + name + ('' if ok else f': {got} instead of {want}'), flush=True)


with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', args=['--use-angle=metal']); ctx = b.new_context(viewport={'width': 1280, 'height': 800}, accept_downloads=True); p = ctx.new_page()
    errors = []; p.on('pageerror', lambda e: errors.append(str(e)))
    run = lambda code: p.evaluate('c=>run(c)', code)
    dots = lambda t, pts: [colour(v) for v in run(DRAW % (t, json.dumps(pts)))['dots']]
    L, R, TOP = (.2, .5), (.8, .5), (.2, .05)
    if REAL:
        d = load(p, os.environ.get('KATA', 'MULAI'), 'undefined', .3, float(os.environ.get('Y', '.56')))
        t = time.time(); n = run(READY); print(f'{n} mattes for {d:.1f} s of footage in {time.time() - t:.0f} s', run("return Math.round(matteStore('k1').rows.reduce((n,r)=>n+r.length,0)/1024)+' KB'"))
        for i in range(4):
            (OUT / f'{i}.jpg').write_bytes(base64.b64decode(run(DRAW % (d * (i + .5) / 4, '[]'))['url'].split(',')[1]))
        t = time.time(); run("$('format').value=[...$('format').options].find(o=>o.value.startsWith('video/mp4')).value;await exportVideo();for(let i=0;i<20&&!lastOutput;i++)await sleep(100);return 1")
        data = run("const b=new Uint8Array(await lastOutput.arrayBuffer());let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)")
        (OUT / 'hasil.mp4').write_bytes(base64.b64decode(data)); print(f'export {time.time() - t:.0f} s')
        speed = run("S.t=0;await sleep(300);requestAnimationFrame(loop);setPlay(true);await sleep(3000);const r=perfReport();setPlay(false);return r"); print('playback', {k: speed[k] for k in ('frames', 'renderP50', 'renderP95', 'gapP50', 'gapP95', 'hold')})
    else:
        load(p)
        same('until the people are found the layer stays out of the way', dots(1, [L, R]) if run('return !matteStore("k1").done.length') else ['white', 'white'], ['white', 'white'])
        n = run(READY)
        same('one matte per frame, shared by copies', n in (119, 120), True)
        same('words pass behind the person and over the room', dots(1, [L, R, TOP]), ['red', 'white', 'red'])
        run("S.clips[2].flip=true;return 1"); same('mirrored, the cut follows', dots(1, [L, R]), ['white', 'red'])
        run("delete S.clips[2].flip;S.clips[2].zm=.5;S.clips[2].x=.75;return 1"); same('moved and scaled, the cut follows', dots(1, [(.6, .5), (.9, .5), L]), ['red', 'white', 'white'])
        run("S.clips[2].zm=1;S.clips[2].x=.5;S.clips[2].rot=180;return 1"); same('turned, the cut follows', dots(1, [L, R]), ['white', 'red'])
        run("delete S.clips[2].rot;S.clips[2].crop={l:.3};return 1"); same('cropped, the cut stays in place', dots(1, [L, (.4, .5), R]), ['white', 'red', 'white'])
        run("delete S.clips[2].crop;S.clips[2].adj={ev:.01};S.clips[2].mask='rrect';S.clips[2].ms=2;return 1"); same('graded and masked, it is still cut out', dots(1, [L, R]), ['red', 'white'])
        run("delete S.clips[2].adj;delete S.clips[2].mask;delete S.clips[2].ms;return 1")
        run("S.clips[0].person='hide';S.held=S.clips;S.clips=[S.clips[0]];return 1"); same('the room without its people is filled from around them', dots(1, [(.05, .5), (.3, .5), (.48, .5), R]), ['green'] * 4)
        run("S.clips=S.held;delete S.held;delete S.clips[0].person;return 1")
        run("$('format').value=[...$('format').options].find(o=>o.value.startsWith('video/mp4')).value;await exportVideo();for(let i=0;i<20&&!lastOutput;i++)await sleep(100);return 1")
        data = run("const b=new Uint8Array(await lastOutput.arrayBuffer());let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)")
        (M / 'out.mp4').write_bytes(base64.b64decode(data))
        raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-ss', '2', '-i', M / 'out.mp4', '-frames:v', '1', '-vf', 'scale=100:100', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout
        same('the exported video shows the same', [colour(raw[(50 * 100 + x) * 3:(50 * 100 + x) * 3 + 3]) for x in (20, 80)], ['red', 'white'])
        load(p); run("S.clips.length;await personLoad('k1');return 1")
        same('after reopening nothing is computed again', run("return [matteCovers(matteStore('k1'),0,S.clips[2].dur),personSeq]"), [True, 0])
        run("await dropFile('k1');return 1"); same('removing the media removes its mattes', run("return !await fileDB(personKey('k1'))"), True)
        run("personWorker?.terminate();personWorker=null;mattes.clear();const W0=Worker;window.Worker=function(u){return new W0(u+'?rusak')};S.clips[2].person=true;return 1")
        same('a failure is said, not hidden', run("return personReady(S.clips).then(()=>'diam',e=>e.message)"), 'Orang belum bisa dipisahkan: rusak')
        same('and export stops instead of losing the person', run("lastOutput=null;await exportVideo();return !lastOutput"), True)
        run("sel='c3';insp();return 1")
        same('no page errors', errors, [])
    sys.stdout.flush(); os._exit(bool(bad))
