"""Export and preview must agree: sound, timing, picture and memory, in Google Chrome.
Prerequisites: python3 compile.py, ffmpeg, Playwright and Google Chrome.
Usage: python3 scripts/check-render.py [part of a check name]
SHARD=1/3 runs every third check, so several can run side by side."""
import base64, http.server, json, os, subprocess, sys, tempfile, threading
from array import array
from pathlib import Path
from playwright.sync_api import sync_playwright

TMP = tempfile.TemporaryDirectory()
M = Path(TMP.name)
END = '\nstart()\n}'
HTML = Path('editor.html').read_text()
assert HTML.count(END) == 1
HTML = HTML.replace(END, "\nwindow.run=async code=>eval('(async()=>{'+code+'})()')\n}").replace('const say=', 'let say=', 1)


def ff(*a): subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *map(str, a)], check=True)
PIC = ['-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=%s']
H264 = ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p']
def pic(d): return [a % d if '%s' in a else a for a in PIC]
def tone(d, extra=''): return ['-f', 'lavfi', '-i', f'sine=frequency=440:duration={d}:sample_rate=48000{extra}']
MAKE = {
    'short.mp4': lambda o: ff(*pic(4), *tone(3.5), *H264, '-c:a', 'aac', o),
    'silent.mp4': lambda o: ff(*pic(4), *H264, '-an', o),
    'late.mp4': lambda o: ff(*pic(4), '-itsoffset', '0.5', *tone(3.5), '-map', '0:v', '-map', '1:a', *H264, '-c:a', 'aac', o),
    'late.webm': lambda o: ff(*pic(4), '-itsoffset', '0.5', *tone(3.5), '-map', '0:v', '-map', '1:a', '-c:v', 'libvpx', '-deadline', 'realtime', '-c:a', 'libopus', o),
    'vlate.mp4': lambda o: ff('-itsoffset', '0.5', *pic(4), *tone(4.5), '-map', '0:v', '-map', '1:a', *H264, '-c:a', 'aac', o),
    'gop.mp4': lambda o: ff('-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30:duration=12', *H264, '-g', '600', '-an', o),
    'long.mp4': lambda o: ff('-f', 'lavfi', '-i', 'color=c=gray:size=160x90:rate=5:duration=730', '-f', 'lavfi', '-i', "aevalsrc='if(gte(t,700.5),.3*sin(2764*t),0)':d=730:s=48000", *H264, '-c:a', 'aac', '-b:a', '64k', o),
    'pulse.wav': lambda o: ff('-f', 'lavfi', '-i', "aevalsrc='if(between(t,1,1.01),.6*sin(6283*t),0)|if(between(t,1,1.01),.6*sin(6283*t),0)':d=2:s=48000", o),
    'mono.wav': lambda o: ff(*tone(4), '-ac', '1', o),
}


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        n = self.path.split('?')[0].split('/')[-1]
        kind = 'text/javascript' if n.endswith(('.js', '.mjs')) else 'audio/wav' if n.endswith('.wav') else 'video/webm' if n.endswith('.webm') else 'video/mp4'
        if not n: body, kind = HTML.encode(), 'text/html; charset=utf-8'
        elif n in MAKE: body = (M / n).read_bytes()
        elif n in ('noise-worker.js', 'noise-worklet.js'): body = Path(n).read_bytes()
        elif n == 'mediabunny.mjs': body = Path('vendor/mediabunny.mjs').read_bytes()
        else: self.send_response(404); self.end_headers(); return
        self.send_response(200); self.send_header('Content-Type', kind); self.send_header('Content-Length', str(len(body))); self.end_headers()
        try: self.wfile.write(body)
        except OSError: pass
    do_POST = do_GET


HELP = r"""
const load=async(id,n,kind=n.endsWith('.wav')?'aud':'vid')=>{const b=await(await fetch('/'+n)).blob(),f=new File([b],n,{type:b.type}),el=document.createElement(kind==='aud'?'audio':'video'),url=URL.createObjectURL(f);el.preload='auto';el.src=url;await new Promise((ok,no)=>{el.onloadeddata=ok;el.onerror=no});media[id]={kind,url,el,dur:el.duration};localFiles[n]=f;mInfo[id]={name:n,key:n,kind,dur:el.duration};return el};
const rms=(x,a,b)=>{let s=0;for(let i=a|0;i<(b|0);i++)s+=x[i]*x[i];return Math.sqrt(s/((b|0)-(a|0)))};
const onset=x=>{for(let i=0;i<x.length;i++)if(Math.abs(x[i])>.02)return i/48000;return -1};
const msgs=[],S0=say;say=(m,...r)=>{msgs.push(m);return S0(m,...r)};
const MR=window.MediaRecorder;let mr=0;window.MediaRecorder=class extends MR{constructor(...a){super(...a);mr++}};
const C=(id,src,start,dur,x={})=>({id,type:'media',name:id,src,track:0,in:0,start,dur,...x});
const exp=async(clips,fmt='video/mp4',res=720)=>{mr=0;S.ar='16:9';S.t=0;S.clips=clips;$('rate').value=30;$('resolution').value=res;$('format').value=[...$('format').options].find(o=>o.value.startsWith(fmt)).value;let file=null;offerOutput=b=>file=b;await exportVideo();const end=performance.now()+15000;while(rec&&performance.now()<end)await sleep(50);return file};
const pcm=async f=>(await new OfflineAudioContext(2,1,48000).decodeAudioData(await f.arrayBuffer()));
const b64=f=>new Promise(o=>{const r=new FileReader();r.onload=()=>o(r.result.slice(r.result.lastIndexOf(',')+1));r.readAsDataURL(f)});
"""


class Page:
    def __init__(self, ctx, url): self.p = ctx.new_page(); self.p.goto(url)
    def __call__(self, code): return self.p.evaluate('c=>run(c)', HELP + code)


CHECKS = []
def check(*files):
    def add(f): CHECKS.append((f, files)); return f
    return add
def near(a, b, by, note=''): assert abs(a - b) <= by, f'{note} {a} is not {b} ± {by}'

def sound(b64, name):
    f = M / name; f.write_bytes(base64.b64decode(b64))
    x = array('f', subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(f), '-f', 'f32le', '-ac', '1', '-ar', '48000', '-']))
    return f, x

@check('short.mp4')
def sound_shorter_than_the_picture_ends_in_silence(p):
    r = p("await load('m1','short.mp4');const f=await exp([C('c1','m1',0,4)]);const a=(await pcm(f)).getChannelData(0);return [mr,rms(a,48000,96000),rms(a,3.7*48000,3.9*48000)]")
    assert r[0] == 0, 'fell back to the recorder'; assert r[1] > .03 and r[2] < .001, r

@check('short.mp4', 'silent.mp4')
def linked_dialogue_never_blocks_export(p):
    for n in ('short', 'silent'):
        assert p("await load('m1','%s.mp4');const f=await exp([C('c1','m1',0,2,{joinMs:20}),C('c2','m1',2,2,{in:2,joinMs:20})]);return !!f" % n), n + ': ' + str(p('return 0'))

@check('late.mp4', 'late.webm')
def sound_that_starts_late_stays_late(p):
    for n in ('late.mp4', 'late.webm'):
        r = p("await load('m1','%s');const f=await exp([C('c1','m1',0,3)]);return [onset((await pcm(f)).getChannelData(0)),mr]" % n)
        near(r[0], .5, .06, n)

@check('late.mp4')
def late_sound_stays_late_in_reverse(p):
    r = p("await load('m1','late.mp4');const m=media.m1,b=await loadRevBuf(m),x=b.getChannelData(0);let last=0;for(let i=0;i<x.length;i++)if(Math.abs(x[i])>.02)last=i;return [b.duration-last/48000,b.duration]")
    near(r[0], .5, .06)

@check('long.mp4')
def a_short_piece_of_a_long_file_exports_frame_by_frame(p):
    r = p("await load('m1','long.mp4');const f=await exp([C('c1','m1',0,2,{in:700})]);const a=(await pcm(f)).getChannelData(0);return [mr,onset(a)]")
    assert r[0] == 0, 'fell back to the recorder'; near(r[1], .5, .06)

@check('pulse.wav')
def mp4_sound_is_in_step(p):
    f, x = sound(p("await load('m1','pulse.wav');return b64(await exp([C('c1','m1',0,2)]))"), 'pulse-out.mp4')
    near(next(i for i, v in enumerate(x) if abs(v) > .1) / 48000, 1, .003, 'pulse')
    near(float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(f)])), 2, .02, 'duration')
    near(p("await load('m1','pulse.wav');const f=await exp([C('c1','m1',0,2)]);const v=document.createElement('video');v.src=URL.createObjectURL(f);await new Promise((ok,no)=>{v.onloadeddata=ok;v.onerror=()=>no(Error('unplayable'))});return v.duration"), 2, .02, 'in Chrome')

@check('mono.wav')
def mono_is_as_loud_exported_as_played(p):
    r = p("""await load('m1','mono.wav');audioGraph();await AC.resume();S.clips=[C('c1','m1',0,4)];S.t=0;const an=window.an=AC.createScriptProcessor(1024,2,2),v=[];media.m1.pan.connect(an);an.connect(AC.destination);
    an.onaudioprocess=e=>{const d=e.inputBuffer.getChannelData(0);v.push(rms(d,0,d.length))};setPlay(true);for(let i=0;i<80&&v.filter(x=>x>.01).length<30;i++)await sleep(100);setPlay(false);const heard=v.filter(x=>x>.01).sort((a,b)=>a-b);
    const a=(await pcm(await exp([C('c1','m1',0,4)],'video/webm'))).getChannelData(0);return [heard[heard.length>>1]||0,rms(a,48000,96000)]""")
    near(r[1] / r[0], 1, .06, 'export / preview')

@check('vlate.mp4')
def a_picture_that_starts_late_matches_the_player(p):
    r = p("await load('m1','vlate.mp4');S.ar='16:9';setAR('16:9');S.clips=[C('c1','m1',0,4)];return exportFrameCheck([1,2,3])")
    assert all(x['mean'] < 1 for x in r), r

@check('gop.mp4')
def reading_deep_into_a_file_keeps_few_frames_open(p):
    r = p("""await load('m1','gop.mp4');const f=localFiles['gop.mp4'],r=new FrameReader(f,await mp4Index(f));let peak=0,open=0;
    const D=VideoDecoder;window.VideoDecoder=class extends D{constructor(o){super({...o,output:f=>{open++;peak=Math.max(peak,open);const c=f.close.bind(f);f.close=()=>{open--;c()};o.output(f)}})}static isConfigSupported(c){return D.isConfigSupported(c)}};
    const g=await r.frameAt(11);return [peak,g.el.timestamp]""")
    assert r[0] <= 40, f'{r[0]} frames open'; near(r[1], 11e6, 34000)

@check('gop.mp4')
def cancelling_stops_a_decoder_that_hangs(p):
    r = p("""await load('m1','gop.mp4');const f=localFiles['gop.mp4'],r=new FrameReader(f,await mp4Index(f)),D=VideoDecoder;
    window.VideoDecoder=class extends D{flush(){return new Promise(()=>{})}};rec={offline:true,cancel:false};setTimeout(()=>rec.cancel=true,1500);
    const out=await Promise.race([r.frameAt(99).then(()=>'frame',e=>'stopped'),sleep(8000).then(()=>'hung')]);rec=null;return out""")
    assert r == 'stopped', r

@check()
def a_reversed_clip_is_stabilised_where_it_was_measured(p):
    r = p("const c={id:'c',type:'media',start:0,in:1,dur:4,sp:1,rev:true};return [.5,1,3].map(t=>stabShown(c,t,{el:{paused:true,currentTime:srcT(c,t)}}))")
    for a, b in zip(r, (.5, 1, 3)): near(a, b, .01)

@check()
def effects_look_the_same_at_every_resolution(p):
    code = """const small=(w,h,n)=>{const a=document.createElement('canvas'),o=document.createElement('canvas');a.width=o.width=w;a.height=o.height=h;const g=o.getContext('2d');for(let i=0;i<8;i++){g.fillStyle=['#c33','#3c3','#33c','#cc3'][i%4];g.fillRect(w*i/8,h*(i%2)/2,w/8,h/2)}
    composeFx(a.getContext('2d'),a,o,w,h,[{n,lt:.5,p:.4,tune:{}}],.5);const s=document.createElement('canvas');s.width=160;s.height=90;const q=s.getContext('2d');q.imageSmoothingQuality='high';q.drawImage(a,0,0,160,90);return q.getImageData(0,0,160,90).data};
    const out={};for(const n of ['Diamond','Retro Shake','Glitch']){const a=small(1280,720,n),b=small(2560,1440,n);let d=0;for(let i=0;i<a.length;i++)d+=Math.abs(a[i]-b[i]);out[n]=+(d/a.length).toFixed(2)}return out"""
    r = p(code); assert all(v < limit for v, limit in zip(r.values(), (.06, 1.2, 1.2))), r

@check('silent.mp4')
def reversing_a_silent_video_reads_the_file_once(p):
    r = p("await load('m1','silent.mp4');S.clips=[C('c1','m1',0,4,{rev:true})];audioGraph();await AC.resume();let n=0;const R=Blob.prototype.arrayBuffer,F=window.fetch;window.fetch=(...a)=>{if(a[0]===media.m1.url)n++;return F(...a)};Blob.prototype.arrayBuffer=function(){if(this===localFiles['silent.mp4'])n++;return R.call(this)};for(let i=0;i<6;i++){syncRevAudio(media.m1,S.clips[0],1,1);await sleep(150)}return n")
    assert r <= 1, f'read {r} times'

@check('short.mp4')
def a_hidden_tab_exports_at_full_speed(p):
    r = p("""await load('m1','short.mp4');Object.defineProperty(document,'hidden',{get:()=>true,configurable:true});const T=setTimeout;window.setTimeout=(f,ms,...a)=>T(f,Math.max(ms||0,1000),...a);
    const t=performance.now(),f=await exp([C('c1','m1',0,3)]);return [mr,!!f,performance.now()-t]""")
    assert r[0] == 0 and r[1] and r[2] < 20000, r  # 46 s when it waits on timers

@check('short.mp4')
def the_recorder_does_not_start_in_a_hidden_tab(p):
    r = p("await load('m1','short.mp4');fixedFrameExport=async()=>false;Object.defineProperty(document,'hidden',{get:()=>true,configurable:true});S.ar='16:9';S.clips=[C('c1','m1',0,2)];await exportVideo();return [mr,!!rec,msgs.at(-1)]")
    assert r[:2] == [0, False] and 'tab' in r[2], r

@check('short.mp4')
def using_the_recorder_is_explained(p):
    r = p("await load('m1','short.mp4');window.VideoEncoder=undefined;await exp([C('c1','m1',0,1)]);return [mr,msgs]")
    assert r[0] == 1 and any('Direkam langsung' in m for m in r[1]), r

@check('short.mp4', 'mono.wav')
def a_long_export_goes_to_disk_and_sounds_the_same(p):
    for fmt in ('video/mp4', 'video/webm'):
        r = p("""await load('m1','short.mp4');await load('m2','mono.wav');const clips=()=>[C('c1','m1',0,2.3,{joinMs:20,in:.2}),C('c2','m1',2.3,1.4,{in:1.9,joinMs:20,fadeOut:.5}),C('c3','m1',3.7,1,{sp:2,pan:-.5}),C('c4','m2',.5,3.1,{in:.7,track:1,vol:.6})];
        longExport=600;const a=await exp(clips(),'%s');longExport=2;mixWindow=1;const written=[];const G=FileSystemFileHandle.prototype.createWritable;FileSystemFileHandle.prototype.createWritable=function(...x){written.push(this.name);return G.apply(this,x)};
        const b=await exp(clips(),'%s');const x=await pcm(a),y=await pcm(b);let worst=0;for(let ch=0;ch<2;ch++){const u=x.getChannelData(ch),v=y.getChannelData(ch);for(let i=0;i<Math.min(u.length,v.length);i++)worst=Math.max(worst,Math.abs(u[i]-v[i]))}
        const v=document.createElement('video');v.src=URL.createObjectURL(b);await new Promise((ok,no)=>{v.onloadeddata=ok;v.onerror=()=>no(Error('unplayable'))});return {mr,written:written.length,worst,peak:rms(x.getChannelData(0),0,48000),length:[x.length,y.length],dur:v.duration}""" % (fmt, fmt))
        assert r['mr'] == 0 and r['written'], r
        assert r['peak'] > .02 and r['worst'] < .02, r
        near(r['dur'], 4.7, .05, fmt)

@check('short.mp4')
def cancelling_a_long_export_leaves_nothing(p):
    r = p("await load('m1','short.mp4');longExport=1;setTimeout(()=>{if(rec)rec.cancel=true},700);const f=await exp([C('c1','m1',0,4),C('c2','m1',4,4),C('c3','m1',8,4)]);return [!!f,!!rec,mr]")
    assert r == [False, False, 0], r


if __name__ == '__main__':
    part, parts = map(int, os.getenv('SHARD', '1/1').split('/'))
    chosen = [c for c in CHECKS if len(sys.argv) < 2 or sys.argv[1] in c[0].__name__.replace('_', ' ')][part - 1::parts]
    for n in {n for _, files in chosen for n in files}: MAKE[n](M / n)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    failed = 0
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome', args=['--autoplay-policy=no-user-gesture-required'])
        for f, _ in chosen:
            ctx = browser.new_context(viewport={'width': 1400, 'height': 900}); name = f.__name__.replace('_', ' ')
            try: f(Page(ctx, f'http://localhost:{srv.server_port}/')); print('ok  ', name, flush=True)
            except Exception as e: failed += 1; print('FAIL', name, '::', str(e).split('\n')[0][:260], flush=True)
            ctx.close()
        # Closing Chrome can hang after media work; ending the process ends it too.
        TMP.cleanup(); sys.stdout.flush(); os._exit(bool(failed))
