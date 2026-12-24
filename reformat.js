/* ---------- reformat: one approved master, another aspect ratio ----------
 * Changes the frame (9:16, 4:5, 1:1, 16:9) and re-aims every full-frame picture
 * at what matters in it: the subject point recorded on the source (media.focus),
 * otherwise the point that was in the middle of the old frame. Text moves into
 * the new safe area at the same relative place. A first pass that names what still
 * needs eyes: panels, masked or keyed layers, and text that may now wrap.
 */
const REFORMAT_AR={'16:9':16/9,'9:16':9/16,'1:1':1,'4:5':4/5}
// Width and height from a JPEG's start-of-frame header, enough to know a source's shape.
function jpegSize(base64){
 try{
  const b=Uint8Array.from(atob(base64.slice(0,4096*4/3|0).replace(/[^A-Za-z0-9+/]/g,'').slice(0,5460)),ch=>ch.charCodeAt(0))
  for(let i=2;i+8<b.length;){
   if(b[i]!==0xff){i++;continue}
   const mark=b[i+1],len=b[i+2]<<8|b[i+3]
   if(mark>=0xc0&&mark<=0xc3)return {w:b[i+7]<<8|b[i+8],h:b[i+5]<<8|b[i+6]}
   i+=2+len
  }
 }catch{}
 return null
}
function reformat(p,ar,aspects){
 requireEdit(REFORMAT_AR[ar],'ar: '+Object.keys(REFORMAT_AR).join(', '))
 const from=REFORMAT_AR[p.ar],to=REFORMAT_AR[ar],safe=G_SAFE[ar],review=[]
 const clamp01=(v,a,b)=>Math.min(b,Math.max(a,v))
 // Frame of height 1: width is the aspect. A source of aspect a at zoom z covers
 // the frame with scale max(F/a,1)*z, so its width in frames is max(F/a,1)*z*a/F.
 const span=(a,F,z)=>{const s=Math.max(F/a,1)*z;return {w:s*a/F,h:s}}
 for(const c of p.clips){
  if(c.type==='text'){
   const sx=safe.x,sy=c.autoCaption||(c.y??.5)>=G_SAFE[p.ar].caption[0]-.01?safe.caption:[safe.y[0],safe.caption[1]]
   c.x=+clamp01(c.x??.5,sx[0],sx[1]).toFixed(4);c.y=+clamp01(c.y??.5,sy[0],sy[1]).toFixed(4)
   if(to<from&&(c.sz||.08)*[...c.name].length>1.6*to)review.push({id:c.id,why:'teks mungkin terbungkus di frame yang lebih sempit'})
   continue
  }
  if(c.type==='gen'&&c.g?.place!=='full'){review.push({id:c.id,why:'grafis bertempat di frame: periksa letaknya terhadap gambar baru'});continue}
  if(c.type!=='media')continue
  const m=p.media[c.src]
  if(!m||m.kind==='aud')continue
  const a=aspects[c.src]
  if(!a){review.push({id:c.id,why:'bentuk sumber belum diketahui: set media.aspect atau jalankan scan_source'});continue}
  const z=c.zm??1,cover=!c.mask&&!c.crop&&!c.ck&&z>=.999
  if(!cover){review.push({id:c.id,why:'lapisan sebagian (masker, crop, key atau zoom kecil): atur ulang posisinya'});continue}
  if(c.keys&&['x','y','zm'].some(k=>c.keys[k]))review.push({id:c.id,why:'keyframe posisi atau zoom: periksa geraknya'})
  // The source point now at the frame's centre, unless the source names its subject.
  const old=span(a,from,z),now=span(a,to,z)
  const fx=m.focus?m.focus[0]:.5+(.5-(c.x??.5))/old.w,fy=m.focus?m.focus[1]:.5+(.5-(c.y??.5))/old.h
  const x=.5-(fx-.5)*now.w,y=.5-(fy-.5)*now.h
  c.x=+clamp01(x,1-now.w/2,now.w/2).toFixed(4);c.y=+clamp01(y,1-now.h/2,now.h/2).toFixed(4)
 }
 p.ar=ar
 return review
}
