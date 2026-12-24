/* ---------- sound map: effects from what happens on the timeline ----------
 * Reads the timeline for moments the viewer should feel (an insert cutting in, a
 * panel sliding in, a graphic or a big word arriving, a return to the speaker, a
 * title) and proposes one built-in effect per moment, quieter than the voice.
 * A starting point the AI or the user edits, not a rule: subtitles, text exits and
 * layers that only copy the speaker stay silent, and effects already placed near a
 * moment are kept instead of doubled.
 */
const SOUND_ROLES={
 split:{sounds:['whoosh','swish-cepat','whoosh-panjang'],db:0,lead:.15,prio:7,why:'panel atau insert sebagian masuk'},
 cut:{sounds:['shutter','klasik-shutter'],db:0,lead:0,prio:5,why:'pindah ke insert layar penuh'},
 back:{sounds:['geser','swish-cepat'],db:-5,lead:.05,prio:3,why:'kembali ke pembicara'},
 graphic:{sounds:['pop','gelembung','toggle'],db:-2,lead:0,prio:4,why:'grafis muncul'},
 text:{sounds:['klik','tik','toggle'],db:-2,lead:0,prio:3,why:'teks penekanan muncul'},
 title:{sounds:['impact'],db:2,lead:0,prio:9,why:'judul'},
 riser:{sounds:['riser'],db:-3,lead:0,prio:8,why:'menuju judul'},
 transition:{sounds:['whoosh','swish-cepat'],db:-1,lead:.2,prio:6,why:'transisi antar-klip'}
}
// Which moments each density keeps, and how loud each level sits: about 14 dB
// (subtle) or 8 dB (punchy) under speech, given the library's -14 dB RMS effects.
const SOUND_DENSITY={kunci:['title','riser','split','cut','transition'],utama:['title','riser','split','cut','transition','graphic','text','back'],semua:['title','riser','split','cut','transition','graphic','text','back','word']}
const SOUND_LEVEL={subtle:.16,punchy:.32}
function soundMap(p,{density='utama',level='subtle'}={}){
 requireEdit(SOUND_DENSITY[density],'density: kunci, utama atau semua')
 requireEdit(SOUND_LEVEL[level],'level: subtle atau punchy')
 const keep=new Set(SOUND_DENSITY[density]),base=SOUND_LEVEL[level],total=timelineEnd(p)
 const rows=speechRows(p),speaking=new Set(rows.map(r=>r.id)),speakers=p.clips.filter(c=>speaking.has(c.id))
 const end=c=>c.start+c.dur
 const plain=s=>String(s).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,'').split(/\s+/).filter(Boolean)
 const subtitle=c=>{
  if(c.autoCaption)return true
  const own=plain(c.name),near=new Set(rows.filter(r=>r.start<end(c)+1&&r.end>c.start-1).flatMap(r=>plain(r.text)))
  return own.length>0&&own.every(w=>near.has(w))
 }
 // A layer of the same shot at the same moment is depth (cut-outs, room plates), not a new picture.
 const copyOfSpeaker=c=>speakers.some(s=>s.src===c.src&&s.start<=c.start+.02&&end(s)>=c.start-.02&&Math.abs((s.in||0)+sourceDelta(s,c.start-s.start)-(c.in||0))<.5)
 const events=[]
 // Where the moment happens across the frame, so its sound can sit there in the stereo field
 // (after Cinetic v3's stereo that follows the picture, MIT). Centre-frame moments stay centred.
 const across=c=>{const k=c.keys?.x?.[0]?.[1];const x=Number.isFinite(k)?k:Number.isFinite(c.x)?c.x:.5;return Math.min(1,Math.max(0,x))}
 const add=(time,role,why,c)=>{if(keep.has(role)&&time>=0&&time<total-.05)events.push({time,role,why,x:c&&!['back','title','riser','transition'].includes(role)?across(c):.5})}
 for(const c of p.clips){
  if(speaking.has(c.id)||c.op===0)continue
  const kind=c.type==='media'?p.media[c.src]?.kind:null
  if(kind==='aud')continue
  if(c.type==='media'){
   if(c.person||copyOfSpeaker(c))continue
   const full=!c.mask&&(c.zm??1)>=.98
   add(c.start,full?'cut':'split',(c.name||'insert').slice(0,40),full?null:c)
   const after=speakers.some(s=>s.start<=end(c)+.02&&end(s)>end(c)+.2)
   const chained=p.clips.some(o=>o!==c&&o.type==='media'&&!speaking.has(o.id)&&Math.abs(o.start-end(c))<.1)
   if(after&&!chained)add(end(c),'back',(c.name||'insert').slice(0,40))
  }else if(c.type==='gen')add(c.start,'graphic',(c.name||'grafis').slice(0,40),c)
  else if(c.type==='text'&&!subtitle(c)){
   const big=(c.sz||.08)>=.1
   if(big&&(c.sz||.08)>=.14){add(c.start,'title',c.name.slice(0,40));if(c.start>=2.6)add(c.start-2.5,'riser',c.name.slice(0,40))}
   else add(c.start,big||c.ain||c.motion?'text':'word',c.name.slice(0,40),c)
  }
  if(c.tr&&storyVisual(p,c))add(end(c),'transition',c.tr.n)
 }
 // One sound per moment: the stronger role wins within 0.3 s, and a sound already placed near a moment stays.
 const placed=p.clips.filter(c=>sfxFromKey(p.media[c.src]?.key)).map(c=>c.start)
 events.sort((a,b)=>a.time-b.time||SOUND_ROLES[b.role==='word'?'text':b.role].prio-SOUND_ROLES[a.role==='word'?'text':a.role].prio)
 const chosen=[]
 for(const e of events){
  if(placed.some(t=>Math.abs(t-e.time)<.3))continue
  const role=SOUND_ROLES[e.role==='word'?'text':e.role],near=chosen.find(x=>Math.abs(x.time-e.time)<.3)
  if(near){if(SOUND_ROLES[near.role==='word'?'text':near.role].prio>=role.prio)continue;chosen.splice(chosen.indexOf(near),1)}
  chosen.push(e)
 }
 chosen.sort((a,b)=>a.time-b.time)
 const turn={}
 return chosen.map(e=>{
  const role=SOUND_ROLES[e.role==='word'?'text':e.role],i=turn[e.role]=(turn[e.role]??-1)+1
  const id=role.sounds[i%role.sounds.length],fx=sfxById(id)
  const time=+Math.max(0,e.time-role.lead).toFixed(3)
  const vol=+Math.min(.6,base*10**(((e.role==='word'?-3:role.db))/20)).toFixed(2)
  // Never hard left or right: a phone speaker and mono playback still carry it.
  const pan=Math.abs(e.x-.5)<.08?0:+Math.min(.6,Math.max(-.6,(e.x-.5)*1.4)).toFixed(2)
  return {time,end:+Math.min(total,time+fx.dur).toFixed(3),sfx:id,vol,...(pan?{pan}:{}),role:e.role,why:role.why+': '+e.why}
 }).filter(e=>e.end-e.time>=1/30)
}
