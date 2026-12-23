#!/usr/bin/env node
// Bring the Claude artifact's project into the local server and back, so a
// Claude chat (which reaches the artifact through its database tools) can use
// every director and agent tool too.
//
//   node local/artifact.mjs import DIR [--data D] [--user U]   DIR/proyek.json (+ DIR/analisis/*.json, DIR/papan.json)
//   node local/artifact.mjs export DIR [--data D] [--user U]   writes DIR/proyek-baru.json (+ DIR/papan-baru.json)
//
// proyek.json is the studio/proyek document as read from the artifact database:
// {revision, project, by, updated}. When it has `parts`, save the documents
// studio/proyek/<revision>/<i> as DIR/bagian/<i>.json too. On the way back, write
// bagian-baru/<i>.json to studio/proyek/<new revision>/<i> first, then
// proyek-baru.json with ifVersion.
import {readFile,writeFile,readdir,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import app from '../worker/index.js'
import {options,environment} from './server.mjs'
import {isMain} from './main.mjs'

export const storeKey=user=>'user/'+encodeURIComponent('local:'+user)+'/active'
const keyOk=k=>/^[a-zA-Z0-9-]{1,80}$/.test(k)

// Same limits as artifact/bridge.js: a document holds 256 KiB, so a longer
// project is text in parts, studio/proyek/<revision>/<0, 1, 2...> = {text}.
const ROOM=230*1024,PIECE=80000
function pieces(text){
 const out=[]
 for(let i=0;i<text.length;){
  let end=Math.min(text.length,i+PIECE)
  if(end<text.length&&/[\uD800-\uDBFF]/.test(text[end-1]))end--
  out.push(text.slice(i,end));i=end
 }
 return out
}

export async function importArtifact(bucket,user,dir){
 const doc=JSON.parse(await readFile(join(dir,'proyek.json'),'utf8'))
 if(doc?.parts){
  const texts=await Promise.all(Array.from({length:doc.parts},async(_,i)=>{
   try{return JSON.parse(await readFile(join(dir,'bagian',i+'.json'),'utf8')).text}
   catch{throw Error(`Proyek ini tersimpan dalam ${doc.parts} bagian. Simpan studio/proyek/${doc.revision}/${i} sebagai bagian/${i}.json`)}
  }))
  doc.project=JSON.parse(texts.join(''))
 }
 if(!doc?.project||typeof doc.project!=='object')throw Error('proyek.json tidak berisi project')
 const key=storeKey(user),current=await bucket.head(key)
 // Through the server's own save, so the project is checked and a write that
 // loses to someone else's is reported instead of passed over.
 const saved=await app.fetch(new Request('http://127.0.0.1/project',{method:'POST',headers:{'x-studio':'1'},body:JSON.stringify({project:doc.project,revision:current?.etag||'0'})}),environment({user},bucket))
 if(!saved.ok)throw Error('Impor ditolak: '+(await saved.json()).message)
 let samples=0
 const keys=new Set(Object.values(doc.project.media||{}).map(m=>m.key))
 let files=[]
 try{files=await readdir(join(dir,'analisis'))}catch{}
 for(const f of files){
  const k=f.replace(/\.json$/,'')
  if(!f.endsWith('.json')||!keyOk(k)||!keys.has(k))continue
  const row=JSON.parse(await readFile(join(dir,'analisis',f),'utf8'))
  // The artifact keeps pictures as asset ids; the server reads metrics and moments.
  row.frames=(row.frames||[]).map(({t,metrics,color})=>({t,metrics:metrics||{},color}))
  delete row.note
  await bucket.put(key+'/sample/'+k,JSON.stringify(row));samples++
 }
 let board=false
 try{const b=JSON.parse(await readFile(join(dir,'papan.json'),'utf8'));if(b?.goal){await bucket.put(key+'/agents/v1',JSON.stringify(b));board=true}}catch{}
 return {revision:doc.revision,clips:doc.project.clips?.length||0,media:Object.keys(doc.project.media||{}).length,samples,board}
}

export async function exportArtifact(bucket,user,dir){
 const key=storeKey(user),row=await bucket.get(key)
 if(!row)throw Error('Belum ada proyek lokal. Jalankan import dulu.')
 const project=await row.json()
 const revision=Date.now().toString(36)+Math.random().toString(36).slice(2,8)
 await mkdir(dir,{recursive:true})
 const doc={revision,project,by:'claude',updated:new Date().toISOString()}
 if(Buffer.byteLength(JSON.stringify(doc))>ROOM){
  const list=pieces(JSON.stringify(project))
  await mkdir(join(dir,'bagian-baru'),{recursive:true})
  for(const [i,text] of list.entries())await writeFile(join(dir,'bagian-baru',i+'.json'),JSON.stringify({text}))
  doc.project=null;doc.parts=list.length
 }
 await writeFile(join(dir,'proyek-baru.json'),JSON.stringify(doc))
 const board=await bucket.get(key+'/agents/v1')
 if(board)await writeFile(join(dir,'papan-baru.json'),JSON.stringify(await board.json()))
 return {revision,clips:project.clips.length,board:!!board}
}

if(isMain(import.meta.url)){
 const [cmd,dir,...rest]=process.argv.slice(2)
 if(!['import','export'].includes(cmd)||!dir)throw Error('Pakai: import DIR atau export DIR')
 const o=options(['stdio',...rest]),env=environment(o)
 const out=cmd==='import'?await importArtifact(env.BUCKET,o.user,dir):await exportArtifact(env.BUCKET,o.user,dir)
 console.log(JSON.stringify(out))
}
