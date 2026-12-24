// The page bridge against a stand-in for the artifact database: whole-document
// writes, no conditions, leases through acquire, and the 256 KiB document limit.
import test from 'node:test'
import assert from 'node:assert/strict'
import {copyFile,mkdir,mkdtemp,readFile,rm,utimes,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const source=await readFile(new URL('./bridge.js',import.meta.url),'utf8')
const pause=(ms=2)=>new Promise(ok=>setTimeout(ok,ms))
function database(){
 const docs=new Map(),leases=new Map(),stale=new Map()
 const doc=path=>({
  async get(){await pause();const old=stale.get(path),v=old??docs.get(path);return {exists:!!v,data:()=>v&&JSON.parse(v),metadata:{fromCache:old!=null}}},
  async set(v){await pause();const text=JSON.stringify(v);if(Buffer.byteLength(text)>262144)throw {code:'invalid_argument',message:'document over 256 KiB'};docs.set(path,text)},
  async delete(){docs.delete(path)},
  async acquire({holder,ttlMs}){await pause(1);const l=leases.get(path);if(l&&l.holder!==holder&&l.until>Date.now())return {acquired:false,expiresAt:new Date(l.until).toISOString()};leases.set(path,{holder,until:Date.now()+Math.max(1000,ttlMs)});return {acquired:true}}
 })
 return {docs,stale,api:{doc}}
}
function tab(db){
 const kept=new Map(),window={fetch:async()=>new Response('{}'),claude:db===undefined?undefined:{use:async n=>n==='db'?db?.api??null:null}}
 const localStorage={getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,v)}
 new Function('window','location','localStorage',source)(window,new URL('https://studio.test/'),localStorage)
 const post=(path,body)=>window.fetch(path,{method:'POST',body:JSON.stringify(body)})
 return {load:async()=>(await window.fetch('/project')).json(),save:(project,revision)=>post('/project',{project,revision}),poll:async()=>(await(await post('/browser',{type:'poll',revision:'1'})).json()).job,report:(token,state)=>post('/browser',{token,state})}
}
const project=(name='a',extra={})=>({ar:'16:9',clips:[{id:'c1',name}],tracks:[],markers:[],media:{},...extra})

test('two tabs saving from the same revision: one wins, the other hears of it',async()=>{
 const db=database(),a=tab(db),b=tab(db)
 assert.equal((await a.save(project(),'0')).status,200)
 for(let i=0;i<3;i++){
  const {revision}=await a.load(),r=await Promise.all([a.save(project('A'+i),revision),b.save(project('B'+i),revision)])
  assert.deepEqual(r.map(x=>x.status).sort(),[200,409])
  assert.equal((await a.load()).project.clips[0].name,(r[0].status===200?'A':'B')+i)
 }
})
test('one tab keeps saving without waiting for its own lease',async()=>{
 const a=tab(database());let revision='0';const t=performance.now()
 for(let i=0;i<5;i++)revision=(await(await a.save(project('n'+i),revision)).json()).revision
 assert.ok(performance.now()-t<800)
})
test('a cached copy is never taken for the current project',async()=>{
 const db=database(),a=tab(db),{revision}=await(await a.save(project('lama'),'0')).json()
 db.stale.set('studio/proyek',db.docs.get('studio/proyek'))
 assert.equal((await a.save(project('baru'),revision)).status,503)
})
test('a project larger than one document is saved whole',async()=>{
 const db=database(),a=tab(db)
 const words=n=>Array.from({length:n},(_,i)=>[i,i+.5,'kata "é😀" '+i]),big=project('besar',{media:{m1:{key:'k',words:words(25000)}}})
 const first=await a.save(big,'0');assert.equal(first.status,200,await first.clone().text())
 const got=await tab(db).load();assert.deepEqual(got.project,big)
 const parts=()=>[...db.docs.keys()].filter(k=>k.startsWith('studio/proyek/'))
 assert.ok(parts().length>1)
 const before=parts(),next=await a.save(project('besar2',{media:{m1:{key:'k',words:words(20000)}}}),got.revision)
 assert.equal(next.status,200);assert.ok(parts().every(k=>!before.includes(k)),'old parts are removed')
 assert.equal((await a.save(project('kecil'),(await next.json()).revision)).status,200)
 assert.deepEqual(parts(),[]);assert.equal(JSON.parse(db.docs.get('studio/proyek')).project.clips[0].name,'kecil')
})
test('a missing part is an error, never an empty project',async()=>{
 const db=database(),a=tab(db)
 await a.save(project('x',{media:{m1:{words:Array.from({length:20000},(_,i)=>[i,i,'kata'])}}}),'0')
 db.docs.delete([...db.docs.keys()].find(k=>k.startsWith('studio/proyek/')))
 const r=await a.load();assert.ok(!('project' in r));assert.ok(r.message)
})
test('without the database the page says it only saves here',async()=>{
 const a=tab(null);assert.equal((await a.load()).local,true)
 const r=await(await a.save(project(),'0')).json();assert.equal(r.local,true)
 assert.equal((await a.load()).project.clips[0].name,'a')
 assert.equal((await tab(database()).load()).local,undefined)
})
test('a command runs in one tab only',async()=>{
 const db=database(),a=tab(db),b=tab(db)
 db.docs.set('studio/perintah',JSON.stringify({jobs:[{id:'j1',action:'freeze'}]}))
 const jobs=await Promise.all([a.poll(),b.poll()])
 assert.equal(jobs.filter(Boolean).length,1)
 const [owner,other]=jobs[0]?[a,b]:[b,a]
 await owner.report('j1','running');assert.equal(await other.poll(),null)
 await owner.report('j1','done');await pause(1100)
 assert.equal(await other.poll(),null,'finished work is not repeated')
})
test('the artifact build refuses an editor older than its sources',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'artefak-build-')),old=Date.now()/1000-500
 try{
  await mkdir(join(dir,'vendor'))
  for(const n of ['editor.html','noise-worker.js','noise-worklet.js','recognition.js','proxy-worker.js','personMath.js','person-worker.js','vendor/mediabunny.mjs'])await copyFile(new URL('../'+n,import.meta.url),join(dir,n))
  const build=()=>execFileSync('python3',[new URL('./build.py',import.meta.url).pathname,dir,join(dir,'out')],{encoding:'utf8',stdio:'pipe',env:{...process.env,PERSON_MODEL:'0'}})
  assert.match(build(),/^built/)
  const page=await readFile(join(dir,'out','index.html'),'utf8'),from=page.indexOf('function download(blob,name){')
  const said=[],window={claude:{use:async()=>({save:async()=>{throw {code:'host_unavailable'}}})}}
  new Function('window','say',page.slice(from,page.indexOf('\n',from))+';download(1,"a")')(window,m=>said.push(m))
  await pause();assert.match(said[0]||'',/belum bisa diunduh/,'a failed download is reported')
  await writeFile(join(dir,'client.js'),'');await utimes(join(dir,'editor.html'),old,old)
  assert.throws(build,e=>/client\.js/.test(e.stderr)&&/compile\.py/.test(e.stderr))
 }finally{await rm(dir,{recursive:true,force:true})}
})
