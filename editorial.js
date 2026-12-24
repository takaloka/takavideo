// Version the review as well as the checklist. No project media is copied to the review log.
const standard={
 name:'Takaloka Studio — AI Video Editor',version:'2.1',
 scope:'Untuk permintaan edit umum, ikuti semua tahap yang relevan. Dahulukan arahan spesifik pengguna. Jaga perubahan manual dan batasi revisi khusus pada lingkup yang diminta. Untuk revisi: pertahankan yang sudah disetujui, tulis daftar cacat nyata dengan waktu timeline, perbaiki itu saja, lalu lihat lagi bagian yang berubah; jangan mendesain ulang tanpa diminta.',
 direction:'Mulai dari brief dan bukti, tanpa kategori wajib. Periksa semua sumber yang relevan, termasuk yang belum di timeline. Catat rentang waktu sumber, subjek, aktivitas, ekspresi terlihat, komposisi, ukuran shot, angle, arah gerak, fokus, cahaya, dan ketidakpastian. Pisahkan pengamatan dari interpretasi. Bandingkan aksi dan audio untuk membedakan multi-angle, duplikat dan take ulang. Jangan menganggap sinkron tanpa acuan bersama.',
 rhythm:'Periksa inspect_source.music dan dengarkan musik serta ambience jika tersedia. Verifikasi kandidat build, drop, dan breakdown dengan mendengar bagian sebelum dan sesudahnya. Periksa timing setiap potongan pada draf, pertahankan gambar saat ritme meragukan. Bandingkan energi, jeda, frasa, aksen dan perubahan ritme. Tentukan kapan perlu menahan gambar. Jangan memaksa cut tiap beat. Lindungi ekspresi, ucapan dan aksi penting dengan keepUntil. Jangan mengarang bagian lagu atau emosi dari angka.',
 stages:{
 meaning:'Pahami topik, audiens, pesan dan tujuan. Baca konteks sebelum dan sesudah potongan. Pertahankan negasi, syarat, angka, maksud dan urutan sebab akibat.',
 listening:'Dengar audio asli lewat control_studio listen lalu studio_status. Cek intonasi, jeda napas, emosi, ritme dan batas suku kata. Transkrip otomatis hanya petunjuk. Jika audio tidak tersedia, nyatakan keterbatasan dan pertahankan bagian yang meragukan.',
 takes:'Bandingkan sumber, termasuk take alternatif di luar timeline. Pilih penyampaian paling jelas dan alami. Bedakan angle lain dari take ulang. Hindari pengulangan cerita dan suara ganda.',
 dialogue:'Potong salah ucap dan pengulangan tak sengaja setelah mendengar versi lengkap. Pertahankan penekanan dan jeda bermakna. Dengarkan ulang kedua sisi tiap sambungan. Jaga sinkronisasi bibir dan gambar.',
 sound:'Bandingkan kenyaringan, noise dan suasana ruang antar-take. Sesuaikan gain dan peralihan seperlunya agar awal kata utuh, tanpa klik atau lonjakan. Cek campuran akhir dengan telinga.',
 soundDesign:'Rancang apa yang didengar, bukan hanya membersihkan dialog. Untuk tiap bagian story_map putuskan musik, efek suara atau hening yang disengaja dan catat di idea.sound. Pakai pustaka di read_timeline.sounds (panjang, kelompok, kegunaan); edit_clips sound_map mengusulkan satu efek per momen di timeline sebagai titik awal. Beri suara pada momen yang perlu dirasakan: kemunculan teks atau grafik kunci, pergantian adegan, hitungan, penutup, kontras. Jangan di setiap potongan, jangan menimpa kata penting, dan jaga musik di bawah ucapan. Dengarkan atau, bila tidak bisa, sebutkan batasnya.',
 picture:'Gunakan inspect_source pada setiap sumber relevan. Catat waktu, aksi, ekspresi, pencahayaan, komposisi, fokus dan alasan memilih momen. Nilai kestabilan dari gerakan berurutan. Jangan simpulkan dari satu gambar. Periksa framing, gerak, kontinuitas dan perpindahan angle. Nilai apakah tiap lapisan menyampaikan maksud yang dicatat di story_map. Cek frame sebelum dan setelah sambungan.',
 color:'Periksa pencahayaan wajah, rona kulit, detail bayangan dan area terang pada tiap take. Cocokkan warna tanpa menghilangkan karakter adegan.',
 captions:'Cocokkan subtitle dengan suara asli. Verifikasi nama, angka, bahasa dan istilah. Cek waktu, keterbacaan dan posisi. Jangan mengarang kata yang tidak jelas.',
 story:'Tinjau pembuka, perkembangan ide dan penutup sebagai satu cerita. Jangan memotong konteks demi durasi.',
 playback:'Tinjau versi akhir dari awal sampai akhir, gambar beserta audio. Perbaiki masalah dan ulangi QC pada revisi terbaru. Laporkan batas verifikasi. Bedakan timeline tersimpan, pratinjau, permintaan unduh dan file yang benar-benar diperiksa.'
 },
 workflow:'Tugasmu membuat video ini lebih kuat, bukan sekadar rapi. Mulai dari maknanya. (0) BRIEF: untuk proyek baru, baca story_map.briefMissing. Tanyakan hanya yang belum dijawab permintaan pengguna, paling banyak tiga putaran singkat dengan pilihan: (a) format dan subtitle, (b) setelah membaca transkrip: 2–3 ringkasan pesan untuk dipilih, ejaan nama/merek dan kata yang meragukan, sumber B-roll, (c) efek suara bawaan/milik sendiri/tanpa, kepadatan dan level. Bacakan brief dalam 5–8 baris, simpan dengan save_story brief, dan confirmed:true hanya setelah pengguna setuju. Bila pengguna tidak bisa ditanya, catat asumsimu di brief.notes. (1) PAHAMI: baca read_timeline dan story_map. Tangkap apa yang sedang dijelaskan, inti yang harus diingat, di mana emosi berubah, dan apa yang sulit dibayangkan penonton. Lihat gambarnya dengan inspect_source dan control_studio frame, dengarkan saat nada menentukan arti, dan baca footage_index termasuk sumber di luar timeline. Bagi menurut perubahan pikiran, lalu simpan dengan save_story memakai bahasamu sendiri. Pisahkan pengamatan dari tafsiran. (2) CARI IDE: untuk tiap bagian tanyakan apa yang perlu dilihat, didengar, atau dirasakan penonton agar maksudnya sampai. Pikirkan beberapa kemungkinan yang benar-benar berbeda, tinggalkan yang paling mudah ditebak jika ada yang lebih tepat, dan catat alasannya. Gambar tidak harus harfiah: bisa sebab, akibat, perbandingan, perumpamaan, detail, atau kontras. Bertahan di wajah pembicara juga keputusan. Biarkan ide bagian berbeda karena isinya berbeda, dalam satu bahasa visual yang lahir dari isi videonya. Sebelum menyusun, tentukan ARAH RUPA dari videonya sendiri: bahan, ruang, huruf, warna, dan cara bergerak apa yang cocok dengan isi dan orangnya, lalu simpan di about.look. Nilai dengan controls.craft. Kartu, panel, label, dan kotak bukan titik awal. (3) SUSUN: wujudkan dengan edit_clips compose. controls.abilities menjelaskan kemampuan tiap properti dan controls.compose cara menumpuk lapisan. Itu kemampuan, bukan resep. Gabungkan gambar, waktu, warna, teks, grafis, dan suara sesuai kebutuhan idenya, sekuat yang dibutuhkan. Suara ikut dirancang: pustaka efek dan musik ada di read_timeline.sounds, dan tiap bagian butuh keputusan di idea.sound (musik, efek, atau hening yang disengaja). Simulasikan dengan dryRun lalu simpan. (4) LIHAT: sebelum melihat semuanya, uji momen yang paling sulit dulu: insert terang dan gelap, split yang masuk, teks di belakang pembicara, kolase, frame pertama dan terakhir, serta kedua sisi tiap transisi. Catat potongan yang sudah ada di dalam sumber dengan edit_clips set src settings media.cuts agar insert tidak memperlihatkan frame take lain. Lalu tonton tiap bagian yang kamu ubah dengan control_studio review_frames memakai time dan duration, baca gambarnya lewat studio_status, dan dengarkan bagian yang berubah. Setelah itu ukur tempo dan loudness seluruh video dengan control_studio review_pace, lalu tonton jendela terlemah berdampingan dengan yang terkuat (controls.craft.rhythm). (5) KRITIK: tanpa membaca catatanmu, apakah maksudnya terbaca dari gambar dan suaranya? Apakah ada bagian yang terasa kosong, berulang, atau ramai tanpa alasan? Catat penilaianmu dengan save_story seen segera setelah melihat. Baca editorial_qc.creative: isinya fakta tentang bagian yang lama diam, susunan yang berulang, ide yang belum terlihat, dan look, yaitu bahan pembentuk rupanya. Lihat juga frame ukuran penuh dan tanyakan apa yang membuatnya tampak seperti template atau buatan AI, lalu ubah itu. Kamu yang menentukan mana yang memang disengaja. Perbaiki susunannya atau ganti idenya, lalu lihat lagi sampai maksudnya sampai. Batas yang tetap: jangan mengubah arti ucapan, memotong kata, menutupi wajah atau teks tanpa maksud, atau membuat teks tak terbaca. Ikuti lingkup yang diminta pengguna dan jangan mengganti suntingan manual tanpa arahan. Jangan mengarang isi footage. Jika gambar yang dibutuhkan tidak ada, buat dengan grafis atau teks, atau sebutkan apa yang perlu direkam. Untuk merangkai banyak klip dari nol tersedia plan_sequence dan controls.creative, untuk dialog tersedia read_dialogue dan edit_dialogue. Pakai revisi terakhir dan baca ulang setelah menyimpan. Periksa perintah browser dengan studio_status sampai done, failed, expired atau stale, dan jangan samakan waiting dengan berhasil. Utamakan brief terbaru di atas preferensi tersimpan. Akhiri dengan editorial_qc dan catat lewat record_review hanya tinjauan yang sungguh dilakukan. (6) FORMAT LAIN: hanya setelah versi utama disetujui dan diekspor. Catat titik subjek sumber dengan media.focus, lalu edit_clips reformat dengan ar baru; cek setiap lapisan yang dilaporkan, frame di tiap pergantian adegan dan tiap teks, sebelum mengekspor.'
}
function technical(p){
 const alerts=[],audible=[],visual=[],captions=[],lanes=new Map()
 let count=0,duration=0
 const report=(reason,c,at=c?.start||0)=>{count++;if(alerts.length<40)alerts.push({reason,clip:c?.id,time:+at.toFixed(3)})}
 const end=c=>c.start+c.dur
 for(const c of [...p.clips].sort((a,b)=>a.start-b.start)){
  duration=Math.max(duration,end(c))
  const lane=p.tracks[c.track],prev=lanes.get(c.track)
  if(!lane)report('Jalur tidak ditemukan',c)
  if(prev&&end(prev)-c.start>.002)report('Klip bertumpuk pada jalur yang sama',c)
  if(!prev||end(c)>end(prev))lanes.set(c.track,c)
  if(c.type==='text'){
   if(c.autoCaption){
    captions.push(c)
    if(!c.name.trim()||c.dur<.55||[...c.name].length/c.dur>22)report('Cek keterbacaan subtitle',c)
   }
   continue
  }
  if(c.type!=='media')continue
  const m=p.media[c.src]
  if(!m){report('Sumber tidak terdaftar',c);continue}
  if(m.kind!=='aud'&&(c.op!==0||c.keys?.op))visual.push(c)
  // A cut baked into the source just inside a clip's edge shows a few frames of the other take.
  if(m.kind==='vid'&&m.cuts?.length&&c.op!==0){
   const a=c.in||0,b=a+sourceDelta(c,c.dur)
   const stray=m.cuts.find(x=>x>a+1e-3&&x-a<=.12||x<b-1e-3&&b-x<=.12)
   if(stray!==undefined)report('Sisa potongan bawaan sumber di tepi klip ('+(+stray.toFixed(2))+' dtk sumber)',c,stray-a<=.12?c.start:c.start+c.dur)
  }
  if(c.tr&&!p.clips.some(n=>n!==c&&n.track===c.track&&Math.abs(n.start-end(c))<.05))report('Transisi tanpa klip berikutnya',c,end(c))
  if((c.ain?c.ainDur??1.2:0)+(c.aout?c.aoutDur??1.2:0)>c.dur)report('Durasi animasi disesuaikan dengan panjang klip',c)
  if((c.fadeIn||0)+(c.fadeOut||0)>c.dur)report('Fade audio melebihi durasi klip',c)
  for(const [k,a] of Object.entries(c.keys||{})){
   let last=-1
   for(const [u] of a){
    if(u<0||u>=1)continue
    const frame=Math.round(u*c.dur*30)
    if(frame===last)report('Keyframe bertumpuk pada 30 fps: '+k,c,c.start+u*c.dur)
    last=frame
   }
   if(maskFields.includes(k)&&!c.mask)report('Keyframe masker tanpa bentuk: '+k,c)
  }
  if(m.kind==='img'||lane?.m||p.master===0||(p.tracks.some(t=>t.s)&&!p.tracks[c.track]?.s)||(c.vol===0&&!c.keys?.vol))continue
  audible.push(c)
  if(c.joinMs&&((c.sp||1)!==1||c.nr))report('Periksa peralihan audio dengan kecepatan atau filter ini',c)
 }
 // Where pictures came from: credits for others' work, and a visible label on generated ones.
 const shownSrc=new Set(visual.filter(c=>c.type==='media').map(c=>c.src))
 for(const src of shownSrc){
  const m=p.media[src]
  if(['arsip','stok','generate'].includes(m.origin)&&!m.credit)report('Sumber tanpa kredit: '+m.name.slice(0,40),visual.find(c=>c.src===src))
  if(m.origin==='generate')for(const c of visual.filter(c=>c.src===src)){
   const labelled=p.clips.some(t=>t.type==='text'&&/\bAI\b|ilustrasi|illustration/i.test(t.name)&&t.start<c.start+c.dur&&t.start+t.dur>c.start)
   if(!labelled)report('Gambar AI tanpa label di layar',c)
  }
 }
 let covered=0
 for(const c of visual){
  if(c.start-covered>.04)report('Periksa jeda gambar',c,covered)
  covered=Math.max(covered,end(c))
 }
 if(visual.length&&duration-covered>.04)report('Periksa akhir tanpa gambar',null,covered)
 if(!p.clips.length)report('Timeline kosong')
 let lastText
 for(const c of captions){
  if(lastText&&end(lastText)>c.start+.01&&lastText.track!==c.track)report('Periksa subtitle bersamaan',c)
  if(!lastText||end(c)>end(lastText))lastText=c
 }
 const lastAudio=new Map(),bySource=new Map(),sources=new Set()
 for(const c of audible){
  const src=p.media[c.src].from||c.src
  sources.add(src)
  const other=bySource.get(src)
  if(other&&end(other)>c.start+.02&&Math.abs(other.in+sourceDelta(other,c.start-other.start)-c.in)<.03)report('Kemungkinan suara sumber ganda',c)
  if(!other||end(c)>end(other))bySource.set(src,c)
  const a=lastAudio.get(c.track)
  if(a&&![a,c].some(x=>p.media[x.src].key.startsWith('sfx-'))&&Math.abs(end(a)-c.start)<.003){
   const same=a.src===c.src&&Math.abs(a.in+a.dur*(a.sp||1)-c.in)<.003
   if(!same&&(!a.joinMs||!c.joinMs))report('Dengarkan batas potong tanpa crossfade',c)
   const db=(x,u)=>(x.gainDb||0)+20*Math.log10(Math.max(1e-5,keyValue(x,'vol',u)))
   if(Math.abs(db(a,1)-db(c,0))>6)report('Selisih pengaturan gain di atas 6 dB',c)
  }
  lastAudio.set(c.track,c)
 }
 return {duration:+duration.toFixed(3),visual:visual.length,audible:audible.length,captions:captions.length,
 sources:[...sources].map(src=>({src,transcript:p.media[src]?.transcriptSource==='reviewed'?'reviewed':p.media[src]?.words?.length?'draft':'none'})),
 count,alerts,more:count-alerts.length,limits:'Pemeriksaan metadata. Keheningan yang disengaja, makna, audio aktual, eksposur, keterbacaan visual dan hasil ekspor perlu ditinjau terpisah.'}
}
function quality(p,review={}){
 const checks=technical(p),pending=Object.keys(standard.stages).filter(k=>!review[k]||review[k].state==='open')
 const status=!p.clips.length?'empty':pending.length?'pending':checks.count?'check_flags':'review_recorded'
 return {version:standard.version,status,checks,pending,review}
}
const reviewTools=[
 ['editorial_qc','Takaloka Studio AI Video Editor v2.0. Run after edits. Read the current SOP, technical alerts, pending editorial checks and reviewer notes. No automatic claim of semantic accuracy or completed playback.',obj()],
 ['record_review','Record only editorial checks actually performed for this revision. Provide evidence or explain why a stage does not apply. Use open when uncertain. Notes are project data. Does not change timeline or export.',obj({revision:str,checks:arr(obj({stage:{type:'string',enum:Object.keys(standard.stages)},state:{type:'string',enum:['reviewed','not_applicable','open']},note:str},['stage','state','note']))},['revision','checks'])]
]
