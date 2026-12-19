const mInfo={},localFiles={},players=new Map()
let revision='0',baseline='',ready=false,updating=false,conflict=false,queue=Promise.resolve(),pending=0,loading=false
const status=t=>{const el=$('status');if(el.textContent!==t){el.title=el.textContent=t;if(conflict)say('Konflik versi. Buka + lalu Proyek.')}}
function snapshot(){return JSON.stringify({clips:S.clips,tracks:S.tracks,markers:S.markers,ar:S.ar||'16:9'})}
function project(){return JSON.stringify({...JSON.parse(snapshot()),media:mInfo})}
function apply(p){
 if(playing)setPlay(false)
 sel=null;grp.clear();showMenu(false)
 Object.assign(S,{clips:p.clips,tracks:p.tracks,markers:p.markers})
 uid=Math.max(uid,...[...S.clips.map(c=>c.id),...Object.keys(mInfo)].map(id=>Number(id.slice(1))+1))
 organize();S.t=Math.min(S.t,Math.max(0,total()-.001));setAR(p.ar);draw();render()
}
function travel(a,b){if(a.length&&!loading){b.push(snapshot());apply(JSON.parse(a.pop()))}}
function doUndo(){travel(undo,redo)}
function doRedo(){travel(redo,undo)}
function download(blob,name){const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(blob);document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
const cache=new Promise(resolve=>{try{let r=indexedDB.open('takaloka-media',1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onsuccess=()=>resolve(r.result);r.onerror=()=>resolve(null)}catch{resolve(null)}})
async function fileDB(key,file){let db=await cache;if(!db)throw Error('Penyimpanan browser tidak tersedia');return new Promise((ok,no)=>{let tx=db.transaction('files',file?'readwrite':'readonly'),s=tx.objectStore('files'),r=file?s.put(file,key):s.get(key);tx.oncomplete=()=>ok(r.result);tx.onabort=tx.onerror=()=>no(Error('Penyimpanan lokal penuh'))})}
async function post(path,data){let r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Studio':'1'},body:JSON.stringify(data)});if(!r.ok)throw Error(r.status===409?'Konflik versi':'Gagal menyimpan');return r.json()}
function upload(id,f,kind,dur,old=false){
 let key=old?mInfo[id].key:crypto.randomUUID()
 mInfo[id]={...(old?mInfo[id]:{}),kind,dur,name:f.name,key,size:f.size};localFiles[key]=f
 fileDB(key,f).catch(e=>say(e.message+'. Simpan media asli.'))
 pending++;queue=queue.then(async()=>{
 try{
 if(!media[id]||mInfo[id]?.key!==key)return
 await analyze(id,f,kind)
 let notes=ana[id],frames=[],v=kind==='img'?media[id].el:document.createElement('video')
 if(kind==='vid'){v.muted=true;v.src=media[id].url;await new Promise(r=>{v.onloadeddata=r;v.onerror=r;setTimeout(r,6000)})}
 if(kind!=='aud'){
 let canvas=document.createElement('canvas'),w=v.videoWidth||v.naturalWidth,h=v.videoHeight||v.naturalHeight,scale=384/Math.max(w,h)
 if(w&&h){canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale))
 let count=kind==='img'?1:Math.min(12,Math.ceil(dur/2))
 for(let i=0;i<count;i++){let t=(i+.5)*dur/count;if(kind==='vid')await seek(v,t);canvas.getContext('2d').drawImage(v,0,0,canvas.width,canvas.height);frames.push({t:r2(t),data:canvas.toDataURL('image/jpeg',.72).split(',')[1]})}}
 if(kind==='vid'){v.removeAttribute('src');v.load()}
 }
 if(mInfo[id]?.key===key)await post('/sample',{key,frames,loud:notes?.loud||[],beats:beatC[id]||[],stepSeconds:.25,silence:notes?.hening||[],estimatedSpeech:notes?.bicara||[]})
 }catch{say('Analisis belum terkirim.')}finally{pending--}
 })
}
function loadFile(id,f,kind){return new Promise((ok,no)=>{
 const url=URL.createObjectURL(f);let ended=false
 const fail=()=>{if(!ended){ended=true;clearTimeout(timer);URL.revokeObjectURL(url);delete media[id];no(Error(f.name+' tidak dapat dibaca.'))}}
 const timer=setTimeout(fail,20000)
 makeMedia(id,kind,url,el=>{if(ended||kind!=='img'&&(!Number.isFinite(el.duration)||el.duration<=0||el.duration>86400)){fail();return}ended=true;clearTimeout(timer);media[id].url=url;ok(el)},fail)
})}
async function addFiles(files,ov=false){
 if(!ready||loading||rec||conflict)return say('Tunggu hingga editor siap.')
 loading=true;setPlay(false);let start=total(),audio=0,first=true,failed=[],skipped=0
 try{for(let f of Array.from(files)){
 let kind=({'image':'img','video':'vid','audio':'aud'})[f.type.split('/')[0]]
 if(!kind||ov&&kind==='aud'){failed.push(f.name);continue}
 status('Mengimpor…')
 const matches=Object.keys(mInfo).filter(id=>!mInfo[id].from&&mInfo[id].name===f.name&&mInfo[id].size===f.size&&mInfo[id].kind===kind)
 let old=matches.find(k=>media[k])||matches[0],id=old||'m'+uid++
 try{
 for(const k of matches.length?matches:[id]){
  if(media[k])continue
  const el=await loadFile(k,f,kind)
  upload(k,f,kind,kind==='img'?0:el.duration,!!old)
  if(old)for(let j in mInfo)if(mInfo[j].from===k&&!media[j])await loadFile(j,f,'aud')
 }
 if(!ov&&old&&S.clips.some(c=>matches.includes(c.src))){skipped++;continue}
 const el=media[id].el,dur=kind==='img'?4:el.duration
 if(ov){addOv({type:'media',src:id,name:f.name},dur,el,kind);continue}
 if(first){save();first=false;S.t=kind==='aud'?audio:start}
 let t=kind==='aud'?audio:start,c=mk({type:'media',src:id,name:f.name,start:t,dur})
 c.track=freeTrack(t,dur,[],kindOf(c));S.clips.push(c);sel=c.id
 if(kind==='aud')audio+=dur;else start+=dur
 draw();render()
 }catch{failed.push(f.name)}
 }}finally{loading=false;organize();if(!first)fitClips();else draw();render();sync();if(!failed.length&&!ov&&(!first||skipped))say(mediaGroups().length+' media · '+S.clips.filter(c=>c.type==='media').length+' klip');if(failed.length)say(failed.length+' file gagal diimpor.')}
}
async function receive(p,initial){
 validate(p);loading=true
 try{
 if(!initial)save()
 for(let [id,m] of Object.entries(p.media)){
 if(media[id]&&mInfo[id]?.key!==m.key){media[id].el.pause?.();URL.revokeObjectURL(media[id].url);delete media[id]}
 mInfo[id]=m
 }
 apply(p)
 for(let [id,m] of Object.entries(p.media))if(!media[id]){
 try{const f=localFiles[m.key]||await fileDB(m.key);if(f){await loadFile(id,f,m.kind);if(!m.from)upload(id,f,m.kind,m.dur,true)}}catch{}
 }
 fitClips();draw();render()
 }finally{loading=false}
}
const busy=()=>beatBusy||pickC||playing||drag||tdrag||rec||scrub||loading||document.activeElement?.matches('input,select')||document.querySelector('dialog[open]')
let poll=0
async function sync(){
 if(updating||conflict||loading||rec||drag||tdrag)return
 updating=true
 try{
 let now=project()
 if(ready&&now!==baseline){
 status('Menyimpan…');const result=await post('/project',{project:JSON.parse(now),revision});revision=result.revision;baseline=now
 }else if(!ready||(!busy()&&Date.now()>poll)){
 poll=Date.now()+3500
 let r=await fetch('/project',{headers:ready?{'If-None-Match':revision}:{},cache:'no-store'})
 if(r.status!==304){
 if(!r.ok)throw Error()
 let data=await r.json()
 if(ready&&(now!==project()||busy()||data.revision===revision))return
 if(data.project){await receive(data.project,!ready);if(ready)say('Timeline diperbarui.')}
 revision=data.revision;baseline=data.project?JSON.stringify({clips:data.project.clips,tracks:data.project.tracks,markers:data.project.markers,ar:data.project.ar,media:data.project.media}):project();ready=true;document.body.inert=false
 }}
 status(pending?'Analisis…':S.clips.some(c=>c.type==='media'&&!media[c.src])?'Media hilang':project()===baseline?'Tersimpan':'Menyimpan…')
 }catch(e){conflict=e.message==='Konflik versi';status(conflict?'Konflik versi':'Belum sinkron');if(!ready){say('Proyek belum dimuat. Cek koneksi.')}}finally{updating=false}
}
window.addEventListener('beforeunload',e=>{if(rec||loading||ready&&project()!==baseline){e.preventDefault();e.returnValue=''}})
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close()
function details(on){$('info').setAttribute('aria-expanded',String(on));$('details').hidden=!on}
$('info').onclick=()=>details($('details').hidden)
function openProject(){
 details(false)
 $('latest').hidden=!conflict
 $('syncInfo').hidden=!conflict
 $('syncInfo').textContent=conflict?'Unduh salinan sebelum memuat ulang.':''
 const link=document.createElement('button')
 link.innerHTML=binIcon+'Media<small>'+mediaGroups().length+'</small>'
 link.onclick=()=>{$('settings').close();openBin()}
 $('sources').replaceChildren(link)
 $('settings').showModal()
}
$('latest').onclick=()=>location.reload()

$('backup').onclick=()=>download(new Blob([project()],{type:'application/json'}),'Takaloka-Studio.json')
$('restore').onclick=()=>$('jsonFile').click()
$('jsonFile').onchange=async e=>{let f=e.target.files[0];e.target.value='';if(!f)return;try{let p=validate(JSON.parse(await f.text()));if(Object.entries(p.media).some(([k,m])=>mInfo[k]&&mInfo[k].key!==m.key))throw Error();$('settings').close();await receive(p,false);sync()}catch{$('syncInfo').hidden=false;$('syncInfo').textContent='Cadangan tidak cocok.'}}

const types=['video/mp4;codecs="avc1.640028,mp4a.40.2"','video/mp4;codecs=avc1,mp4a','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm']
for(let ext of ['mp4','webm']){let t=types.find(t=>t.startsWith('video/'+ext)&&window.MediaRecorder?.isTypeSupported(t));if(t)$('format').add(new Option(ext.toUpperCase(),t))}
function dims(){let [x,y]=AR[S.ar],s=+$('resolution').value/Math.min(x,y);return [Math.round(x*s/2)*2,Math.round(y*s/2)*2]}
function describe(){$('dimensions').textContent=dims().join(' × ')+' px · '+fmt(total(),+$('rate').value)}
$('rate').onchange=$('format').onchange=$('resolution').onchange=describe
$('bSave').onclick=()=>{
 if(rec||writingFile||finishPending)return;if(loading)return say('Impor masih berjalan.');restoreOutput();if(!S.clips.length)return say('Timeline kosong.')
 if(S.clips.some(c=>c.type==='media'&&!media[c.src]))return say('Hubungkan media yang hilang sebelum ekspor.')
 if(!$('format').value)return say('Browser tidak mendukung ekspor. Gunakan Chrome atau Edge.')
 setPlay(false);describe();$('settingsOut').showModal()
}
$('go').onclick=async()=>{
 if(rec||writingFile||finishPending)return
 $('settingsOut').close()
 try{const pendingExport=exportVideo();finishPending=true;await pendingExport}
 catch{stopRec(true);say('Ekspor gagal. Coba resolusi lebih rendah.')}
 finally{finishPending=false}
}
function resetSize(){FPS=30;setAR(S.ar);draw()}
function sizeCanvas(w,h){W=w;H=h;cv.width=off.width=W;cv.height=off.height=H}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&rec){stopRec(true);say('Ekspor dibatalkan karena tab tidak aktif.')}})

for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('click',e=>{if(e.target!==dialog)return;let r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()})
