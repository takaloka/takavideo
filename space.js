// Draws finished layers in space (see spaceMath.js) and finds the camera.
let spaceRoom=null,spaceGPU
function spaceCamera(t){
 let best=null
 for(const c of S.clips)if(c.type==='fx'&&c.name==='Kamera'&&t>=c.start&&t<c.start+c.dur&&!S.tracks[c.track]?.m&&(!best||c.track<best.track))best=c
 if(!best)return {x:0,y:0,z:0,rx:0,ry:0}
 const u=(t-best.start)/best.dur,v=k=>keyValue(best,k,u),[w,h]=spaceRoom?[spaceRoom.W,spaceRoom.H]:[W,H]
 return {x:(v('x')-.5)*w,y:(v('y')-.5)*h,z:v('z'),rx:v('rx'),ry:v('ry')}
}
// Text that is not placed among the layers is written on the glass: only its own tilt counts.
function spaceOf(c,t){
 const cam=c.type==='text'&&!c.layered?{x:0,y:0,z:0,rx:0,ry:0}:spaceCamera(t),k=keyedClip(c,t),l={z:k.z||0,rx:k.rx||0,ry:k.ry||0}
 return spaceStill(l,cam)?null:{l,cam}
}
function createSpaceGPU(){
 const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl2',{premultipliedAlpha:true,antialias:true})
 if(!gl)return null
 const program=gl.createProgram()
 for(const [type,code] of [[gl.VERTEX_SHADER,`#version 300 es
in vec2 p;uniform vec2 size,view;uniform mat3 m;out vec2 uv;
void main(){uv=p+.5;vec3 q=m*vec3(p*size,1.);gl_Position=vec4(q.x*2./view.x,-q.y*2./view.y,0.,q.z);}`],[gl.FRAGMENT_SHADER,`#version 300 es
precision highp float;in vec2 uv;uniform sampler2D s;out vec4 o;void main(){o=texture(s,uv);}`]]){
  const s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);gl.attachShader(program,s)
 }
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null
 gl.useProgram(program)
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,Float32Array.of(-.5,-.5,.5,-.5,-.5,.5,.5,.5),gl.STATIC_DRAW)
 const p=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(p);gl.vertexAttribPointer(p,2,gl.FLOAT,false,0,0)
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 for(const [k,v] of [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v)
 const fine=gl.getExtension('EXT_texture_filter_anisotropic')
 if(fine)gl.texParameterf(gl.TEXTURE_2D,fine.TEXTURE_MAX_ANISOTROPY_EXT,8)
 gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
 const at=k=>gl.getUniformLocation(program,k),size=at('size'),view=at('view'),matrix=at('m')
 return (layer,m,w,h)=>{
  if(gl.isContextLost())return null
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,layer);gl.generateMipmap(gl.TEXTURE_2D)
  gl.uniform2f(size,layer.width,layer.height);gl.uniform2f(view,w,h)
  gl.uniformMatrix3fv(matrix,false,[0,1,2].flatMap(c=>m.map(row=>row[c])))
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
  return canvas
 }
}
// The layer as the camera sees it. cx and cy: its own centre, from the frame centre.
function spaceView(layer,{l,cam},cx,cy,w,h){
 const m=spaceMatrix({...l,cx,cy},cam,w,h)
 let out=null
 try{
  out=spaceGPU?.(layer,m,w,h)
  if(!out){spaceGPU=createSpaceGPU();out=spaceGPU?.(layer,m,w,h)}
 }catch{spaceGPU=null}
 if(!out&&!spaceView.told){spaceView.told=true;say('Browser ini tidak bisa menampilkan ruang 3D. Lapisannya digambar datar.')}
 return out||layer
}
// A picture larger than the frame keeps what the camera may turn to see.
function drawPlaced(c,m,b,t){
 const space=spaceOf(c,t)
 if(!space)return drawClip(c,m,b,t)
 const k=keyedClip(c,t),turned=k.rot||c.ain==='putar'||c.aout==='putar',w=turned?Math.hypot(b.w,b.h):b.w,h=turned?w:b.h
 // In eighths of the frame: layers of nearly the same size then share one canvas.
 const over=(at,size,frame)=>Math.round(frame/8*Math.min(4,Math.ceil(Math.max(4,size/2-at+4,at+size/2-frame+4)/(frame/8))))
 const ex=over(b.cx,w,W),ey=over(b.cy,h,H),was=spaceRoom,w0=W,h0=H
 spaceRoom={W,H,ex,ey,space,cx:b.cx-W/2,cy:b.cy-H/2}
 W+=2*ex;H+=2*ey
 const cx=b.cx+ex,cy=b.cy+ey
 try{return drawClip(c,m,{...b,cx,cy,l:b.l+ex,t:b.t+ey,vl:Math.max(0,cx-b.w/2),vt:Math.max(0,cy-b.h/2),vr:Math.min(W,cx+b.w/2),vb:Math.min(H,cy+b.h/2)},t)}
 finally{W=w0;H=h0;spaceRoom=was}
}
const spaceText=document.createElement('canvas'),spaceTextCtx=spaceText.getContext('2d')
// Text turns around its own middle.
function turnText(g,c,t){
 const rot=keyValue(c,'rot',(t-c.start)/c.dur)
 if(!rot){paintText(c,t,g);return}
 const b=tbox(c),x=(b.l+b.r)/2,y=(b.t+b.b)/2
 g.save();g.translate(x,y);g.rotate(rot*Math.PI/180);g.translate(-x,-y)
 paintText(c,t,g);g.restore()
}
// Stepped motion: a text or graphic layer may move at 6–24 updates a second for a
// hand-made, stop-motion feel while video, sound and the rest stay at full rate.
function stepT(c,t){return c.step?c.start+Math.floor((t-c.start)*c.step+1e-6)/c.step:t}
function paintTextPlaced(c,t){
 t=stepT(c,t)
 const space=spaceOf(c,t)
 if(c.keys?.op)c={...c,op:keyValue(c,'op',(t-c.start)/c.dur)}
 if(!space){turnText(oc,c,t);return}
 if(spaceText.width!==W||spaceText.height!==H){spaceText.width=W;spaceText.height=H}
 spaceTextCtx.clearRect(0,0,W,H)
 turnText(spaceTextCtx,c,t)
 const b=tbox(c)
 oc.drawImage(spaceView(spaceText,space,(b.l+b.r)/2-W/2,(b.t+b.b)/2-H/2,W,H),0,0)
}
