"""The files that cut people out of a shot, downloaded once and checked.

Used by build.py and scripts/check-person.py. They are 26 MB, so they are not in git."""
import hashlib,pathlib,re,urllib.request
here=pathlib.Path(__file__).resolve().parent
SHA={'vision_bundle.mjs':'40f4123dfcd75cfa58add046919cc6f52fde66f009ff582997c09ba54c6ba27c',
 'vision_wasm_internal.js':'4a97e2520ba506c680ecd6ba6acfb146888afa0e2746d57f205352bc6ebb82eb',
 'vision_wasm_internal.wasm':'f00ec4731faa23b3e714d00e88d4d10e2df5c0a427d3a2b4ae6e3526fdd14ef7',
 'selfie_multiclass_256x256.tflite':'c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0'}
def person_files():
    """{file name: (address used by person-worker.js, path of the checked copy)}"""
    cache=here/'.cache';cache.mkdir(exist_ok=True);out={}
    for url in re.findall(r"'(https://[^']+)'",(here.parent/'person-worker.js').read_text()):
        name=url.split('/')[-1];path=cache/name
        if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest()!=SHA[name]:
            data=urllib.request.urlopen(url,timeout=120).read()
            if hashlib.sha256(data).hexdigest()!=SHA[name]:raise SystemExit(name+' tidak cocok dengan yang diharapkan')
            path.write_bytes(data)
        out[name]=(url,path)
    return out
