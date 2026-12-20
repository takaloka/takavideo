function fillAni(){
 const c=cur();if(!c)return
 aniM.replaceChildren()
 for(const [side,label] of [['ain','Masuk'],['aout','Keluar']]){
  elementAt(aniM,'h4','',label)
  for(const [k,name] of [['','Tidak ada'],...Object.entries(ANI)]){
   const b=panelButton(aniM,name,()=>{
    if((c[side]||'')!==k){save();selectAnimation(c,side,k);fillAni()}
    previewAnimation(c,side)
   })
   b.setAttribute('role','menuitemradio')
   b.setAttribute('aria-checked',String((c[side]||'')===k))
  }
  if(!c[side])continue
  const max=animationLimit(c,side),times=animationTimes(c)
  const row=elementAt(aniM,'label','ev-sl sl')
  elementAt(row,'span','','Durasi')
  const input=elementAt(row,'input')
  input.type='range';input.min=Math.min(.1,max);input.max=max;input.step=.1
  input.value=times[side];input.setAttribute('aria-label','Durasi '+label)
  const out=elementAt(row,'output','',Number(times[side].toFixed(2))+' s')
  input.oninput=()=>{slStart();c[side+'Dur']=+input.value;out.textContent=input.value+' s'}
  input.onchange=()=>{fillAni();previewAnimation(c,side)}
 }
}
