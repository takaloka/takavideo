"""The editor loads, saves and reads sound through the real local server, with and without a token.
Prerequisites: python3 compile.py, node, Playwright and Chromium."""
import os, socket, subprocess, sys, tempfile, time, urllib.request, urllib.error
from playwright.sync_api import sync_playwright

TOKEN = 'token-uji-coba-1234567890'
def port():
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); return s.getsockname()[1]

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    for name, extra, login in [('loopback', [], None), ('network with token', ['--host', '0.0.0.0', '--token', TOKEN], {'username': 'studio', 'password': TOKEN})]:
        n = port(); url = f'http://127.0.0.1:{n}/'
        srv = subprocess.Popen(['node', 'local/server.mjs', 'http', '--port', str(n), '--data', f'{tmp}/{n}', *extra], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
        try:
            status = 0
            for _ in range(50):
                try: status = urllib.request.urlopen(url, timeout=2).status; break
                except urllib.error.HTTPError as e: status = e.code; break
                except OSError: time.sleep(.1)
            assert status == (401 if login else 200), (name, status, srv.poll())
            ctx = browser.new_context(viewport={'width': 1400, 'height': 900}, **({'http_credentials': login} if login else {}))
            p = ctx.new_page(); saves = []
            p.on('response', lambda r: r.request.method == 'POST' and r.url.endswith('/project') and saves.append(r.status))
            p.goto(url); p.wait_for_function('()=>!document.body.inert', timeout=15000)
            p.keyboard.press('Escape'); p.locator('#ruler').wait_for()
            p.evaluate("""()=>{const d=new DataTransfer();const n=8000,b=new ArrayBuffer(44+n*2),v=new DataView(b),t=(i,s)=>[...s].forEach((c,j)=>v.setUint8(i+j,c.charCodeAt(0)));t(0,'RIFF');v.setUint32(4,36+n*2,true);t(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,16000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);t(36,'data');v.setUint32(40,n*2,true);
            d.items.add(new File([b],'uji.wav',{type:'audio/wav'}));const f=document.getElementById('file');f.files=d.files;f.dispatchEvent(new Event('change'))}""")
            for _ in range(100):
                if saves: break
                p.wait_for_timeout(100)
            assert saves and saves[-1] == 200, (name, 'saves', saves)
            assert p.evaluate("async()=>!!(await import('/mediabunny.mjs')).Input"), 'sound reader is blocked'
            p.reload(); p.wait_for_function("()=>!document.body.inert&&document.body.textContent.includes('uji.wav')", timeout=15000)
            print('ok  ', name); ctx.close()
        finally: srv.terminate(); srv.wait()
    browser.close()
