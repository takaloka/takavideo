// AI translates the brief into a treatment and source-backed story beats.
// The planner evaluates complete sequences without writing project state.
const treatmentSchema=obj({goal:str,audience:str,tone:str,look:str,sound:str,pace:num,targetSeconds:num},['goal','audience','tone','look'])
const storySchema=obj({purpose:str,energy:num},['purpose','energy'])
function directionBrief(a){
 const d=a.direction
 const text=v=>typeof v==='string'&&v.trim()&&v.length<=400
 const unit=v=>Number.isFinite(v)&&v>=0&&v<=1
 check(d&&['goal','audience','tone','look'].every(k=>text(d[k]))&&unit(d.pace))
 check(d.sound===undefined||text(d.sound))
 check(d.targetSeconds===undefined||Number.isFinite(d.targetSeconds)&&d.targetSeconds>0&&d.targetSeconds<=86400)
 check(a.moments.every(m=>text(m.story?.purpose)&&unit(m.story.energy)))
 const order=priorities.filter(k=>a.weights[k]>0).sort((l,r)=>a.weights[r]-a.weights[l])
 const lead=order[0]
 const approach={
  speech:['Pertahankan satu gagasan per potongan. Sisipkan gambar pendukung saat kalimat tetap utuh.','Utamakan dialog dan cek jeda napas.'],
  music:['Gunakan perubahan frasa musik untuk berpindah adegan.','Dengarkan aksen dan perubahan energi sebelum menyelaraskan potongan.'],
  action:['Pertahankan arah gerak dan akhir aksi antar-shot.','Jaga ketepatan suara aksi terhadap gambar.'],
  emotion:['Beri waktu pada reaksi sebelum berpindah sudut.','Pertahankan jeda yang mendukung reaksi.'],
  narrative:['Tunjukkan hubungan sebab akibat dan pertahankan konteks.','Jaga kesinambungan informasi yang terdengar.'],
  visual:['Hubungkan komposisi, arah pandang, dan detail yang relevan.','Pastikan perubahan suara mendukung perpindahan visual.'],
  chronology:['Jaga urutan peristiwa dan periksa waktu pengambilan.','Periksa kesinambungan ambience saat berpindah sudut.']
 }
 const [picture,sound]=approach[lead]
 return {goal:d.goal,audience:d.audience,tone:d.tone,look:d.look,pace:d.pace,targetSeconds:d.targetSeconds,
  priorities:order,picture,sound:d.sound||sound,source:'AI treatment based on the brief. Scores and story order supplied by editor. Durations are soft targets.'}
}
function directStory(p,a,groups,index,map,brief){
 const n=groups.length,offset=a.musicIn??0
 const blocked=[],pool=[]
 const overlap=(x,y)=>x.from<y.to&&x.to>y.from
 for(const [i,options] of groups.entries()){
  const choices=[]
  for(const x of options){
   const m=p.media[x.src],row=index.get(m.key)
   const notes=row.moments.filter(y=>m.kind==='img'||overlap(x,y))
   let reason
   if(notes.some(y=>y.use==='avoid'))reason='avoid'
   else if(notes.some(y=>y.use==='keep'&&(y.from<x.from||y.to>x.to)))reason='partial protected moment'
   else if(m.words?.some(([l,r])=>l<x.from&&x.from<r||l<x.to&&x.to<r))reason='inside transcript interval'
   if(reason){blocked.push({moment:i+1,src:x.src,from:x.from,to:x.to,reason});continue}
   const keep=notes.filter(y=>y.use==='keep')
   const note=keep[0]||notes[0]
   const evidence=keep.length?'keep':notes.length?'review':'editor'
   const choice={...x,event:x.event||note?.event,angle:x.angle||note?.angle}
   if(keep.length)choice.keepUntil=Math.max(x.keepUntil??x.from,...keep.map(y=>y.to))
   choices.push({choice,identity:row.identity||m.key,evidence,shot:note?.shot,uncertain:notes.some(y=>y.uncertainty||y.use==='review')})
  }
  pool.push(choices)
 }
 const gap=pool.findIndex(rows=>!rows.length)
 if(gap!==-1)return {blocked,gap:gap+1}
 const pace=brief.pace
 const targets=a.moments.map(m=>(6-4*pace)*(1+(.5-m.story.energy)*(.6+.8*pace)))
 const sum=targets.reduce((s,x)=>s+x,0)
 // A small beam retains alternatives when the best opening competes with
 // a later moment for the same source. Never duplicate overlapping intervals.
 let paths=[{value:0,elapsed:0,items:[]}]
 for(let i=0;i<n;i++){
  const next=[],moment=a.moments[i]
  for(const path of paths){
   const prev=path.items.at(-1),at=offset+path.elapsed
   const section=map?.summary.sections.find(s=>s.from<=at&&at<s.to)
   const energy=moment.story.energy
   const musicWeight=a.weights.music||0
   const scale=section&&moment.sync!=='hold'?1+musicWeight*({quiet:.3,low:.15,medium:0,high:-.15}[section.level]):1
   const target=targets[i]*(brief.targetSeconds?brief.targetSeconds/sum:1)*scale
   for(const item of pool[i]){
    const x=item.choice,dur=x.to-x.from
    if(path.items.some(y=>y.identity===item.identity&&overlap(y.choice,x)))continue
    if(a.weights.chronology>0&&path.items.some(y=>y.identity===item.identity&&y.choice.from>x.from))continue
    const sameAngle=x.angle&&prev?.choice.angle===x.angle&&prev.choice.event&&prev.choice.event===x.event
    const timing=a.music?musicBoundary(map,path.elapsed,path.elapsed+dur,offset,x,moment.sync??'auto',moment.trimTolerance??0,p.media[x.src].words,x.keepUntil??x.from):null
    const elapsed=timing?.at==null?path.elapsed+dur:timing.at-offset
    const fit=Math.min(2,Math.abs(Math.log((elapsed-path.elapsed)/target)))
    const value=path.value+x.score-.18*fit+(item.evidence==='keep' ? .08 : 0)-(item.uncertain ? .08 : 0)-(sameAngle ? .08 : 0)
     +(timing?.strength||0)*musicWeight*.001
    const story={purpose:moment.story.purpose,energy,targetSeconds:+target.toFixed(2),musicLevel:section?.level,
     shot:item.shot,index:item.evidence,review:item.uncertain,
     focus:brief.priorities[0],durationDelta:+(elapsed-path.elapsed-target).toFixed(2),
     framing:p.media[x.src].kind==='img'?'Pertahankan titik perhatian saat mengatur bingkai.':energy>.7&&brief.priorities[0]==='action'?'Jaga arah dan ruang gerak subjek.':'Jaga komposisi asli dan periksa area penting sebelum memotong bingkai.',
     rhythm:energy<.35?'Beri ruang untuk momen ini.':energy>.7?'Percepat perpindahan setelah aksi selesai.':'Ikuti ritme alami adegan.',
     transition:!prev?'Buka langsung pada momen terpilih.':x.event&&prev.choice.event===x.event?'Cek sinkronisasi aksi sebelum mengganti sudut.':'Gunakan potongan langsung jika konteks tetap jelas.'}
    next.push({elapsed,value,items:[...path.items,{...item,story}]})
   }
  }
  if(!next.length)return {blocked,gap:i+1}
  const rank=x=>x.value-(brief.targetSeconds&&i===n-1?Math.abs(x.elapsed-brief.targetSeconds)/brief.targetSeconds:0)
  paths=next.sort((l,r)=>rank(r)-rank(l)).slice(0,16)
 }
 const items=paths[0].items
 return {blocked,items,alternatives:pool.map((options,i)=>options.filter(o=>o.choice!==items[i].choice).map(o=>o.choice))}
}
