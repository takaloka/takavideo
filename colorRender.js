// Only allocate a grading pass for clips using the extra controls. Same pass in preview and export.
let gradeGPU
function createGradeGPU(){
 const surface=document.createElement('canvas'),gl=surface.getContext('webgl2',{antialias:false,depth:false,premultipliedAlpha:false})
 if(!gl)return null
 const program=gl.createProgram()
 function shader(type,code){
  const s=gl.createShader(type)
  gl.shaderSource(s,'#version 300 es\n'+code);gl.compileShader(s)
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
  gl.attachShader(program,s)
 }
 shader(gl.VERTEX_SHADER,`out vec2 uv;
 void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 uv=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0.,1.);}`)
 shader(gl.FRAGMENT_SHADER,`precision highp float;
 uniform sampler2D img;
 uniform vec4 tone,light,effects,colorCast,keyColor;
 uniform vec2 pixel;
 uniform sampler2D matteImage;
 uniform float matteMode;
 uniform vec3 shadowAdd,midAdd,highAdd;
 in vec2 uv;
 out vec4 result;
 vec3 mean4(float r){
  vec2 x=vec2(r*pixel.x,0.),y=vec2(0.,r*pixel.y);
  return (texture(img,uv+x).rgb+texture(img,uv-x).rgb+texture(img,uv+y).rgb+texture(img,uv-y).rgb)*.25;
 }
 void main(){
  vec4 sampleColor=texture(img,uv);
  vec3 base=sampleColor.rgb;
  if(keyColor.w>0.){
   vec3 diff=base-keyColor.rgb;
   vec2 chroma=vec2(dot(diff,vec3(-.1687,-.3313,.5)),dot(diff,vec3(.5,-.4187,-.0813)));
   float alpha=clamp((length(chroma)-keyColor.w)/.07,0.,1.);
   float other=max(base.r,base.b);
   if(keyColor.g>max(keyColor.r,keyColor.b)&&base.g>other)base.g=mix(other,base.g,alpha);
   result=vec4(base,sampleColor.a*alpha);
   return;
  }
  vec3 c=base*tone.x;
  float y=clamp(dot(c,vec3(.2126,.7152,.0722)),0.,1.);
  float b=1.-y;
  float lift=.4*(tone.y*y*y*b*4.+tone.z*b*b*y*4.)+.25*(tone.w*y*y*y+light.x*b*b*b)+light.y*.6*y*b;
  c+=vec3(lift)+vec3(colorCast.x+colorCast.z,colorCast.y,-colorCast.x+colorCast.z)*(4.*y*b);
  if(effects.x>0.)c+=(base-mean4(1.))*effects.x*1.45;
  if(effects.y>0.)c+=(base-mean4(max(2.,.008/pixel.y)))*effects.y*.8;
  c=mix(c,vec3(.56),effects.z*.45);
  vec2 d=uv-.5;
  float v=clamp(dot(d,d)*2.,0.,1.);
  c=mix(c,vec3(light.z<0.?1.:0.),abs(light.z)*v*v);
  float noise=fract(52.982*fract(dot(gl_FragCoord.xy+light.w,vec2(.06711056,.00583715))))-.5;
  c=clamp(c+noise*effects.w*.22,0.,1.);
  float lum=dot(c,vec3(.2126,.7152,.0722));
  float dark=1.-lum;
  c+=shadowAdd*dark*dark+midAdd*4.*lum*dark+highAdd*lum*lum;
  float opacity=sampleColor.a;
  if(matteMode!=0.){
   float maskAlpha=texture(matteImage,uv).a;
   opacity*=matteMode>0.?maskAlpha:1.-maskAlpha;
  }
  result=vec4(clamp(c,0.,1.),opacity);
 }`)
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 gl.useProgram(program)
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.LINEAR)
 for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE)
 const loc=k=>gl.getUniformLocation(program,k)
 const uniforms=['tone','light','effects','colorCast'].map(loc),pixel=loc('pixel')
 const keyColor=loc('keyColor')
 const matteImage=loc('matteImage'),matteMode=loc('matteMode'),matteTexture=gl.createTexture()
 const bands=['shadowAdd','midAdd','highAdd'].map(loc)
 let uploaded=null
 return (canvas,values,key,fusion)=>{
  if(gl.isContextLost())return false
  if(surface.width!==W||surface.height!==H){surface.width=W;surface.height=H;gl.viewport(0,0,W,H)}
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas)
  const matte=fusion?.matte
  gl.uniform1f(matteMode,matte?(fusion.invert?-1:1):0)
  gl.uniform1i(matteImage,matte?1:0)
  if(matte&&uploaded!==matte.matteKey){
   gl.activeTexture(gl.TEXTURE1)
   gl.bindTexture(gl.TEXTURE_2D,matteTexture)
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,matte)
   gl.activeTexture(gl.TEXTURE0)
   if(gl.getError()!==gl.NO_ERROR){uploaded=null;return false}
   uploaded=matte.matteKey
  }
  for(const [i,k] of ['sh','md','hi'].entries()){
   const w=fusion?.wheels?.[k]
   if(w)gl.uniform3fv(bands[i],wheelBand([0,0,0],1,w))
   else gl.uniform3f(bands[i],0,0,0)
  }
  gl.uniform2f(pixel,1/W,1/H)
  gl.uniform4fv(keyColor,key||[0,0,0,0])
  if(!key)uniforms.forEach((u,i)=>gl.uniform4fv(u,values[i]))
  gl.drawArrays(gl.TRIANGLES,0,3)
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)return false
  sx.save();sx.globalCompositeOperation='copy';sx.drawImage(surface,0,0);sx.restore()
  return true
 }
}
function gradeCPU(image,[[ex,hi,sh,wh],[bl,br,vig,seed],[sharp,clarity,fade,grain],[warm,green,pink]]){
 const {data:d,width:w,height:h}=image,src=sharp||clarity?d.slice():d
 const offsets=[warm+pink,green,-warm+pink],radius=Math.max(2,Math.round(h*.008))
 function contrast(i,x,y,r){
  return src[i]-.25*(src[i+4*Math.min(r,w-1-x)]+src[i-4*Math.min(r,x)]+src[i+4*w*Math.min(r,h-1-y)]+src[i-4*w*Math.min(r,y)])
 }
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){
  if(!d[i+3])continue
  const l=Math.min(1,(d[i]*.2126+d[i+1]*.7152+d[i+2]*.0722)*ex/255),b=1-l
  const lift=1.6*l*b*(hi*l+sh*b)+.25*(wh*l*l*l+bl*b*b*b)+br*.6*l*b
  const v=2*(((x+.5)/w-.5)**2+((y+.5)/h-.5)**2),shade=Math.abs(vig)*v*v
  const noise=grain?(((52.982*((.06711056*(x+.5+seed)+.00583715*(h-y-.5+seed))%1))%1)-.5)*grain*.22:0
  for(let k=0;k<3;k++){
   let c=d[i+k]*ex+255*(lift+offsets[k]*4*l*b)
   if(sharp)c+=contrast(i+k,x,y,1)*sharp*1.45
   if(clarity)c+=contrast(i+k,x,y,radius)*clarity*.8
   c+=(142.8-c)*fade*.45
   d[i+k]=c+((vig<0?255:0)-c)*shade+noise*255
  }
 }
}
function wheelPush(x,y){
 const mag=Math.min(1,Math.hypot(x,y))
 if(!mag)return [0,0,0]
 const h=Math.atan2(y,x)
 return [Math.cos(h),Math.cos(h-Math.PI*2/3),Math.cos(h+Math.PI*2/3)].map(v=>v*mag)
}
function wheelActive(wheels){
 return ['sh','md','hi'].some(k=>{const w=wheels?.[k];return w&&(w.x||w.y||w.l)})
}
function wheelBand(rgb,weight,wheel){
 if(!wheel||!(wheel.x||wheel.y||wheel.l)||!weight)return rgb
 const colorCast=wheelPush(wheel.x||0,wheel.y||0),lift=(wheel.l||0)*.28
 return rgb.map((c,i)=>c+weight*(colorCast[i]*.34+lift))
}
function applyWheelsRGB(r,g,b,wheels){
 const y=.2126*r+.7152*g+.0722*b,dark=1-y
 let rgb=wheelBand([r,g,b],dark*dark,wheels.sh)
 rgb=wheelBand(rgb,4*y*dark,wheels.md)
 rgb=wheelBand(rgb,y*y,wheels.hi)
 return rgb.map(v=>Math.min(1,Math.max(0,v)))
}
function wheelCPU(image,wheels){
 const d=image.data
 for(let i=0;i<d.length;i+=4){
  if(!d[i+3])continue
  const [r,g,b]=applyWheelsRGB(d[i]/255,d[i+1]/255,d[i+2]/255,wheels)
  d[i]=r*255;d[i+1]=g*255;d[i+2]=b*255
 }
}
let wheelGPU
function createWheelGPU(){
 const surface=document.createElement('canvas'),gl=surface.getContext('webgl2',{antialias:false,depth:false,premultipliedAlpha:false})
 if(!gl)return null
 const program=gl.createProgram()
 function shader(type,code){
  const s=gl.createShader(type)
  gl.shaderSource(s,'#version 300 es\n'+code);gl.compileShader(s)
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
  gl.attachShader(program,s)
 }
 shader(gl.VERTEX_SHADER,`out vec2 uv;
 void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 uv=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0.,1.);}`)
 shader(gl.FRAGMENT_SHADER,`precision highp float;
 uniform sampler2D img;
 uniform vec3 sh,md,hi;
 in vec2 uv;
 out vec4 result;
 vec3 push(vec2 p){
  float mag=min(1.,length(p));
  if(mag<=0.)return vec3(0.);
  float h=atan(p.y,p.x);
  return mag*vec3(cos(h),cos(h-2.094395),cos(h+2.094395));
 }
 vec3 band(vec3 c,float w,vec3 wheel){
  if(w<=0.||(wheel.x==0.&&wheel.y==0.&&wheel.z==0.))return c;
  return c+w*(push(wheel.xy)*.34+wheel.z*.28);
 }
 void main(){
  vec4 sampleColor=texture(img,uv);
  vec3 c=sampleColor.rgb;
  float y=clamp(dot(c,vec3(.2126,.7152,.0722)),0.,1.),dark=1.-y;
  c=band(c,dark*dark,sh);
  c=band(c,4.*y*dark,md);
  c=band(c,y*y,hi);
  result=vec4(clamp(c,0.,1.),sampleColor.a);
 }`)
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 gl.useProgram(program)
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.LINEAR)
 for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE)
 const loc=k=>gl.getUniformLocation(program,k)
 const bands=['sh','md','hi'].map(loc)
 return (canvas,wheels)=>{
  if(gl.isContextLost())return false
  if(surface.width!==W||surface.height!==H){surface.width=W;surface.height=H;gl.viewport(0,0,W,H)}
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas)
  for(const [i,k] of ['sh','md','hi'].entries()){
   const w=wheels[k]||{}
   gl.uniform3f(bands[i],w.x||0,w.y||0,w.l||0)
  }
  gl.drawArrays(gl.TRIANGLES,0,3)
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)return false
  sx.save();sx.globalCompositeOperation='copy';sx.drawImage(surface,0,0);sx.restore()
  return true
 }
}
function renderWheels(wheels){
 if(!wheelActive(wheels))return
 try{
  if(wheelGPU===undefined)wheelGPU=createWheelGPU()
  if(wheelGPU?.(sc,wheels))return
 }catch{wheelGPU=null}
 const image=sx.getImageData(0,0,W,H)
 wheelCPU(image,wheels);sx.putImageData(image,0,0)
}
function gradeUniforms(a,t){
 const {ev=0,hi=0,sh=0,whites=0,blacks=0,brilliance=0,vignette=0,sharp=0,clarity=0,fade=0,grain=0,warm=0,green=0,tint=0}=a
 if(ev||hi||sh||whites||blacks||brilliance||vignette||sharp||clarity||fade||grain||warm||green||tint){
  return [[2**ev,hi,sh,whites],[blacks,brilliance,vignette,Math.floor(t*30)%256],[sharp,clarity,fade,grain],[warm,green-tint*.16,tint*.04,0]]
 }
 return null
}
// Preview only. Retain the independent reference passes for export and pause.
function compositeGrade(c,b,t,a){
 if(!playing||rec||c.ck||c.maskCol)return false
 const useMask=c.mask&&MK[c.mask]&&c.mf>0
 const wheels=wheelActive(c.wheels)
 if(!useMask&&!wheels)return false
 const values=gradeUniforms(a,t)
 if(!values&&!(useMask&&wheels))return false
 try{
  if(gradeGPU===undefined)gradeGPU=createGradeGPU()
  if(!gradeGPU)return false
  let matte
  if(useMask){
   const d=maskGeometry(c,b,t)
   if(d.f<=.1||!(matte=featherMatte(c,d)))return false
  }
  const neutral=[[1,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0]]
  return gradeGPU(sc,values||neutral,null,{matte,invert:c.invertMask,wheels:c.wheels})
 }catch{gradeGPU=null;return false}
}
function renderGrade(a,t,wheels){
 const values=gradeUniforms(a,t)
 if(values){
  let painted=false
  try{
   if(gradeGPU===undefined)gradeGPU=createGradeGPU()
   painted=!!gradeGPU?.(sc,values)
  }catch{gradeGPU=null}
  if(!painted){
   const image=sx.getImageData(0,0,W,H)
   gradeCPU(image,values);sx.putImageData(image,0,0)
  }
 }
 renderWheels(wheels)
}

// Chroma is applied after grading and wheels. Keep the 2D fallback on loss.
function keyOnGPU(r,g,b,t){
 try{
  if(gradeGPU===undefined)gradeGPU=createGradeGPU()
  return !!gradeGPU?.(sc,null,[r/255,g/255,b/255,.03+clamp(t??.4,0,1)*.32])
 }catch{gradeGPU=null;return false}
}
