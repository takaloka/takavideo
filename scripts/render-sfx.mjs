// Renders the built-in sound effects to sfx/ as WAV (and the classic ones as M4A),
// and writes sfx/README.md. Run: node scripts/render-sfx.mjs
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const code=fs.readFileSync(path.join(root,'sfx.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'sfx-classic.js'),'utf8')
const lib=new Function(code+';return {SFX,SFX_CLASSIC,sfxWav,sfxClassicBytes,sfxSize,SFX_RATE}')()
const out=path.join(root,'sfx');fs.mkdirSync(out,{recursive:true})
const rows=[]
for(const s of lib.SFX){
 const bytes=lib.sfxWav(s.id)
 if(bytes.length!==lib.sfxSize(s))throw Error('size '+s.id)
 fs.writeFileSync(path.join(out,s.id+'.wav'),bytes)
 rows.push(`| ${s.cat} | ${s.name} | \`${s.id}.wav\` | ${s.dur.toFixed(2)} s | ${s.tags} |`)
}
for(const s of lib.SFX_CLASSIC){
 fs.writeFileSync(path.join(out,s.id+'.m4a'),lib.sfxClassicBytes(s.id))
 rows.push(`| ${s.cat} | ${s.name} | \`${s.id}.m4a\` | ${s.dur.toFixed(2)} s | ${s.tags} |`)
}
fs.writeFileSync(path.join(out,'README.md'),`# Efek suara bawaan Takaloka Studio

Semua efek dibuat dari kode di \`sfx.js\` (tanpa sampel pihak ketiga), 48 kHz stereo, puncak -1 dBFS.
Studio membuat ulang bunyi yang sama persis di perangkat mana pun, jadi file di folder ini hanya salinan
untuk dipakai di luar Studio. Buat ulang dengan \`node scripts/render-sfx.mjs\`.

Di Studio: panel Audio, kategori **Efek suara**. AI Director memakainya lewat \`clip.sfx\` di \`edit_timeline\`.

| Kategori | Nama | File | Durasi | Kata kunci |
|---|---|---|---|---|
${rows.join('\n')}
`)
console.log('rendered',lib.SFX.length+lib.SFX_CLASSIC.length,'effects to',out)
