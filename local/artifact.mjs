#!/usr/bin/env node
// Bring the Claude artifact's project into the local server and back, so a
// Claude chat (which reaches the artifact through its database tools) can use
// every director and agent tool too.
//
//   node local/artifact.mjs import DIR [--data D] [--user U]   DIR/proyek.json (+ DIR/analisis/*.json, DIR/papan.json)
//   node local/artifact.mjs export DIR [--data D] [--user U]   writes DIR/proyek-baru.json (+ DIR/papan-baru.json)
//
// proyek.json is the studio/proyek document as read from the artifact database:
// {revision, project, by, updated}. Write proyek-baru.json back with ifVersion.
import {readFile,writeFile,readdir,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {options,environment} from './server.mjs'

export const storeKey=user=>'user/'+encodeURIComponent('local:'+user)+'/active'
const keyOk=k=>/^[a-zA-Z0-9-]{1,80}$/.test(k)

export async function importArtifact(bucket,user,dir){
 const doc=JSON.parse(await readFile(join(dir,'proyek.json'),'utf8'))
 if(!doc?.project||typeof doc.project!=='object')throw Error('proyek.json tidak berisi project')
 const key=storeKey(user),current=await bucket.head(key)
 await bucket.put(key,JSON.stringify(doc.project),current?{onlyIf:{etagMatches:current.etag}}:{onlyIf:{etagDoesNotMatch:'*'}})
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
 await writeFile(join(dir,'proyek-baru.json'),JSON.stringify({revision,project,by:'claude',updated:new Date().toISOString()}))
 const board=await bucket.get(key+'/agents/v1')
 if(board)await writeFile(join(dir,'papan-baru.json'),JSON.stringify(await board.json()))
 return {revision,clips:project.clips.length,board:!!board}
}

if(import.meta.url===`file://${process.argv[1]}`){
 const [cmd,dir,...rest]=process.argv.slice(2)
 if(!['import','export'].includes(cmd)||!dir)throw Error('Pakai: import DIR atau export DIR')
 const o=options(['stdio',...rest]),env=environment(o)
 const out=cmd==='import'?await importArtifact(env.BUCKET,o.user,dir):await exportArtifact(env.BUCKET,o.user,dir)
 console.log(JSON.stringify(out))
}
