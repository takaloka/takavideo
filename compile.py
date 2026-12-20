import json
L=open('base.html').readlines()
from merge import merge
merge(L)
def part(i,j):return ''.join(L[i-1:j])
server=open('server.js').read().replace('function validate(',open('speed.js').read()+'\n'+open('grading.js').read()+'\nfunction validate(').replace('const tools=[',open('ai.js').read()+'\n'+open('editorial.js').read()+'\nconst tools=[').replace('export default',open('dialog.js').read()+'\nexport default')
s=part(1,7)+part(9,146)+'<style>'+open('layout.css').read()+'</style>'+open('panel.html').read()+part(147,249)+part(254,274)+part(286,475)+part(478,493)+part(499,501)+part(494,498)+part(502,717)+part(718,718)+part(730,732)+part(735,742)+part(744,749)+part(751,761)+"""  offerOutput(blob,name,ext)
"""+part(767,786)+server[server.index('function check'):server.index('async function batchEdit')]+open('dialog.js').read()+open('client.js').read()+part(872,880)+""" S.markers=[];organize();draw();setAR('16:9');requestAnimationFrame(loop);baseline=project();document.body.inert=true;sync();setInterval(sync,900)
}
start()
}
</script></body></html>"""
def sub(a,b):
 global s
 if a not in s:print('missing',a[:65])
 s=s.replace(a,b)
sub('<title>Editor video','<title>Takaloka Studio')
sub("const arM=$('arMenu')", """menu.insertAdjacentHTML('beforeend','<button id="project">'+I.vid+'Proyek<small id="status">Memuat…</small></button>')
const arM=$('arMenu')""")
sub("if('up' in b.dataset)", "if(b.id==='project'){openProject();return}\n if('up' in b.dataset)")
sub('const RH=44,GUT=48,FPS=30','const RH=44,GUT=48;let FPS=30')
sub('JSON.stringify(S.clips)','snapshot()')
sub(" S.markers.push({id:'k'+Date.now()", " save();S.markers.push({id:'k'+Date.now()")
sub('S.markers=S.markers.filter','save();S.markers=S.markers.filter')
sub('t.m=!t.m','save();t.m=!t.m')
sub('setAR(b.dataset.r)','save();setAR(b.dataset.r)')
sub('const c=S.clips.find(c=>c.id===sel)||targets()[0]','const c=targets()[0]')
sub('asset:info?.asset||null','key:info.key,size:info.size')
sub("m.url||('/_blob/'+info?.asset)","m.url")
sub("draw();render();upload(id,f,kind,kind==='img'?0:el.duration);if(kind!=='img')setTimeout(()=>analyze(id,f,kind),300);","upload(id,f,kind,kind==='img'?0:el.duration);organize();draw();render();")
sub("if(f.size<400*1024*1024)","if(kind!=='img'&&m.dur<=900&&f.size<128*1024*1024)")
sub('Math.max(.2,+c.dur.toFixed(3))','Math.max(.0001,c.dur)')
sub('else c.sp=v}', 'else c.sp=v;organize()}')
sub('function render(){','''function playerFor(c){
 let m=media[c.src];if(!m||m.kind==='img')return m
 if(!S.clips.some(a=>a!==c&&a.src===c.src&&a.id<c.id&&a.start<c.start+c.dur&&c.start<a.start+a.dur))return m
 let key=c.id+'-'+c.src,copy=players.get(key)
 if(!copy||copy.url!==m.url){
 const el=m.el.cloneNode(false);el.muted=true;el.playsInline=true;el.onloadeddata=el.onseeked=()=>{if(!playing)render()}
 copy={kind:m.kind,url:m.url,el,dur:m.dur};players.set(key,copy);route(copy)
 }
 return copy
}
function render(){''')
sub("const m=media[c.src];if(m.kind==='vid'&&m.el.readyState<2)","const m=playerFor(c);if(m.kind==='vid'&&m.el.readyState<2)")
sub("""for(const k in media){const m=media[k];if(m.kind==='img')continue;
  const c=act.find(c=>c.type==='media'&&c.src===k);""","""const assignment=new Map(act.filter(c=>c.type==='media'&&media[c.src]).map(c=>[playerFor(c),c]))
 for(const m of [...Object.values(media),...players.values()]){if(m.kind==='img')continue;
  const c=assignment.get(m);if(AC&&!m.g)route(m);if(m.el.readyState<1)continue;""")
sub("for(const k in media)if(media[k].kind!=='img')media[k].el.pause()","for(const m of [...Object.values(media),...players.values()])m.el.pause?.()")
sub("const type=types.find(t=>MediaRecorder.isTypeSupported(t))||'';","const type=$('format').value;FPS=+$('rate').value;sizeCanvas(...dims());")
sub("R.vs.getTracks().forEach(t=>t.stop())","R.vs.getTracks().forEach(t=>t.stop());resetSize()")
sub("vs.getTracks().forEach(t=>t.stop());say","vs.getTracks().forEach(t=>t.stop());resetSize();say")
sub("r.ondataavailable","r.onerror=()=>{stopRec(true);say('Perekaman gagal.')};r.ondataavailable")
sub('if(rec||aiBusy)return;', 'if(rec||aiBusy||loading)return;')
sub('if(!p&&rec)stopRec(false);','if(!p&&rec)stopRec(false);')
sub("if(e.target.matches('input,select'))return;","if(document.querySelector('dialog[open]')||e.target.matches('input,select')||loading||!ready)return;")
sub("if(playing){S.t+=dt;if(S.t>=total()){S.t=total();setPlay(false)}","if(playing){S.t+=dt;if(S.t>=total()){S.t=Math.max(0,total()-.00001);setPlay(false)}")
sub('data-id="${c.id}"','data-id="${esc(c.id)}"')
sub("v.onloadedmetadata=()=>{media","v.onloadedmetadata=()=>{media")
sub('function setPlay(p){','function setPlay(p){if(p&&!total())return;')
sub("if(!S.clips.length){oc.fillStyle", "if(false){oc.fillStyle")
sub("if(!rec)return;rec.cancel=cancel","if(!rec||rec.stopping)return;rec.stopping=true;rec.cancel=cancel")
sub("if(!rec)return;\n r.start", "if(!rec)return;\n r.start")
sub("if(playing)return;S.t=Math.min", "if(playing||rec)return;S.t=Math.min")
sub("if(c.type==='fx'||c.type==='text'||!nextOf(c))","if(kindOf(c)!=='video'||!nextOf(c))")
sub("if(c.type==='fx'||c.type==='text')continue;const n=nextOf(c)","if(kindOf(c)!=='video')continue;const n=nextOf(c)")
sub("if(false){oc.fillStyle", "if(!S.clips.length){oc.fillStyle")
sub("if(!S.clips.length){oc.fillStyle='#6f6d66'", "if(!S.clips.length){oc.fillStyle='#6f6d66'")
sub("audioGraph();try{await AC?.resume()}catch(e){}", "audioGraph();try{await Promise.race([AC?.resume(),sleep(1500)])}catch(e){};if(AC?.state!=='running'&&S.clips.some(isAV))return say('Audio belum aktif. Tekan Putar lalu coba ekspor lagi.')")
sub("if(!p)for(const k in media)if(media[k].kind==='vid')media[k].el.pause();","if(!p)for(const m of [...Object.values(media),...players.values()])m.el.pause?.();")
sub("const id='m'+uid++;save();", "const id='m'+uid++;save();")
sub("if(!f||!c||c.type!=='media')return;", "if(!f||!c||c.type!=='media'||rec)return;")
sub('if(playing){S.t+=dt;', 'if(playing){S.t+=dt;')
assert part(27,146) in s
assert part(9,25) in s
sub("S.markers=S.markers||[];const id=Date.now()", "save();S.markers=S.markers||[];const id=Date.now()")
sub("beatBusy=false;\n if(!bs)", "beatBusy=false;updateBeatTool();if(!S.clips.includes(c)||rec){say('Analisis dibatalkan.');return}\n if(!bs)")
sub("const m=media[id],url=m?.url||(mInfo[id]?.asset?'/_blob/'+mInfo[id].asset:null)","const m=media[id],url=m?.url")
sub("if(!url)return null;", "if(!url||m.dur>1800||mInfo[id]?.size>268435456)return null;")
sub("c.zm=+(k*con/cov).toFixed(4)", "c.zm=Math.max(.01,+(k*con/cov).toFixed(4))")
sub("const old=beatsOf(c);", "const old=beatsOf(c);")
sub("if(pickC){e.preventDefault()", "if(pickC&&!rec){e.preventDefault()")
sub("const doc={v:2", "if(loud.length&&typeof ab!=='undefined'){};const doc={v:2")
sub("if(loud.length&&typeof ab!=='undefined'){};", "")
sub("const ch=ab.getChannelData(0),hop=", "const ch=ab.getChannelData(0);beatC[id]=detectBeats(ch,ab.sampleRate);const hop=")
sub("dn?r.height-64:r.bottom-52","dn?r.height-64:r.top-12")
sub("Transisi dipasang di antara dua klip. Taruh playhead dekat titik potong, atau klik tombol kecil di antara klip.","Geser playhead ke sambungan klip.")
sub("Klik warna latar yang mau dihapus di pratinjau. Esc untuk batal.","Pilih warna latar · Esc untuk batal")
sub("Warna latar itu sekarang dihapus. Atur kekuatannya di Chroma key.","Warna latar dihapus.")
sub("Suara dipisah ke jalur sendiri. Suara klip video dimatikan.","Audio dipisahkan.")
sub("Menyimpan video… 0%. Biarkan tab ini terbuka. Esc untuk batal.","Ekspor 0% · Biarkan tab aktif")
sub("Menyimpan video… ${q}%. Biarkan tab ini terbuka. Esc untuk batal.","Ekspor ${q}% · Tab tetap aktif · Esc untuk batal")
from design import design
s=design(s)
from playback import apply
s=apply(s)
s=s.replace("function openProject(){",open('bin.js').read()+"\nfunction openProject(){")
s=s.replace("if(b.id==='project')","if(b.id==='openBin'){openBin();return}if(b.id==='project')")
s=s.replace("bAdd.onclick=e=>{","bAdd.onclick=e=>{$('binStatus').textContent=mediaGroups().length;")
s=s.replace('clamp(v,12,160)','clamp(v,1,160)').replace('id="zoom" type="range" min="12"','id="zoom" type="range" min="1"')
s=s.replace("media[id].thumb=c.toDataURL('image/jpeg',.7);draw()","""media[id].thumb=c.toDataURL('image/jpeg',.7);c.width=300;c.height=Math.max(1,Math.min(560,Math.round(300*v.videoHeight/v.videoWidth)));c.getContext('2d').drawImage(v,0,0,c.width,c.height);media[id].poster=c.toDataURL('image/jpeg',.82);draw()""")
from integrate import integrate
s=integrate(s)
s=s[:s.index('function route(m)')]+open('noise.js').read()+s[s.index('function setVol(m,v)'):]
s=s.replace('</body>', '<style>'+open('design/controls.css').read()+'</style></body>')
s=s.replace("if(e.code==='Space'){e.preventDefault();setPlay(!playing)}", "if(e.code==='Space'&&e.target.matches('button,summary'))return;else if(e.code==='Space'){e.preventDefault();if(!e.repeat)togglePlayback()}")
s=s.replace('function start(d){',open('workspace.js').read().replace('arrange();updateHealth();',open('colorRender.js').read()+'\n'+open('colorPanel.js').read()+'\n'+open('curvePanel.js').read()+'\n'+open('inspector.js').read()+'\n'+open('keys.js').read()+'\n'+open('mask.js').read()+'\narrange();updateHealth();')+'\nfunction start(d){')
s=s.replace("dn?r.height-64:r.top-12","p.parentElement.id==='properties'?r.height-56:dn?r.height-90:r.top-12")
s=s.replace("if(tx&&document.activeElement!==tin)tin.value=c.name;", "if(tx&&document.activeElement!==tin)tin.value=c.name;refreshPanels()")
s=s.replace("if(!trC)return;trE[1]=btn;", "if(!trC)return;if(hasInspector.matches){sel=transitionId=trC.id;grp.clear();workspace.classList.remove('noProps');draw();render();return}trE[1]=btn;")
s=s.replace("const jn=e.target.closest('.jn');","transitionId=null;const jn=e.target.closest('.jn');")
s=s.replace("$('tin').focus();$('tin').select()", "if(hasInspector.matches){workspace.classList.remove('noProps');toggleProps.setAttribute('aria-expanded','true');propertyKind='Teks';paintProperties()}const field=hasInspector.matches?propertyView.querySelector('.copyField'):$('tin');field?.focus();field?.select()")
s=s.replace("sel=transitionId=trC.id;grp.clear()", "sel=transitionId=trC.id;toggleProps.setAttribute('aria-expanded','true');grp.clear()")
s=s.replace("n.vol=c.vol??1;","n.vol=c.vol??1;if(c.keys?.vol){n.keys={vol:c.keys.vol};c.keys={...c.keys};delete c.keys.vol}")
s=s.replace('if(m.g.gain.value!==v)m.g.gain.value=v', 'if(m.lastGain!==v){m.lastGain=v;const g=m.g.gain,t=AC.currentTime;g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(v,t+.005)}')
open('editor.html' ,'w').write(s)
open('worker/index.js','w').write('const html='+json.dumps(s)+';\n'+server)
