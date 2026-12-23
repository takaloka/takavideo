// Any MCP client, not only ChatGPT, can reach the director tools.
import app from '../worker/index.js'
import {memoryBucket} from './bucket.mjs'
import assert from 'node:assert/strict'

const bucket=memoryBucket()
const mcp=(headers,env,body={id:1,method:'tools/call',params:{name:'read_timeline',arguments:{}}})=>app.fetch(new Request('https://studio/mcp',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)}),{BUCKET:bucket,...env})
const text=async r=>JSON.parse((await r.json()).result.content[0].text)

// ChatGPT hosting keeps working exactly as before.
assert.equal((await text(await mcp({'oai-authenticated-user-id':'gpt-user'},{}))).revision,'0')

// A bearer token maps to a user only when the deployment names it.
const tokens=JSON.stringify({'rahasia-panjang-claude-0001':'takaloka'})
let r=await mcp({authorization:'Bearer rahasia-panjang-claude-0001'},{STUDIO_TOKENS:tokens})
assert.equal((await r.json()).result.isError,undefined)
r=await mcp({authorization:'Bearer salah'},{STUDIO_TOKENS:tokens})
assert.equal((await r.json()).result.isError,true)
r=await mcp({authorization:'Bearer rahasia-panjang-claude-0001'},{})
assert.equal((await r.json()).result.isError,true,'no token map, no identity')

// A token user and a ChatGPT user with the same name share nothing unless mapped.
await app.fetch(new Request('https://studio/project',{method:'POST',headers:{authorization:'Bearer rahasia-panjang-claude-0001','x-studio':'1'},body:JSON.stringify({revision:'0',project:{ar:'9:16',tracks:[],media:{},markers:[],clips:[]}})}),{BUCKET:bucket,STUDIO_TOKENS:tokens})
assert.equal((await text(await mcp({authorization:'Bearer rahasia-panjang-claude-0001'},{STUDIO_TOKENS:tokens}))).project.ar,'9:16')
assert.equal((await text(await mcp({'oai-authenticated-user-id':'gpt-user'},{}))).project,null)

// Short or malformed token maps are ignored instead of opening the door.
r=await mcp({authorization:'Bearer abc'},{STUDIO_TOKENS:JSON.stringify({abc:'x'})})
assert.equal((await r.json()).result.isError,true,'tokens shorter than 16 characters are refused')
r=await mcp({authorization:'Bearer rahasia-panjang-claude-0001'},{STUDIO_TOKENS:'{not json'})
assert.equal((await r.json()).result.isError,true)

// A local single-user runner names its user; the ChatGPT header still wins when present.
assert.equal((await text(await mcp({},{STUDIO_LOCAL_USER:'lokal'}))).revision,'0')
r=await mcp({},{})
assert.equal((await r.json()).result.isError,true)

// The server introduces itself without naming one vendor.
const init=await (await mcp({},{STUDIO_LOCAL_USER:'lokal'},{id:2,method:'initialize',params:{protocolVersion:'2025-06-18'}})).json()
assert.equal(init.result.serverInfo.name,'Takaloka Studio')
assert.ok(!/ChatGPT/i.test(init.result.instructions))
console.log('Identity: ChatGPT header, bearer tokens, local user, isolation and refusals passed')
