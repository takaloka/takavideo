"""What the AI composes must be what the editor draws, in Google Chrome.
Prerequisites: python3 compile.py, node, ffmpeg, Playwright and Google Chrome.
Usage: python3 scripts/check-compose.py [folder for the pictures]"""
import base64, http.server, json, os, subprocess, sys, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

TMP = tempfile.TemporaryDirectory()
M = Path(TMP.name)
END = '\nstart()\n}'
HTML = Path('editor.html').read_text()
assert HTML.count(END) == 1
HTML = HTML.replace(END, "\nwindow.run=async code=>eval('(async()=>{'+code+'})()')\n}")
def ff(*a): subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *map(str, a)], check=True)
H264 = ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-g', '15', '-an']
# The speaker is red on the left and green on the right; the footage is blue.
ff('-f', 'lavfi', '-i', 'color=red:size=640x360:rate=30:duration=12', '-vf', 'drawbox=x=320:w=320:h=360:color=lime:t=fill', *H264, M / 'm1.mp4')
ff('-f', 'lavfi', '-i', 'color=blue:size=640x360:rate=30:duration=12', *H264, M / 'm2.mp4')

# Compose through the real tool, not a hand-written project.
LAYERS = [
    {'ref': 'penuh', 'src': 'm2', 'time': 1, 'end': 3},
    {'ref': 'wajah', 'copy': 'c1', 'time': 1, 'end': 3, 'settings': {'mask': 'circle', 'ms': .5, 'zm': .5, 'x': .75, 'y': .5}},
    {'ref': 'geser', 'src': 'm2', 'time': 4, 'end': 6, 'settings': {'zm': .4}, 'keyframes': [
        {'property': 'x', 'time': 4, 'value': .25, 'easing': 'linear'}, {'property': 'x', 'time': 6, 'value': .75}]},
    {'ref': 'plat', 'text': 'MMMMMMMM', 'time': 6.5, 'end': 7.5, 'settings': {'col': '#ffffff', 'bg': '#ffffff', 'sz': .3, 'x': .5, 'y': .6}},
    {'ref': 'depan', 'copy': 'c1', 'time': 6.5, 'end': 7.5, 'settings': {'crop': {'r': .45}, 'mask': 'circle', 'ms': .5}},
    {'ref': 'dasar', 'src': 'm2', 'time': 7.6, 'end': 8},
    {'ref': 'kata', 'text': 'MMMMMMMM', 'time': 7.6, 'end': 8, 'settings': {'col': '#ffffff', 'bg': '#ffffff', 'sz': .3, 'x': .5, 'y': .6}},
    {'ref': 'kartu', 'src': 'm1', 'time': 7.6, 'end': 8, 'settings': {'zm': .4, 'x': .3, 'y': .5}},
    {'ref': 'pelat', 'src': 'm1', 'time': 7.6, 'end': 8, 'settings': {'mask': 'circle', 'ms': .01, 'mx': 1.5, 'my': 1.5, 'maskCol': '#ff0000', 'zm': .4, 'x': .75, 'y': .5}},
    {'src': 'm2', 'time': 8.2, 'end': 9.2},
    {'text': 'MMMMMM', 'time': 8.2, 'end': 9.2, 'settings': {'col': '#ffffff', 'bg': '#ffffff', 'sz': .15, 'x': .5, 'y': .55, 'rot': 90, 'shadow': 0}},
    {'src': 'm2', 'time': 9.4, 'end': 10.4},
    {'text': 'MMMMMM', 'time': 9.4, 'end': 10.4, 'settings': {'col': '#ffffff', 'bg': '#ffffff', 'sz': .3, 'x': .5, 'y': .6}, 'keyframes': [
        {'property': 'op', 'time': 9.6, 'value': 0, 'easing': 'linear'}, {'property': 'op', 'time': 9.8, 'value': 1}]},
    {'src': 'm2', 'time': 10.6, 'end': 11.8},
    {'time': 10.6, 'end': 11.8, 'graphic': {'v': 1, 'concept': 'bentuk', 'place': 'free', 'layers': [
        {'id': 'l1', 'shape': 'box', 'at': [-.5, 0], 'w': .3, 'h': .6, 'radius': .5, 'color': '#ff0000'},
        {'id': 'l2', 'shape': 'path', 'points': [[.2, -.8], [.9, -.8], [.9, .8]], 'fill': True, 'color': '#00ff00'}]}},
]
NODE = """
import app from './worker/index.js'
import {memoryBucket} from './local/bucket.mjs'
import {toolCaller} from './local/orchestra.mjs'
const env={BUCKET:memoryBucket(),STUDIO_LOCAL_USER:'uji'},v=n=>({name:n+'.mp4',key:n,kind:'vid',dur:12})
const project={ar:'16:9',markers:[],tracks:[{k:'video',m:false}],media:{m1:v('m1'),m2:v('m2')},clips:[{type:'media',id:'c1',src:'m1',name:'bicara',start:0,dur:12,in:0,track:0,vol:1}]}
await app.fetch(new Request('https://studio/project',{method:'POST',headers:{'x-studio':'1'},body:JSON.stringify({project,revision:'0'})}),env)
const call=toolCaller(env),read=async()=>JSON.parse((await call('read_timeline',{})).content[0].text)
const r=await call('edit_clips',{revision:(await read()).revision,steps:[{op:'compose',layers:JSON.parse(process.argv[1])}]})
if(r.isError)throw Error(r.content[0].text)
console.log(JSON.stringify((await read()).project))
"""
PROJECT = json.loads(subprocess.run(['node', '--input-type=module', '-e', NODE, json.dumps(LAYERS)], check=True, capture_output=True, text=True).stdout)


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        n = self.path.split('?')[0].split('/')[-1]
        if not n: body, kind = HTML.encode(), 'text/html; charset=utf-8'
        elif n in ('m1.mp4', 'm2.mp4'): body, kind = (M / n).read_bytes(), 'video/mp4'
        else: self.send_response(404); self.end_headers(); return
        self.send_response(200); self.send_header('Content-Type', kind); self.send_header('Content-Length', str(len(body))); self.end_headers()
        try: self.wfile.write(body)
        except OSError: pass
    do_POST = do_GET


LOAD = r"""
const p=%s;S.ar=p.ar;S.tracks=p.tracks;S.clips=p.clips;S.markers=[];Object.assign(mInfo,p.media);organize()
for(const id of ['m1','m2']){const f=new File([await(await fetch('/'+id+'.mp4')).blob()],id+'.mp4',{type:'video/mp4'}),url=URL.createObjectURL(f),el=document.createElement('video')
 el.muted=true;el.preload='auto';el.src=url;await new Promise(o=>{el.onloadeddata=o});media[id]={...p.media[id],el,url,file:f,w:640,h:360}}
return Object.keys(media).length
"""
# Draw until the picture settles, then sample points given as fractions.
LOOK = r"""
S.t=%s;const end=performance.now()+15000;while(render()===false){if(performance.now()>end)throw Error('no picture');await new Promise(o=>setTimeout(o,60))}
await new Promise(o=>setTimeout(o,300));render()
const g=document.createElement('canvas');g.width=W;g.height=H;const x=g.getContext('2d');x.drawImage(oc.canvas,0,0)
return {url:g.toDataURL('image/jpeg'),dots:%s.map(([a,b])=>[...x.getImageData(a*W|0,b*H|0,1,1).data].slice(0,3))}
"""
def colour(v):
    r, g, b = v
    return 'red' if r > 180 and g < 90 else 'green' if g > 180 and r < 90 else 'blue' if b > 180 and r < 90 and g < 90 else 'white' if min(v) > 180 else str(v)


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
out = Path(sys.argv[1]) if len(sys.argv) > 1 else None
if out: out.mkdir(parents=True, exist_ok=True)
code = 1
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome')
        page = browser.new_page(); page.goto(f'http://127.0.0.1:{server.server_port}/')
        run = lambda c: page.evaluate('c=>run(c)', c)
        assert run(LOAD % json.dumps(PROJECT)) == 2
        for name, t, spots in [
            ('before the layers the speaker is untouched', .5, {(.25, .5): 'red', (.75, .5): 'green'}),
            ('footage fills the frame with the speaker in a round window', 2, {(.1, .5): 'blue', (.72, .5): 'red', (.78, .5): 'green', (.55, .3): 'blue'}),
            ('a card starts on the left over the speaker', 4.05, {(.25, .5): 'blue', (.75, .5): 'green', (.02, .5): 'red'}),
            ('and has moved to the right', 5.95, {(.75, .5): 'blue', (.25, .5): 'red'}),
            ('after the layers the speaker is back', 6.2, {(.25, .5): 'red', (.75, .5): 'green'}),
            ('words pass behind a copy of the speaker', 7, {(.27, .5): 'red', (.75, .5): 'white', (.05, .5): 'white', (.75, .1): 'green'}),
            ('words pass behind plain footage placed over them', 7.8, {(.2, .5): 'red', (.4, .5): 'green', (.52, .5): 'white', (.75, .5): 'red', (.75, .1): 'blue'}),
            ('turned text stands upright', 8.7, {(.5, .15): 'white', (.5, .85): 'white', (.3, .5): 'blue', (.7, .5): 'blue'}),
            ('text is invisible before its fade', 9.5, {(.2, .5): 'blue', (.5, .52): 'blue'}),
            ('and solid after it', 10, {(.1, .5): 'white'}),
            ('solid shapes sit where the frame says', 11.2, {(.25, .5): 'red', (.12, .22): 'blue', (.38, .5): 'red', (.42, .5): 'blue', (.9, .3): 'green', (.62, .7): 'blue'}),
        ]:
            r = run(LOOK % (t, json.dumps(list(spots))))
            if out: (out / f'{t}.jpg').write_bytes(base64.b64decode(r['url'].split(',')[1]))
            got = [colour(d) for d in r['dots']]
            assert got == list(spots.values()), f'{name}: {got} instead of {list(spots.values())}'
            print('passed:', name, flush=True)
        w = run('''const b=x=>{const c={type:'text',name:'MMMM',start:0,dur:9,sz:.1,x:.5,y:.4,...x},b=tbox(c);return [b.r-b.l,b.b-b.t]}
return {plain:b({}),wide:b({spacing:.3}),thin:b({weight:100}),lines:b({name:'MMMM\\nMM'}),loose:b({name:'MMMM\\nMM',leading:2})}''')
        fs = 72
        assert abs(w['wide'][0] - w['plain'][0] - 3 * .3 * fs) < 3, ('spacing', w)
        assert w['thin'][0] < w['plain'][0] - 2, ('weight', w)
        assert abs(w['lines'][0] - w['plain'][0]) < 1 and abs(w['lines'][1] - w['plain'][1] - 1.1 * fs) < 2, ('lines', w)
        assert abs(w['loose'][1] - w['plain'][1] - 2 * fs) < 2, ('leading', w)
        print('passed: weight, spacing, line breaks and leading change the setting', flush=True)
    code = 0
except Exception as e: print('FAILED:', e, flush=True)
finally: sys.stdout.flush(); TMP.cleanup(); os._exit(code)
