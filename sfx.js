/* ---------- built-in sound effects ----------
 * Every effect is synthesised from code, like Studio Lights: no download, the same
 * bytes on every machine, so a project that uses them never loses its audio on
 * another device. Shared by the editor (library, fileDB) and the server (the AI
 * places one with clip.sfx). Media key: 'sfx-' + id. Output: 48 kHz stereo WAV, peak -1 dBFS, loudness capped near -14 dB RMS.
 */
const SFX_RATE=48000
const SFX=[
 // Transisi
 {id:'whoosh',name:'Whoosh',cat:'Transisi',dur:.7,tags:'swish pindah adegan'},
 {id:'whoosh-panjang',name:'Whoosh panjang',cat:'Transisi',dur:1.4,tags:'swish lambat'},
 {id:'swish-cepat',name:'Swish cepat',cat:'Transisi',dur:.35,tags:'sabet geser'},
 {id:'riser',name:'Riser',cat:'Transisi',dur:2.5,tags:'naik tegang build up'},
 {id:'downlifter',name:'Downlifter',cat:'Transisi',dur:1.6,tags:'turun reda'},
 {id:'impact',name:'Impact',cat:'Transisi',dur:1.8,tags:'boom dentum hantam'},
 {id:'hit-sinematik',name:'Hit sinematik',cat:'Transisi',dur:1.4,tags:'pukul trailer'},
 {id:'reverse-swell',name:'Reverse swell',cat:'Transisi',dur:1.2,tags:'mundur sedot'},
 {id:'glitch',name:'Glitch',cat:'Transisi',dur:.5,tags:'digital rusak error'},
 {id:'tape-stop',name:'Tape stop',cat:'Transisi',dur:.8,tags:'melambat berhenti'},
 // Antarmuka
 {id:'pop',name:'Pop',cat:'Antarmuka',dur:.18,tags:'muncul gelembung'},
 {id:'klik',name:'Klik',cat:'Antarmuka',dur:.08,tags:'tombol tekan'},
 {id:'tik',name:'Tik',cat:'Antarmuka',dur:.06,tags:'detik kecil'},
 {id:'ding',name:'Ding',cat:'Antarmuka',dur:1.2,tags:'lonceng benar'},
 {id:'notifikasi',name:'Notifikasi',cat:'Antarmuka',dur:.6,tags:'pesan masuk'},
 {id:'sukses',name:'Sukses',cat:'Antarmuka',dur:.9,tags:'berhasil naik'},
 {id:'gagal',name:'Gagal',cat:'Antarmuka',dur:.5,tags:'error salah buzz'},
 {id:'ketik',name:'Ketik keyboard',cat:'Antarmuka',dur:1.6,tags:'mengetik tombol'},
 {id:'geser',name:'Geser',cat:'Antarmuka',dur:.3,tags:'swipe usap'},
 {id:'toggle',name:'Toggle',cat:'Antarmuka',dur:.12,tags:'saklar nyala'},
 {id:'gelembung',name:'Gelembung',cat:'Antarmuka',dur:.25,tags:'bubble blup'},
 // Kamera
 {id:'shutter',name:'Shutter',cat:'Kamera',dur:.3,tags:'jepret foto'},
 {id:'flash',name:'Flash',cat:'Kamera',dur:.6,tags:'kilat isi daya'},
 {id:'zoom',name:'Zoom lensa',cat:'Kamera',dur:.7,tags:'motor servo'},
 {id:'fokus',name:'Bip fokus',cat:'Kamera',dur:.22,tags:'beep kunci'},
 // Ketukan
 {id:'kick',name:'Kick',cat:'Ketukan',dur:.5,tags:'drum bass'},
 {id:'snare',name:'Snare',cat:'Ketukan',dur:.35,tags:'drum pukul'},
 {id:'clap',name:'Clap',cat:'Ketukan',dur:.4,tags:'tepuk'},
 {id:'hihat',name:'Hi-hat',cat:'Ketukan',dur:.12,tags:'simbal'},
 {id:'tom',name:'Tom',cat:'Ketukan',dur:.5,tags:'drum'},
 {id:'bass-drop',name:'Bass drop',cat:'Ketukan',dur:1.5,tags:'jatuh berat'},
 // Lucu
 {id:'boing',name:'Boing',cat:'Lucu',dur:.6,tags:'pegas lompat'},
 {id:'peluit-naik',name:'Peluit naik',cat:'Lucu',dur:.8,tags:'slide whistle'},
 {id:'peluit-turun',name:'Peluit turun',cat:'Lucu',dur:.8,tags:'slide whistle jatuh'},
 {id:'tetes',name:'Tetes',cat:'Lucu',dur:.3,tags:'air drop'},
 {id:'kilau',name:'Kilau',cat:'Lucu',dur:1,tags:'sparkle ajaib'},
 {id:'sad-trombone',name:'Trombon sedih',cat:'Lucu',dur:2,tags:'gagal lucu wah wah'},
 // Suasana
 {id:'tepuk-tangan',name:'Tepuk tangan',cat:'Suasana',dur:3,tags:'applause penonton',lvl:-18},
 {id:'angin',name:'Angin',cat:'Suasana',dur:4,tags:'hembus luar',lvl:-20},
 {id:'detak-jam',name:'Detak jam',cat:'Suasana',dur:2,tags:'tik tok waktu'},
 {id:'detak-jantung',name:'Detak jantung',cat:'Suasana',dur:2,tags:'tegang deg'},
 {id:'hum-ruangan',name:'Hum ruangan',cat:'Suasana',dur:4,tags:'room tone sunyi',lvl:-26},
]
// The first three effects used in this project, kept byte for byte (AAC in MP4).
const SFX_CLASSIC=[
 {id:'klasik-whoosh',name:'Whoosh klasik',cat:'Klasik',dur:.55,tags:'versi awal proyek'},
 {id:'klasik-pop',name:'Pop klasik',cat:'Klasik',dur:.18,tags:'versi awal proyek'},
 {id:'klasik-shutter',name:'Shutter klasik',cat:'Klasik',dur:.25,tags:'versi awal proyek'},
]
const SFX_ALL=[...SFX,...SFX_CLASSIC]
const sfxById=id=>SFX_ALL.find(s=>s.id===id)
const sfxKey=id=>'sfx-'+id
const sfxFromKey=key=>typeof key==='string'&&key.startsWith('sfx-')?sfxById(key.slice(4)):null
// What each group of sounds is for, so the AI picks a sound by the moment it serves
// instead of by name. Facts and fit, not rules: the meaning of the scene decides.
const SFX_USE={
 Transisi:'pergantian adegan, masuk atau keluar B-roll, build-up sebelum poin, penutup bagian',
 Antarmuka:'teks, tombol, grafik atau item daftar muncul; benar atau salah; layar dan aplikasi',
 Kamera:'foto, kilat, zoom atau fokus ke detail',
 Ketukan:'aksen ritmis, hitungan, penekanan pada ketukan musik',
 Lucu:'humor, kontras atau kejutan ringan; hindari pada nada serius',
 Suasana:'lapisan ruang di bawah satu bagian (penonton, angin, tegang); taruh pelan',
 Klasik:'versi awal whoosh, pop dan shutter proyek ini'
}
const SCORE_INFO={src:'score:studio-lights-v1',name:'Studio Lights',dur:8,bpm:120,beats:16,bars:4,
 character:'instrumental hangat dan tenang, akor lembut, kick ringan',
 use:'latar di bawah suara; ulang dengan klip berurutan tiap 8 dtk (sambungan di batas bar), volume sekitar 0.08-0.15 saat ada ucapan'}
// The library as the AI sees it on read_timeline: every effect with its length
// (an effect cannot run longer than itself), the built-in music, and the audio
// already in the project.
function soundGuide(p){
 const used=new Map()
 for(const c of p?.clips||[])used.set(c.src,(used.get(c.src)||0)+1)
 const project=Object.entries(p?.media||{}).filter(([,m])=>m.kind==='aud').map(([src,m])=>{
  const fx=sfxFromKey(m.key)
  return {src,name:m.name,dur:+(+m.dur||0).toFixed(2),from:fx?'sfx:'+fx.id:m.key===SCORE_INFO.src.slice(6)?SCORE_INFO.src:'file',clips:used.get(src)||0}
 })
 return {
  sfx:SFX_ALL.map(x=>({id:x.id,cat:x.cat,dur:x.dur,tags:x.tags})),
  groups:SFX_USE,
  music:[SCORE_INFO],
  project,
  map:'edit_clips step {op:"sound_map",settings:{density:"kunci|utama|semua",level:"subtle|punchy"}} proposes one effect per moment already on the timeline; dryRun first, keep what serves the meaning.',
  place:'compose layer {sfx:id,time} (end optional, at most time+dur) or {src:"score:studio-lights-v1",time,end}; media audio in project by its src. Imported songs: inspect_source.music for beats and energy.',
  decide:'Untuk tiap bagian story_map putuskan musik, efek, atau hening yang disengaja, catat di idea.sound. Suara mengikuti momen yang perlu dirasakan (kemunculan, pergantian, hitungan, penutup, kontras), bukan setiap potongan. Jangan menimpa kata penting; efek dan musik di bawah ucapan.'
 }
}
const sfxFrames=s=>Math.round(s.dur*SFX_RATE)
const sfxSize=s=>s.cat==='Klasik'?sfxClassicBytes(s.id).length:44+sfxFrames(s)*4

/* --- synthesis toolkit: mono Float32Array at SFX_RATE --- */
function sfxRand(seed){let x=seed>>>0||1;return ()=>((x=Math.imul(x,1664525)+1013904223>>>0)/2147483648-1)}
function sfxNoise(n,seed){const r=sfxRand(seed),o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=r();return o}
function sfxPink(n,seed){
 const r=sfxRand(seed),o=new Float32Array(n);let b0=0,b1=0,b2=0
 for(let i=0;i<n;i++){const w=r();b0=.99765*b0+w*.099;b1=.963*b1+w*.2965;b2=.57*b2+w*1.0526;o[i]=(b0+b1+b2+w*.1848)*.25}
 return o
}
// State-variable filter with a cutoff that may change over time (Hz at time t seconds).
function sfxSVF(x,mode,freq,q=.7){
 const o=new Float32Array(x.length);let lp=0,bp=0
 for(let i=0;i<x.length;i++){
  const f=typeof freq==='function'?freq(i/SFX_RATE):freq
  const g=2*Math.sin(Math.PI*Math.min(f,SFX_RATE/6)/SFX_RATE),d=1/q
  const hp=x[i]-lp-d*bp;bp+=g*hp;lp+=g*bp
  o[i]=mode==='lp'?lp:mode==='hp'?hp:bp
 }
 return o
}
function sfxOsc(n,freq,shape='sin',phase=0){
 const o=new Float32Array(n);let p=phase
 for(let i=0;i<n;i++){
  const f=typeof freq==='function'?freq(i/SFX_RATE):freq
  p+=f/SFX_RATE;p-=Math.floor(p)
  o[i]=shape==='sin'?Math.sin(2*Math.PI*p):shape==='tri'?1-4*Math.abs(p-.5):shape==='sq'?(p<.5?1:-1)*.7:2*p-1
 }
 return o
}
const sfxEnv=(n,fn)=>{const o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=fn(i/SFX_RATE);return o}
const sfxMul=(a,b)=>{const o=new Float32Array(a.length);for(let i=0;i<a.length;i++)o[i]=a[i]*(typeof b==='function'?b(i/SFX_RATE):typeof b==='number'?b:b[i]);return o}
function sfxAdd(...xs){const o=new Float32Array(Math.max(...xs.map(x=>x.length)));for(const x of xs)for(let i=0;i<x.length;i++)o[i]+=x[i];return o}
function sfxAt(n,x,t,g=1){const o=new Float32Array(n),s=Math.round(t*SFX_RATE);for(let i=0;i<x.length&&s+i<n;i++)if(s+i>=0)o[s+i]=x[i]*g;return o}
const ad=(a,d)=>t=>t<a?t/a:Math.exp(-(t-a)/d)
// A light room: four feedback combs and two all-passes (Schroeder), mixed in.
function sfxRoom(x,mix=.18,size=1){
 const combs=[1557,1617,1491,1422].map(d=>Math.round(d*size)),aps=[225,556]
 const wet=new Float32Array(x.length)
 for(const d of combs){const b=new Float32Array(d);let k=0,lp=0;for(let i=0;i<x.length;i++){const y=b[k];lp=y*.8+lp*.2;b[k]=x[i]+lp*.78;k=(k+1)%d;wet[i]+=y*.25}}
 for(const d of aps){const b=new Float32Array(d);let k=0;for(let i=0;i<x.length;i++){const y=b[k],v=wet[i]+y*.5;b[k]=v;wet[i]=y-v*.5;k=(k+1)%d}}
 const o=new Float32Array(x.length);for(let i=0;i<x.length;i++)o[i]=x[i]*(1-mix)+wet[i]*mix
 return o
}
const sfxSweep=(a,b,dur,curve=1)=>t=>a*Math.pow(b/a,Math.pow(Math.min(1,t/dur),curve))
function sfxWhoosh(n,seed,{lo=300,hi=3200,peak=.45,q=1.1,pan=true}){
 const d=n/SFX_RATE,x=sfxPink(n,seed)
 const f=t=>{const u=t/d,b=Math.sin(Math.PI*Math.min(1,u));return lo+(hi-lo)*b*b}
 const y=sfxMul(sfxSVF(x,'bp',f,q),t=>{const u=t/d;return u<peak?Math.pow(u/peak,2):Math.pow((1-u)/(1-peak),1.6)})
 return pan?{L:sfxMul(y,t=>.55+.45*Math.cos(Math.PI*t/d)),R:sfxMul(y,t=>.55-.45*Math.cos(Math.PI*t/d))}:y
}
function sfxDrum(n,{f0,f1,decay,click=.3,noise=0,seed=7,tone=1}){
 const body=sfxMul(sfxOsc(n,t=>f1+(f0-f1)*Math.exp(-t*30)),ad(.002,decay))
 const tick=sfxMul(sfxSVF(sfxNoise(n,seed),'hp',2000),ad(.0005,.006))
 const hiss=noise?sfxMul(sfxSVF(sfxNoise(n,seed+1),'bp',3500,.6),ad(.001,decay*.6)):new Float32Array(n)
 return sfxAdd(sfxMul(body,tone),sfxMul(tick,click),sfxMul(hiss,noise))
}
const SFX_MAKE={
 'whoosh':n=>sfxWhoosh(n,11,{}),
 'whoosh-panjang':n=>sfxWhoosh(n,12,{lo:180,hi:2400,peak:.55,q:.9}),
 'swish-cepat':n=>sfxWhoosh(n,13,{lo:900,hi:6000,peak:.35,q:1.4}),
 'riser':n=>{
  const d=n/SFX_RATE,u=t=>t/d
  const tone=sfxMul(sfxAdd(sfxOsc(n,t=>110*Math.pow(8,u(t)),'saw'),sfxOsc(n,t=>111.5*Math.pow(8,u(t)),'saw')),.3)
  const air=sfxSVF(sfxPink(n,21),'bp',t=>400*Math.pow(20,u(t)),.8)
  return sfxRoom(sfxMul(sfxSVF(sfxAdd(tone,sfxMul(air,1.4)),'lp',t=>600+9000*u(t)),t=>Math.pow(u(t),2.2)),.2)
 },
 'downlifter':n=>{
  const d=n/SFX_RATE,u=t=>t/d
  const tone=sfxMul(sfxOsc(n,t=>880*Math.pow(1/16,u(t)),'saw'),.35)
  const air=sfxSVF(sfxPink(n,22),'bp',t=>6000*Math.pow(1/30,u(t)),.8)
  return sfxRoom(sfxMul(sfxAdd(sfxSVF(tone,'lp',3000),air),t=>Math.pow(1-u(t),1.6)),.25)
 },
 'impact':n=>{
  const sub=sfxMul(sfxOsc(n,t=>32+70*Math.exp(-t*9)),ad(.003,.55))
  const crack=sfxMul(sfxSVF(sfxNoise(n,31),'lp',t=>9000*Math.exp(-t*6)+300),ad(.001,.12))
  return sfxRoom(sfxAdd(sfxMul(sub,1.3),sfxMul(crack,.8)),.3,1.4)
 },
 'hit-sinematik':n=>{
  const body=sfxMul(sfxAdd(sfxOsc(n,t=>55+40*Math.exp(-t*20)),sfxMul(sfxOsc(n,t=>110+60*Math.exp(-t*20),'tri'),.4)),ad(.002,.35))
  const metal=sfxMul(sfxAdd(...[523,739,1046,1480].map((f,i)=>sfxMul(sfxOsc(n,f*(1+i*.003)),.18))),ad(.001,.4))
  const snap=sfxMul(sfxSVF(sfxNoise(n,32),'bp',2500,.7),ad(.0005,.05))
  return sfxRoom(sfxAdd(body,metal,snap),.35,1.3)
 },
 'reverse-swell':n=>{
  const d=n/SFX_RATE
  const pad=sfxAdd(...[220,277.2,329.6,440].map(f=>sfxMul(sfxOsc(n,f,'tri'),.2)))
  const air=sfxSVF(sfxPink(n,33),'bp',t=>500+5000*Math.pow(t/d,2),.9)
  const y=sfxRoom(sfxAdd(pad,air),.4,1.2)
  return sfxMul(y,t=>{const u=t/d;return u<.94?Math.pow(u/.94,3):Math.max(0,1-(u-.94)/.06)})
 },
 'glitch':n=>{
  const r=sfxRand(41),o=new Float32Array(n);let i=0
  while(i<n){const len=Math.round(SFX_RATE*(.012+.04*(r()+1)/2)),kind=Math.floor((r()+1)*2),f=200+((r()+1)/2)*2400
   for(let k=0;k<len&&i<n;k++,i++){const t=k/SFX_RATE;o[i]=(kind===0?Math.sign(Math.sin(2*Math.PI*f*t)):kind===1?r():Math.sin(2*Math.PI*f*t))*(r()>-.6?.7:0)}}
  return sfxSVF(o,'lp',8000)
 },
 'tape-stop':n=>{
  const d=n/SFX_RATE,slow=t=>Math.pow(1-Math.min(1,t/d),1.5)
  const notes=sfxAdd(sfxOsc(n,t=>220*slow(t)+20,'saw'),sfxMul(sfxOsc(n,t=>330*slow(t)+30,'saw'),.6))
  return sfxMul(sfxSVF(notes,'lp',t=>200+4000*slow(t)),t=>slow(t)*.6)
 },
 'pop':n=>sfxMul(sfxOsc(n,t=>380+900*Math.exp(-t*55),'sin'),ad(.001,.045)),
 'klik':n=>sfxAdd(sfxMul(sfxSVF(sfxNoise(n,51),'bp',3200,2),ad(.0003,.004)),sfxMul(sfxOsc(n,1800),ad(.0005,.01))),
 'tik':n=>sfxMul(sfxSVF(sfxNoise(n,52),'bp',5200,3),ad(.0002,.003)),
 'ding':n=>sfxRoom(sfxAdd(...[[1318.5,1],[2637,.35],[3951,.18],[1975.5,.2]].map(([f,g])=>sfxMul(sfxOsc(n,f),t=>g*ad(.002,.35+(f<2000?.2:0))(t)))),.15),
 'notifikasi':n=>sfxRoom(sfxAdd(sfxAt(n,sfxMul(sfxOsc(SFX_RATE*.3,987.8),ad(.004,.09)),0),sfxAt(n,sfxMul(sfxOsc(SFX_RATE*.4,1318.5),ad(.004,.14)),.12)),.18),
 'sukses':n=>sfxRoom(sfxAdd(...[523.3,659.3,784,1046.5].map((f,i)=>sfxAt(n,sfxMul(sfxAdd(sfxOsc(SFX_RATE*.6,f,'tri'),sfxMul(sfxOsc(SFX_RATE*.6,f*2),.2)),ad(.004,.14+i*.06)),i*.09,.5))),.2),
 'gagal':n=>sfxMul(sfxSVF(sfxAdd(sfxOsc(n,t=>150-30*(t>.22),'sq'),sfxOsc(n,t=>157-30*(t>.22),'sq')),'lp',1600),t=>(t<.2||t>.24&&t<.46?1:0)*Math.min(1,(.5-t)*40)*.35),
 'ketik':n=>{
  const r=sfxRand(61),o=new Float32Array(n);let t=.03
  while(t<n/SFX_RATE-.05){const len=Math.round(SFX_RATE*.03),x=sfxAdd(sfxMul(sfxSVF(sfxNoise(len,Math.round(t*1e4)),'bp',2600+800*r(),1.5),ad(.0004,.006)),sfxMul(sfxSVF(sfxNoise(len,Math.round(t*1e4)+1),'lp',700),ad(.001,.012)))
   const g=.6+.3*r(),s=Math.round(t*SFX_RATE);for(let i=0;i<len&&s+i<n;i++)o[s+i]+=x[i]*g
   t+=.075+.07*((r()+1)/2)+(r()>.85?.15:0)}
  return o
 },
 'geser':n=>sfxWhoosh(n,71,{lo:1500,hi:7000,peak:.4,q:1.6}),
 'toggle':n=>sfxAdd(sfxMul(sfxSVF(sfxNoise(n,72),'bp',2200,2),ad(.0003,.005)),sfxAt(n,sfxMul(sfxSVF(sfxNoise(n,73),'bp',3000,2),ad(.0003,.004)),.045,.7)),
 'gelembung':n=>sfxMul(sfxOsc(n,t=>500+1400*Math.pow(Math.min(1,t/.08),.7)),t=>ad(.002,.05)(t)*(1+.3*Math.sin(2*Math.PI*30*t))),
 'shutter':n=>{
  const clack=t=>sfxAdd(sfxMul(sfxSVF(sfxNoise(Math.round(SFX_RATE*.05),Math.round(t*1e3)+81),'bp',1800,1.2),ad(.0005,.012)),sfxMul(sfxOsc(Math.round(SFX_RATE*.05),t=>900*Math.exp(-t*40)+200),ad(.0005,.01)))
  return sfxRoom(sfxAdd(sfxAt(n,clack(0),0),sfxAt(n,clack(1),.09,.8)),.1,.6)
 },
 'flash':n=>{
  const d=n/SFX_RATE
  const whine=sfxMul(sfxOsc(n,t=>2000+5000*Math.min(1,t/(d*.8))),t=>t<d*.8?.12*Math.min(1,t/.05):0)
  const pop=sfxAt(n,sfxMul(sfxSVF(sfxNoise(Math.round(SFX_RATE*.1),82),'bp',3000,.8),ad(.0005,.02)),d*.8)
  return sfxAdd(whine,pop)
 },
 'zoom':n=>{
  const d=n/SFX_RATE,f=t=>180+120*Math.sin(Math.PI*t/d)
  const motor=sfxAdd(sfxMul(sfxOsc(n,f,'saw'),.35),sfxMul(sfxOsc(n,t=>f(t)*2.01,'saw'),.15))
  return sfxMul(sfxSVF(motor,'bp',1200,1.2),t=>Math.min(1,t/.04,(d-t)/.04)*(.8+.2*Math.sin(2*Math.PI*14*t)))
 },
 'fokus':n=>sfxAdd(sfxMul(sfxOsc(n,2900),t=>t<.06?Math.min(1,t/.003,(.06-t)/.003)*.5:0),sfxAt(n,sfxMul(sfxOsc(Math.round(SFX_RATE*.07),2900),t=>Math.min(1,t/.003,(.06-t)/.003)*.5),.1)),
 'kick':n=>sfxDrum(n,{f0:160,f1:48,decay:.18,click:.5}),
 'snare':n=>sfxRoom(sfxDrum(n,{f0:260,f1:180,decay:.09,click:.4,noise:1.3,seed:91,tone:.6}),.15,.7),
 'clap':n=>{
  const burst=k=>sfxMul(sfxSVF(sfxNoise(Math.round(SFX_RATE*.2),92+k),'bp',1300,1.1),ad(.001,k===3?.06:.008))
  return sfxRoom(sfxAdd(...[0,.011,.022,.033].map((t,k)=>sfxAt(n,burst(k),t))),.2,.7)
 },
 'hihat':n=>sfxMul(sfxSVF(sfxAdd(...[205.3,304.4,369.6,522.7,540,800].map(f=>sfxOsc(n,f*8,'sq'))),'hp',7000),t=>ad(.0005,.025)(t)*.25),
 'tom':n=>sfxRoom(sfxDrum(n,{f0:210,f1:110,decay:.22,click:.3}),.18,.8),
 'bass-drop':n=>{
  const d=n/SFX_RATE
  const sub=sfxMul(sfxOsc(n,t=>30+90*Math.exp(-t*2.2)),t=>Math.min(1,t/.01)*Math.max(0,1-t/d))
  return sfxAdd(sfxMul(sfxAdd(sub,sfxMul(sfxOsc(n,t=>60+180*Math.exp(-t*2.2),'tri'),.25)),1.2),sfxMul(sfxSVF(sfxNoise(n,101),'lp',400),ad(.001,.08)))
 },
 'boing':n=>sfxMul(sfxOsc(n,t=>180+120*Math.sin(2*Math.PI*14*t)*Math.exp(-t*4)+t*60,'tri'),ad(.003,.25)),
 'peluit-naik':n=>{const d=n/SFX_RATE;return sfxMul(sfxAdd(sfxOsc(n,t=>500+1700*Math.pow(t/d,1.3)+12*Math.sin(2*Math.PI*6*t)),sfxMul(sfxSVF(sfxNoise(n,111),'bp',t=>500+1700*Math.pow(t/d,1.3),8),.015)),t=>Math.min(1,t/.04,(d-t)/.05)*.6)},
 'peluit-turun':n=>{const d=n/SFX_RATE;return sfxMul(sfxAdd(sfxOsc(n,t=>2200-1700*Math.pow(t/d,.8)+12*Math.sin(2*Math.PI*6*t)),sfxMul(sfxSVF(sfxNoise(n,112),'bp',t=>2200-1700*Math.pow(t/d,.8),8),.015)),t=>Math.min(1,t/.04,(d-t)/.05)*.6)},
 'tetes':n=>sfxRoom(sfxMul(sfxOsc(n,t=>700+1600*Math.min(1,t/.025)),ad(.001,.04)),.25,.6),
 'kilau':n=>{
  const r=sfxRand(121),notes=[2093,2349.3,2637,3136,3520,4186]
  return sfxRoom(sfxAdd(...Array.from({length:14},(_,k)=>sfxAt(n,sfxMul(sfxOsc(Math.round(SFX_RATE*.4),notes[Math.floor((r()+1)*3)%6]),ad(.002,.08)),k*.055+.01*r(),.35*(1-k/16)))),.3)
 },
 'sad-trombone':n=>{
  const notes=[[0,.38,293.7],[.42,.38,277.2],[.84,.38,261.6],[1.26,.7,246.9]]
  return sfxRoom(sfxAdd(...notes.map(([s,l,f],k)=>sfxAt(n,sfxMul(sfxSVF(sfxOsc(Math.round(SFX_RATE*l),t=>f*(1+(k===3?.03*Math.sin(2*Math.PI*5*t):0)),'saw'),'lp',1400),t=>Math.min(1,t/.03,(l-t)/.05)*.5),s))),.15)
 },
 'tepuk-tangan':n=>{
  const r=sfxRand(131),o=new Float32Array(n),d=n/SFX_RATE
  for(let k=0;k<420;k++){const t=((r()+1)/2)*d,len=Math.round(SFX_RATE*.03),x=sfxMul(sfxSVF(sfxNoise(len,k+500),'bp',900+((r()+1)/2)*1600,1.2),ad(.0008,.008))
   const g=(.3+.3*r())*Math.min(1,t/.4,(d-t)/.8),s=Math.round(t*SFX_RATE);for(let i=0;i<len&&s+i<n;i++)o[s+i]+=x[i]*g}
  return sfxRoom(o,.3,1.2)
 },
 'angin':n=>{const d=n/SFX_RATE;return sfxMul(sfxSVF(sfxPink(n,141),'bp',t=>500+350*Math.sin(2*Math.PI*.4*t)+200*Math.sin(2*Math.PI*1.1*t),.6),t=>Math.min(1,t/.6,(d-t)/.8)*(.7+.3*Math.sin(2*Math.PI*.3*t)))},
 'detak-jam':n=>{
  const tick=(seed,f)=>sfxMul(sfxSVF(sfxNoise(Math.round(SFX_RATE*.04),seed),'bp',f,4),ad(.0003,.006))
  return sfxRoom(sfxAdd(...[0,.5,1,1.5].map((t,k)=>sfxAt(n,tick(151+k,k%2?2600:3400),t+.02))),.15,.5)
 },
 'detak-jantung':n=>{
  const beat=sfxMul(sfxOsc(Math.round(SFX_RATE*.25),t=>45+25*Math.exp(-t*20)),ad(.004,.06))
  return sfxSVF(sfxAdd(...[0,.85].flatMap(t=>[sfxAt(n,beat,t+.05),sfxAt(n,beat,t+.3,.7)])),'lp',300)
 },
 'hum-ruangan':n=>{const d=n/SFX_RATE;return sfxMul(sfxAdd(sfxMul(sfxSVF(sfxPink(n,161),'lp',350),1),sfxMul(sfxOsc(n,50),.04),sfxMul(sfxOsc(n,100),.02)),t=>Math.min(1,t/.5,(d-t)/.5)*.5)},
}
// Mono or {L,R} → normalised 16-bit stereo WAV at -1 dBFS with 3 ms edge fades.
function sfxWav(id){
 const s=SFX.find(x=>x.id===id);if(!s)throw Error('SFX tidak dikenal: '+id)
 const n=sfxFrames(s),made=SFX_MAKE[id](n)
 const L=made.L||made,R=made.R||made
 for(let i=0;i<n;i++)if(!Number.isFinite(L[i])||!Number.isFinite(R[i]))throw Error('SFX rusak: '+id)
 let peak=1e-9,mean=0
 for(let i=0;i<n;i++){mean+=(L[i]+R[i])/2}
 mean/=n
 for(let i=0;i<n;i++)peak=Math.max(peak,Math.abs(L[i]-mean),Math.abs(R[i]-mean))
 // Peak at -1 dBFS, but dense sounds (buzz, drones) are capped by loudness too so
 // every effect sits at a similar level when dropped on the timeline.
 let sq=0;for(let i=0;i<n;i++){const m=(L[i]+R[i])/2-mean;sq+=m*m}
 const rms=Math.sqrt(sq/n)||1e-9,g=Math.min(.891/peak,Math.pow(10,(s.lvl??-14)/20)/rms)
 const fadeIn=Math.round(SFX_RATE*.0004),fadeOut=Math.round(SFX_RATE*.003)
 const bytes=new Uint8Array(44+n*4),v=new DataView(bytes.buffer)
 const tag=(i,t)=>{for(let k=0;k<t.length;k++)bytes[i+k]=t.charCodeAt(k)}
 tag(0,'RIFF');v.setUint32(4,bytes.length-8,true);tag(8,'WAVEfmt ');v.setUint32(16,16,true)
 v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,SFX_RATE,true);v.setUint32(28,SFX_RATE*4,true)
 v.setUint16(32,4,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,n*4,true)
 for(let i=0;i<n;i++){
  const f=Math.min(1,i/fadeIn,(n-1-i)/fadeOut)
  v.setInt16(44+4*i,Math.round(32767*Math.max(-1,Math.min(1,(L[i]-mean)*g*f))),true)
  v.setInt16(46+4*i,Math.round(32767*Math.max(-1,Math.min(1,(R[i]-mean)*g*f))),true)
 }
 return bytes
}
