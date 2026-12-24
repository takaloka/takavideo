// Agent orchestration: one shared board per project that any model can drive.
// An orchestrator defines the goal and plans tasks per role; workers claim a
// task, may hand a question to another role, and submit; QC reviews and sends
// work back with notes until it passes or the round limit escalates it to the
// orchestrator. The board keeps the loop honest: nothing is done without a
// review by a different role, and agent_board always names the next step.
const agentRoles={
 orchestrator:{name:'Orkestrator',tools:['agent_board','agent_define','agent_plan','agent_review','agent_resolve','read_timeline','footage_index','editorial_qc'],
  brief:'Pegang tujuan pengguna. Pecah menjadi tugas kecil per peran dengan ketergantungan yang jelas. Sertakan peran sound kecuali pengguna meminta tanpa audio tambahan. Sebelum merencanakan, pastikan story_map.brief sudah dikonfirmasi pengguna; turunkan tujuan dan kriteria dari brief itu. Tinjau tugas QC, selesaikan tugas yang dieskalasi (ulang, terima, atau batalkan) dan tambah tugas bila QC menemukan celah. Jangan mengedit timeline sendiri.'},
 analyst:{name:'Analis footage',tools:['story_map','save_story','read_timeline','footage_index','inspect_source','read_dialogue','correct_transcript','control_studio','studio_status','edit_clips','agent_handoff'],
  brief:'Pahami materi sebelum ada potongan. Baca story_map, bagi pembicaraan menurut perubahan pikiran, dan simpan maksud, peran, perasaan, serta hal yang sulit dibayangkan tiap bagian dengan save_story. Baca semua halaman footage_index, periksa sumber dengan inspect_source, frame dan listen. Bila ada hasil jembatan video ke token (timeline JSON), pakai sebagai bukti tambahan. Simpan momen keep/avoid/review dengan bukti waktu sumber lewat edit_clips footageIndex. Laporkan apa yang ada, apa yang tidak pasti, dan apa yang tidak ada.'},
 director:{name:'Sutradara',tools:['story_map','save_story','control_studio','read_timeline','footage_index','inspect_source','plan_sequence','edit_clips','editorial_qc','studio_status','agent_handoff'],
  brief:'Temukan cara terkuat menyampaikan maksud tiap bagian story_map. Tentukan satu bahasa visual dari isi videonya (about.look), lalu isi idea per bagian: apa yang dilihat dan didengar penonton (idea.sound: musik, efek dari read_timeline.sounds, atau hening yang disengaja), alasannya, dan alternatif yang kamu tolak. Ide lahir dari maknanya, bukan dari daftar gaya. Uji ide penting dengan edit_clips compose dryRun dan lihat hasilnya. Untuk merangkai banyak klip dari nol pakai plan_sequence. Jangan mengganti suntingan manual.'},
 editor:{name:'Editor',tools:['story_map','read_timeline','read_dialogue','edit_dialogue','edit_clips','edit_timeline','control_studio','studio_status','editorial_qc','agent_handoff'],
  brief:'Wujudkan idea di story_map dengan edit_clips compose memakai semua properti yang dibutuhkan (controls.abilities), dan kerjakan suntingan presisi: potong, rapikan dialog, transisi, warna, keyframe. Simulasikan dengan dryRun dulu, baca ulang setelah menyimpan, dan periksa frame di sekitar sambungan.'},
 sound:{name:'Suara',tools:['story_map','read_timeline','read_dialogue','inspect_source','edit_timeline','edit_clips','editorial_qc','control_studio','studio_status','agent_handoff'],
  brief:'Baca maksud dan perasaan tiap bagian di story_map, lalu tentukan apa yang perlu didengar, termasuk kapan harus hening. Pilih dari read_timeline.sounds (efek dengan panjang dan kegunaannya, musik bawaan, audio proyek). Mulai dari edit_clips sound_map dryRun (kepadatan dan level dari brief), buang yang tidak melayani makna, lalu pasang atau tambah lewat compose. Atur musik, efek suara dan mixer, selaraskan dengan ketukan dan aksen, jaga dialog tetap jelas. Baca editorial_qc.creative.sound: momen tanpa suara, efek di atas ucapan, musik yang keras saat bicara. Dengarkan hasil dengan listen dan sebutkan apa yang belum bisa didengar.'},
 graphics:{name:'Teks dan grafis',tools:['story_map','read_timeline','read_dialogue','edit_dialogue','edit_clips','edit_timeline','control_studio','studio_status','agent_handoff'],
  brief:'Buat subtitle, teks kinetik dan grafik gerak yang membuat maksud di story_map terlihat, terutama hal yang sulit dibayangkan. Ikuti about.look dan nilai dengan controls.craft: kartu, panel dan label bukan titik awal. Susun judul sebagai satu bentuk (controls.craft.lockup) dengan pasangan huruf yang kontras. Jaga area aman di controls.frame, jangan menutupi wajah atau teks yang sudah ada, dan periksa frame hasilnya.'},
 qc:{name:'Penilai QC',tools:['story_map','agent_board','agent_review','read_timeline','editorial_qc','record_review','control_studio','studio_status','read_dialogue','inspect_source'],
  brief:'Nilai hasil tugas terhadap instruksinya dan kriteria tujuan, dengan bukti: editorial_qc, frame, listen, review_frames. Tonton tiap bagian dengan review_frames time dan duration, lalu bandingkan yang terlihat dan terdengar dengan maksud di story_map. Baca editorial_qc.creative dan nilai rupanya dengan controls.craft pada frame ukuran penuh: kembalikan bila tampak seperti template. Lulus hanya bila kriteria terpenuhi. Bila belum, kembalikan dengan catatan konkret yang bisa dikerjakan, dan tambahkan tugas susulan untuk peran lain bila perlu. Jangan menilai pekerjaan sendiri.'}
}
const agentRoleNames=Object.keys(agentRoles)
const AGENT_LIMIT={tasks:60,notes:12,log:200,text:2000,short:300,depth:3,asks:5,steps:400,leaseMs:1800000}
const roleSchema={type:'string',enum:agentRoleNames}
const taskInput=obj({id:str,role:roleSchema,title:str,instructions:str,needs:arr(str)},['role','title','instructions'])
const agentTools=[
 ['agent_board','Read the shared agent board: goal, tasks per role, review notes, handoffs and next, the exact next step for the loop. Any model can play any role. Call it first and after every step. Read-only.',obj()],
 ['agent_define','Orchestrator: start a run with the user goal, audience, deliverable and acceptance criteria. Use replace:true only when the user starts a different goal.',obj({goal:str,audience:str,deliverable:str,criteria:arr(str),maxRounds:num,replace:{type:'boolean'}},['goal','criteria'])],
 ['agent_plan','Orchestrator: add tasks per role (analyst, director, editor, sound, graphics, qc) with needs listing task ids that must pass first. cancel lists unstarted task ids to drop. A final acceptance task for QC is kept last automatically.',obj({tasks:arr(taskInput),cancel:arr(str)})],
 ['agent_claim','Worker: take the next ready task for a role. Returns the task, the role brief and tools, results of the tasks it needs, review notes from earlier rounds and answers to handoffs.',obj({role:roleSchema,agent:str},['role'])],
 ['agent_handoff','Worker: ask another role for help on the running task. Creates a sub-task; your task waits and comes back to the queue with the answer once the sub-task passes review.',obj({task:str,role:roleSchema,question:str,agent:str},['task','role','question'])],
 ['agent_submit','Worker: submit the running task with a summary of what was done and evidence (revision, clip ids, times). It goes to review.',obj({task:str,summary:str,outputs:arr(str),revision:str,agent:str},['task','summary'])],
 ['agent_release','Worker: give the running task back to the queue unfinished, for example when the model or a tool stopped working. It costs no review round.',obj({task:str,reason:str,agent:str},['task','reason'])],
 ['agent_review','Reviewer (qc for work, orchestrator for qc tasks): pass or revise a submitted task with concrete notes and per-criterion checks. followUps add tasks for other roles that the revised task then needs.',obj({task:str,verdict:{type:'string',enum:['pass','revise']},notes:str,checks:arr(obj({criterion:str,ok:{type:'boolean'},note:str},['criterion','ok'])),followUps:arr(taskInput),agent:str},['task','verdict','notes'])],
 ['agent_resolve','Orchestrator: settle an escalated task. retry gives one more round, accept closes it as is with a reason, cancel drops it.',obj({task:str,action:{type:'string',enum:['retry','accept','cancel']},note:str},['task','action','note'])]
]
function agentText(v,max=AGENT_LIMIT.text,optional=false){
 if(optional&&v==null)return undefined
 requireEdit(typeof v==='string'&&v.trim().length>0&&v.length<=max,'Teks wajib diisi, maksimal '+max+' karakter')
 return v.trim()
}
function agentLog(board,now,by,event,task){
 board.log.push({at:now,by:by||null,event,...(task?{task}:{})})
 if(board.log.length>AGENT_LIMIT.log)board.log.splice(0,board.log.length-AGENT_LIMIT.log)
}
const agentReviewer=t=>t.role==='qc'?'orchestrator':'qc'
const agentOpen=t=>!['done','cancelled'].includes(t.state)
function agentLive(t,now){return t.state==='running'&&t.until>now}
function agentReady(board,t,now){
 if(!(t.state==='ready'||t.state==='running'&&!agentLive(t,now)))return false
 return t.needs.every(id=>board.tasks.find(x=>x.id===id)?.state==='done')
}
function agentNext(board,now){
 if(!board?.goal)return {do:'define',role:'orchestrator',say:'Tetapkan tujuan dengan agent_define.'}
 if(board.state==='done')return {do:'finish',say:'Semua tugas lulus review. Laporkan hasil ke pengguna.'}
 if(board.steps>=AGENT_LIMIT.steps)return {do:'stop',role:'orchestrator',say:'Batas langkah tercapai. Laporkan ke pengguna apa yang sudah dan belum selesai.'}
 const work=board.tasks.filter(t=>!t.final)
 if(!work.length)return {do:'plan',role:'orchestrator',say:'Buat rencana tugas dengan agent_plan.'}
 const esc=board.tasks.find(t=>t.state==='escalated')
 if(esc)return {do:'resolve',role:'orchestrator',task:esc.id,say:'Tugas melewati batas putaran. Pilih retry, accept atau cancel lewat agent_resolve, atau tambah tugas.'}
 const rev=board.tasks.find(t=>t.state==='review')
 if(rev)return {do:'review',role:agentReviewer(rev),task:rev.id,say:'Nilai tugas ini dengan agent_review.'}
 const ready=board.tasks.find(t=>agentReady(board,t,now))
 if(ready)return {do:'work',role:ready.role,task:ready.id,say:'Ambil dengan agent_claim role '+ready.role+'.'}
 const running=board.tasks.filter(t=>agentLive(t,now))
 if(running.length)return {do:'wait',tasks:running.map(t=>t.id),say:'Tunggu pekerja yang sedang berjalan atau lanjutkan tugas itu.'}
 return {do:'plan',role:'orchestrator',say:'Tidak ada tugas yang bisa jalan (ketergantungan batal atau macet). Perbaiki rencana dengan agent_plan.'}
}
function agentView(board,now){
 if(!board)return {board:null,ready:[],next:agentNext(null,now),roles:agentRoles}
 const counts={}
 for(const t of board.tasks)counts[t.state]=(counts[t.state]||0)+1
 const ready=board.state==='done'?[]:board.tasks.filter(t=>agentReady(board,t,now)).map(t=>({task:t.id,role:t.role}))
 return {board:{...board,log:board.log.slice(-30)},counts,ready,next:agentNext(board,now),roles:agentRoles}
}
function agentTask(board,id,state){
 const t=board.tasks.find(x=>x.id===id)
 requireEdit(t,'Tugas '+id+' tidak ada di papan')
 if(state)requireEdit([].concat(state).includes(t.state),'Tugas '+id+' berstatus '+t.state+', bukan '+[].concat(state).join(' atau '))
 return t
}
function agentAdd(board,input,extra={}){
 requireEdit(board.tasks.length<AGENT_LIMIT.tasks,'Papan penuh (maks '+AGENT_LIMIT.tasks+' tugas)')
 requireEdit(agentRoleNames.includes(input.role)&&input.role!=='orchestrator','Peran tugas harus analyst, director, editor, sound, graphics atau qc')
 let id=input.id
 if(id!=null)requireEdit(typeof id==='string'&&/^[a-z0-9-]{1,32}$/.test(id)&&id!=='final','Id tugas huruf kecil, angka atau tanda hubung')
 else{do id='t'+ ++board.seq;while(board.tasks.some(t=>t.id===id))}
 requireEdit(!board.tasks.some(t=>t.id===id),'Id tugas '+id+' sudah dipakai')
 const needs=input.needs??[]
 check(Array.isArray(needs)&&needs.length<=20&&needs.every(x=>typeof x==='string'))
 const t={id,role:input.role,title:agentText(input.title,AGENT_LIMIT.short),instructions:agentText(input.instructions),needs:[...new Set(needs)],state:'ready',round:0,notes:[],asks:[],...extra}
 board.tasks.push(t)
 return t
}
function agentNeeds(board){
 for(const t of board.tasks)if(t.state!=='cancelled')for(const n of t.needs)requireEdit(board.tasks.some(x=>x.id===n&&!x.final),'Tugas '+t.id+' membutuhkan '+n+' yang tidak ada')
}
function agentCycle(board){
 const seen=new Map()
 const visit=id=>{
  if(seen.get(id)===1)return true
  if(seen.get(id)===2)return false
  seen.set(id,1)
  const t=board.tasks.find(x=>x.id===id)
  for(const n of t?.needs||[])if(visit(n))return true
  seen.set(id,2);return false
 }
 return board.tasks.some(t=>visit(t.id))
}
// The final acceptance task depends on every other open task, so the run cannot
// finish while work remains, and it is always reviewed by the orchestrator.
function agentFinal(board){
 let f=board.tasks.find(t=>t.final)
 if(!f){
  f={id:'final',role:'qc',final:true,title:'Penerimaan akhir',instructions:'Periksa hasil akhir terhadap setiap kriteria tujuan dengan bukti (editorial_qc, frame, listen). Laporkan kriteria yang lolos dan yang belum.',needs:[],state:'ready',round:0,notes:[],asks:[]}
  board.tasks.push(f)
 }
 f.needs=board.tasks.filter(t=>!t.final&&t.state!=='cancelled').map(t=>t.id)
 board.tasks.push(...board.tasks.splice(board.tasks.indexOf(f),1))
}
function agentNote(t,by,round,text){
 t.notes.push({by,round,text})
 if(t.notes.length>AGENT_LIMIT.notes)t.notes.splice(0,t.notes.length-AGENT_LIMIT.notes)
}
// Pure: returns the next board and the reply. The server stores it atomically.
function agentStep(board,name,a,now){
 a=a||{}
 const who=a.agent==null?null:agentText(a.agent,80)
 if(name==='agent_define'){
  requireEdit(!board||board.state==='done'||a.replace===true,'Masih ada run berjalan. Pakai replace:true hanya bila pengguna memulai tujuan lain.')
  const criteria=a.criteria
  requireEdit(Array.isArray(criteria)&&criteria.length>0&&criteria.length<=12,'Beri 1 sampai 12 kriteria penerimaan')
  const rounds=a.maxRounds??3
  requireEdit(Number.isInteger(rounds)&&rounds>=1&&rounds<=6,'maxRounds 1 sampai 6')
  const next={v:1,run:now.toString(36),state:'working',seq:0,steps:1,created:now,updated:now,
   goal:{goal:agentText(a.goal),audience:agentText(a.audience,AGENT_LIMIT.short,true),deliverable:agentText(a.deliverable,AGENT_LIMIT.short,true),criteria:criteria.map(c=>agentText(c,AGENT_LIMIT.short)),maxRounds:rounds},
   tasks:[],log:[]}
  agentLog(next,now,who||'orchestrator','define')
  return {board:next,reply:{defined:true,next:agentNext(next,now)}}
 }
 requireEdit(board?.goal,'Belum ada tujuan. Mulai dengan agent_define.')
 board=structuredClone(board)
 requireEdit(board.state!=='done'||name==='agent_plan','Run sudah selesai. Mulai tujuan baru dengan agent_define.')
 board.steps++;board.updated=now
 let reply
 if(name==='agent_plan'){
  const tasks=a.tasks??[],cancel=a.cancel??[]
  check(Array.isArray(tasks)&&Array.isArray(cancel)&&tasks.length+cancel.length>0)
  for(const id of cancel){
   const t=agentTask(board,id,['ready','revise'])
   requireEdit(!t.final,'Penerimaan akhir tidak bisa dibatalkan')
   t.state='cancelled';agentLog(board,now,who||'orchestrator','cancel',id)
  }
  const added=tasks.map(x=>agentAdd(board,x))
  agentNeeds(board)
  requireEdit(!agentCycle(board),'Ketergantungan tugas berputar')
  // New work reopens the acceptance: whatever it judged is no longer the whole.
  const f=board.tasks.find(t=>t.final)
  if(added.length&&f&&f.state!=='ready'){
   if(board.state==='done'){board.state='working';f.round=0}
   f.state='ready';delete f.until;delete f.owner
  }
  agentFinal(board)
  for(const t of added)agentLog(board,now,who||'orchestrator','plan',t.id)
  reply={added:added.map(t=>t.id),cancelled:cancel}
 }else if(name==='agent_claim'){
  requireEdit(agentRoleNames.includes(a.role),'Peran tidak dikenal')
  const t=board.tasks.find(x=>x.role===a.role&&agentReady(board,x,now))
  if(!t){board.steps--;return {board:null,reply:{task:null,next:agentNext(board,now)}}}
  t.state='running';t.owner=who||a.role;t.until=now+AGENT_LIMIT.leaseMs
  agentLog(board,now,t.owner,'claim',t.id)
  const inputs=t.needs.map(id=>{const x=board.tasks.find(y=>y.id===id);return {id,role:x.role,title:x.title,summary:x.result?.summary,outputs:x.result?.outputs,revision:x.result?.revision}})
  reply={task:t,role:{key:t.role,...agentRoles[t.role]},goal:board.goal,inputs,
   rules:'Kerjakan hanya tugas ini. Pakai alat peran ini. Bila butuh peran lain, pakai agent_handoff. Akhiri dengan agent_submit berisi ringkasan dan bukti. Catatan review sebelumnya wajib ditangani.'}
 }else if(name==='agent_handoff'){
  const t=agentTask(board,a.task,'running')
  requireEdit(a.role!=='orchestrator'&&a.role!==t.role,'Serahkan ke peran lain selain orkestrator')
  requireEdit(t.asks.length<AGENT_LIMIT.asks,'Batas permintaan bantuan per tugas tercapai')
  let depth=0,up=t
  while(up.parent){depth++;up=board.tasks.find(x=>x.id===up.parent)}
  requireEdit(depth<AGENT_LIMIT.depth,'Rantai permintaan bantuan terlalu dalam')
  const sub=agentAdd(board,{role:a.role,title:'Bantuan untuk '+t.id+': '+agentText(a.question,200),instructions:agentText(a.question)},{parent:t.id})
  t.asks.push(sub.id);t.state='waiting';delete t.until
  agentFinal(board)
  agentLog(board,now,who||t.owner,'handoff',sub.id)
  reply={waiting:t.id,subtask:sub.id,role:a.role}
 }else if(name==='agent_submit'){
  const t=agentTask(board,a.task,'running')
  requireEdit(!who||!t.owner||who===t.owner,'Tugas ini dipegang '+t.owner)
  const outputs=a.outputs??[]
  check(Array.isArray(outputs)&&outputs.length<=30)
  t.result={summary:agentText(a.summary),outputs:outputs.map(x=>agentText(x,AGENT_LIMIT.short)),revision:a.revision==null?undefined:agentText(a.revision,80),round:t.round,at:now}
  t.state='review';delete t.until
  agentLog(board,now,who||t.owner,'submit',t.id)
  reply={submitted:t.id,reviewer:agentReviewer(t)}
 }else if(name==='agent_release'){
  const t=agentTask(board,a.task,'running')
  requireEdit(!who||!t.owner||who===t.owner,'Tugas ini dipegang '+t.owner)
  agentNote(t,who||t.owner,t.round,'Dilepas: '+agentText(a.reason,AGENT_LIMIT.short))
  agentLog(board,now,who||t.owner,'release',t.id)
  t.state='ready';delete t.until;delete t.owner
  reply={released:t.id}
 }else if(name==='agent_review'){
  const t=agentTask(board,a.task,'review')
  requireEdit(!who||who!==t.owner,'Penilai tidak boleh menilai pekerjaannya sendiri')
  const notes=agentText(a.notes),checks=a.checks??[]
  check(Array.isArray(checks)&&checks.length<=20)
  for(const c of checks)check(c&&typeof c.ok==='boolean'&&agentText(c.criterion,AGENT_LIMIT.short)&&agentText(c.note,AGENT_LIMIT.short,true)!==null)
  requireEdit(!(a.verdict==='pass'&&checks.some(c=>!c.ok)),'Ada kriteria yang gagal. Pakai verdict revise.')
  t.review={verdict:a.verdict,notes,checks,by:who||agentReviewer(t),round:t.round,at:now}
  if(a.verdict==='pass'){
   requireEdit(!(a.followUps?.length),'Tugas susulan hanya untuk revise')
   t.state='done'
   if(t.parent){
    const parent=board.tasks.find(x=>x.id===t.parent)
    if(parent?.state==='waiting'&&parent.asks.every(id=>board.tasks.find(x=>x.id===id)?.state==='done'||board.tasks.find(x=>x.id===id)?.state==='cancelled')){parent.state='ready'}
    if(parent)agentNote(parent,t.role,parent.round,'Jawaban '+t.id+': '+t.result.summary)
   }
   if(t.final){board.state='done'}
  }else{
   check(a.verdict==='revise')
   const follow=(a.followUps??[]).map(x=>agentAdd(board,x))
   agentNeeds(board)
   t.needs=[...new Set([...t.needs,...follow.map(x=>x.id)])]
   requireEdit(!agentCycle(board),'Tugas susulan membuat ketergantungan berputar')
   agentNote(t,'review',t.round,notes)
   t.round++
   t.state=t.round>=board.goal.maxRounds?'escalated':'ready'
   if(t.state==='ready'&&!t.final)delete t.owner
   agentFinal(board)
  }
  agentLog(board,now,who||agentReviewer(t),a.verdict,t.id)
  reply={task:t.id,state:t.state,round:t.round}
 }else if(name==='agent_resolve'){
  const t=agentTask(board,a.task,'escalated')
  const note=agentText(a.note)
  agentNote(t,'orchestrator',t.round,note)
  if(a.action==='retry'){t.state='ready';board.goal.maxRounds=Math.max(board.goal.maxRounds,t.round+1);delete t.owner}
  else if(a.action==='accept'){t.state='done';t.accepted=note;if(t.final)board.state='done'}
  else{check(a.action==='cancel');requireEdit(!t.final,'Penerimaan akhir tidak bisa dibatalkan');t.state='cancelled'}
  if(t.state!=='ready'&&t.parent){const parent=board.tasks.find(x=>x.id===t.parent);if(parent?.state==='waiting'&&parent.asks.every(id=>['done','cancelled'].includes(board.tasks.find(x=>x.id===id)?.state)))parent.state='ready'}
  agentFinal(board)
  agentLog(board,now,'orchestrator',a.action,t.id)
  reply={task:t.id,state:t.state}
 }else check(false)
 reply.next=agentNext(board,now)
 return {board,reply}
}
