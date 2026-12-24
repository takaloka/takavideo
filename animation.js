// Durations are timeline seconds. Keep a shared boundary after a trim or speed edit.
function animationTimes(c){
 // Fokus is a rack into focus: a hit of six to twelve frames, not a breath.
 const a=c.ain?(c.ainDur??(c.ain==='fokus'?.2:1.2)):0,b=c.aout?(c.aoutDur??(c.aout==='fokus'?.2:1.2)):0
 const scale=Math.min(1,c.dur/(a+b||1))
 return {ain:a*scale,aout:b*scale}
}
function animationLimit(c,side){
 const other=side==='ain'?'aout':'ain'
 return Math.max(Math.min(.1,c.dur/2),c.dur-animationTimes(c)[other])
}
function selectAnimation(c,side,k){
 const other=side==='ain'?'aout':'ain',times=animationTimes(c)
 if(c[other])c[other+'Dur']=times[other]
 if(!k){delete c[side];delete c[side+'Dur'];return}
 c[side]=k
 const room=c.dur-times[other]
 if(c[other]&&room<Math.min(.1,c.dur/2))c[other+'Dur']=c.dur/2
 c[side+'Dur']=Math.min(times[side]||1.2,c.dur-(c[other]?c[other+'Dur']:0))
}
function previewAnimation(c,side){
 if(rec||cur()!==c)return
 if(!c[side]){setPlay(false);return}
 const duration=animationTimes(c)[side],end=c.start+c.dur
 const from=side==='ain'?c.start:end-duration
 previewRange(from,Math.min(end-.00001,from+duration))
}
// A blur(px) filter for an animation's softness, added to any filter already set.
function withBlur(f,A){return A?.blur>.05?((!f||f==='none')?'':f+' ')+'blur('+A.blur.toFixed(2)+'px)':f}
function anim(c,t){
 const times=animationTimes(c)
 const r={a:1,dx:0,dy:0,s:1,rot:0}
 function apply(k,progress,out){
  const p=clamp(progress,0,1)
  const u=(1+Math.cos(Math.PI*p))/2
  r.a=1-u
  if(k==='geser')r.dx=(out?1:-1)*u*W*.24
  if(k==='naik')r.dy=u*H*.14
  if(k==='zoom')r.s=1-.18*u
  if(k==='putar'){r.rot=-.32*u;r.s=1-.15*u}
  // After Cinetic's rack (MIT): already visible at its start, moving fastest
  // while soft, so the word lands sharp on its baseline.
  if(k==='fokus'){r.a=1-.6*u*u;r.dx=(out?-1:1)*u*W*.015;r.blur=u*Math.min(W,H)*.005}
 }
 const local=t-c.start
 if(times.ain&&local<times.ain)apply(c.ain,local/times.ain,false)
 else if(times.aout&&c.dur-local<times.aout)apply(c.aout,(c.dur-local)/times.aout,true)
 return r
}
