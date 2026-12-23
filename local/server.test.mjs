import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {PassThrough} from 'node:stream'
import {options,environment,rpc,serve,stdio,refuse} from './server.mjs'
import {fileBucket} from './bucket.mjs'

const dir=await mkdtemp(join(tmpdir(),'takavideo-'))
try{
 // File storage keeps etag rules the server relies on.
 const b=fileBucket(dir)
 const a=await b.put('user/x/active','{"v":1}',{onlyIf:{etagDoesNotMatch:'*'}})
 assert.ok(a.etag)
 assert.equal(await b.put('user/x/active','{"v":2}',{onlyIf:{etagDoesNotMatch:'*'}}),null)
 assert.equal(await b.put('user/x/active','{"v":2}',{onlyIf:{etagMatches:'nope'}}),null)
 const c=await b.put('user/x/active','{"v":2}',{onlyIf:{etagMatches:a.etag}})
 assert.equal((await (await b.get('user/x/active')).json()).v,2)
 assert.equal((await b.head('user/x/active')).etag,c.etag)
 await b.put('user/x/active/sample/k1','{}');await b.put('user/x/active/sample/../k2','{}')
 assert.deepEqual((await b.list({prefix:'user/x/active/sample/'})).objects.map(o=>o.key).sort(),['user/x/active/sample/../k2','user/x/active/sample/k1'])
 await b.delete(['user/x/active/sample/k1'])
 assert.equal(await b.get('user/x/active/sample/k1'),null)

 const o=options(['stdio','--data',dir,'--user','takaloka'])
 assert.throws(()=>options(['http','--token','pendek']))
 assert.throws(()=>options(['ftp']))
 const env=environment(o)

 // The same tool list every model sees, director and agent tools included.
 const list=await rpc(env,{jsonrpc:'2.0',id:1,method:'tools/list'})
 const names=list.result.tools.map(t=>t.name)
 for(const n of ['read_timeline','footage_index','inspect_source','plan_sequence','edit_clips','editorial_qc','agent_board','agent_plan','agent_review'])assert.ok(names.includes(n),n)
 assert.equal(await rpc(env,{jsonrpc:'2.0',method:'notifications/initialized'}),null)
 const timeline=await rpc(env,{jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'read_timeline',arguments:{}}})
 assert.equal(JSON.parse(timeline.result.content[0].text).revision,'0')

 // stdio: one line in, one line out, notifications silent, bad JSON answered.
 const input=new PassThrough(),output=new PassThrough(),got=[]
 output.on('data',d=>got.push(...String(d).split('\n').filter(Boolean)))
 const done=stdio(o,env,input,output)
 input.write(JSON.stringify({jsonrpc:'2.0',id:7,method:'initialize',params:{protocolVersion:'2025-06-18'}})+'\n')
 input.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n')
 input.write('{rusak\n')
 input.end();await done
 assert.equal(got.length,2)
 assert.equal(JSON.parse(got[0]).result.serverInfo.name,'Takaloka Studio')
 assert.equal(JSON.parse(got[1]).error.code,-32700)

 // http: the editor page, MCP, and refusals for foreign sites and missing tokens.
 const server=await serve({...options(['http','--port','0','--data',dir,'--token','token-lokal-panjang-123']),port:0},env)
 const port=server.address().port,base=`http://127.0.0.1:${port}`
 try{
  assert.match(await (await fetch(base+'/')).text(),/Takaloka Studio/)
  const call=(headers={})=>fetch(base+'/mcp',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify({jsonrpc:'2.0',id:3,method:'tools/list'})})
  assert.equal((await call()).status,401)
  assert.equal((await call({authorization:'Bearer token-lokal-panjang-123'})).status,200)
  assert.equal((await call({authorization:'Bearer token-lokal-panjang-123',origin:'https://jahat.example'})).status,403)
  assert.equal((await fetch(base+'/mcp',{headers:{authorization:'Bearer token-lokal-panjang-123'}})).status,405)
  // The editor's own requests share the project that MCP tools read.
  const project={ar:'9:16',tracks:[],media:{},markers:[],clips:[]}
  assert.equal((await fetch(base+'/project',{method:'POST',headers:{'x-studio':'1'},body:JSON.stringify({revision:'0',project})})).status,200)
  const r=await rpc(env,{jsonrpc:'2.0',id:4,method:'tools/call',params:{name:'read_timeline',arguments:{}}})
  assert.equal(JSON.parse(r.result.content[0].text).project.ar,'9:16')
 }finally{server.close()}
 assert.equal(refuse({headers:{host:'evil.example:8787'},url:'/'},{host:'127.0.0.1'}),'host')
 console.log('Local runner: file storage, stdio, http, shared project, origin, host and token checks passed')
}finally{await rm(dir,{recursive:true,force:true})}
