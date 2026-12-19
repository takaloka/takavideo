let lastOutput=null,outputURL='',writingFile=false,finishPending=false,expectedDuration=0
const resultDialog=$('rendered'),saveAs=$('saveRender'),direct=$('downloadRender'),resultVideo=$('renderPreview')
const resultMessage=t=>{$('saveMessage').textContent=t;$('saveMessage').hidden=!t}
let canPick=typeof window.showSaveFilePicker==='function'&&window.top===window.self
const outputKey=()=>{const key=Object.values(mInfo).find(m=>!m.from)?.key;return key?'last-render:'+key:null}
function showResult(){
 if(!lastOutput)return
 setPlay(false)
 if($('settingsOut').open)$('settingsOut').close()
 if(!outputURL)outputURL=URL.createObjectURL(lastOutput)
 direct.href=$('viewRender').href=outputURL;direct.download=lastOutput.name
 resultVideo.src=outputURL
 $('renderName').textContent=lastOutput.name+' · '+(lastOutput.size/1048576).toLocaleString('id-ID',{maximumFractionDigits:2})+' MB'
 saveAs.hidden=!canPick
 direct.hidden=canPick
 resultMessage('')
 if(!resultDialog.open)resultDialog.showModal()
}
resultDialog.addEventListener('close',()=>{resultVideo.pause();resultVideo.removeAttribute('src');resultVideo.load()})
resultDialog.addEventListener('cancel',e=>{if(writingFile)e.preventDefault()})
resultVideo.onloadedmetadata=()=>{
 const seconds=resultVideo.duration
 if(Number.isFinite(seconds)&&expectedDuration&&Math.abs(seconds-expectedDuration)>Math.max(.15,.02*expectedDuration))
  resultMessage('Durasi berbeda dari timeline. Cek video atau ekspor ulang di 720p.')
}
resultVideo.onerror=()=>{if(resultDialog.open&&resultVideo.hasAttribute('src'))resultMessage('Pratinjau tidak tersedia. Coba buka di tab baru.')}

async function saveFileVerified(handle,file){
 let out=await handle.createWritable()
 try{await out.write(file);await out.close()}catch(e){try{await out.abort()}catch{}throw e}
 const disk=await handle.getFile()
 if(!disk.size||disk.size!==file.size)throw Error('Ukuran file tidak cocok')
 return disk.name
}
saveAs.onclick=async()=>{
 if(writingFile||!lastOutput)return
 const file=lastOutput,ext=file.name.endsWith('.mp4')?'mp4':'webm'
 writingFile=true;saveAs.disabled=true
 resultMessage('')
 try{
  const handle=await window.showSaveFilePicker({suggestedName:file.name,types:[{description:ext.toUpperCase(),accept:{['video/'+ext]:['.'+ext]}}]})
  resultMessage('Menyimpan…')
  const saved=await saveFileVerified(handle,file)
  if(file===lastOutput)resultMessage('Tersimpan · '+saved)
 }catch(e){
  if(e.name==='AbortError')resultMessage('')
  else{
   if(e.name==='SecurityError'||e.name==='NotAllowedError'){canPick=false;saveAs.hidden=true}
   direct.hidden=false;direct.textContent='Unduh lewat browser'
   resultMessage('Gagal menyimpan')
  }
 }finally{writingFile=false;saveAs.disabled=false}
}
$('lastRender').onclick=showResult
async function restoreOutput(){
 const key=outputKey()
 if(!key||lastOutput)return
 try{
  const saved=await fileDB(key),file=saved?.file
  if(!lastOutput&&key===outputKey()&&file instanceof File&&file.size){
   lastOutput=file;expectedDuration=saved.expected;$('lastRender').hidden=false
  }
 }catch{}
}
function offerOutput(blob,name,ext,expected){
 expectedDuration=expected
 const file=new File([blob],name,{type:'video/'+ext})
 if(outputURL)URL.revokeObjectURL(outputURL)
 outputURL='';lastOutput=file;exportResult=name
 $('lastRender').hidden=false
 const key=outputKey()
 say('');showResult()
 if(key)fileDB(key,{file,expected}).catch(()=>{if(lastOutput===file)resultMessage('Simpan sebelum menutup tab ini.')})
}
