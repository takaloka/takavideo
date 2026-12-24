"""Build the Claude artifact version of Takaloka Studio.

Run from anywhere after `python3 compile.py`:
    python3 artifact/build.py            # repo = this repo, output = artifact/dist
    python3 artifact/build.py REPO OUT
Writes OUT/index.html (editor.html with the artifact bridge) and four workers and the proxy module beside it.
See artifact/README.md for publishing."""
import os,shutil,pathlib,sys
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent))
from person_files import person_files
here=pathlib.Path(__file__).resolve().parent
repo=pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else here.parent
out=pathlib.Path(sys.argv[2]) if len(sys.argv)>2 else here/'dist'
out.mkdir(parents=True,exist_ok=True)
page=repo/'editor.html'
# editor.html is not in git, so after a pull the one on disk can be an old build.
newer=sorted(p.name for ext in ('*.js','*.py','*.css','*.html') for p in repo.glob(ext) if p!=page and p.stat().st_mtime>page.stat().st_mtime+1)
if newer:sys.exit('editor.html lebih lama dari '+', '.join(newer[:5])+'. Jalankan python3 compile.py dulu.')
s=page.read_text()
bridge=(here/'bridge.js').read_text()
def rep(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:70]);s=s.replace(a,b)
i=s.index('<script>');s=s[:i]+'<script>'+bridge+'</script>\n'+s[i:]
# workers are files of the artifact, next to the page
for a in ['noise-worklet.js','noise-worker.js','recognition.js','proxy-worker.js','person-worker.js']:
    s=s.replace("'/"+a+"'","'"+a+"'").replace('"/'+a+'"','"'+a+'"')
rep("import('/mediabunny.mjs')","import('./mediabunny.mjs')")
# an artifact cannot start downloads itself: hand files to the viewer through Claude's downloads
rep("function download(blob,name){","function download(blob,name){const D=window.claude?.use?.('downloads');if(D){D.then(d=>d?d.save({filename:name,data:blob}):Promise.reject()).catch(e=>e?.code==='declined'||say('File belum bisa diunduh di tampilan ini. Coba lagi, atau buka Studio di browser komputer.'));return}")
rep("direct.href=$('viewRender').href=outputURL;direct.download=lastOutput.name",
    "direct.href=$('viewRender').href=outputURL;direct.download=lastOutput.name;direct.onclick=e=>{const D=window.claude?.use?.('downloads');if(!D)return;e.preventDefault();D.then(d=>d?d.save({filename:lastOutput.name,data:lastOutput}):Promise.reject()).catch(e=>e?.code==='declined'||say('File belum bisa diunduh di tampilan ini. Coba lagi, atau buka Studio di browser komputer.'))}")
if 'claude:search' not in s:
    s=s.replace('</title>','</title>\n<meta name="claude:search" content="Takaloka Studio, editor video di browser mirip CapCut atau Premiere: timeline berlapis untuk video, teks, efek dan audio, transisi di sambungan klip, koreksi warna dengan color wheel dan kurva, mixer suara, peredam bising, teks kinetik, lalu ekspor MP4. Tampilan gelap minimalis.">',1)
hook="start()\n}\n</script>"
assert s.count(hook)==1
s=s.replace(hook,"start()\nwindow.__studio={addFiles,get mInfo(){return mInfo}}\n}\n</script>")
(out/'index.html').write_text(s)
for f in ['noise-worker.js','noise-worklet.js','recognition.js','proxy-worker.js']:shutil.copy(repo/f,out/f)
shutil.copy(repo/'vendor'/'mediabunny.mjs',out/'mediabunny.mjs')
# An artifact may not fetch the model from elsewhere, so it travels with the page.
w=(repo/'personMath.js').read_text()+(repo/'person-worker.js').read_text()
# PERSON_MODEL=0 leaves the 26 MB out, for tests that do not cut anyone out.
for f,(url,path) in (person_files() if os.environ.get('PERSON_MODEL')!='0' else {}).items():
    assert w.count("'"+url+"'")==1,url;w=w.replace(url,'./'+f);shutil.copy(path,out/f)
(out/'person-worker.js').write_text(w)
print('built',out/'index.html',len(s))
