/* Takaloka Studio inside a Claude artifact.
   The page was written for a Worker that answers /project, /sample and /browser.
   An artifact has no server, so those three requests are answered here, in the page,
   from the artifact's own database (shared, readable by Claude) and asset store.
   Without the database (a preview outside Claude) the project stays in this browser. */
(()=>{
 const real=window.fetch.bind(window)
 const DOC='studio/proyek'
 let dbP=null,assetsP=null
 const cap=n=>(window.claude?.use?.(n)||Promise.resolve(null)).catch(()=>null)
 const db=()=>dbP||=cap('db')
 const assets=()=>assetsP||=cap('assets')
 const reply=(body,status=200)=>new Response(status===304?null:JSON.stringify(body),{status,headers:{'content-type':'application/json'}})
 const newRev=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8)
 const me=Math.random().toString(36).slice(2)+Date.now().toString(36)
 const wait=ms=>new Promise(ok=>setTimeout(ok,ms))
 // Outside Claude, or when this visitor has no database, the project lives in
 // this browser only. `local` lets the editor say so.
 function kept(){
  try{return {...(JSON.parse(localStorage.getItem('takaloka-studio')||'null')||{revision:'0',project:null}),local:true}}
  catch{return {revision:'0',project:null,local:true}}
 }
 // A document holds at most 256 KiB. A longer project is stored as text in parts
 // under studio/proyek/<revision>/, written before the main document names them,
 // so a reader finds either the old project whole or the new one whole.
 const ROOM=230*1024,PIECE=80000,size=v=>new TextEncoder().encode(JSON.stringify(v)).length
 const partPath=(revision,i)=>DOC+'/'+revision+'/'+i
 function pieces(text){
  const out=[]
  for(let i=0;i<text.length;){
   let end=Math.min(text.length,i+PIECE)
   if(end<text.length&&/[\uD800-\uDBFF]/.test(text[end-1]))end--
   out.push(text.slice(i,end));i=end
  }
  return out
 }
 async function fresh(d){
  const s=await d.doc(DOC).get()
  // A copy from an earlier visit may be older than what another device saved.
  if(s.metadata?.fromCache)throw Error('Data terbaru belum tersedia')
  return s.exists?s.data():null
 }
 async function load(){
  const d=await db();if(!d)return kept()
  for(let tries=0;;tries++){
   const row=await fresh(d),revision=row?.revision||'0'
   if(!row?.parts)return {revision,project:row?.project||null}
   const texts=await Promise.all(Array.from({length:row.parts},async(_,i)=>{const s=await d.doc(partPath(revision,i)).get();return s.exists?s.data().text:null}))
   if(texts.every(t=>t!=null))return {revision,project:JSON.parse(texts.join(''))}
   // Parts vanish when a newer save replaces them: read again before giving up.
   if(tries===2)throw Error('Proyek belum lengkap terbaca')
   await wait(300)
  }
 }
 async function store(d,revision,project,old){
  const row={revision,project,updated:new Date().toISOString(),by:'editor'}
  if(size(row)>ROOM){
   const list=pieces(JSON.stringify(project))
   await Promise.all(list.map((text,i)=>d.doc(partPath(revision,i)).set({text})))
   row.project=null;row.parts=list.length
  }
  await d.doc(DOC).set(row)
  for(let i=0;i<(old?.parts||0);i++)await d.doc(partPath(old.revision,i)).delete().catch(()=>{})
 }
 // The database has no conditional write, so tabs take turns: whoever holds the
 // lease compares the revision and writes. A lease cannot be handed back, only
 // shortened, so the next tab waits about a second.
 async function lease(d,name,ttlMs){return (await d.doc('studio/'+name).acquire({holder:me,ttlMs})).acquired}
 async function turn(d,work){
  const until=Date.now()+12000
  while(!await lease(d,'kunci-simpan',10000)){if(Date.now()>until)throw Error('Tab lain sedang menyimpan');await wait(150)}
  try{return await work()}finally{lease(d,'kunci-simpan',1000).catch(()=>{})}
 }
 let writing=Promise.resolve()
 async function project(req,init){
  if((init?.method||'GET').toUpperCase()==='GET'){
   const h=new Headers(init?.headers||{}),known=h.get('if-none-match'),d=await db()
   if(known&&(d?(await fresh(d))?.revision||'0':kept().revision)===known)return reply(null,304)
   return reply(await load())
  }
  const data=JSON.parse(init.body)
  const run=writing.then(async()=>{
   const d=await db(),revision=newRev()
   if(!d){
    if(kept().revision!==data.revision)return reply({message:'Konflik versi'},409)
    try{localStorage.setItem('takaloka-studio',JSON.stringify({revision,project:data.project}))}catch{throw Error('Penyimpanan browser penuh')}
    return reply({revision,local:true})
   }
   return turn(d,async()=>{
    const old=await fresh(d)
    if((old?.revision||'0')!==data.revision)return reply({message:'Konflik versi'},409)
    await store(d,revision,data.project,old);return reply({revision})
   })
  })
  writing=run.catch(()=>{});return run
 }
 // Notes about a file (volume, silences, speech, frames) for Claude to read.
 async function sample(init){
  const data=JSON.parse(init.body),d=await db();if(!d)return reply({ok:true})
  const A=await assets(),frames=[]
  for(const f of data.frames||[]){
   let asset=null
   if(A&&f.data){try{const bin=atob(f.data),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i)
    asset=(await A.upload(new File([u],'cuplikan-'+data.key+'-'+frames.length+'.jpg',{type:'image/jpeg'}),{type:'image/jpeg'})).id}catch{}}
   frames.push({t:f.t,metrics:f.metrics,color:f.color,asset})
  }
  // Keep every field Studio sends (scan, accents, identity, musicVersion...) except the raw pictures.
  const rest={...data};delete rest.frames;delete rest.moments
  const doc={...rest,frames,
   note:'Waktu dalam detik SUMBER di dalam file. frames[].asset adalah cuplikan gambar yang bisa dilihat.'}
  if(/^[A-Za-z0-9_.~:@+-]{1,200}$/.test(data.key))await d.doc('analisis/'+data.key).set(doc).catch(()=>{})
  return reply({ok:true})
 }
 // Studio asks whether a file was already analysed, so it can skip the work (same rules as the Worker).
 async function sampleCheck(init){
  const data=JSON.parse(init.body),d=await db()
  if(!d||!/^[a-zA-Z0-9-]{1,80}$/.test(data.key||'')||!/^[a-f0-9]{64}$/.test(data.identity||''))return reply({hit:false})
  const snap=await d.doc('analisis/'+data.key).get(),row=snap.exists?snap.data():null
  if(row?.identity&&row.identity!==data.identity)return reply({hit:false,mismatch:true})
  if(!row?.scan?.length||!row.frames?.length||row.identity!==data.identity)return reply({hit:false})
  const {beats,loud,silence,estimatedSpeech}=row
  return reply({hit:true,musicVersion:row.musicVersion,count:row.scan.length,beats,loud,silence,estimatedSpeech})
 }
 // Commands from Claude. Claude writes studio/perintah {jobs:[{id,action,...}]};
 // Studio's own job loop polls here, runs one job, and the result lands in hasil/<id>.
 // Pictures and sound go to the asset store so Claude can open them.
 const ALLOWED=['import','frame','review_frames','listen','scan_source','play','pause','seek','fit','zoom','undo','redo','beats','freeze','select_clip','select_left','select_right','browser_info','export_probe','export_check']
 const finished=new Set()
 async function upload(b64,name,type){
  const A=await assets();if(!A||!b64)return null
  const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i)
  return (await A.upload(new File([u],name,{type}),{type})).id
 }
 // Claude adds its own media (B-roll, sound effects) from the artifact's assets:
 // {action:'import', url:'/_blob/..', name:'broll.mp4', type:'video/mp4'}
 async function importJob(d,j){
  const out={action:'import',at:new Date().toISOString()}
  try{
   const st=window.__studio;if(!st)throw Error('Studio belum siap')
   if(typeof j.url!=='string'||!j.url.startsWith('/')||typeof j.name!=='string')throw Error('url atau name tidak valid')
   const have=Object.keys(st.mInfo).find(k=>st.mInfo[k].name===j.name)
   if(have){Object.assign(out,{state:'done',detail:'Sudah ada',media:have})}
   else{
    const r=await real(j.url);if(!r.ok)throw Error('HTTP '+r.status)
    const blob=await r.blob(),file=new File([blob],j.name,{type:j.type||blob.type})
    await st.addFiles([file])
    const id=Object.keys(st.mInfo).find(k=>st.mInfo[k].name===j.name)
    if(!id)throw Error('Impor gagal')
    Object.assign(out,{state:'done',detail:'Diimpor',media:id,dur:st.mInfo[id].dur})
   }
  }catch(e){Object.assign(out,{state:'failed',detail:String(e.message||e)})}
  await d.doc('hasil/'+j.id).set(out)
 }
 async function browser(init){
  const body=JSON.parse(init?.body||'{}'),d=await db()
  if(!d)return reply({job:null})
  if(body.type==='poll'){
   const s=await d.doc('studio/perintah').get()
   for(const j of (s.exists&&s.data().jobs)||[]){
    if(!j||typeof j.id!=='string'||!/^[A-Za-z0-9_-]{1,60}$/.test(j.id)||finished.has(j.id))continue
    if((await d.doc('hasil/'+j.id).get()).exists){finished.add(j.id);continue}
    // One tab works on commands at a time. Look again once the lease is ours:
    // the previous holder may just have finished this one.
    if(!await lease(d,'kunci-perintah',60000))return reply({job:null})
    if((await d.doc('hasil/'+j.id).get()).exists){finished.add(j.id);continue}
    finished.add(j.id)
    if(!ALLOWED.includes(j.action)){await d.doc('hasil/'+j.id).set({action:j.action,state:'failed',detail:'Perintah tidak diizinkan',at:new Date().toISOString()});continue}
    if(j.action==='import'){await importJob(d,j);continue}
    return reply({job:{...j,token:j.id,revision:j.revision||body.revision}})
   }
   return reply({job:null})
  }
  if(!body.token)return reply({ok:true})
  if(body.state==='running'){await lease(d,'kunci-perintah',60000);return reply({ok:true})}
  const id=body.token,out={state:body.state,detail:body.detail||'',at:new Date().toISOString()}
  if(body.image)out.image=await upload(body.image,'frame-'+id+'.jpg','image/jpeg').catch(()=>null)
  // Sound is kept as base64 text (16 kHz mono WAV) so Claude can fetch and measure it.
  if(body.audio){
   try{const A=await assets();out.audio=A?(await A.upload(new File([body.audio],'suara-'+id+'.txt',{type:'text/plain'}),{type:'text/plain'})).id:null}
   catch(e){out.audio=null;out.audioError=String(e?.message||e).slice(0,200)}
   out.audioFormat='base64 dari WAV 16 kHz mono 16-bit'}
  await d.doc('hasil/'+id).set(out)
  lease(d,'kunci-perintah',1000).catch(()=>{})
  return reply({ok:true})
 }
 window.fetch=function(input,init){
  const url=typeof input==='string'?input:input?.url||''
  let path=''
  try{const u=new URL(url,location.href);if(u.origin===location.origin)path=u.pathname}catch{}
  if(path==='/project'||path.endsWith('/project')&&url.startsWith('/'))return project(input,init).catch(e=>reply({message:e.message||'gagal'},503))
  if(path==='/sample-check')return sampleCheck(init).catch(()=>reply({hit:false}))
  if(path==='/sample')return sample(init).catch(()=>reply({ok:true}))
  if(path==='/browser')return browser(init).catch(()=>reply({job:null}))
  return real(input,init)
 }
})();
