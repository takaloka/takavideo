// Facts for the AI to judge its own cut by. Nothing here is a score, a rule or
// a style: what reads as empty, repeated or crowded depends on the meaning.
const critiqueMoves=k=>k!=='vol'
function critiqueLayers(p){return p.clips.filter(c=>storyVisual(p,c)&&!c.autoCaption&&c.op!==0)}
// Times when the picture changes, beyond the footage simply playing.
function critiqueMotion(p,layers){
 const spans=[],end=c=>c.start+c.dur
 const continues=(a,b)=>a!==b&&a.type==='media'&&a.src===b.src&&a.track===b.track&&Math.abs(end(a)-b.start)<.01&&(p.media[a.src]?.kind==='img'||Math.abs((a.in||0)+sourceDelta(a,a.dur)-(b.in||0))<.05)
 const byLane=new Map()
 for(const c of layers){if(!byLane.has(c.track))byLane.set(c.track,[]);byLane.get(c.track).push(c)}
 for(const c of layers){
  const lane=byLane.get(c.track)
  if(!lane.some(o=>continues(o,c)))spans.push([c.start,c.start])
  if(!lane.some(o=>continues(c,o)))spans.push([end(c),end(c)])
  if(c.type==='fx'||c.type==='gen'&&c.g?.layers?.some(l=>l.behave?.length))spans.push([c.start,end(c)])
  if(c.ain)spans.push([c.start,c.start+Math.min(c.dur,c.ainDur??1.2)])
  if(c.aout)spans.push([end(c)-Math.min(c.dur,c.aoutDur??1.2),end(c)])
  if(c.tr)spans.push([end(c)-c.tr.d/2,end(c)+c.tr.d/2])
  for(const [k,a] of Object.entries(c.keys||{}))if(critiqueMoves(k))for(let i=1;i<a.length;i++){
   if(Math.abs(a[i][1]-a[i-1][1])<1e-4)continue
   const from=c.start+Math.max(0,a[i-1][0])*c.dur,to=c.start+Math.min(1,a[i][0])*c.dur
   if(to>from)spans.push([from,to])
  }
 }
 return spans.sort((a,b)=>a[0]-b[0])
}
function critiqueStill(spans,from,to){
 const out=[]
 let at=from
 for(const [a,b] of spans){
  if(b<from)continue
  if(a>to)break
  if(a-at>=1)out.push([at,a])
  at=Math.max(at,b)
 }
 if(to-at>=1)out.push([at,to])
 return out.map(([a,b])=>({start:+a.toFixed(2),end:+b.toFixed(2),seconds:+(b-a).toFixed(2)})).sort((a,b)=>b.seconds-a.seconds)
}
function critiqueHow(p,c,speakers){
 const mid=k=>keyValue(c,k,.5),third=v=>v<.38?'low':v>.62?'high':'middle'
 const parts=[c.type==='media'?speakers.has(c.src)?'speaker copy':'picture':{text:'text',fx:'effect '+c.name,gen:'graphic'}[c.type]]
 if(c.type==='media'||c.type==='gen')parts.push('size '+(mid('zm')<.35?'small':mid('zm')<.85?'medium':'full'))
 if(c.type!=='fx')parts.push('x '+third(mid('x')),'y '+third(mid('y')))
 for(const [k,name] of [['person','cut out'],['mask','mask'],['bl','blend'],['ain','enters'],['aout','leaves'],['motion','motion']])if(c[k])parts.push(name+' '+c[k])
 const moving=Object.keys(c.keys||{}).filter(critiqueMoves).sort()
 if(moving.length)parts.push('moves '+moving.join('+'))
 return parts.join(', ')
}
// What the design is made of. Plates are panels, cards, pills and framed windows:
// anything that puts a surface between the viewer and the footage.
function critiquePlate(c){
 if(c.type==='text')return !!c.bg
 if(c.type==='gen')return c.g?.place==='full'||(c.g?.layers||[]).some(l=>l.shape==='box'&&l.fill!==false)
 return c.type==='media'&&!c.person&&(c.mask==='rrect'&&!c.invertMask||!!c.maskCol)
}
function critiqueLook(added,rows){
 const plates=added.filter(critiquePlate).sort((a,b)=>a.start-b.start),texts=added.filter(c=>c.type==='text'),colours=new Set(),entrances={}
 let seconds=0,at=0
 for(const c of plates){const from=Math.max(at,c.start),to=c.start+c.dur;if(to>from){seconds+=to-from;at=to}}
 for(const c of added){
  if(c.type==='text')for(const v of [c.col||'#ffffff',c.bg])if(v)colours.add(v.toLowerCase())
  if(c.maskCol)colours.add(c.maskCol.toLowerCase())
  for(const l of c.g?.layers||[])if(l.color)colours.add(l.color.toLowerCase())
  const enters=c.ain||c.motion
  if(enters)entrances[enters]=(entrances[enters]||0)+1
 }
 const plain=s=>s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,'').split(/\s+/).filter(Boolean)
 const echo=texts.filter(c=>{
  const said=new Set(rows.filter(r=>r.end>c.start-1&&r.start<c.start+c.dur+1).flatMap(r=>plain(r.text))),own=plain(c.name)
  return own.length&&own.every(w=>said.has(w))
 }).map(c=>({id:c.id,text:c.name.slice(0,60),start:+c.start.toFixed(2)}))
 return {plates:{count:plates.length,seconds:+seconds.toFixed(2)},colours:[...colours].sort(),typefaces:[...new Set(texts.map(c=>c.ff||'biasa'))].sort(),
  textSizes:[...new Set(texts.map(c=>+(c.sz||.08).toFixed(3)))].sort((a,b)=>a-b),entrances,echo:echo.slice(0,12)}
}
// What a passage looks and sounds like, independent of where it sits.
function critiqueMark(p,at){
 const parts=p.clips.filter(c=>!c.autoCaption&&c.start<at.end-.02&&c.start+c.dur>at.start+.02).sort((a,b)=>a.track-b.track).map(c=>{
  const {id,track,start,dur,in:offset,keys,wordTimes,stab,curve,src,...rest}=c
  const from=Math.max(start,at.start),to=Math.min(start+dur,at.end),values=[]
  for(let i=0;i<5;i++){
   const t=from+(to-from)*(i+.5)/5,u=(t-start)/dur
   values.push(c.type==='media'?Math.round((offset+sourceDelta(c,t-start))*5):0,...Object.keys(keys||{}).sort().map(k=>k+Math.round(keyValue(c,k,u)*50)))
  }
  return [p.media[src]?.key,Object.entries(rest).sort(([a],[b])=>a<b?-1:1),Math.round((from-at.start)*5),Math.round((to-at.start)*5),values]
 })
 let h=2166136261
 for(const ch of JSON.stringify(parts))h=Math.imul(h^ch.codePointAt(0),16777619)
 return (h>>>0).toString(36)
}
// What the soundtrack does around the moments that change the picture, and where it
// competes with speech. Facts: a quiet entrance can be right, a loud hit can be the point.
function critiqueSound(p,rows,added,sounds,saved,passages){
 const level=(c,u)=>keyValue(c,'vol',u)*10**((c.gainDb||0)/20)
 const isFx=c=>!!sfxFromKey(p.media[c.src]?.key)
 const speech=(a,b)=>rows.filter(r=>r.start<b&&r.end>a)
 // Text that only repeats the words being spoken is a subtitle, not an entrance to mark.
 const plain=s=>String(s).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,'').split(/\s+/).filter(Boolean)
 const subtitle=c=>{if(c.type!=='text')return false;const own=plain(c.name),near=new Set(speech(c.start-1,c.start+c.dur+1).flatMap(r=>plain(r.text)));return own.length&&own.every(w=>near.has(w))}
 const quietEntrances=added.filter(c=>(c.type==='gen'||c.ain)&&!subtitle(c))
  .filter(c=>!sounds.some(s=>s.start>=c.start-.25&&s.start<=c.start+.35))
  .sort((a,b)=>a.start-b.start).slice(0,12).map(c=>({id:c.id,time:+c.start.toFixed(2),what:String(c.name||'').slice(0,40)}))
 const loudOverWords=sounds.filter(c=>isFx(c)&&level(c,0)>.5).map(c=>{const w=speech(c.start,c.start+Math.min(c.dur,.4))[0];return w&&{id:c.id,time:+c.start.toFixed(2),word:w.text,level:+level(c,0).toFixed(2)}}).filter(Boolean).slice(0,12)
 const musicOverSpeech=sounds.filter(c=>!isFx(c)&&c.dur>=2).map(c=>{
  const said=speech(c.start,c.start+c.dur),avg=[.1,.3,.5,.7,.9].reduce((s,u)=>s+level(c,u),0)/5
  return said.length&&avg>.35&&{id:c.id,start:+c.start.toFixed(2),end:+(c.start+c.dur).toFixed(2),level:+avg.toFixed(2),words:said.length}
 }).filter(Boolean).slice(0,8)
 const undecided=saved.passages.filter(x=>x.idea&&!x.idea.sound&&passages.some(q=>q.id===x.id)).map(x=>x.id)
 return {effects:sounds.filter(isFx).length,music:sounds.filter(c=>!isFx(c)).length,quietEntrances,loudOverWords,musicOverSpeech,undecided,
  library:'read_timeline.sounds',use:'Facts, not faults. quietEntrances: graphics and layers that enter with no sound starting within 0.35 s. undecided: passages whose idea has no sound decision (music, effect or deliberate silence).'}
}
function critique(p,saved){
 const rows=storyRows(p),layers=critiqueLayers(p),spans=critiqueMotion(p,layers),total=timelineEnd(p)
 const speaking=new Set(rows.map(r=>r.id)),speakers=new Set([...speaking].map(id=>p.clips.find(c=>c.id===id).src))
 const added=layers.filter(c=>!speaking.has(c.id)),sounds=p.clips.filter(c=>p.media[c.src]?.kind==='aud'&&!speaking.has(c.id)&&c.vol!==0)
 const within=(c,at)=>c.start+c.dur/2>=at.start&&c.start+c.dur/2<=at.end
 const ways=new Map(),passages=[]
 for(const x of saved.passages){
  const at=storyWhere(p,rows,x)
  if(at.state==='gone')continue
  const own=added.filter(c=>within(c,at)),how=[...new Set(own.map(c=>critiqueHow(p,c,speakers)))].sort().join(' | ')
  if(how)ways.set(how,[...(ways.get(how)||[]),x.id])
  const {mark,...seen}=x.seen||{},fresh=x.seen&&mark===critiqueMark(p,at)
  passages.push({id:x.id,start:at.start,end:at.end,says:x.says,...(x.idea?{see:x.idea.see}:{}),added:own.length,sounds:sounds.filter(c=>c.start>=at.start-.1&&c.start<at.end).length,
   longestStill:critiqueStill(spans,at.start,at.end)[0]?.seconds??0,...(x.seen?{seen:{...seen,stale:!fresh}}:{})})
 }
 passages.sort((a,b)=>a.start-b.start)
 const reused=[],bySource=new Map()
 for(const c of added)if(c.type==='media'&&!speakers.has(c.src)){if(!bySource.has(c.src))bySource.set(c.src,[]);bySource.get(c.src).push(c)}
 for(const [src,list] of bySource){
  const img=p.media[src].kind==='img',range=c=>{const a=c.in||0,b=a+forwardDelta(c,c.dur);return [a,b]}
  const again=list.filter(c=>list.some(o=>{
   if(o===c||o.start<c.start+c.dur+.05&&o.start+o.dur>c.start-.05)return false
   const [a,b]=range(c),[x,y]=range(o)
   return img||Math.min(b,y)-Math.max(a,x)>.3
  }))
  if(again.length)reused.push({src,what:p.media[src].name,times:again.map(c=>+c.start.toFixed(2)).sort((a,b)=>a-b)})
 }
 let busiest=null
 for(const c of added){
  const n=added.filter(o=>o.start<=c.start+1e-6&&o.start+o.dur>c.start+1e-6).length
  if(!busiest||n>busiest.layers)busiest={time:+c.start.toFixed(2),layers:n}
 }
 const look=critiqueLook(added,rows)
 look.plates.share=+(look.plates.seconds/Math.max(total,.01)).toFixed(3)
 return {passages,look,still:critiqueStill(spans,0,total).slice(0,3),
  sameArrangement:[...ways].filter(([,ids])=>ids.length>1).sort((a,b)=>b[1].length-a[1].length).map(([how,ids])=>({how,passages:ids,of:passages.length})),
  reused,busiest,sounds:sounds.length,sound:critiqueSound(p,rows,added,sounds,saved,passages),
  ideaNotOnScreen:passages.filter(x=>x.see&&!x.added&&!x.sounds&&!spans.some(([a,b])=>b>x.start+.05&&a<x.end-.05)).map(x=>x.id),
  unseen:passages.filter(x=>!x.seen||x.seen.stale||x.seen.basis!=='frames').map(x=>x.id),
  notLanding:passages.filter(x=>x.seen&&!x.seen.stale&&!x.seen.lands).map(x=>x.id),
  use:'Facts, not faults. A long still can be tension, a repeat can be a motif. Decide from the meaning. look counts what the design is made of (plates are cards, panels, pills and framed windows; echo is text that only repeats what is being said): weigh it with controls.craft. Watch a passage with control_studio review_frames time+duration, then save_story seen: write what a stranger would understand from picture and sound alone, before rereading the idea. Do this right after each look.'}
}
// Which passages a finished preview showed, remembered by how they look, so a
// look stays valid until that passage itself changes.
function lookedMarks(p,story,job){
 const times=job.action==='review_frames'?(job.schedule?.samples||[]).map(s=>s.time):job.action==='frame'&&!job.src?[job.time]:[]
 const rows=times.length&&story.passages.length?storyRows(p):[]
 return story.passages.map(x=>storyWhere(p,rows,x)).filter(at=>at.state!=='gone'&&times.some(t=>t>=at.start&&t<=at.end)).map(at=>critiqueMark(p,at))
}
function judgeStory(p,story,entries,looked){
 check(Array.isArray(entries)&&entries.length>0)
 const rows=storyRows(p)
 for(const e of entries){
  requireEdit(e&&typeof e==='object','Isi seen dengan objek')
  const {id,lands,...text}=e,x=story.passages.find(x=>x.id===id)
  requireEdit(x,'Bagian '+id+' tidak ada')
  try{
   requireEdit(typeof lands==='boolean','lands wajib true atau false')
   const words=storyFields(text,['reads','change'],['reads'])
   requireEdit(lands||words.change,'change wajib diisi bila maksudnya belum sampai')
   const at=storyWhere(p,rows,x)
   requireEdit(at.state!=='gone','bagian ini tidak ada lagi di timeline')
   const mark=critiqueMark(p,at)
   x.seen={...words,lands,basis:looked.includes(mark)?'frames':'unverified',mark}
  }catch(err){throw Error('Bagian '+id+': '+err.message)}
 }
}
