// Shared by local sampling, the AI editor and project validation. Luma in 0..1.
const autoModes=['autoAdjust','colorMatch','colorCorrect']
const gradeParams=['ev','ct','sa','sh','hi','warm','green']
function colorStats(rgba){
 const bins=new Uint32Array(256)
 let r=0,g=0,b=0,y=0,chroma=0,n=0,weight=0,nr=0,ng=0,nb=0
 for(let i=0;i<rgba.length;i+=4){
  if(rgba[i+3]<128)continue
  const R=rgba[i]/255,G=rgba[i+1]/255,B=rgba[i+2]/255,l=.2126*R+.7152*G+.0722*B
  const sat=Math.max(R,G,B)-Math.min(R,G,B)
  n++;bins[Math.round(l*255)]++;y+=l;r+=R;g+=G;b+=B;chroma+=sat
  if(l>.12&&l<.92&&sat<.23){
   const w=(1-sat/.23)**2
   weight+=w;nr+=R*w;ng+=G*w;nb+=B*w
  }
 }
 if(!n)return null
 function quantile(q){
  let sum=0
  for(let i=0;i<256;i++)if((sum+=bins[i])>=q*n)return i/255
 }
 const neutral=weight>n*.025
 return {r:r/n,g:g/n,b:b/n,l:y/n,sat:chroma/n,low:quantile(.05),high:quantile(.95),
  cast:neutral?(nr-nb)/weight:0,tint:neutral?(ng-(nr+nb)/2)/weight:0}
}
function averageGrade(samples){
 const rows=samples.filter(Boolean)
 if(!rows.length)throw Error('Sampel warna belum tersedia. Hubungkan kembali media di Studio.')
 return Object.fromEntries(Object.keys(rows[0]).map(k=>{
  const a=rows.map(s=>s[k]).sort((a,b)=>a-b)
  const v=(a[(a.length-1)>>1]+a[a.length>>1])/2
  if(!Number.isFinite(v))throw Error('Sampel warna tidak valid')
  return [k,v]
 }))
}
function autoRecipe(mode,s,ref){
 const limit=(v,max)=>Math.max(-max,Math.min(max,v))
 if(mode==='colorMatch'){
  if(!ref)throw Error('Pilih klip acuan')
  return {ev:limit(Math.log2((ref.l+.08)/(s.l+.08)),1),ct:limit((ref.high-ref.low)-(s.high-s.low),.48),
   sa:limit((ref.sat-s.sat)/(s.sat+.12),.6),warm:limit(((ref.r-ref.b)-(s.r-s.b))*.55,.18),
   green:limit(((ref.g-(ref.r+ref.b)/2)-(s.g-(s.r+s.b)/2))*.75,.18)}
 }
 if(mode==='colorCorrect')return {warm:limit(-s.cast*.5,.09),green:limit(-s.tint*.9,.13),
   ev:limit(Math.log2(.92/(s.high+.01)),.25),sh:limit((.055-s.low)*1.5,.14),hi:limit((.94-s.high)*.65,.08)}
 return {ev:limit(Math.log2(.53/(s.l+.06)),.72),ct:limit((.74-(s.high-s.low))*.55,.23),
  sa:s.sat<.015?0:limit((.2-s.sat)*.85,.18),sh:limit((.12-s.low)*1.7,.25),hi:limit((.86-s.high)*1.4,.23)}
}
function validateGrades(c,range){
 for(const k of autoModes)if(k in c)range(c[k],0,1)
 if(!c.grades)return
 check((c.type==='media'||c.type==='gen')&&typeof c.grades==='object'&&!Array.isArray(c.grades))
 for(const [key,g] of Object.entries(c.grades)){
  check(autoModes.includes(key)&&typeof g?.enabled==='boolean'&&g.params&&typeof g.params==='object'&&!Array.isArray(g.params))
  if(g.ref!=null)check(typeof g.ref==='string'&&/^c\d{1,16}$/.test(g.ref))
  for(const [k,v] of Object.entries(g.params)){check(gradeParams.includes(k));range(v,-1,1)}
 }
}
function setGrade(c,k,enabled,params,ref){
 const old=c.grades?.[k]
 if(!enabled&&!old)return
 c.grades={...c.grades,[k]:{enabled,params:params||old.params,...(ref||old?.ref?{ref:ref||old.ref}:{})}}
 if(c[k]==null)c[k]=.8
}
function gradeValues(c){
 const a={...c.adj}
 for(const k of autoModes){
  const g=c.grades?.[k]
  if(!g?.enabled)continue
  for(const [n,v] of Object.entries(g.params))a[n]=(a[n]||0)+v*(c[k]??.8)
 }
 return a
}
