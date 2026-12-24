/* ---------- pace and loudness review of the composed timeline ----------
 * After Cinetic v3 (MIT, Leonxlnx/cinetic, skills/cinetic-studio/scripts/tempo.py):
 * the timeline is rendered small every 100 ms and each picture is compared with
 * the one 200 ms earlier. A pixel counts as changed when any channel moves by more
 * than 16 code values, so grain and noise stay out. The report names long quiet
 * runs, the three weakest windows and the strongest one. It says where to look,
 * not whether a shot is good: a held breath can be right.
 * Loudness follows ITU-R BS.1770-4 (K-weighting, 400 ms blocks, absolute and
 * relative gates) with a 4x oversampled true peak, on the same mix export writes.
 */
const PACE_STEP=.1,PACE_LAG=2,PACE_SIZE=192
// Changed share of the whole frame, of its central half and of the rest.
function paceMeasure(a,b,w,h){
 let all=0,inside=0
 const x0=w>>2,x1=w-(w>>2),y0=h>>2,y1=h-(h>>2)
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){
  if(Math.abs(a[i]-b[i])>16||Math.abs(a[i+1]-b[i+1])>16||Math.abs(a[i+2]-b[i+2])>16){all++;if(x>=x0&&x<x1&&y>=y0&&y<y1)inside++}
 }
 const n=w*h,core=(x1-x0)*(y1-y0),r=v=>+v.toFixed(5)
 return [r(all/n),r(inside/core),r((all-inside)/Math.max(1,n-core))]
}
// rows: {t,area,center,outside}, one per 100 ms, each describing [t-0.2, t].
function paceSummary(rows,duration,{tail=0,window=1.4}={}){
 if(!(Number.isFinite(duration)&&duration>0&&tail>=0&&tail<duration&&window>=.4&&window<=30))throw Error('tail dan window tidak sah')
 const body=rows.filter(r=>r.t<duration-tail-1e-8)
 if(!body.length)throw Error('Gambar terlalu pendek untuk dinilai')
 const area=body.map(r=>r.area),center=body.map(r=>r.center),n=body.length
 const mean=(a,lo,hi)=>a.slice(lo,hi).reduce((s,v)=>s+v,0)/Math.max(1,hi-lo)
 const passage=(lo,hi)=>({start:+Math.max(0,body[lo].t-.2).toFixed(1),end:+body[hi-1].t.toFixed(1),meanArea:+mean(area,lo,hi).toFixed(4),peakArea:+Math.max(...area.slice(lo,hi)).toFixed(4)})
 // Quiet: little change anywhere and little in the reading area. One brief
 // excursion inside an otherwise quiet run does not break it.
 const quiet=area.map((a,i)=>a<.035&&center[i]<.085)
 for(let i=1;i<n-1;i++)if(!quiet[i]&&quiet[i-1]&&quiet[i+1]&&area[i]<.065)quiet[i]=true
 const runs=[]
 for(let i=0;i<n;){if(!quiet[i]){i++;continue}let j=i;while(j<n&&quiet[j])j++;if(j-i>=9)runs.push([i,j]);i=j}
 runs.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))
 // Rank whole windows, not their quietest sample, and keep them apart.
 const width=Math.min(n,Math.max(1,Math.round(10*window)-1)),cost=[]
 for(let i=0;i+width<=n;i++){let s=0;for(let k=i;k<i+width;k++)s+=.72*area[k]+.28*center[k];cost.push(s/width)}
 const order=cost.map((c,i)=>i).sort((a,b)=>cost[a]-cost[b]||a-b),weak=[]
 for(const j of order){if(weak.every(k=>Math.abs(j-k)>=width+1))weak.push(j);if(weak.length===3)break}
 const best=cost.indexOf(Math.max(...cost)),median=a=>{const s=[...a].sort((x,y)=>x-y);return +s[s.length>>1].toFixed(4)}
 return {seconds:+(duration-tail).toFixed(2),medianArea:median(area),medianCenter:median(center),
  localized:+(area.filter(a=>a<.01).length/n).toFixed(3),broad:+(area.filter(a=>a>=.08).length/n).toFixed(3),
  quiet:runs.map(([a,b])=>passage(a,b)),weakest:weak.map(i=>passage(i,i+width)),strongest:passage(best,best+width)}
}
// ITU-R BS.1770-4 at 48 kHz: K-weighting, 400 ms blocks with 75% overlap,
// -70 LUFS absolute gate, then a relative gate 10 LU under the gated mean.
function loudness(channels,rate=48000){
 if(rate!==48000)throw Error('Pengukuran loudness memakai 48 kHz')
 const len=channels[0].length,block=rate*.4,hop=rate*.1
 const power=[]
 for(const x of channels){
  const y=new Float64Array(len)
  // Stage 1 high shelf, stage 2 high-pass (coefficients from the standard at 48 kHz).
  let a1=0,a2=0,b1=0,b2=0,c1=0,c2=0,d1=0,d2=0
  for(let i=0;i<len;i++){
   const s=x[i],u=1.53512485958697*s-2.69169618940638*a1+1.19839281085285*a2+1.69065929318241*b1-.73248077421585*b2
   a2=a1;a1=s;b2=b1;b1=u
   const v=u-2*c1+c2+1.99004745483398*d1-.99007225036621*d2
   c2=c1;c1=u;d2=d1;d1=v;y[i]=v*v
  }
  power.push(y)
 }
 const blocks=[]
 for(let at=0;at+block<=len;at+=hop){
  let z=0
  for(const y of power){let s=0;for(let i=at;i<at+block;i++)s+=y[i];z+=s/block}
  blocks.push(z)
 }
 const lufs=z=>-.691+10*Math.log10(z),gated=blocks.filter(z=>z>0&&lufs(z)>-70)
 let integrated=null
 if(gated.length){
  const rel=lufs(gated.reduce((s,z)=>s+z,0)/gated.length)-10,kept=gated.filter(z=>lufs(z)>rel)
  if(kept.length)integrated=+lufs(kept.reduce((s,z)=>s+z,0)/kept.length).toFixed(1)
 }
 return {lufs:integrated,truePeak:truePeak(channels),samplePeak:+(20*Math.log10(Math.max(1e-9,...channels.map(peakOf)))).toFixed(1)}
}
function peakOf(x){let m=0;for(let i=0;i<x.length;i++){const v=Math.abs(x[i]);if(v>m)m=v}return m}
// 4x oversampling through a Hann-windowed sinc, 12 taps per phase.
const TP_TAPS=(()=>{const taps=12,phases=4,out=[]
 for(let p=1;p<phases;p++){const f=[];for(let k=0;k<taps;k++){const t=k-taps/2+1-p/phases;f.push((t===0?1:Math.sin(Math.PI*t)/(Math.PI*t))*(.5+.5*Math.cos(Math.PI*t/(taps/2))))}const s=f.reduce((a,b)=>a+b,0);out.push(f.map(v=>v/s))}
 return out})()
function truePeak(channels){
 let m=0
 for(const x of channels){
  m=Math.max(m,peakOf(x))
  for(const f of TP_TAPS)for(let i=6;i<x.length-6;i++){
   let s=0;for(let k=0;k<12;k++)s+=f[k]*x[i-5+k]
   const v=s<0?-s:s;if(v>m)m=v
  }
 }
 return +(20*Math.log10(Math.max(1e-9,m))).toFixed(1)
}
// One line a person or the AI can act on; studio_status keeps 1200 characters.
function paceText(r,mix){
 const s=a=>a.start.toFixed(1)+'–'+a.end.toFixed(1)+' dt',pct=v=>(v*100).toFixed(1)+'%'
 const parts=['Tempo '+r.seconds+' dt: perubahan median '+pct(r.medianArea)+' layar, '+pct(r.medianCenter)+' di area baca; '+pct(r.broad)+' waktu berubah lebar, '+pct(r.localized)+' nyaris diam']
 parts.push(r.quiet.length?'Diam panjang: '+r.quiet.slice(0,4).map(s).join(', '):'Tidak ada diam lebih dari 0,9 dt')
 parts.push('Paling lemah (tonton berdampingan dengan yang terkuat): '+r.weakest.map(s).join(', '))
 parts.push('Terkuat: '+s(r.strongest))
 if(mix){
  const lu=mix.lufs==null?'terlalu sunyi untuk diukur':mix.lufs+' LUFS',ok=mix.lufs!=null&&mix.lufs>=-16&&mix.lufs<=-13&&mix.truePeak<=-1
  parts.push('Suara: '+lu+', true peak '+mix.truePeak+' dBTP'+(ok?' (sesuai target web)':' (target web −15…−14 LUFS, true peak di bawah −1 dBTP)'))
 }else parts.push('Suara: tidak ada audio yang terdengar')
 return parts.join(' · ')
}
// Browser side: render the timeline at preview size through the export readers.
async function reviewPace(j){
 if(playing)setPlay(false)
 const end=total(),prior=S.t,readers=await exportReaders()
 const small=document.createElement('canvas'),k=PACE_SIZE/Math.max(W,H)
 small.width=Math.max(2,Math.round(W*k));small.height=Math.max(2,Math.round(H*k))
 const g=small.getContext('2d',{willReadFrequently:true}),rows=[],history=[]
 rec={offline:true,r:{state:'inactive',stop(){}},vs:{getTracks:()=>[]},expected:end,cancel:false}
 try{
  for(let i=0;i*PACE_STEP<end-1e-6;i++){
   const t=+(i*PACE_STEP).toFixed(3)
   S.t=t;exportFrames=readers?await exportPrepareFrame(readers,t):null
   const limit=performance.now()+8000
   while(render(true)===false){if(performance.now()>limit)throw Error('Frame '+t.toFixed(1)+' dt tidak siap');exportFrames=null;await sleep(10)}
   exportFrames=null
   g.drawImage(cv,0,0,small.width,small.height)
   history.push(g.getImageData(0,0,small.width,small.height).data)
   if(history.length>PACE_LAG+1)history.shift()
   if(history.length===PACE_LAG+1){const [area,center,outside]=paceMeasure(history[0],history[PACE_LAG],small.width,small.height);rows.push({t,area,center,outside})}
  }
 }finally{exportFrames=null;rec=null;S.t=prior;if(readers)for(const r of readers.values())r.close();render()}
 const report=paceSummary(rows,end,{tail:clamp(+j.tail||0,0,Math.max(0,end-.5)),window:1.4})
 const pcm=await offlineMix({expected:end,check(){}})
 const mix=pcm?loudness([pcm.getChannelData(0),pcm.getChannelData(1)],pcm.sampleRate):null
 return paceText(report,mix)
}
