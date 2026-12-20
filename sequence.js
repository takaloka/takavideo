// Source observations are cues, never semantic labels or proof of synchronization.
function sourceSignals(notes,frames,duration){
 const step=notes.stepSeconds||.25
 const levels=Array.isArray(notes.loud)&&notes.loud.every(Number.isFinite)?notes.loud:[]
 const beats=(Array.isArray(notes.beats)?notes.beats:[]).filter(t=>Number.isFinite(t)&&t>=0&&t<duration)
 const intervals=beats.slice(1).map((t,i)=>t-beats[i]).filter(d=>d>0).sort((a,b)=>a-b)
 const median=intervals[Math.floor(intervals.length/2)]
 const energy=[]
 if(Number.isFinite(step)&&step>0){
  const size=Math.max(1,Math.ceil(levels.length/48))
  for(let i=0;i<levels.length&&i*step<duration;i+=size){
   const block=levels.slice(i,i+size)
   energy.push({from:i*step,to:Math.min(duration,(i+block.length)*step),mean:Math.round(block.reduce((x,y)=>x+y,0)/block.length)})
  }
 }
 const times=[0,...frames.map(f=>f.t).filter(Number.isFinite),duration].sort((a,b)=>a-b)
 return {energy:energy.length?energy:null,beatCount:beats.length,
  pulse:intervals.length>=4?{bpmEstimate:Math.round(60/median),regularity:intervals.filter(d=>Math.abs(d-median)<=median*.1).length/intervals.length}:null,
  frameCount:frames.length,maxSampleGap:frames.length?Math.max(...times.slice(1).map((t,i)=>t-times[i])):null,
  interpretation:'Source seconds. Missing energy means unknown. Pulse may be speech, half or double tempo. Verify by listening. Energy changes alone do not establish musical sections.'}
}
const priorities=['speech','music','emotion','action','visual','narrative','chronology']
const factors=obj(Object.fromEntries(priorities.map(k=>[k,num])))
const optionSchema=obj({src:str,from:num,to:num,evidence:str,scores:factors,event:str,angle:str,keepUntil:num},['src','from','to','evidence','scores'])
const sequenceTool=['plan_sequence','Read-only. Supply ordered story moments with alternative source ranges and observed evidence from inspect_source or listening. Choose weights per brief and score each candidate on every weighted factor (0..1). Use event and angle for continuity. keepUntil protects a source time. Optional music starts at musicIn at sequence zero. Only allow trimming to an earlier beat via trimTolerance seconds when safe. Returns a draft, never applies it.',obj({revision:str,brief:str,weights:factors,moments:arr(obj({options:arr(optionSchema),trimTolerance:num},['options'])),music:str,musicIn:num},['revision','brief','weights','moments'])]
function planSequence(p,a,beats){
 const unit=n=>Number.isFinite(n)&&n>=0&&n<=1
 const fields=Object.entries(a.weights||{}),weight=fields.reduce((v,[,n])=>v+n,0)
 check(typeof a.brief==='string'&&a.brief.trim()&&a.brief.length<=1500&&weight>0&&fields.every(([k,n])=>priorities.includes(k)&&unit(n)))
 check(Array.isArray(a.moments)&&a.moments.length>0&&a.moments.length<=150)
 const musicIn=a.musicIn??0
 if(a.music!=null)check(validId(a.music)&&p.media[a.music]&&p.media[a.music].kind!=='img'&&Number.isFinite(musicIn)&&musicIn>=0&&musicIn<p.media[a.music].dur)
 const cuts=[],warnings=[],used=new Set()
 let position=0
 for(const moment of a.moments){
  const tolerance=moment.trimTolerance??0
  check(Number.isFinite(tolerance)&&tolerance>=0&&Array.isArray(moment.options)&&moment.options.length>0&&moment.options.length<=12)
  const ranked=moment.options.map(o=>{
   const m=p.media[o.src]
   check(validId(o.src)&&m&&m.kind!=='aud'&&Number.isFinite(o.from)&&Number.isFinite(o.to)&&o.from>=0&&o.to-o.from>=1/30&&(m.kind==='img'?o.from===0:o.to<=m.dur))
   check(typeof o.evidence==='string'&&o.evidence.trim()&&o.evidence.length<=800)
   check(fields.every(([k,w])=>!w||unit(o.scores?.[k])))
   if(o.keepUntil!=null)check(Number.isFinite(o.keepUntil)&&o.keepUntil>=o.from&&o.keepUntil<=o.to)
   const score=fields.reduce((v,[k,w])=>v+(w?w*o.scores[k]:0),0)/weight
   return {src:o.src,from:o.from,to:o.to,event:o.event,angle:o.angle,evidence:o.evidence,score,keepUntil:o.keepUntil}
  }).sort((x,y)=>y.score-x.score)
  const [best,...alternatives]=ranked
  const start=position,end=start+(best.to-best.from)
  const beat=a.music&&tolerance?beats.findLast(t=>t<=musicIn+end&&t>=musicIn+end-tolerance&&t-musicIn-start>=1/30&&best.from+(t-musicIn-start)>=(best.keepUntil??best.from)):undefined
  position=beat==null?end:beat-musicIn
  check(position<=86400)
  const to=beat==null?best.to:best.from+(position-start)
  const m=p.media[best.src]
  if(cuts.some(c=>p.media[c.src].key===m.key&&c.from<to&&c.to>best.from))warnings.push({start,reason:'Repeated source range'})
  if(best.event&&used.has(best.event))warnings.push({start,reason:'Check action continuity and angle sync against audio'})
  if(best.event)used.add(best.event)
  if(m.words?.some(([l,r])=>l<best.from&&best.from<r||l<to&&to<r))warnings.push({start,reason:'Boundary inside transcript interval'})
  cuts.push({...best,start,to,dur:position-start,beatSourceTime:beat,alternatives})
 }
 if(a.music&&!beats.length)warnings.push({reason:'Beat data unavailable. Kept original ranges.'})
 if(a.music&&musicIn+position>p.media[a.music].dur)warnings.push({reason:'Music ends before sequence'})
 return {revision:a.revision,brief:a.brief,weights:a.weights,music:a.music,musicIn,duration:position,cuts,warnings,applied:false,
  limits:'Scores and observations supplied by editor. Check continuity, sync and all cut boundaries before applying. Source ranges are at normal speed. Draft starts at zero.'}
}
