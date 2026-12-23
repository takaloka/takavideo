#!/usr/bin/env node
// Takaloka Studio without ChatGPT hosting: the same server, the same director
// tools, for any MCP client (Claude Desktop/Code, Gemini CLI, Cursor, Codex,
// a local model) and the editor page itself, on this computer.
//
//   node local/server.mjs http  [--port 8787] [--data DIR] [--user NAME] [--token T]
//   node local/server.mjs stdio [--data DIR] [--user NAME]
//
// http serves the editor at http://127.0.0.1:PORT/ and MCP at /mcp. Open the
// editor in a browser so commands like frame, listen and export can run there.
// stdio speaks MCP on stdin/stdout for clients that launch the server themselves.
import http from 'node:http'
import {createHash,timingSafeEqual} from 'node:crypto'
import {homedir} from 'node:os'
import {join,resolve} from 'node:path'
import {createInterface} from 'node:readline'
import app from '../worker/index.js'
import {fileBucket} from './bucket.mjs'
import {isMain} from './main.mjs'

const loopback=h=>['127.0.0.1','localhost','::1'].includes(h)

export function options(argv){
 const o={mode:argv[0]||'http',port:8787,host:'127.0.0.1',data:join(homedir(),'.takavideo'),user:'saya',token:null}
 for(let i=1;i<argv.length;i++){
  const k=argv[i],v=argv[i+1]
  if(['--port','--data','--user','--token','--host'].includes(k)&&v!=null){o[k.slice(2)]=k==='--port'?+v:v;i++}
  else throw Error('Opsi tidak dikenal: '+k)
 }
 if(!['http','stdio'].includes(o.mode))throw Error('Mode harus http atau stdio')
 if(o.token!=null&&o.token.length<16)throw Error('--token minimal 16 karakter')
 o.open=!loopback(o.host)
 if(o.mode==='http'&&o.open&&!o.token)throw Error('--host '+o.host+' membuka proyek ke jaringan. Tambahkan --token (minimal 16 karakter)')
 o.data=resolve(o.data)
 return o
}

export function environment(o,bucket=fileBucket(o.data)){
 return {BUCKET:bucket,STUDIO_LOCAL_USER:o.user,EMBED_ANCESTORS:"'self'"}
}

// One JSON-RPC message (or batch) in, the replies out. Notifications get none.
export async function rpc(env,message){
 if(Array.isArray(message)){
  const out=[]
  for(const m of message){const r=await rpc(env,m);if(r)out.push(r)}
  return out.length?out:null
 }
 const res=await app.fetch(new Request('http://127.0.0.1/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(message)}),env)
 if(res.status===202||message?.id==null)return null
 return res.json()
}

const local=h=>/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(h||'')
// Browsers send Origin on cross-site requests. A page from another site must not
// drive the editor or the tools through this port, and a DNS-rebinding page
// shows up as a foreign Host header. A sandboxed frame sends Origin: null, which
// only the editor's own page may do. With --token, /mcp needs it; a server open
// to the network (o.open) needs it for everything, as Bearer or as the password
// of a browser sign-in.
export function refuse(req,o){
 if(!o.open&&!local(req.headers.host))return 'host'
 const origin=req.headers.origin
 if(origin==='null'){if(req.headers['sec-fetch-site']!=='same-origin')return 'origin'}
 else if(origin){
  let host
  try{host=new URL(origin).host}catch{return 'origin'}
  if(host!==req.headers.host)return 'origin'
 }
 if(o.token&&(o.open||pathOf(req)==='/mcp')&&!signedIn(req.headers.authorization||'',o.token))return 'token'
 return null
}
// The path as the studio server will read it, so both judge the same request.
const pathOf=req=>{try{return new URL('http://127.0.0.1'+req.url).pathname}catch{return ''}}
const digest=s=>createHash('sha256').update(s).digest()
function signedIn(header,token){
 const [kind,value='']=header.split(' ')
 const given=kind==='Bearer'?value:kind==='Basic'?Buffer.from(value,'base64').toString().split(':').slice(1).join(':'):''
 return timingSafeEqual(digest(given),digest(token))
}

export function serve(o,env=environment(o)){
 const server=http.createServer(async(req,res)=>{
  try{
   const why=refuse(req,o)
   if(why){res.writeHead(why==='token'?401:403,{'content-type':'text/plain',...(why==='token'&&o.open?{'www-authenticate':'Basic realm="Takaloka Studio"'}:{})});res.end('Ditolak: '+why);return}
   if(pathOf(req)==='/mcp'&&req.method!=='POST'){res.writeHead(405,{allow:'POST'});res.end();return}
   const chunks=[];for await(const c of req)chunks.push(c)
   const body=chunks.length?Buffer.concat(chunks):undefined
   const headers=new Headers()
   for(const [k,v] of Object.entries(req.headers))if(!['oai-authenticated-user-id','authorization','host','connection'].includes(k))headers.set(k,Array.isArray(v)?v.join(', '):v)
   const response=await app.fetch(new Request('http://127.0.0.1'+req.url,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:body}),env)
   res.writeHead(response.status,Object.fromEntries(response.headers))
   res.end(Buffer.from(await response.arrayBuffer()))
  }catch(e){res.writeHead(500,{'content-type':'text/plain'});res.end('Galat server lokal')}
 })
 return new Promise(ok=>server.listen(o.port,o.host,()=>ok(server)))
}

export async function stdio(o,env=environment(o),input=process.stdin,output=process.stdout){
 const lines=createInterface({input,crlfDelay:Infinity})
 for await(const line of lines){
  if(!line.trim())continue
  let message
  try{message=JSON.parse(line)}catch{output.write(JSON.stringify({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}})+'\n');continue}
  const reply=await rpc(env,message)
  if(reply)output.write(JSON.stringify(reply)+'\n')
 }
}

if(isMain(import.meta.url)){
 const o=options(process.argv.slice(2))
 if(o.mode==='stdio')await stdio(o)
 else{
  await serve(o)
  console.error(`Takaloka Studio lokal: editor http://${o.host}:${o.port}/  MCP http://${o.host}:${o.port}/mcp  data ${o.data}`)
 }
}
