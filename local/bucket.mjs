// R2-compatible storage for running the studio server outside Cloudflare.
// Only the calls server.js makes: get, head, put (with onlyIf etag checks), list, delete.
import {mkdir,open,readFile,writeFile,rm,readdir,stat,rename} from 'node:fs/promises'
import {createHash,randomUUID} from 'node:crypto'
import {join,dirname} from 'node:path'

const etagOf=s=>createHash('sha256').update(s).digest('hex').slice(0,20)
const row=(text,etag,uploaded)=>({etag,uploaded,json:async()=>JSON.parse(text),text:async()=>text})
const conflict=(o,current)=>{
 const c=o?.onlyIf
 if(!c)return false
 if(c.etagMatches!=null)return current?.etag!==c.etagMatches
 if(c.etagDoesNotMatch==='*')return !!current
 return false
}

export function memoryBucket(){
 const map=new Map()
 return {
  async get(k){const v=map.get(k);return v?row(v.text,v.etag,v.uploaded):null},
  async head(k){const v=map.get(k);return v?{etag:v.etag,uploaded:v.uploaded}:null},
  async put(k,text,o){
   if(conflict(o,map.get(k)))return null
   const v={text:String(text),etag:etagOf(String(text)+Date.now()+Math.random()),uploaded:new Date()}
   map.set(k,v);return {etag:v.etag}
  },
  async list({prefix='',cursor,limit=1000}={}){
   const all=[...map.keys()].filter(k=>k.startsWith(prefix)).sort()
   const from=cursor?all.indexOf(cursor)+1:0,page=all.slice(from,from+limit)
   return {objects:page.map(k=>({key:k,uploaded:map.get(k).uploaded})),truncated:from+limit<all.length,cursor:page.at(-1)}
  },
  async delete(keys){for(const k of [].concat(keys))map.delete(k)},
  keys:()=>[...map.keys()]
 }
}

// One file per object under root. Keys are percent-encoded per path segment so
// nothing escapes the folder. Writes go through a temp file and a rename. One
// process serialises its own writes, and a lock file per object keeps other
// processes out: a chat client runs stdio while the editor runs http.
const alive=pid=>{try{process.kill(pid,0);return true}catch(e){return e.code==='EPERM'}}
const pause=ms=>new Promise(ok=>setTimeout(ok,ms))
async function locked(file,work){
 const lock=file+'.lock',mine=JSON.stringify({pid:process.pid,id:randomUUID()})
 await mkdir(dirname(file),{recursive:true})
 for(let tries=0;;tries++){
  try{const h=await open(lock,'wx');try{await h.writeFile(mine)}finally{await h.close()}break}
  catch(e){if(e.code!=='EEXIST')throw e}
  // A crash leaves its lock behind. Move it aside only while it is still that one.
  const held=await readFile(lock,'utf8').catch(()=>null)
  let owner=null;try{owner=JSON.parse(held).pid}catch{}
  const dead=owner?!alive(owner):held===''&&await stat(lock).then(s=>Date.now()-s.mtimeMs>10000,()=>false)
  if(dead&&await readFile(lock,'utf8').catch(()=>null)===held)await rename(lock,lock+'.'+randomUUID()+'.tmp').then(()=>{},()=>{})
  else if(tries>2000)throw Error('Berkas proyek terkunci: '+lock)
  else await pause(2+Math.random()*8)
 }
 try{return await work()}finally{if(await readFile(lock,'utf8').catch(()=>null)===mine)await rm(lock,{force:true})}
}
export function fileBucket(root){
 const enc=k=>join(root,...k.split('/').map(s=>encodeURIComponent(s).replace(/^\.\.?$/,m=>'%2E'.repeat(m.length))))+'.obj'
 let chain=Promise.resolve()
 const serial=f=>{const run=chain.then(f,f);chain=run.catch(()=>{});return run}
 async function load(k){
  try{const raw=JSON.parse(await readFile(enc(k),'utf8'));return raw}catch(e){if(e.code==='ENOENT')return null;throw e}
 }
 async function walk(dir,out){
  let items
  try{items=await readdir(dir,{withFileTypes:true})}catch(e){if(e.code==='ENOENT')return out;throw e}
  for(const it of items){const p=join(dir,it.name);if(it.isDirectory())await walk(p,out);else if(it.name.endsWith('.obj'))out.push(p)}
  return out
 }
 const keyOf=p=>p.slice(root.length+1,-4).split(/[\\/]/).map(decodeURIComponent).join('/')
 return {
  async get(k){const v=await load(k);return v?row(v.text,v.etag,new Date(v.uploaded)):null},
  async head(k){const v=await load(k);return v?{etag:v.etag,uploaded:new Date(v.uploaded)}:null},
  put:(k,text,o)=>serial(()=>locked(enc(k),async()=>{
   const cur=await load(k)
   if(conflict(o,cur))return null
   const v={text:String(text),etag:etagOf(String(text)+Date.now()+Math.random()),uploaded:new Date().toISOString()}
   const file=enc(k),tmp=file+'.'+process.pid+'.tmp'
   await mkdir(dirname(file),{recursive:true});await writeFile(tmp,JSON.stringify(v));await rename(tmp,file)
   return {etag:v.etag}
  })),
  async list({prefix='',cursor,limit=1000}={}){
   const files=await walk(root,[]),all=files.map(keyOf).filter(k=>k.startsWith(prefix)).sort()
   const from=cursor?all.indexOf(cursor)+1:0,page=all.slice(from,from+limit)
   const objects=[]
   for(const k of page){const s=await stat(enc(k));objects.push({key:k,uploaded:s.mtime})}
   return {objects,truncated:from+limit<all.length,cursor:page.at(-1)}
  },
  delete:keys=>serial(async()=>{for(const k of [].concat(keys))await locked(enc(k),()=>rm(enc(k),{force:true}))})
 }
}
