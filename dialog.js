// Some ASR backends only provide a time range for a whole sentence.
// Keep the original transcript indices for editing. Expand only for captions.
function captionWords(start,end,text){
 const words=text.trim().split(/\s+/)
 return words.map((word,i)=>[start+(end-start)*i/words.length,start+(end-start)*(i+1)/words.length,word])
}
function captionPages(rows,motion=false){
 const pages=[]
 for(const r of rows){
  const prev=pages.at(-1)
  if(prev&&prev.id!==r.id&&r.start<prev.end-.04)throw Error('Pilih satu jalur suara untuk subtitle.')
  const full=prev&&(prev.text.length+1+r.text.length>(motion?42:26)||prev.rows.length>=(motion?6:5))
  if(!prev||prev.id!==r.id||r.start-prev.end>.48||full||r.end-prev.start>2.8||/[.!?]$/.test(prev.text)){
   if(prev&&prev.end>r.start)prev.end=r.start
   pages.push({id:r.id,start:r.start,end:r.end,text:r.text,rows:[r]})
  }else{
   prev.text+=' '+r.text;prev.end=r.end;prev.rows.push(r)
  }
 }
 return pages
}
// Source tuples are [start, end, text]. Only audible instances enter the edit.
function speechRows(p,expand=false){
 const rows=[]
 for(const c of p.clips){
  if(c.type!=='media'||(c.vol===0&&!c.keys?.vol)||p.tracks[c.track]?.m||p.master===0||(p.tracks.some(t=>t.s)&&!p.tracks[c.track]?.s))continue
  const m=p.media[c.src],src=m.from||c.src
  const words=p.media[src]?.words||[],from=c.in||0
  // Words are in time order: skip straight to the ones this clip can sound.
  const bounded=!(c.rev&&c.curve),to=from+forwardDelta(c,c.dur)
  let first=0
  if(bounded)for(let hi=words.length;first<hi;){const mid=(first+hi)>>1;if(words[mid][1]<=from)first=mid+1;else hi=mid}
  for(let w=first;w<words.length;w++){
   const tuple=words[w]
   if(bounded&&tuple[0]>=to)break
   for(const [a,b,text] of expand?captionWords(...tuple):[tuple]){
   let start=c.start+Math.max(0,elapsedFor(c,a-c.in)),end=c.start+Math.min(c.dur,elapsedFor(c,b-c.in))
   if(end-start>.012)rows.push({start,end,text,src,id:c.id})
   }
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
function motionStyles(){
 return ['Editorial','Punch','Keynote','Highlight','Minimal','Impact','Dynamic','Cinematic']
}
const textPresets=[
 {"name":"Judul pembuka","text":"Mulai dari sini","ff":"anton","sz":0.16,"col":"#ffffff","y":0.5,"motion":"Punch","camera":true,"focusWord":0},
 {"name":"Subtitle bicara","text":"kita mulai sekarang","ff":"biasa","sz":0.057,"col":"#ffffff","y":0.78,"motion":"Highlight","focusWord":1},
 {"name":"Nama orang","text":"Raka Adi","ff":"biasa","sz":0.08,"col":"#ffffff","bold":true,"align":"left","x":0.17,"y":0.78,"motion":"Minimal","focusWord":0},
 {"name":"Lokasi atau waktu","text":"Jakarta, 2026","ff":"mono","sz":0.055,"col":"#ffffff","y":0.16},
 {"name":"Kutipan","text":"Pelan saja dulu","ff":"playfair","sz":0.09,"col":"#ffffff","italic":true,"y":0.5,"motion":"Cinematic","focusWord":0},
 {"name":"Angka","text":"24 hari","ff":"anton","sz":0.2,"col":"#ffffff","y":0.5,"motion":"Impact","camera":true,"focusWord":0},
 {"name":"Ajakan","text":"Tonton sampai habis","ff":"biasa","sz":0.08,"col":"#ffffff","bg":"#111111","bold":true,"y":0.72,"motion":"Punch","focusWord":0}
]
const nameRole={type:'text',name:'Sutradara',ff:'biasa',sz:0.045,col:'#ffffff',align:'left',x:0.1,y:0.86}
function textPresetClip(preset){
 const clip={type:'text',...preset,name:preset.text||preset.name}
 delete clip.text
 return clip
}
function stabSig(c){
 return ['v4',c.in||0,c.dur,c.sp||1,c.curve?JSON.stringify(c.curve):''].join('|')
}
function motionFocus(words){
 let best=0,score=-1
 words.forEach((word,i)=>{
  const value=/\d/.test(word)?30:/^(yang|dan|untuk|dari|dengan|atau|adalah|itu|ini|kita|saya|the|and|for)$/i.test(word)?0:word.replace(/[^\p{L}]/gu,'').length
  if(value>score){score=value;best=i}
 })
 return best
}
function styleCaption(c,index,accent,options){
 const words=c.name.trim().split(/\s+/)
 const auto=/\d/.test(c.name)?'Impact':/[!]$/.test(c.name)?'Punch':/[?]$/.test(c.name)?'Keynote':
  words.length>=5?'Highlight':c.dur>2?'Cinematic':['Editorial','Minimal','Dynamic','Punch'][index%4]
 c.motion=accent?.style||(options.style==='auto'?auto:options.style)
 c.focusWord=accent?.focus??motionFocus(words)
 c.camera=accent?.camera??options.camera??false
 c.y=.72;c.sz=.092
}
function speechEdit(p,ranges,subtitles,motion){
 const accents=new Map()
 if(motion!=null){
  check(subtitles&&(motion.style==='auto'||motionStyles().includes(motion.style)))
  check(motion.camera===undefined||typeof motion.camera==='boolean')
  check(motion.accents===undefined||Array.isArray(motion.accents)&&motion.accents.length<=3000)
  for(const a of motion.accents||[]){
   check(!ranges.length&&Number.isInteger(a.word)&&a.word>=0&&!accents.has(a.word)&&motionStyles().includes(a.style))
   check(a.camera===undefined||typeof a.camera==='boolean')
   accents.set(a.word,a)
  }
 }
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
  const free=result.tracks.findIndex((t,i)=>t.k==='text'&&!clips.some(c=>c.track===i))
  const track=free<0?result.tracks.length:free
  const rows=accents.size?speechRows(result).flatMap((r,i)=>captionWords(r.start,r.end,r.text).map(([start,end,text],j)=>({...r,start,end,text,accent:j?null:accents.get(i)}))):speechRows(result,true)
  const pages=captionPages(rows,!!motion)
  if(!pages.length)throw Error('Belum ada dialog.')
  for(const [index,page] of pages.entries()){
   const c={type:'text',name:page.text,id:'c'+(++seq),track,in:0,start:page.start,dur:page.end-page.start,autoCaption:true,x:.5,y:.73,col:'#ffffff',sz:.057}
   if(motion){
    const selected=page.rows.filter(r=>r.accent)
    check(selected.length<=1,'Hanya satu aksen per halaman subtitle. Terlalu dekat di: '+page.text)
    const accent=selected[0]?.accent
    if(accent)accents.delete(accent.word)
    c.wordTimes=page.rows.map(r=>r.start-c.start)
    styleCaption(c,index,accent&&{...accent,focus:page.rows.indexOf(selected[0])},motion)
   }
   clips.push(c)
  }
  check(!accents.size)
  if(free<0)result.tracks.push({k:'text',m:false})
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
