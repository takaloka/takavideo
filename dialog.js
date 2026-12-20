// Source tuples are [start, end, text]. Only audible instances enter the edit.
function speechRows(p){
 const rows=[]
 for(const c of p.clips){
  if(c.type!=='media'||(c.vol===0&&!c.keys?.vol)||p.tracks[c.track]?.m)continue
  const m=p.media[c.src],src=m.from||c.src
  for(const [a,b,text] of p.media[src]?.words||[]){
   let start=c.start+Math.max(0,elapsedFor(c,a-c.in)),end=c.start+Math.min(c.dur,elapsedFor(c,b-c.in))
   if(end-start>.012)rows.push({start,end,text,src,id:c.id})
  }
 }
 return rows.sort((a,b)=>a.start-b.start)
}
function speechHints(rows){
 const w=rows.map(r=>r.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')),out=[]
 for(let i=0;i<w.length;i++){
  if(/^(ee+h?|emm+|hmm+|anu|eh|maksudnya|ralat)$/.test(w[i]))out.push({i,n:1,label:'Cek ucapan'})
  for(let n=Math.min(14,Math.floor((w.length-i)/2));n>=2;n--){
   if(w[i]&&w.slice(i,i+n).every((v,j)=>v===w[i+n+j])&&rows[i+n].start-rows[i+n-1].end<4){
    out.push({i,n,label:'Pengulangan'});i+=n-1;break
   }
  }
 }
 return out
}
function speechEdit(p,ranges,subtitles){
 const cuts=[]
 for(let [a,b] of ranges.sort((x,y)=>x[0]-y[0])){
  check(Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>a)
  const last=cuts.at(-1)
  if(last&&a<=last[1]+.001)last[1]=Math.max(last[1],b)
  else cuts.push([a,b])
 }
 const shift=t=>t-cuts.reduce((sum,[a,b])=>sum+Math.max(0,Math.min(t,b)-a),0)
 let seq=Math.max(0,...p.clips.map(c=>Number(c.id.slice(1))))
 const clips=[]
 for(const c of p.clips){
  if(subtitles&&c.autoCaption)continue
  let left=c.start,finish=c.start+c.dur,first=true
  function emit(right){
   if(right-left<.0001)return
   const x={...c,id:first?c.id:'c'+(++seq),start:Math.max(0,shift(left)),dur:right-left}
   if(c.type==='media'&&p.media[c.src].kind!=='img')speedSlice(c,x,left-c.start,x.dur)
   else cutKeys(c,x,left-c.start,x.dur)
   if(left>c.start+.0001){delete x.ain;delete x.ainDur;delete x.fadeIn}
   if(right<finish-.0001||cuts.some(([a,b])=>a<=finish+.001&&b>finish)){delete x.tr;delete x.aout;delete x.aoutDur;delete x.fadeOut}
   clips.push(x);first=false
  }
  for(const [a,b] of cuts){if(b<=left)continue;if(a>=finish)break;emit(a);left=Math.max(left,b)}
  emit(finish)
 }
 if(!clips.some(c=>c.type==='media'))throw Error('Sisakan sebagian media.')
 const result={...p,clips,markers:p.markers.filter(m=>!cuts.some(([a,b])=>m.t>=a&&m.t<b)).map(m=>({...m,t:shift(m.t)})),tracks:p.tracks.slice()}
 if(subtitles){
  let group,track=result.tracks.length
  for(let r of speechRows(result)){
   if(group&&group.id!==r.id&&r.start<group.end-.04)throw Error('Pilih satu jalur suara untuk subtitle.')
   if(!group||group.id!==r.id||r.start-group.end>.48||group.c.name.length+r.text.length>25||r.end-group.c.start>2.8||/[.!?]$/.test(group.c.name)){
    const c={type:'text',name:r.text,id:'c'+(++seq),track,in:0,start:r.start,dur:r.end-r.start,autoCaption:true,x:.5,y:.81,col:'#ffffff',sz:.057}
    clips.push(c);group={id:r.id,end:r.end,c}
   }else{group.c.name+=' '+r.text;group.end=r.end;group.c.dur=r.end-group.c.start}
  }
  if(!group)throw Error('Belum ada dialog.')
  result.tracks.push({k:'text',m:false})
 }
 return validate(result)
}
// Return evidence only. A matching phrase alone cannot establish which take is right.
function matchingTakes(p){
 const seen=new Map(),matches=[],keys=new Set()
 for(const [id,m] of Object.entries(p.media)){
  if(m.from||!m.words?.length||keys.has(m.key))continue
  keys.add(m.key)
  const words=m.words.map(w=>w[2].toLowerCase().replace(/[^\p{L}\p{N}]/gu,''))
  for(let i=0;i+3<words.length;i++){
   const phrase=words.slice(i,i+4).join(' ')
   if(phrase.length<10)continue
   const prior=seen.get(phrase)
   if(!prior){seen.set(phrase,{id,i,words});continue}
   if(prior.id===id)continue
   let n=4
   while(i+n<words.length&&prior.words[prior.i+n]===words[i+n])n++
   const sample=(src,k)=>{
    const w=p.media[src].words.slice(k,k+n)
    return {src,start:w[0][0],end:w.at(-1)[1],text:w.map(x=>x[2]).join(' ')}
   }
   matches.push([sample(prior.id,prior.i),sample(id,i)])
   if(matches.length>=50)return matches
   i+=n-1
  }
 }
 return matches
}
