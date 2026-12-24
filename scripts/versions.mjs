// Compare the build stamp of this checkout with the targets that are running.
//   node scripts/versions.mjs [url ...]
// Each url is a deployed worker or local server (its /version is read), or an artifact
// page saved to disk (its const BUILD is read). TAKAVIDEO_TARGETS (space separated)
// adds more. Exits 1 when any target runs a different build.
import {readFileSync,existsSync} from 'node:fs'
const stampIn=text=>text.match(/const BUILD='([0-9a-f]{12}|dev)'/)?.[1]
const local=stampIn(readFileSync(new URL('../editor.html',import.meta.url),'utf8'))
if(!local){console.error('editor.html has no build stamp: run python3 compile.py');process.exit(2)}
console.log('checkout  '+local)
const targets=[...process.argv.slice(2),...(process.env.TAKAVIDEO_TARGETS||'').split(/\s+/).filter(Boolean)]
let bad=0
for(const t of targets){
 let got
 try{
  if(existsSync(t))got=stampIn(readFileSync(t,'utf8'))
  else{const r=await fetch(new URL('/version',t),{headers:{accept:'application/json'}});got=r.ok?(await r.json()).build:'HTTP '+r.status}
 }catch(e){got='unreachable: '+e.message}
 const same=got===local
 if(!same)bad++
 console.log((same?'same      ':'DIFFERENT ')+(got||'no stamp')+'  '+t)
}
process.exit(bad?1:0)
