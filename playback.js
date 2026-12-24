// Playback timing, read by browser_info: where a frame's time goes while playing.
const perf={needLow:(()=>{try{return localStorage.getItem('takavideo.previewLow')==='1'}catch{return false}})(),frames:[],gaps:[],clip:{},hold:0,reset(){this.frames=[];this.gaps=[];this.clip={};this.hold=0;this.phase=null;this.video=null;this.drawn=0}}
function perfPhase(a,b,c,d,e,m,filter){
 const k=perf.phase||(perf.phase={draw:0,grade:0,mask:0,composite:0,n:0,filtered:0,src:''})
 k.draw+=b-a;k.grade+=c-b;k.mask+=d-c;k.composite+=e-d;k.n++;if(filter&&filter!=='none')k.filtered++
 if(m?.el?.videoWidth)k.src=m.el.videoWidth+'x'+m.el.videoHeight
}
function gpuName(){
 if(perf.gpu!==undefined)return perf.gpu
 try{const g=document.createElement('canvas').getContext('webgl'),x=g&&g.getExtension('WEBGL_debug_renderer_info');perf.gpu=g?(x?g.getParameter(x.UNMASKED_RENDERER_WEBGL):'webgl'):'no webgl'}catch{perf.gpu='?'}
 return perf.gpu
}
// Micro benchmark on this machine: the same video frame drawn several ways, flushed each time.
function perfBench(){
 const here=S.clips.find(c=>isVis(c)&&media[c.src]?.kind==='vid'&&S.t>=c.start&&S.t<c.start+c.dur),m=here&&playerFor(here).el.readyState>=2?playerFor(here):Object.values(media).find(x=>x.kind==='vid'&&x.el.readyState>=2);if(!m)return null
 const run=(label,setup,n=12)=>{
  const c=document.createElement('canvas');c.width=360;c.height=640;const g=c.getContext('2d')
  g.drawImage(m.el,0,0,360,640);g.getImageData(0,0,1,1)
  const t=performance.now();for(let i=0;i<n;i++){setup(g);g.drawImage(m.el,0,0,360,640);g.filter='none';g.getImageData(0,0,1,1)}
  return [label,+((performance.now()-t)/n).toFixed(2)]
 }
 const bmp=document.createElement('canvas');bmp.width=360;bmp.height=640
 return Object.fromEntries([
  run('plain',g=>{}),
  run('filter',g=>{g.filter='contrast(1.06) saturate(1.08)'}),
  run('filterBrightness',g=>{g.filter='brightness(1.05)'}),
  run('alpha',g=>{g.globalAlpha=.9}),
 ])
}
// Export diagnosis: draw the timeline at export size every `step` seconds without recording,
// flush the GPU after each frame, and report where each frame's time goes.
async function exportProbe(j){
 if(playing)setPlay(false)
 const step=clamp(+j.step||.5,.1,5),from=S.t,[w,h]=dims(),flush=document.createElement('canvas')
 flush.width=flush.height=1;const fg=flush.getContext('2d',{willReadFrequently:true})
 sizeCanvas(w,h);perf.probe=true
 const rows=[]
 try{
  for(let t=0;t<total()-.01;t+=step){
   S.t=t;const limit=performance.now()+4000
   while(render()===false){if(performance.now()>limit)break;await sleep(25)}
   await sleep(10)
   perf.clip={};perf.text=0;perf.fx=0;perf.phase=null
   const t0=performance.now();render();fg.drawImage(cv,0,0,1,1);fg.getImageData(0,0,1,1);const ms=performance.now()-t0
   const act=S.clips.filter(c=>t>=c.start&&t<c.start+c.dur&&c.type!=='media'||t>=c.start&&t<c.start+c.dur&&isVis(c))
   rows.push({t:+t.toFixed(2),ms:+ms.toFixed(1),text:+(perf.text||0).toFixed(1),fx:+(perf.fx||0).toFixed(1),
    clips:Object.entries(perf.clip).map(([id,e])=>{const c=S.clips.find(x=>x.id===id);return [id,+e.ms.toFixed(1),[c.type,c.mask&&'mask',c.grades&&'grade',(c.adj&&Object.keys(c.adj).length)&&'adj',c.ck&&'key',c.tr&&'tr:'+c.tr.n,c.bl&&'blend:'+c.bl,c.stab&&'stab',c.wheels&&'wheels'].filter(Boolean).join(' ')]}),
    fxNames:act.filter(c=>c.type==='fx').map(c=>c.name),texts:act.filter(c=>c.type==='text').length,joins:joinsAt(t).map(x=>x.n)})
  }
 }finally{perf.probe=false;sizeCanvas(...AR[S.ar]);S.t=from;render()}
 const ms=rows.map(r=>r.ms).sort((a,b)=>a-b)
 return JSON.stringify({size:[w,h],fps:+$('rate').value,budgetMs:+(1000/+$('rate').value).toFixed(1),p50:ms[ms.length>>1],p95:ms[Math.floor(ms.length*.95)],max:ms.at(-1),
  overBudget:rows.filter(r=>r.ms>1000/+$('rate').value).length,frames:rows.length,gpu:gpuName(),rows})
}
function perfReport(){
 const q=(a,p)=>a.length?+[...a].sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(a.length*p))].toFixed(1):0
 const clips=Object.entries(perf.clip).map(([id,e])=>({id,ms:+(e.ms/e.n).toFixed(2),n:e.n})).sort((a,b)=>b.ms-a.ms).slice(0,12)
 return {frames:perf.frames.length,renderP50:q(perf.frames,.5),renderP95:q(perf.frames,.95),gapP50:q(perf.gaps,.5),gapP95:q(perf.gaps,.95),
  slowGaps:perf.gaps.filter(g=>g>50).length,hold:perf.hold,drawn:perf.drawn,half:picture.half,
  video:perf.video&&{shown:perf.video.n,missed:perf.video.missed,stepP50:q(perf.video.steps,.5),stepP95:q(perf.video.steps,.95),stepMax:q(perf.video.steps,1),jumps:perf.video.steps.filter(x=>x>70).length},
  quality:Object.fromEntries(Object.entries(media).filter(([,m])=>m.kind==='vid'&&m.el.getVideoPlaybackQuality).map(([k,m])=>{const v=m.el.getVideoPlaybackQuality();return [k,[v.totalVideoFrames,v.droppedVideoFrames,m.el.videoWidth+'x'+m.el.videoHeight]]})),low:!!perf.low,clips,canvas:[W,H],gpu:gpuName(),bench:(()=>{try{return perfBench()}catch(e){return String(e)}})(),
  phase:perf.phase&&Object.fromEntries(Object.entries(perf.phase).map(([k,v])=>[k,typeof v==='number'&&!['n','filtered'].includes(k)?+(v/perf.phase.n).toFixed(2):v]))}
}
window.__perfReport=()=>perfReport();window.__exportProbe=j=>exportProbe(j||{})
// Playback resolution, like an editor's "1/2 preview": when frames take longer than the
// budget, play at half size (a quarter of the pixel work) and return to full size on pause,
// so stills, frame checks and export stay sharp. Export sets its own size and is left alone.
// Resizing a canvas clears it. Carry the last picture across so a frame that waits for
// video (render holds) shows the previous image, never an empty preview.
function resizeKeep(w,h){
 const keep=document.createElement('canvas');keep.width=cv.width;keep.height=cv.height
 keep.getContext('2d').drawImage(cv,0,0)
 sizeCanvas(w,h)
 for(const k of [cv,off])k.getContext('2d').drawImage(keep,0,0,w,h)
}
function coversFrame(c,t,joins){
 if(c.type!=='media'||!isVis(c)||media[c.src]?.kind!=='vid'||c.stab)return false
 if(c.person||c.mask||c.ck||c.bl||spaceOf(c,t)||joins.some(j=>j.a===c||j.b===c))return false
 // Extents alone cannot prove coverage for transparent overlays.
 const file=localFiles[mInfo[c.src]?.key]
 if(file?.type!=='video/mp4')return false
 const k=keyedClip(c,t),cr=k.crop||{}
 if((k.op??1)<1||k.rot||cr.l>0||cr.r>0||cr.t>0||cr.b>0)return false
 const A=anim(c,t)
 if(A.a<1||A.dx||A.dy||A.s<1||A.rot||A.blur)return false
 const b=mbox(c,t)
 return !!b&&b.l<=0&&b.t<=0&&b.l+b.w>=W&&b.t+b.h>=H
}
// A 30 fps clip on a 60 Hz screen has a new picture every second refresh. Drawing the same
// one again costs a full texture upload, which starves the decoder on small GPUs, so wait
// for the browser to announce a new picture. The 100 ms floor covers edits made while playing.
const picture={seen:new Map(),scene:'',at:0,half:false,n:0,missed:0}
function watchPicture(el){
 if(el.pictureWatch||typeof el.requestVideoFrameCallback!=='function')return
 el.pictureWatch=true
 const tick=(now,meta)=>{
  el.pictureSeq=(el.pictureSeq||0)+1
  const v=perf.video||(perf.video={n:0,missed:0,steps:[]})
  if(!el.paused){
   v.n++
   const missed=el.pictureNo?Math.max(0,meta.presentedFrames-el.pictureNo-1):0
   v.missed+=missed;picture.n++;picture.missed+=missed
   // Losing one picture in ten: draw every second one at an even pace instead of dropping at random.
   if(picture.n>=60){if(picture.missed>6)picture.half=true;picture.n=picture.missed=0}
   if(el.pictureTime!=null&&meta.mediaTime>el.pictureTime&&v.steps.length<3000)v.steps.push((meta.mediaTime-el.pictureTime)*1000)
  }
  el.pictureNo=meta.presentedFrames;el.pictureTime=meta.mediaTime
  if(el.paused)el.pictureWatch=false
  else el.requestVideoFrameCallback(tick)
 }
 el.requestVideoFrameCallback(tick)
}
// True when nothing on screen has changed since the last draw.
function samePicture(act,vis,joins){
 if(!playing||rec||perf.probe){picture.scene='';return false}
 for(const c of vis)if(c.type==='media'&&media[c.src]?.kind==='vid')watchPicture(playerFor(c).el)
 const still=!joins.length&&act.every(c=>(c.type==='media'&&(media[c.src]?.kind!=='vid'||typeof playerFor(c).el.requestVideoFrameCallback==='function'))&&!(isVis(c)&&(c.rev||c.keys||c.ain||c.aout||c.stab)))
 const scene=still&&vis.some(c=>media[c.src].kind==='vid')?previewStep+S.ar+vis.map(c=>c.id).join():''
 const fresh=vis.some(c=>c.type==='media'&&media[c.src]?.kind==='vid'&&picture.seen.get(c.id)!==(playerFor(c).el.pictureSeq||0))
 const now=performance.now()
 if(scene&&scene===picture.scene&&!fresh&&now-picture.at<100||picture.half&&now-picture.at<28)return true
 picture.scene=scene;picture.at=now;picture.seen.clear()
 for(const c of vis)if(c.type==='media'&&media[c.src]?.kind==='vid')picture.seen.set(c.id,playerFor(c).el.pictureSeq||0)
 perf.drawn=(perf.drawn||0)+1
 return false
}
function coveredBelow(vis,t,joins){
 const hidden=new Set()
 for(let i=vis.length-1;i>0;i--)if(coversFrame(vis[i],t,joins)){for(let j=0;j<i;j++)hidden.add(vis[j]);break}
 return hidden
}
const layerGrades=['ev','hi','sh','whites','blacks','brilliance','vignette','sharp','clarity','fade','grain','warm','green','tint']
// True when drawClip can paint the clip in one pass: nothing reads or reshapes its own pixels.
function directDraw(c,L){
 return !c.person&&!spaceRoom&&!L.tp&&!layerGrades.some(k=>L.grade[k])&&!wheelActive(c.wheels)&&!(c.ck&&noKey!==c.id)&&!(c.mask&&MK[c.mask])
}
// A single playback clock owns both preview windows and ordinary playback.
let previewEnd=null
function previewRange(from,to){
 if(rec)return
 if(playing)setPlay(false)
 S.t=Math.max(0,from)
 setPlay(true)
 previewEnd=Math.min(total()-.00001,to)
}
const easeMix=x=>x*x*(3-2*x)
function joinsAt(t){
 const joins=[]
 for(const a of S.clips){
  if(!a.tr||!TR.includes(a.tr.n))continue
  const e=a.start+a.dur
  if(Math.abs(t-e)>.5)continue
  const b=nextOf(a)
  if(!b||![a,b].every(c=>isVis(c)||c.type==='gen'))continue
  const d=Math.min(a.dur,b.dur,a.tr.d||.5),p=(t-e)/d+.5
  if(p>=0&&p<1)joins.push({a,b,n:a.tr.n,p,lt:d*p,tr:a.tr})
 }
 return joins
}
function syncPlayers(act,t,joins=[]){
 planDecoders(S.clips)
 // Keep both ends seekable even when scrubbing backwards into a blend.
 const held=new Map()
 for(const {a,b,n} of joins){
  if(!TR_BOTH.includes(n))continue
  for(const c of [a,b])if(!exportFrames?.has(c.id)&&isAV(c)&&!act.includes(c))held.set(playerFor(c),c)
 }
 const assigned=new Map(act.filter(isAV).map(c=>[playerFor(c),c]))
 for(const m of assigned.keys())held.delete(m)
 // Stage the nearest incoming frame on an idle decoder.
 const warm=new Map()
 for(const c of S.clips){
  if(rec?.offline||c.start<=t||c.start>t+.9||!isAV(c))continue
  const m=playerFor(c)
  if(!assigned.has(m)&&(!warm.has(m)||warm.get(m).start>c.start))warm.set(m,c)
 }
 // Retire obsolete copies, including clips removed by an edit or undo.
 for(const [key,m] of players){
  if(!assigned.has(m)&&!warm.has(m)&&!held.has(m))releaseCopy(key,m)
 }
 for(const m of [...Object.values(media),...proxies.values(),...players.values()]){
  if(m.kind==='img')continue
  const el=m.el,c=assigned.get(m),target=c||held.get(m)||warm.get(m)
  if(!playing||!c||c.rev){if(!el.paused)el.pause()}
  if(!target||el.readyState<1)continue
  const lt=Math.min(Math.max(0,el.duration-.001),srcT(target,clamp(t,target.start,target.start+target.dur-.0001)))
  // Stabilization follows the presented frame. Seeking the decoder to the playhead every 18 ms chops the clip audio.
  // Reverse cannot free-run: browsers reject a negative playbackRate, so the decoder is seeked to the mapped source time.
  const drift=rec?.offline ? .00025 : playing&&c&&!c.rev&&!el.paused ? .24:.018
  if(!el.seeking&&!(playing&&c&&!c.rev&&el.ended&&lt>=el.duration-.04)&&Math.abs(el.currentTime-lt)>drift)el.currentTime=Math.min(Math.max(0,(el.duration||0)-.001),rec?.offline ? lt+.00005 : held.has(m) ? lt : lt+.001)
  if(!c){stopRevAudio(m);continue}
  if(AC&&!m.g)route(m)
  setVol(m,!trackHeard(c.track)?0:clipLevel(c,t-c.start))
  setPan(m,clamp(+c.pan||0,-1,1))
  setMaster(S.master??1)
  setNr(m,clamp(+c.nr||0,0,1))
  const rate=c.curve?curveRate(c.curve,t-c.start):sp(c)
  if(c.rev){if(playing&&!stemRun?.ids.has(c.id))syncRevAudio(m,c,t,rate);else stopRevAudio(m);continue}
  stopRevAudio(m)
  if(Math.abs(el.playbackRate-rate)>.0001)el.playbackRate=rate
  if(playing&&el.paused&&!el.ended)el.play().catch(()=>{})
 }
}
function available(c){
 if(exportFrames?.has(c.id))return true
 if(!isVis(c)||media[c.src].kind==='img')return true
 const v=playerFor(c).el
 return !v.seeking&&v.readyState>=2
}
// A graphic is footage the AI made: its spec is drawn into a full-frame layer,
// then drawClip treats that layer like a video frame, so transform, crop, colour,
// mask, blend, keyframes and in/out animation all work exactly as on video.
const genLayer=document.createElement('canvas'),genCtx=genLayer.getContext('2d')
function genBox(c,t){
 const k=keyedClip(c,t),s=k.zm||1,cx=W*(k.x??.5),cy=H*(k.y??.5),w=W*s,h=H*s
 return{s,cx,cy,w,h,l:cx-w/2,t:cy-h/2,vl:Math.max(0,cx-w/2),vt:Math.max(0,cy-h/2),vr:Math.min(W,cx+w/2),vb:Math.min(H,cy+h/2)}
}
function paintGen(c,t){
 if(!c.g)return
 if(genLayer.width!==W||genLayer.height!==H){genLayer.width=W;genLayer.height=H}
 genCtx.clearRect(0,0,W,H)
 paintGraphic(genCtx,c,t-c.start,W,H,S.ar)
 drawPlaced(c,{kind:"gen",el:genLayer},genBox(c,t),t)
}
function paintClip(c,t){
 const local=clamp(t,c.start,c.start+c.dur-.000001)
 if(c.type==='gen'){paintGen(c,stepT(c,local));return}
 const b=mbox(c,local)
 if(b)return drawPlaced(c,exportFrames?.get(c.id)||playerFor(c),b,local)
}
// Transitions adapted from Cinetic v3 (MIT, Leonxlnx/cinetic, scripts/fx.py):
// coarse_cut, bands and split, rebuilt on 2D canvas. Both shots are painted
// once into scratch canvases over whatever lies below, then recombined.
const trScratch=[0,1,2,3,4].map(()=>document.createElement('canvas'))
function scratch(i,w,h){const c=trScratch[i];if(c.width!==w||c.height!==h){c.width=w;c.height=h}return c}
function captureShots(oc,paintA,paintB){
 const cv=oc.canvas,w=cv.width,h=cv.height,base=scratch(0,w,h),A=scratch(1,w,h),B=scratch(2,w,h)
 const copy=(to,from)=>{const g=to.getContext('2d');g.save();g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='copy';g.globalAlpha=1;g.filter='none';g.drawImage(from,0,0);g.restore()}
 copy(base,cv);paintA();copy(A,cv);copy(cv,base);paintB();copy(B,cv);copy(cv,base)
 return [A,B]
}
function trSmooth(x){const y=clamp(x,0,1);return y*y*(3-2*y)}
function plain(oc){oc.save();oc.setTransform(1,0,0,1,0,0);oc.globalAlpha=1;oc.filter='none';oc.globalCompositeOperation='source-over'}
// Piksel: detail drains into a coarse grid around the centre, the shot changes
// once at the coarsest level, then the new picture resolves. Neighbouring grid
// sizes of the same shot cross-fade so the pitch never jumps.
function pixelBlocks(oc,src,cell,alpha){
 const w=src.width,h=src.height
 if(cell<=1.01){oc.globalAlpha=alpha;oc.drawImage(src,0,0);return}
 const ox=((-w/2)%cell+cell)%cell,oy=((-h/2)%cell+cell)%cell
 const rw=Math.ceil((w+ox)/cell)+1,rh=Math.ceil((h+oy)/cell)+1,small=scratch(cell>=24?3:4,rw,rh),g=small.getContext('2d')
 g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.clearRect(0,0,rw,rh);g.drawImage(src,ox/cell,oy/cell,w/cell,h/cell)
 oc.imageSmoothingEnabled=false;oc.globalAlpha=alpha;oc.drawImage(small,-ox,-oy,rw*cell,rh*cell);oc.imageSmoothingEnabled=true
}
function pixelCut(oc,W,H,p,A,B,tr){
 const peak=.42,cell=Math.max(4,Math.round(Math.min(A.width,A.height)*.045*trTune(tr,'amt',100)/100))
 const src=p<peak?A:B,u=p<peak?p/peak:(1-p)/(1-peak),scale=u*Math.log2(cell)
 const lo=2**Math.floor(scale),hi=Math.min(cell,lo*2),mix=lo===hi?0:trSmooth((scale-Math.log2(lo))/Math.log2(hi/lo))
 plain(oc);pixelBlocks(oc,src,Math.min(lo,cell),1);if(mix>0)pixelBlocks(oc,src,hi,mix);oc.restore()
}
// Pita: the frame is cut into strips that exchange the shots at staggered
// times, smeared along their travel while fastest.
const BAND_ORDER=[.45,0,.35,1,.7,.15,.85,.3]
function bandCut(oc,W,H,p,A,B,tr){
 const w=A.width,h=A.height,dir=trDir(tr||{n:'Pita'}),across=dir==='l'||dir==='r',sign=dir==='r'||dir==='d'?1:-1
 const n=Math.round(clamp(trTune(tr,'n',4),2,8)),lag=.42,blur=trTune(tr,'blur',100)/100*(across?w:h)*.012
 const order=BAND_ORDER.slice(0,n),lo=Math.min(...order),hi=Math.max(...order),span=(across?h:w)/n
 plain(oc)
 for(let i=0;i<n;i++){
  const delay=hi>lo?(order[i]-lo)/(hi-lo):0,t=clamp((p-lag*delay)/(1-lag),0,1),k=trSmooth(t),travel=(across?w:h)*k*sign
  const r=Math.round(blur*4*t*(1-t)),a0=Math.round(i*span),a1=Math.round((i+1)*span)
  oc.save();oc.beginPath();across?oc.rect(0,a0,w,a1-a0):oc.rect(a0,0,a1-a0,h);oc.clip()
  const taps=r>=1?[-r,0,r]:[0]
  taps.forEach((d,j)=>{
   oc.globalAlpha=1/(j+1)
   const dx=across?travel+d:0,dy=across?0:travel+d
   if(t<1)oc.drawImage(A,dx,dy)
   if(t>0)oc.drawImage(B,dx-(across?w*sign:0),dy-(across?0:h*sign))
  })
  oc.restore()
 }
 oc.restore()
}
// Belah: a seam opens and its lips carry the old shot away, bowed in the
// middle, while the next shot waits underneath in register.
function seamCut(oc,W,H,p,A,B,tr){
 const w=A.width,h=A.height,vertical=trDir(tr||{n:'Belah'})!=='h',bend=trTune(tr,'bend',30)/100
 const len=vertical?w:h,cross=vertical?h:w,pivot=.5,steps=24
 plain(oc);oc.drawImage(B,0,0)
 for(const side of [-1,1]){
  const room=len*(side<0?pivot:1-pivot),edge=[],mid=trSmooth(p)*room
  for(let i=0;i<=steps;i++){const v=i/steps*2-1,phase=p+bend*p*(1-p)*(1-2*v*v);edge.push([len*pivot+side*trSmooth(phase)*room,(i/steps)*cross])}
  oc.save();oc.beginPath()
  const pt=(a,b)=>vertical?[a,b]:[b,a]
  oc.moveTo(...pt(side<0?0:len,0));edge.forEach(([a,b])=>oc.lineTo(...pt(a,b)));oc.lineTo(...pt(side<0?0:len,cross));oc.closePath();oc.clip()
  const d=side*mid;oc.drawImage(A,vertical?d:0,vertical?0:d)
  oc.restore()
 }
 oc.restore()
}
// Pure given its three painters, so the transition tiles in the library can run
// the real thing against two stand-in shots instead of a second copy of the
// maths that would drift the moment a transition is tuned here.
function composeTransition(oc,W,H,n,p,paintA,paintB,paintCurrent,tr){
 const u=easeMix(p)
 if(TR_PIXEL.includes(n)){const [A,B]=captureShots(oc,paintA,paintB);(n==='Piksel'?pixelCut:n==='Pita'?bandCut:seamCut)(oc,W,H,p,A,B,tr);return}
 if(n==='Cross Dissolve'||n==='Wipe'||n==='Geser'||n==='Larut kabur'){
  if(n==='Geser'){
   const dir=trDir(tr||{n}),dx=dir==='r'?u*W:dir==='l'?-u*W:0,dy=dir==='d'?u*H:dir==='u'?-u*H:0
   oc.save();oc.translate(dx,dy);paintA();oc.restore()
   oc.save();oc.translate(dx+(dir==='r'?-W:dir==='l'?W:0),dy+(dir==='d'?-H:dir==='u'?H:0));paintB();oc.restore()
   return
  }
  if(n==='Larut kabur'){
   const blur=(easeMix(1-Math.abs(p*2-1))*trTune(tr,'amt',100)/100*Math.min(W,H)*.018).toFixed(2)
   oc.save();oc.filter='blur('+blur+'px)';paintA();oc.restore()
   oc.save();oc.filter='blur('+blur+'px)';oc.globalAlpha=u;paintB();oc.restore()
   return
  }
  paintA()
  oc.save()
  if(n==='Wipe'){
   const dir=trDir(tr||{n})
   oc.beginPath()
   if(dir==='r')oc.rect(W*(1-u),0,W*u,H)
   else if(dir==='u')oc.rect(0,0,W,H*u)
   else if(dir==='d')oc.rect(0,H*(1-u),W,H*u)
   else oc.rect(0,0,W*u,H)
   oc.clip()
  }
  else oc.globalAlpha=u
  paintB();oc.restore();return
 }
 const strength=easeMix(1-Math.abs(p*2-1))
 oc.save()
 if(n==='Whip'||n==='Zoom punch'){
  const slide=n==='Whip'?trTune(tr,'slide',100)/100:1
  const amt=n==='Zoom punch'?trTune(tr,'amt',100)/100:1
  const blur=trTune(tr,'blur',100)/100
  const flip=n==='Whip'&&trDir(tr||{n})==='r'?-1:1
  const offset=n==='Whip'?(p<.5?-1:1)*W*.12*strength*slide*flip:0
  const scale=1+(n==='Whip' ? .34:.24*amt)*strength
  oc.translate(W/2+offset,H/2);oc.scale(scale,scale);oc.translate(-W/2,-H/2)
  oc.filter='blur('+strength*blur*Math.min(W,H)*.009+'px)'
 }
 paintCurrent()
 if(n==='Flash'||n==='Dip hitam'||n==='Lewat putih'){
  oc.globalAlpha=strength*trTune(tr,'amt',100)/100;oc.fillStyle=n==='Dip hitam'?'#000':'#fff';oc.fillRect(0,0,W,H)
 }
 if(n==='Cahaya hangat'){
  const k=strength*trTune(tr,'amt',40)/100,g=oc.createRadialGradient(W*.5,H*.42,0,W*.5,H*.42,Math.max(W,H)*.72)
  g.addColorStop(0,`rgba(255,206,150,${(.5*k).toFixed(3)})`);g.addColorStop(1,`rgba(255,150,80,${(.12*k).toFixed(3)})`)
  oc.save();oc.globalCompositeOperation='screen';oc.fillStyle=g;oc.fillRect(0,0,W,H);oc.restore()
 }
 oc.restore()
}
// A split can apply the same static grade and mask twice. Reuse its pixels
// only within the pair, still compositing both painters for blur and alpha.
function sameSplitLook(a,b){
 if(!isAV(a)||!continuousCut(a,b)||playerFor(a)!==playerFor(b)||noKey)return false
 for(const clip of [a,b])if(clip.person||clip.keys||clip.ain||clip.aout||clip.stab||clip.adj?.grain||clip.grades)return false
 const look=({id,name,start,dur,in:offset,tr,...rest})=>JSON.stringify(rest)
 return look(a)===look(b)
}
function paintTrack(c,t,j){
 if(!j){paintClip(c,t);return}
 const {a,b,n,p,tr}=j
 if(TR_BOTH.includes(n)){
  if(!available(b)){paintClip(a,t);return}
  if(!available(a)){paintClip(b,t);return}
 }
 let layer
 const first=()=>{layer=paintClip(a,t)}
 const second=()=>{
  if(layer&&sameSplitLook(a,b))compositeLayer(b,clamp(b.op??1,0,1),layer)
  else paintClip(b,t)
 }
 composeTransition(oc,W,H,n,p,first,second,()=>paintClip(c,t),tr)
}
// Resize only after decoding is ready. Recording owns its own dimensions.
let slowPreview=0,fastPreview=0,previewStep=0
function previewResolution(){
 if(rec||perf.probe)return
 const [w,h]=AR[S.ar]||AR['16:9']
 if(!playing){perf.on=false;slowPreview=fastPreview=previewStep=0}
 const scale=[1,.75,.5][previewStep]
 const x=Math.round(w*scale),y=Math.round(h*scale)
 perf.low=previewStep>0
 if(W!==x||H!==y)resizeKeep(x,y)
}
function samplePreview(dt){
 if(rec||!playing||document.hidden||dt>.25)return
 if(!perf.on){perf.reset();perf.on=true;if(perf.needLow)previewStep=2}
 slowPreview=dt>1/28?slowPreview+1:Math.max(0,slowPreview-1)
 fastPreview=dt<1/45?fastPreview+1:0
 if(slowPreview>=3||fastPreview>=120){
  previewStep=clamp(previewStep+(slowPreview>=3?1:-1),0,2)
  if(perf.needLow!==(previewStep===2)){
   perf.needLow=previewStep===2
   try{localStorage.setItem('takavideo.previewLow',perf.needLow?'1':'0')}catch{}
  }
  slowPreview=fastPreview=0
 }
}
// Property writes stay synchronous. Coalesce only the expensive redraw.
let pendingPaint=0
function queuePreview(){
 if(!pendingPaint&&!playing&&!rec)pendingPaint=requestAnimationFrame(()=>{
  pendingPaint=0
  if(!playing&&!rec)render()
 })
}
function render(encoding=false){
 if(rec?.offline&&encoding!==true)return false
 if(pendingPaint){cancelAnimationFrame(pendingPaint);pendingPaint=0}
 keySync()
 const t=S.t,act=S.clips.filter(c=>t>=c.start&&t<c.start+c.dur)
 const joins=joinsAt(t)
 syncPlayers(exportFrames?act.filter(c=>!exportFrames.has(c.id)):act,t,joins)
 const vis=act.filter(c=>c.type==='gen'||isVis(c)).sort((a,b)=>b.track-a.track)
 // Hold the last complete composite while the browser decodes a seek.
 if(vis.some(c=>!available(c))){if(playing)perf.hold++;return false}
 if(samePicture(act,vis,joins))return
 if(rec?.offline&&joins.some(({a,b,n})=>TR_BOTH.includes(n)&&(!available(a)||!available(b))))return false
 previewResolution()
 oc.fillStyle='#000';oc.fillRect(0,0,W,H)
 const zoom=Math.max(1,...act.filter(c=>c.type==='text'&&c.camera).map(c=>cameraScale(c,t-c.start)))
 if(zoom>1){oc.save();oc.translate(W/2,H/2);oc.scale(zoom,zoom);oc.translate(-W/2,-H/2)}
 const hidden=coveredBelow(vis,t,joins)
 const order=act.some(c=>c.layered)?[...vis,...act.filter(c=>c.type==='text'&&c.layered)].sort((a,b)=>b.track-a.track):vis
 for(const c of order){
  if(hidden.has(c))continue
  if(c.type==='text'){paintTextPlaced(c,t);continue}
  const t0=(playing||perf.probe)?performance.now():0
  paintTrack(c,t,joins.find(j=>j.a===c||j.b===c))
  if(playing||perf.probe){const e=perf.clip[c.id]||(perf.clip[c.id]={ms:0,n:0});e.ms+=performance.now()-t0;e.n++}
 }
 if(zoom>1)oc.restore()
