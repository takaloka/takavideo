// Free composition. The AI says what sits where and when; this places it on
// lanes that keep that stacking order and never collide with existing clips.
// It holds no styles: any idea is a list of layers with ordinary clip settings.
const layerSources=['src','copy','text','effect','graphic','sfx']
const layerFields=['ref','time','end','in','preset','over','under','settings','keyframes',...layerSources]
// Lane 0 is the front. A lane may be shared only if it keeps the order asked for.
function layerLane(p,kind,layer,find,from,to){
 const free=i=>p.tracks[i]?.k===kind&&!p.tracks[i].m&&!p.clips.some(c=>c.track===i&&c.start<to-1e-6&&c.start+c.dur>from+1e-6)
 if(kind==='audio'){
  const i=p.tracks.findIndex((_,i)=>free(i))
  if(i>=0)return i
  // Clips can sit on lanes past the end of the list.
  const last=Math.max(p.tracks.length,...p.clips.map(c=>c.track+1))
  while(p.tracks.length<last)p.tracks.push({k:'video',m:false})
  p.tracks.push({k:kind,m:false})
  return last
 }
 requireEdit(!(layer.over&&layer.under),'pilih over atau under, jangan keduanya')
 const anchor=layer.over??layer.under,at=anchor===undefined?null:find(anchor).track
 // Only layers on screen at the same time decide what is in front of what.
 const during=p.clips.filter(c=>c.start<to-1e-6&&c.start+c.dur>from+1e-6&&p.media[c.src]?.kind!=='aud').map(c=>c.track)
 const front=Math.min(p.tracks.length,...during)
 if(layer.under){
  const next=Math.min(p.tracks.length,...during.filter(t=>t>at))
  for(let i=at+1;i<next;i++)if(free(i))return i
 }else{
  const floor=at===null?front:at,ceiling=at===null?-1:Math.max(-1,...during.filter(t=>t<at))
  for(let i=floor-1;i>ceiling;i--)if(free(i))return i
 }
 const i=layer.under?at+1:at===null?front===p.tracks.length&&!during.length?0:front:at
 p.tracks.splice(i,0,{k:kind,m:false})
 for(const c of p.clips)if(c.track>=i)c.track++
 return i
}
async function composeLayers(p,layers,seq,refs,getSamples){
 requireEdit(Array.isArray(layers)&&layers.length>0&&layers.length<=100,'Isi 1–100 lapisan di layers')
 const made=[]
 const find=id=>{
  const c=p.clips.find(c=>c.id===(refs.get(id)??id))
  requireEdit(c,'klip '+id+' tidak ditemukan')
  return c
 }
 async function add(l){
  requireEdit(l&&typeof l==='object'&&!Array.isArray(l),'isi dengan objek')
  for(const k of Object.keys(l))requireEdit(layerFields.includes(k),'isian tidak dikenal: '+k)
  requireEdit(layerSources.filter(k=>l[k]!=null).length===1,'isi tepat satu dari '+layerSources.join(', '))
  requireEdit(l.ref===undefined||typeof l.ref==='string'&&/^[a-z][\w-]{0,39}$/i.test(l.ref)&&!/^[cm]\d+$/.test(l.ref),'ref harus nama sendiri, bukan ID klip')
  requireEdit(!refs.has(l.ref),'ref '+l.ref+' sudah dipakai')
  requireEdit(l.preset===undefined||l.text!=null,'preset hanya untuk text')
  const settings=l.settings??{},keyframes=l.keyframes??[]
  requireEdit(settings&&typeof settings==='object'&&!Array.isArray(settings)&&Array.isArray(keyframes),'periksa settings dan keyframes')
  for(const k of ['start','dur','track','in','trim','keyframe','probe','previewOnly'])requireEdit(!(k in settings),k+' diatur lewat time, end, in, over, under atau keyframes')
  let fx,end=l.end
  if(l.sfx!=null){
   fx=sfxById(l.sfx)
   requireEdit(fx,'efek suara tidak dikenal: '+l.sfx)
   // An effect is only as long as itself: a longer end would be silence or an error.
   end=Math.min(end??Infinity,l.time+fx.dur)
  }
  requireEdit(Number.isFinite(l.time)&&Number.isFinite(end)&&l.time>=0&&end-l.time>=1/30-1e-9,'time dan end dalam detik timeline, end setelah time')
  const dur=end-l.time,id='c'+ ++seq
  let c,kind
  if(l.copy!=null){
   const from=find(l.copy)
   kind=p.media[from.src]?.kind
   requireEdit(from.type==='media'&&kind!=='aud','copy hanya untuk klip video atau gambar')
   requireEdit(l.time>=from.start-1e-6&&end<=from.start+from.dur+.05,'rentang di luar klip '+l.copy+' ('+ +from.start.toFixed(3)+'–'+ +(from.start+from.dur).toFixed(3)+')')
   requireEdit(l.in===undefined,'copy mengikuti waktu sumber klip asal')
   // Same picture at the same moment. Joins and sound stay with the original.
   c={...structuredClone(from),id}
   for(const k of ['tr','ain','aout','ainDur','aoutDur','fadeIn','fadeOut','joinMs','gainDb'])delete c[k]
   if(kind==='vid')c.vol=0
   if(c.keys)delete c.keys.vol
   patchClip(p,c,{trim:{start:Math.max(l.time,from.start),end:Math.min(end,from.start+from.dur)}})
  }else if(l.text!=null){
   requireEdit(typeof l.text==='string'&&l.text.trim(),'teks kosong')
   const preset=l.preset===undefined?null:textPresets.find(x=>x.name===l.preset)
   requireEdit(l.preset===undefined||preset,'preset teks tidak dikenal: '+l.preset)
   c={...(preset?textPresetClip(preset):{type:'text'}),id,name:l.text}
   if(c.focusWord>=l.text.trim().split(/\s+/).length)c.focusWord=0
  }else if(l.effect!=null){
   requireEdit(effectNames().includes(l.effect),'efek tidak dikenal: '+l.effect)
   c={type:'fx',id,name:l.effect}
  }else if(l.graphic!=null){
   c={type:'gen',id,name:String(l.graphic.concept||'Grafik').slice(0,80),g:l.graphic}
  }else{
   let src=l.src
   if(fx){
    const key=sfxKey(fx.id)
    src=Object.keys(p.media).find(k=>p.media[k].key===key)
    if(!src){
     src='m'+ ++seq
     p.media[src]={kind:'aud',key,name:fx.name+(fx.cat==='Klasik'?'.m4a':'.wav'),dur:fx.dur,size:sfxSize(fx)}
    }
   }
   if(src==='score:studio-lights-v1'){
    const key=src.slice(6)
    src=Object.keys(p.media).find(k=>p.media[k].key===key)
    if(!src){src='m'+ ++seq;p.media[src]={kind:'aud',key,name:'Studio Lights.wav',dur:8,size:705644}}
   }
   const m=validId(src)&&Object.hasOwn(p.media,src)&&p.media[src]
   requireEdit(m,'media '+src+' tidak ada. Pakai ID dari read_timeline.')
   kind=m.kind
   c={type:'media',id,src,name:m.name,...(kind==='img'?{frozen:true}:{vol:kind==='aud'?1:0})}
  }
  if(l.copy==null){
   requireEdit(l.in===undefined||c.type==='media'&&kind!=='img'&&Number.isFinite(l.in)&&l.in>=0,'in hanya untuk detik sumber video atau audio')
   Object.assign(c,{start:l.time,dur,in:l.in??0})
  }
  const {autoColor,sp,curve,...rest}=settings
  if(sp!=null||curve!=null){
   requireEdit(l.copy==null,'laju copy mengikuti klip asal')
   const speed=sp!=null?{sp,...(curve!=null?{curve}:{})}:{curve}
   // Speed keeps the source span, so measure it once, then take the span that
   // plays for exactly the time asked for.
   patchClip(p,c,speed)
   const played=c.dur
   delete c.sp;delete c.curve
   c.dur=dur*dur/played
   patchClip(p,c,speed)
  }
  if(c.type==='media'&&kind!=='img'&&l.copy==null){
   const left=p.media[c.src].dur-c.in,need=sourceDelta(c,c.dur)
   requireEdit(need<=left+.03,'sumber '+c.src+' hanya cukup untuk paling lama '+ +(Math.max(0,left)*dur/need).toFixed(2)+' detik dari in '+c.in)
  }
  patchClip(p,c,rest)
  if(autoColor!==undefined)await applyAutoColor(p,c,autoColor,getSamples)
  for(const k of keyframes){
   requireEdit(k&&typeof k==='object'&&Object.keys(k).every(n=>['property','time','value','easing'].includes(n)),'keyframe berisi property, time, value, easing')
   requireEdit(k.time>=l.time-1e-6&&k.time<=end+1e-6,'waktu keyframe harus di antara time dan end')
   // A move that runs to the very end lands on the last frame.
   const time=Math.min(Math.max(k.time,c.start),c.start+(Math.ceil(c.dur*30-1e-6)-1)/30)
   patchClip(p,c,{keyframe:{...k,time,action:'upsert'}})
  }
  // Text composed among layers is one of them.
  if(c.type==='text'&&c.layered===undefined)c.layered=true
  c.track=0
  validate({...p,clips:[structuredClone(c)]})
  c.track=layerLane(p,{text:'text',fx:'fx'}[c.type]||(kind==='aud'?'audio':'video'),l,find,c.start,c.start+c.dur)
  p.clips.push(c)
  if(l.ref!==undefined)refs.set(l.ref,id)
  made.push({...(l.ref===undefined?{}:{ref:l.ref}),id})
 }
 for(const [i,l] of layers.entries()){
  try{await add(l)}catch(e){throw Error('Lapisan '+(i+1)+': '+e.message)}
 }
 return {seq,made}
}
