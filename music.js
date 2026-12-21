// Times are always in source seconds. Labels describe possible transitions,
// not confirmed song structure. A beat grid alone is not evidence of an attack.
function musicMap(row,dur){
 const valid=t=>Number.isFinite(t)&&t>=0&&t<dur
 const grid=Array.isArray(row.beats)?[...new Set(row.beats.slice(0,10000).filter(valid))].sort((a,b)=>a-b):[]
 const measured=Array.isArray(row.accents)&&row.accents.length<=10000
 const hits=measured?row.accents.filter(x=>valid(x[0])):[]
 const dt=row.stepSeconds||.25
 const levels=Array.isArray(row.loud)&&row.loud.every(Number.isFinite)&&dt>0&&Number.isFinite(dt)?row.loud.slice(0,Math.min(3600,Math.ceil(dur/dt))):[]
 const interval=grid.slice(1).map((t,i)=>t-grid[i]).sort((a,b)=>a-b)
 const period=interval[Math.floor(interval.length/2)]
 const regularity=period?interval.filter(t=>Math.abs(t-period)<=period*.12).length/interval.length:0
 const bpm=interval.length>=4&&period>=.25&&period<=1.5?Math.round(60/period):null
 const cues=[]
 let j=0
 for(const t of grid){
  while(j<hits.length&&hits[j][0]<t-.085)j++
  let attack
  for(let k=j;k<hits.length&&hits[k][0]<=t+.085;k++)if(!attack||hits[k][1]>attack[1])attack=hits[k]
  const level=levels[Math.floor(t/dt)]
  if(level!=null&&level<5&&!attack)continue
  if(measured&&(!attack||attack[1]<20))continue
  cues.push({at:t,strength:attack?.[1]??null,band:attack?['low','mid','high'][attack[2]]:null,attack:attack?.[0]})
 }
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length
 const width=Math.max(1,Math.round((bpm&&regularity>=.65?period*2:1)/dt))
 const blocks=[]
 for(let i=0;i<levels.length;i+=width){
  const v=levels.slice(i,i+width)
  blocks.push({from:i*dt,to:Math.min(dur,(i+v.length)*dt),energy:Math.round(mean(v))})
 }
 const events=[]
 for(let i=1;i<blocks.length;i++){
  const b=blocks[i],prev=blocks[i-1],next=blocks[i+1]
  if(b.to-b.from<width*dt*.65)continue
  const jump=b.energy-prev.energy
  const sustained=next&&Math.sign(jump)*(next.energy-prev.energy)>=8
  if(Math.abs(jump)>=13&&sustained){
   const accent=cues.find(c=>c.at>=b.from-.1&&c.at<b.to&&c.strength>=60)
   events.push({at:b.from,kind:jump<0?'breakdown':accent?'drop':'energy rise',delta:jump,accent:accent?.at})
  }
  if(i>=3){
   const start=blocks[i-3]
   if(b.energy-start.energy>=12&&[i-2,i-1,i].every(k=>blocks[k].energy-blocks[k-1].energy>=2&&blocks[k].energy-blocks[k-1].energy<13)){
    const last=events.at(-1)
    if(last?.kind==='build'&&last.to===b.from)last.to=b.to
    else events.push({at:start.from,to:b.to,kind:'build'})
   }
  }
 }
 const sections=[]
 for(const b of blocks){
  const level=b.energy<5?'quiet':b.energy<40?'low':b.energy<70?'medium':'high'
  const last=sections.at(-1)
  if(last?.level===level)last.to=b.to
  else sections.push({from:b.from,to:b.to,level})
 }
 const accents=[...cues].filter(c=>c.strength>=60).sort((a,b)=>b.strength-a.strength).slice(0,32).sort((a,b)=>a.at-b.at)
 const summary={bpm,regularity:+regularity.toFixed(2),measured,beatCount:grid.length,usableBeats:cues.length,
  coverage:Math.min(dur,levels.length*dt),sections:sections.slice(0,80),events:events.slice(0,60),accents,
  truncated:events.length>60||sections.length>80||cues.filter(c=>c.strength>=60).length>32,
  limits:'Candidate sections and beat accents in source seconds. Listen before assigning musical meaning. Band is the strongest envelope rise, not an instrument. A regular grid can drift or be half/double time.'}
 for(const cue of cues){
  const transition=events.find(e=>e.kind==='drop'&&e.accent===cue.at||e.kind==='breakdown'&&Math.abs(e.at-cue.at)<.15)
  if(transition)cue.transition=transition.kind
 }
 return {summary,cues}
}
function musicBoundary(map,start,end,musicIn,best,mode,tolerance,words,keep){
 if(mode==='hold'||!tolerance)return {reason:'hold requested'}
 if(!map.cues.length)return {reason:'no supported pulse'}
 if(mode==='auto'&&(!map.summary.bpm||map.summary.regularity<.65))return {reason:'uncertain pulse'}
 const target=musicIn+end
 if(mode==='auto'&&map.summary.measured&&map.cues.length<map.summary.beatCount*.35)return {reason:'sparse accents'}
 let choice,score=-Infinity,reason='no safe beat in window'
 // A creative draft can evaluate many alternative paths at different offsets.
 let lo=0,hi=map.cues.length
 while(lo<hi){
  const mid=Math.floor((lo+hi)/2)
  if(map.cues[mid].at<=target)lo=mid+1
  else hi=mid
 }
 for(let i=lo-1;i>=0;i--){
  const c=map.cues[i],trim=target-c.at
  if(trim<0)continue
  if(trim>tolerance)break
  if(mode==='auto'&&c.strength!=null&&c.strength<60&&(c.transition==='breakdown'||trim>.25)){reason='weak accent';continue}
  if(mode==='accent'&&!(c.strength>=60))continue
  const duration=c.at-musicIn-start,to=best.from+duration
  if(duration<1/30||to<(best.keepUntil??best.from)||to<keep){reason='protected moment';continue}
  if(words?.some(([l,r])=>l<to&&to<r)){reason='protected speech';continue}
  const bonus=c.transition==='drop' ? .2 : 0
  const value=mode==='beat' ? -trim : (c.strength??0)/100+bonus-.45*trim/tolerance
  if(value>score){choice=c;score=value}
 }
 return choice?{...choice,reason:choice.strength>=60?'accent':'beat'}:{reason}
}
