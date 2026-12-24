// Layers in space. A layer turns about its own centre (rx leans the top away,
// ry sends the right edge away, as in CSS), stands at depth z, and is seen by a
// camera. The unit of depth is the longer side of the frame. Depth alone never
// changes a layer at rest: it only decides how strongly it answers the camera.
function spaceStill(l,cam){return !l.rx&&!l.ry&&!cam.x&&!cam.y&&!cam.z&&!cam.rx&&!cam.ry}
// 3x3: a flat point [u,v,1] from the frame centre to [X,Y,w] on screen, X/w and Y/w.
function spaceMatrix(l,cam,W,H){
 const F=Math.max(W,H),rad=Math.PI/180
 const turn=(rx,ry,[x,y,z])=>{
  const a=Math.cos(rx*rad),b=Math.sin(rx*rad),c=Math.cos(ry*rad),s=Math.sin(ry*rad),y1=y*a-z*b,z1=y*b+z*a
  return [x*c+z1*s,y1,z1*c-x*s]
 }
 const k=1-l.z,place=(u,v)=>{
  const [x,y,z]=turn(l.rx,l.ry,[u-l.cx,v-l.cy,0]),[X,Y,Z]=turn(cam.rx,cam.ry,[k*(x+l.cx),k*(y+l.cy),l.z*F+k*z])
  return [X-cam.x,Y-cam.y,1-cam.z-Z/F]
 }
 const o=place(0,0),u=place(1,0),v=place(0,1)
 return o.map((c,i)=>[u[i]-c,v[i]-c,c])
}
