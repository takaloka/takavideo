import re
from pathlib import Path
from patch import Src
def design(s):
 s=Src(s)
 d=Path('design')
 # Drop duplicated legacy menu presentation, retaining layout and placement.
 s=s.resub(r'^\.pop (?:button|h4)[^\n]*$', '', flags=re.M)
 s=s.resub(r'^\.pop\{position:absolute;bottom:44px;z-index:30;[^}]+}', '.pop{position:absolute;bottom:44px;z-index:30;max-height:min(60vh,420px);overflow:auto}', flags=re.M)
 # The legacy `button:focus{outline:none}` reset is gone from base.html upstream,
 # so the patch that stripped it was removed rather than kept as a silent no-op.

 icons={p.stem:p.read_text().strip().replace('#9c9a92','currentColor').replace('#f0eee6','currentColor').replace(' width="24" height="24"','') for p in (d/'Icons').glob('*.svg')}
 ids='bFf bAniT volW bSpd bAdj bFlt bAni bCrop bRep bExt bFit bAdd bUndo bRedo bTool bPick bSplit bQ bW bMark bSelL bSelR bDup bAr zOut zIn bDel bSave'.split()
 names='font animation speaker speed adjust filter animation crop replace extract-audio fit plus undo redo pointer pointer split delete-left delete-right marker select-left select-right duplicate ratio zoom-out zoom-in trash download'.split()
 for i,n in zip(ids,names):
  s=s.resub('(<(?:button|label) id="'+i+'"[^>]*>)<svg.*?</svg>',lambda m:m[1]+icons[n],expect=1)
 for i,n in dict(wand='effect',spk='speaker',mute='mute',play='play',pause='pause',t='text',tr='transition',note='extract-audio').items():
  s=s.resub(r"\b"+i+":'<svg.*?</svg>'",lambda m:i+":'"+icons[n]+"'")
 s=s.resub('(<button data-up>)<svg.*?</svg>',lambda m:m[1]+icons['upload'])
 s=s.resub('(<button data-tr="[^"]+">)<svg.*?</svg>',lambda m:m[1]+icons['transition'])
 s=s.replace("'+I.vid+'Proyek",'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 6h7l2 2h9v11H3z"/></svg>Proyek')
 s=s.resub(r"(vid(?:Off)?:'<svg[^>]*stroke-width=\")2",r'\g<1>1.7')
 s=s.replace('class="ic','class="ev-ic ic').replace('class="ev-ic ic t','class="ev-ic ev-t ic t')
 for a,b in {'bar':'row','sep':'sep','pop':'pop','clip':'clip','sl':'sl','jn':'jn','lk':'lk'}.items():
  # Sole-class and leading-class spellings; a given class may only use one.
  s=s.replace_any([('class="'+a+'"','class="ev-'+b+' '+a+'"'),
                   ('class="'+a+' ','class="ev-'+b+' '+a+' ')],'class="'+a)
 for i,n in dict(time='time',tbar='float',cbar='float',tin='input',tcol='swatches',volW='vol',toast='toast').items():
  s=s.replace('id="'+i+'"','id="'+i+'" class="ev-'+n+'"')
 s=s.replace("class=\"ev-ic ic spk","class=\"ic spk")
 s=s.replace('id="bAdd"','id="bAdd" title="Tambah"').replace('id="bPlay"','id="bPlay" title="Putar"').replace('id="bAr"','id="bAr" title="Ukuran video"')
 s=s.replace('id="bSave" class="ev-ic ic" aria-label="Simpan jadi file video" title="Simpan jadi file video"','id="bSave" class="ev-ic ic" aria-label="Ekspor" title="Ekspor"')
 s=s.replace('<dialog id=', '<dialog class="ev-pop" id=')
 s=s.replace('<body>','<body>\n<style>'+ (d/'tokens.css').read_text()+'\n'+(d/'bundle.css').read_text()+'</style>')
 # The transport button's icon, title, aria-label and "Batalkan ekspor" state all
 # come from updated.html now, which also covers playPending. The patches that
 # used to add them here were superseded and no longer matched anything.
 s.require("S.t=0;render();await sleep(400);render();")
 s=s.replace("Math.max(120,Math.min(420,dn?r.height-64:r.top-12))","Math.max(34,Math.min(420,dn?r.height-64:r.top-12))")
 s=s.replace("Math.max(160,Math.min(420,r.top-16))","Math.max(34,Math.min(420,r.top-16))")
 s.require("if(playing||rec)return;S.t=Math.min")
 s=s.replace("<p>Meredam dengung rendah dan desis tinggi.</p>","").replace("Opacity","Opasitas")
 s=s.replace("Kurangi kebisingan</h4>","Redam bising</h4>").replace("Kurangi kebisingan","Redam bising")
 s=s.replace("Suara klip ini belum bisa dibaca. Impor lagi filenya, lalu coba lagi.","Audio belum terbaca.").replace("Tidak ada ketukan yang jelas di klip ini.","Ketukan tidak terdeteksi.")
 s=s.replace("Browser ini belum bisa menyimpan video. Coba pakai Chrome atau Edge di komputer.","Ekspor perlu Chrome atau Edge.")
 s=s.replace("Transisi '+name+' dipasang di antara dua klip.","Transisi '+name+' diterapkan.").replace(" · impor file ini lagi"," · Media hilang")
 s=s.replace('${ic}${esc(lbl)}','${ic}<span class="name">${esc(lbl)}</span>').replace('data-id="${esc(c.id)}"', 'title="${esc(lbl)}" data-id="${esc(c.id)}"')
 s=s.replace("if(l)l.innerHTML=I.t+esc(c.name);","""if(l){l.innerHTML=I.t+'<span class="name">'+esc(c.name)+'</span>';l.parentElement.title=c.name}""")
 s=s.replace("say(f.name+' menggantikan klip ini.')","say('Klip diganti.')")
 s=s.replace("Tekan + untuk mengimpor video atau gambar","Impor media dengan +")
 s.require("if(!p&&rec)stopRec(false);")
 # The transport click handler moved to togglePlayback() in updated.html.
 s.require("$('bPlay').onclick=()=>rec?stopRec(true):")
 return s
