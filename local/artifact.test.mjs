// The artifact's project goes through the director tools and comes back unchanged.
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {memoryBucket} from './bucket.mjs'
import {importArtifact,exportArtifact,storeKey} from './artifact.mjs'
import {toolCaller} from './orchestra.mjs'

const dir=await mkdtemp(join(tmpdir(),'artefak-'))
try{
 const words=[[0,.5,'Halo'],[.5,1,'semua'],[1.2,2,'selamat'],[2,2.6,'datang']]
 const project={ar:'9:16',tracks:[{k:'video',m:false}],markers:[],media:{m1:{name:'wawancara.mov',key:'kunci-1',kind:'vid',dur:10,words},m2:{name:'lain',key:'kunci-2',kind:'vid',dur:4}},
  clips:[{type:'media',id:'c3',name:'wawancara.mov',src:'m1',start:0,dur:10,in:0,track:0}]}
 await writeFile(join(dir,'proyek.json'),JSON.stringify({revision:'abc123',project,by:'editor',updated:'2026-12-23T00:00:00Z'}))
 await mkdir(join(dir,'analisis'))
 const frames=[0,2,4,6,8].map(t=>({t,metrics:{brightness:120,detail:6+t,darkPercent:2,brightPercent:1,change:t?10:null},color:[1,1,1],asset:'aset-'+t}))
 await writeFile(join(dir,'analisis','kunci-1.json'),JSON.stringify({key:'kunci-1',frames,note:'catatan artefak',loud:[1,2,3],stepSeconds:.25}))
 await writeFile(join(dir,'analisis','bukan-media.json'),JSON.stringify({frames:[]}))
 await writeFile(join(dir,'analisis','..%2Fjahat.json'),JSON.stringify({frames:[]}))
 const bucket=memoryBucket(),env={BUCKET:bucket,STUDIO_LOCAL_USER:'saya'}
 const r=await importArtifact(bucket,'saya',dir)
 assert.deepEqual(r,{revision:'abc123',clips:1,media:2,samples:1,board:false})
 assert.ok(bucket.keys().every(k=>k.startsWith(storeKey('saya'))))
 const call=toolCaller(env),P=x=>{assert.ok(!x.isError,x.content?.[0]?.text);return JSON.parse(x.content[0].text)}
 const t=P(await call('read_timeline'))
 assert.equal(t.project.clips[0].id,'c3')
 const f=P(await call('footage_index'))
 assert.deepEqual(f.sources.map(s=>[s.src,s.status]),[['m1','sampled'],['m2','missing']])
 assert.equal(P(await call('inspect_source',{src:'m1'})).observations.length,5)
 // The director refuses to cut inside a spoken word, then plans on word edges.
 const plan={brief:'Sapaan',weights:{speech:1},direction:{goal:'Sapaan',audience:'umum',tone:'hangat',look:'alami',pace:.5},
  moments:[{story:{purpose:'Sapa',energy:.5},options:[{src:'m1',from:0,to:.7,evidence:'uji',scores:{speech:1}}]}]}
 assert.equal(P(await call('plan_sequence',{revision:t.revision,...plan})).cuts.length,0)
 plan.moments[0].options[0].to=1
 assert.equal(P(await call('plan_sequence',{revision:t.revision,...plan})).cuts.length,1)
 const sim=P(await call('edit_clips',{revision:t.revision,dryRun:true,steps:[{op:'set',settings:{assemble:{plan,placement:'append',audio:'source'}}}]}))
 assert.equal(sim.saved,false);assert.equal(sim.changes.added.length,1)
 // An agent board travels with the project.
 P(await call('agent_define',{goal:'Sapaan 1 detik',criteria:['Satu kalimat utuh']}))
 const out=await exportArtifact(bucket,'saya',join(dir,'keluar'))
 assert.equal(out.board,true)
 const back=JSON.parse(await readFile(join(dir,'keluar','proyek-baru.json'),'utf8'))
 assert.deepEqual(back.project,project,'nothing in the project changed');assert.equal(back.by,'claude');assert.notEqual(back.revision,'abc123')
 await writeFile(join(dir,'papan.json'),await readFile(join(dir,'keluar','papan-baru.json'),'utf8'))
 const again=memoryBucket()
 assert.equal((await importArtifact(again,'saya',dir)).board,true)
 console.log('Artifact: import, director tools on artifact data, word-safe planning, simulation, board and unchanged export passed')
}finally{await rm(dir,{recursive:true,force:true})}
