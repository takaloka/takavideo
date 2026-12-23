// Only retain expensive, stable layers. Apply transition transforms, blend,
// opacity, text and timeline effects after lookup so they remain animated.
const renderedLayers=new Map()
function layerKey(c,m,b,t,look,animation){
 if(typeof WeakRef==="undefined"||rec||noKey||(!c.mask&&!c.ck&&!c.wheels&&!c.adj&&!c.grades&&!c.flt))return null
 if(m.kind!=='img'&&(!m.el.paused||m.el.seeking||m.el.readyState<2))return null
 if(spaceRoom||c.person||c.stab||c.keys||look.grade.grain)return null
 const {tr,op,bl,...visual}=c
 return JSON.stringify([playing,W,H,visual,b,look,animation,m.kind==='img'?null:m.el.currentTime])
}
function cachedLayer(id,el,key){
 const item=renderedLayers.get(id)
 if(!item||item.el.deref()!==el||item.key!==key)return null
 renderedLayers.delete(id);renderedLayers.set(id,item)
 return item.surface
}
function rememberLayer(id,el,key){
 // Bound retained pixel storage even if the aspect ratio changes.
 const bytes=4*W*H,limit=24*1024*1024
 if(bytes>limit)return
 let item=renderedLayers.get(id)
 renderedLayers.delete(id)
 let used=bytes
 for(const row of renderedLayers.values())used+=row.bytes
 while(used>limit||renderedLayers.size>=5){
  const oldest=renderedLayers.keys().next().value
  const row=renderedLayers.get(oldest)
  used-=row.bytes;renderedLayers.delete(oldest)
  item??=row
 }
 const surface=item?.surface||document.createElement('canvas')
 if(surface.width!==W||surface.height!==H){surface.width=W;surface.height=H}
 const g=surface.getContext('2d')
 g.globalCompositeOperation='copy';g.drawImage(sc,0,0)
 renderedLayers.set(id,{key,el:new WeakRef(el),surface,bytes})
}
function compositeLayer(c,op,layer){
 oc.save();oc.globalAlpha*=op
 if(c.bl&&BLK.includes(c.bl))oc.globalCompositeOperation=c.bl
 const r=spaceRoom,v=r?spaceView(layer,r.space,r.cx,r.cy,r.W,r.H):layer
 // Without WebGL the layer comes back flat, still with its extra margin.
 oc.drawImage(v,r?(r.W-v.width)/2:0,r?(r.H-v.height)/2:0);oc.restore()
}
