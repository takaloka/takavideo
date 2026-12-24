"""Editing and saving in a real browser against a stand-in project server.
Prerequisites: python3 compile.py, Playwright and Chromium.
Usage: python3 scripts/check-editor.py [part of a check name]
SHARD=1/3 runs every third check, so several can run side by side."""
import json, os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

HTML = Path('editor.html').read_text()
END = '\nstart()\n}'
assert HTML.count(END) == 1
HTML = HTML.replace(END, "\nwindow.run=async code=>eval('(async()=>{'+code+'})()')\nstart()\n}")
WAV = """const wav=(sec=5)=>{const n=8000*sec,b=new ArrayBuffer(44+n*2),v=new DataView(b),t=(i,s)=>[...s].forEach((c,j)=>v.setUint8(i+j,c.charCodeAt(0)));t(0,'RIFF');v.setUint32(4,36+n*2,true);t(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,16000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);t(36,'data');v.setUint32(40,n*2,true);for(let i=0;i<n;i++)v.setInt16(44+i*2,Math.sin(i/9)*9000,true);return new File([b],'suara.wav',{type:'audio/wav'})};"""


class Server:
    def __init__(self, project):
        self.project, self.rev, self.saves, self.lose = project, 1, 0, 0

    def put(self, project):
        self.project, self.rev = project, self.rev + 1

    def __call__(self, route):
        req = route.request
        path = req.url.split('studio.test')[-1].split('?')[0]
        reply = lambda body, status=200: route.fulfill(status=status, content_type='application/json', body=json.dumps(body))
        if 'studio.test' not in req.url: return route.abort()
        if path == '/': return route.fulfill(status=200, content_type='text/html', body=HTML)
        if path == '/sample-check': return reply({'hit': False})
        if path != '/project': return reply({})
        if req.method == 'GET':
            if self.lose: self.lose -= 1; return route.abort()
            if req.headers.get('if-none-match') == str(self.rev): return route.fulfill(status=304)
            return reply({'revision': str(self.rev), 'project': self.project})
        data = json.loads(req.post_data)
        if data['revision'] != str(self.rev): return reply({}, 409)
        self.put(data['project']); self.saves += 1
        if self.lose: self.lose -= 1; return route.abort()
        reply({'revision': str(self.rev)})


def project(clips=(), media=None): return {'ar': '16:9', 'tracks': [{'k': 'text', 'm': False}, {'k': 'video', 'm': False}], 'markers': [], 'clips': list(clips), 'media': media or {}}
def video(**k): return {'type': 'media', 'name': 'v', 'id': 'c1', 'src': 'm1', 'start': 0, 'in': 0, 'dur': 3, 'track': 1, **k}
def text(id='c2', **k): return {'type': 'text', 'name': 'halo', 'id': id, 'start': 0, 'in': 0, 'dur': 3, 'track': 0, **k}
def item(n=1, **k): return {'kind': 'vid', 'dur': 5, 'name': f'v{n}.mp4', 'key': f'k{n}', 'size': 10, **k}


class Page:
    def __init__(self, ctx, server):
        self.server, self.p = server, ctx.new_page()
        self.errors = []; self.p.on('pageerror', lambda e: self.errors.append(str(e)))
        self.p.route('**/*', server); self.open()

    def open(self):
        self.p.goto('https://studio.test/'); self.p.wait_for_function("()=>window.run&&run('return ready')", timeout=15000)

    def __call__(self, code): return self.p.evaluate('c=>run(c)', code)
    def wait(self, ms): self.p.wait_for_timeout(ms)
    def until(self, test, ms=9000):
        for _ in range(ms // 100):
            if test(): return True
            self.wait(100)
        return False


CHECKS = []
def check(f): CHECKS.append(f); return f
def equal(a, b, note=''): assert a == b, f'{note} {a!r} != {b!r}'

def swap(p, kind):
    p("""sel='c1';let f;if(%r==='img'){const c=document.createElement('canvas');c.width=c.height=20;f=new File([await new Promise(r=>c.toBlob(r,'image/png'))],'a.png',{type:'image/png'})}else{%s;f=wav()}
    const d=new DataTransfer();d.items.add(f);$('rfile').files=d.files;$('rfile').dispatchEvent(new Event('change'));const old=S.clips.find(c=>c.id==='c1').src;for(let i=0;i<60&&S.clips.find(c=>c.id==='c1').src===old;i++)await sleep(50);document.activeElement?.blur()""" % (kind, WAV))

STAB = {'on': True, 'sig': 'x', 'aw': 100, 'ah': 100, 'path': [[0, 0, 0, 0], [1, 0, 0, 0]]}

@check
def replacing_media_keeps_the_project_saveable(ctx):
    for kind, extra in [('img', {'rev': True, 'pan': .5, 'stab': STAB}), ('aud', {'flip': True, 'stab': STAB, 'wheels': {'sh': {'x': .1, 'y': 0, 'l': 0}}})]:
        s = Server(project([video(**extra), text()], {'m1': item()})); p = Page(ctx, s); swap(p, kind)
        p("S.clips.find(c=>c.type==='text').name='SESUDAH'")
        assert p.until(lambda: any(c['name'] == 'SESUDAH' for c in s.project['clips'])), f'{kind}: edit never saved'
        p.p.close()

@check
def an_unsaveable_project_says_so(ctx):
    s = Server(project([text()])); p = Page(ctx, s)
    p("S.clips[0].op=9"); p.until(lambda: p('return syncError'), 5000)
    assert 'tidak bisa disimpan' in p('return syncError'), p('return syncError')
    p("S.clips[0].op=1"); assert p.until(lambda: s.saves == 1, 12000), 'recovers once the edit is valid'

@check
def an_edit_during_a_remote_update_is_saved(ctx):
    s = Server(project([text()])); p = Page(ctx, s)
    p(WAV + "await fileDB('k9',wav());const L=loadFile;loadFile=async(...a)=>{await sleep(1200);return L(...a)};document.activeElement?.blur()")
    s.put(project([text()], {'m9': item(9, kind='aud', name='suara.wav', size=80044)}))
    assert p.until(lambda: p('return loading')), 'update arrived'
    p("S.clips[0].start=5")
    assert p.until(lambda: s.project['clips'][0]['start'] == 5), 'edit never sent'
    assert 'm9' in s.project['media']

@check
def media_deleted_in_one_tab_stays_deleted(ctx):
    s = Server(project([text()], {'m2': item(2), 'm1': item(1)})); a, b = Page(ctx, s), Page(ctx, s)
    a.wait(1500)
    a("const r=mediaGroups().find(r=>r.id==='m2');removeMedia(r)")
    assert a.until(lambda: 'm2' not in s.project['media'])
    assert b.until(lambda: not b("return 'm2' in mInfo")), 'other tab drops it'
    saves = s.saves; a.wait(6000)
    equal(s.saves, saves, 'idle tabs saved'); assert 'm2' not in s.project['media']

@check
def undoing_a_media_removal_restores_the_file(ctx):
    s = Server(project([text()])); p = Page(ctx, s)
    p(WAV + "await addFiles([wav()]);document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
    p("await sleep(300);const r=mediaGroups()[0];await removeMedia(r);await sleep(300);doUndo();await sleep(600)")
    assert p.until(lambda: len(s.project['media']) == 1)
    p.open(); assert p("await sleep(500);const k=Object.keys(mInfo)[0];return !!media[k]"), 'file is gone after a reload'

@check
def undo_keeps_a_transcript(ctx):
    s = Server(project([text()], {'m1': item()})); p = Page(ctx, s)
    p("sel='c2';dup();mInfo.m1.words=[[0,1,'halo']];doUndo()")
    equal(p('return [S.clips.length,mInfo.m1.words]'), [1, [[0, 1, 'halo']]])

@check
def a_reversed_clip_trims_into_the_right_end(ctx):
    for start_in, edge, want in [(2, 'l', [4, 2, 3]), (0, 'l', [2, 0, 5]), (0, 'r', [4, 0, 3]), (2, 'r', [4, 0, 5])]:
        p = Page(ctx, Server(project([video(**{'in': start_in, 'start': 4, 'rev': True})], {'m1': item()})))
        got = p("""S.pps=40;draw();const h=lay.querySelector('.clip [data-h=%s]'),r=h.getBoundingClientRect(),d=%d;
        h.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:r.x,clientY:r.y,button:0}));
        dispatchEvent(new PointerEvent('pointermove',{clientX:r.x+d*40,clientY:r.y}));dispatchEvent(new PointerEvent('pointerup',{}));
        validate(JSON.parse(project()));const c=S.clips[0];return [c.start,c.in,c.dur].map(v=>+v.toFixed(2))""" % (edge, -2 if edge == 'l' else 2))
        equal(got, want, f'in={start_in} edge={edge}'); p.p.close()

@check
def a_lost_reply_is_not_a_conflict(ctx):
    s = Server(project([text()])); p = Page(ctx, s); s.lose = 2
    p("S.clips[0].start=1"); assert p.until(lambda: s.saves == 1)
    p("S.clips[0].start=2"); assert p.until(lambda: s.project['clips'][0]['start'] == 2, 12000), p('return syncError')
    equal(p('return conflict'), False)

@check
def a_real_conflict_still_stops(ctx):
    s = Server(project([text()])); p = Page(ctx, s)
    p("S.clips[0].start=1"); s.put(project([text(start=7)]))
    assert p.until(lambda: p('return conflict')); equal(s.project['clips'][0]['start'], 7)

@check
def a_tab_that_only_measured_a_file_follows_the_newer_version(ctx):
    s = Server(project([text()], {'m1': item()})); p = Page(ctx, s)
    newer = project([text(start=7)], {'m1': item()}); newer['media']['m1']['name'] = 'nama baru'
    p("mInfo.m1={...mInfo.m1,size:99,dur:5.02}"); s.put(newer)
    assert p.until(lambda: p('return !conflict&&S.clips[0].start===7')), p('return [conflict,S.clips[0].start]')
    p("S.clips[0].start=4"); assert p.until(lambda: s.project['clips'][0]['start'] == 4)
    equal(s.project['media']['m1']['name'], 'nama baru')

@check
def restoring_during_a_conflict_is_refused(ctx):
    s = Server(project([text()])); p = Page(ctx, s)
    got = p("conflict=true;const f=new File([JSON.stringify({ar:'16:9',tracks:[],markers:[],clips:[],media:{}})],'a.json');const d=new DataTransfer();d.items.add(f);openProject();$('jsonFile').files=d.files;$('jsonFile').dispatchEvent(new Event('change'));await sleep(400);return [S.clips.length,$('settings').open,$('syncInfo').textContent]")
    equal(got[:2], [1, True]); assert 'uat ulang' in got[2], got[2]

@check
def chroma_strength_belongs_to_one_clip(ctx):
    p = Page(ctx, Server(project([video(ck={'c': '#00b140', 't': .4})], {'m1': item()})))
    p.p.set_viewport_size({'width': 1500, 'height': 900})
    got = p("""sel='c1';S.t=1.5;split();sel='c1';setPanel('properties',true);media.m1={kind:'vid',el:document.createElement('video')};refreshPanels();
    const tab=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Latar'&&b.offsetParent);tab?.click();
    const r=[...document.querySelectorAll('input[type=range]')].find(i=>/Kekuatan/.test(i.closest('label,div')?.textContent||'')&&i.offsetParent);
    if(!r)return 'no slider';r.value=80;r.dispatchEvent(new Event('input',{bubbles:true}));return S.clips.map(c=>c.ck.t)""")
    equal(sorted(got), [.4, .8])

@check
def bold_is_one_button_even_when_the_ai_chose_a_weight(ctx):
    p = Page(ctx, Server(project([text(weight=800)])))
    p("setPanel('properties',true);sel='c2';propertyKey='';render();paintProperties()")
    got = []
    for _ in range(3):
        got.append(p("return [document.querySelector('#propertyView .markBold').getAttribute('aria-pressed'),cur().weight??null,cur().bold??null,!!$('fontWeightTrigger')]"))
        p.p.locator('#propertyView .markBold').click(); p.wait(100)
    equal(got, [['true', 800, None, False], ['false', None, None, False], ['true', None, True, False]])
    p("cur().align='left';propertyKey='';paintProperties()")
    ends = p("return [...document.querySelectorAll('#propertyView .textSplit>button[title^=Atur]')].filter(b=>!b.parentElement.querySelector('.swatchRow')&&b.offsetParent).map(b=>Math.round(b.parentElement.getBoundingClientRect().right-b.getBoundingClientRect().right))")
    assert ends and max(ends) < 2, ends

@check
def text_size_is_shown_and_typed_in_pixels(ctx):
    p = Page(ctx, Server(project([text(sz=.061)])))
    p("setPanel('properties',true);sel='c2';propertyKey='';render();paintProperties()")
    equal(p("return $('fontSizeTrigger').textContent.trim()"), '66 px')
    p.p.locator('#fontSizeTrigger').click(); p.p.get_by_role('menuitemradio', name='120 px', exact=True).click(); p.wait(100)
    assert abs(p("return cur().sz") - 120 / 1080) < 1e-6
    field = p.p.get_by_label('Nilai Ukuran'); equal(field.input_value(), '120')
    field.fill('54 px'); field.press('Enter'); p.wait(150)
    assert abs(p("return cur().sz") - .05) < 1e-6, p("return cur().sz")

@check
def a_preview_names_text_outside_the_safe_area_and_is_large_enough_to_judge(ctx):
    P = project([text(name='ATAS', y=.06, x=.5, dur=4)]); P['ar'] = '9:16'
    p = Page(ctx, Server(P)); p.wait(300)
    job = lambda **k: p("return await runStudio({revision,..." + json.dumps(k) + "})")
    got = job(action='frame', time=1)['detail']
    assert '"ATAS" atas' in got, got
    r = job(action='review_frames', schedule={'samples': [{'time': 1}, {'time': 2}], 'page': 0, 'pages': 1})
    equal(r['detail'].count('"ATAS"'), 1)
    size = p("const i=new Image();i.src='data:image/jpeg;base64," + r['image'] + "';await i.decode();return [i.width,i.height]")
    assert size[1] >= 440, size
    p("S.clips.find(c=>c.type==='text').y=.4;baseline=project();render()")
    got = job(action='frame', time=1)['detail']
    assert 'area aman' not in got, got
    # What counts is the ink: low letters in a tall font box are not outside.
    p("Object.assign(S.clips.find(c=>c.type==='text'),{name:'nnn',sz:.2,y:.2});baseline=project();render()")
    got = job(action='frame', time=1)['detail']
    assert 'area aman' not in got, got

@check
def the_library_keeps_its_categories_and_search_in_view_with_many_files(ctx):
    kinds = {'aud': 'wav', 'vid': 'mp4'}
    media = {f'm{i}': {'name': f'Berkas {i}.{kinds[k]}', 'key': f'k{i}', 'kind': k, 'dur': 3} for i, k in enumerate(['aud', 'vid'] * 14, 1)}
    clips = [{'type': 'media', 'id': f'c{i}', 'src': f'm{i}', 'name': 'x', 'start': i * 3, 'dur': 3, 'in': 0, 'track': 0, 'vol': 1} for i in range(1, 29)]
    p = Page(ctx, Server(project(clips, media)))
    for size in ({'width': 1400, 'height': 760}, {'width': 1400, 'height': 1000}):
        p.p.set_viewport_size(size); p.wait(200)
        for tab, names, search in (('Audio', ['Milik saya', 'Musik', 'Efek suara', 'Terpakai'], '#audioSearch'), ('Media', ['Semua'], '#mediaSearch')):
            p("setPanel('media',true);assetKind=" + json.dumps(tab) + ";assetFilter='Semua';showAssets()")
            for name in names:
                p.p.locator('#libraryPanel .tools').get_by_role('button', name=name, exact=True).click(); p.wait(150)
                hidden = p("""const hit=e=>{const r=e.getBoundingClientRect(),at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !!at&&(at===e||e.contains(at))}
                  return [...document.querySelectorAll('#libraryPanel .tools button'),document.querySelector(""" + json.dumps(search) + """)].filter(e=>e.offsetParent&&!hit(e)).map(e=>e.textContent||e.id)""")
                equal(hidden, [], f'{tab} {name} {size["height"]}')
    p("assetKind='Audio';assetFilter='Milik saya';showAssets()"); p.wait(150)
    lines = p("const t=$('binReconnect').firstChild,r=document.createRange();r.setStart(t,0);r.setEnd(t,'Hubungkan'.length);return r.getClientRects().length")
    equal(lines, 1, 'the word Hubungkan is broken')
    last = p.p.locator('#binGrid .binCell').last; last.scroll_into_view_if_needed(); p.wait(100)
    assert p("return document.querySelector('#audioSearch').getBoundingClientRect().top>document.querySelector('#libraryPanel').getBoundingClientRect().top"), 'search scrolled away'
    gap = p("assetFilter='Musik';renderLibrary();const a=$('audioHeading').getBoundingClientRect(),b=document.querySelector('#audioShelf .trackRow').getBoundingClientRect();return b.top-a.bottom")
    assert gap < 24, f'Musik: {gap}px under its heading'

@check
def every_sound_in_the_library_can_be_heard_before_it_is_added(ctx):
    media = {'m1': item(), 'm2': {'name': 'Lagu saya.wav', 'key': 'lagu', 'kind': 'aud', 'dur': 180}, 'm3': {'name': 'Dipakai.wav', 'key': 'pakai', 'kind': 'aud', 'dur': 3}}
    clip = {'type': 'media', 'id': 'c9', 'src': 'm3', 'name': 'Dipakai.wav', 'start': 0, 'dur': 3, 'in': 0, 'track': 1, 'vol': 1}
    p = Page(ctx, Server(project([video(), clip], media)))
    p("window.asked=[];fileDB=async k=>{asked.push(k);return new Blob(['x'])};HTMLMediaElement.prototype.play=async function(){};for(const id of ['m2','m3'])media[id]={kind:'aud',el:new Audio()};setPanel('media',true);assetKind='Audio';assetFilter='Milik saya';showAssets()")
    L = p.p.locator('#libraryPanel'); tab = lambda n: (L.locator('.tools').get_by_role('button', name=n, exact=True).click(), p.wait(100))
    on = lambda: p("return [...document.querySelectorAll('#libraryPanel .listen[aria-pressed=true]')].map(b=>b.getAttribute('aria-label'))")
    playing = lambda: p("return !!soundPreview")
    before = p("return project()")
    for name, sound, key in (('Milik saya', 'Lagu saya.wav', 'lagu'), ('Terpakai', 'Dipakai.wav', 'pakai'), ('Musik', 'Studio Lights', 'studio-lights-v1'), ('Efek suara', 'Whoosh', 'sfx-whoosh')):
        tab(name); button = L.get_by_role('button', name='Dengarkan ' + sound, exact=True); button.click(); p.wait(80)
        equal(on(), ['Dengarkan ' + sound]); equal(p("return asked.at(-1)"), key)
        p("renderLibrary()"); equal(on(), ['Dengarkan ' + sound], 'redrawn list')
        button.click(); p.wait(50); equal([on(), playing()], [[], False], 'second press stops')
    equal(p("return project()"), before, 'listening changes nothing')
    # A long song must not go on without a button to stop it.
    listen = lambda: (p("assetKind='Audio';assetFilter='Milik saya';showAssets();renderLibrary()"), L.get_by_role('button', name='Dengarkan Lagu saya.wav', exact=True).click(), p.wait(80), equal(playing(), True))
    listen(); tab('Musik'); equal(playing(), False, 'other category')
    listen(); p("assetKind='Teks';showAssets()"); equal(playing(), False, 'other tab')
    listen(); p("setPlay(true)"); equal(playing(), False, 'timeline plays'); p("setPlay(false)")
    listen(); p("removeMedia(libraryRows().find(r=>r.id==='m2'))"); equal(playing(), False, 'file removed')
    # A file that is not here has nothing to play.
    p("delete media.m3;assetFilter='Terpakai';renderLibrary()"); equal(L.get_by_role('button', name='Dengarkan Dipakai.wav', exact=True).count(), 0)

@check
def the_person_menu_sets_and_clears_the_clip(ctx):
    p = Page(ctx, Server(project([video()], {'m1': item()})))
    p("media.m1={kind:'vid',el:document.createElement('video')};setPanel('properties',true);sel='c1';propertyKey='';render();paintProperties();propertySub='Latar';propertyKey='';paintProperties()")
    got = []
    for name in ['Hanya orangnya', 'Tanpa orangnya', 'Tampilkan semua']:
        p.p.locator('#personShowTrigger').click(); p.p.get_by_role('menuitemradio', name=name).click(); p.wait(150)
        got.append(p("return [cur().person??null,$('personShowTrigger').textContent.trim()]"))
    equal(got, [[True, 'Hanya orangnya'], ['hide', 'Tanpa orangnya'], [None, 'Tampilkan semua']])

@check
def every_panel_row_keeps_the_same_layout(ctx):
    clips = [text(name='halo\ndunia', shadow=.4, weight=300, spacing=.05, leading=1.3, bg='#111111', z=.2),
             video(z=.1, ck={'c': '#00ff00', 't': .4}, bl='screen', mask='rrect', person='hide', pan=.2, vol=.5),
             {'type': 'fx', 'name': 'Kamera', 'id': 'c3', 'start': 0, 'in': 0, 'dur': 3, 'track': 0}]
    p = Page(ctx, Server(project(clips, {'m1': item()})))
    p.p.set_viewport_size({'width': 1440, 'height': 1200})
    bad = p("""setPanel('properties',true);media.m1={kind:'vid',el:document.createElement('video')};const bad=[];let seen=0
    for(const id of S.clips.map(c=>c.id)){sel=id;propertyKey='';render();paintProperties()
     for(const tab of [...propertyView.querySelector('nav').children].map(b=>b.textContent)){if(tab==='Laju')continue;propertyKind=tab;propertySub='';propertyKey='';forcePropertyPaint=true;paintProperties()
      const subs=[...propertyView.querySelectorAll('nav.panelSides button')].map(b=>b.textContent)
      for(const sub of subs.length?subs:['']){propertySub=sub;propertyKey='';forcePropertyPaint=true;paintProperties();await new Promise(r=>setTimeout(r,60))
       const say=(row,why)=>bad.push([id,tab,sub,row.textContent.slice(0,30),why].join(' / ')),room=propertyView.querySelector('.propertyBody').getBoundingClientRect()
       for(const row of propertyView.querySelectorAll('.propertyBody .rangeRow,.propertyBody .textSplit')){
        if(!row.offsetParent)continue
        seen++
        if(row.matches('.rangeRow')&&!row.closest('.fields'))say(row,'slider outside a field block')
        const label=row.querySelector(':scope>span'),lines=label&&label.getBoundingClientRect().height/parseFloat(getComputedStyle(label).lineHeight)
        if(lines>1.6)say(row,'label wraps')
        const boxes=[...row.children].filter(e=>e.offsetParent).map(e=>{if(e===label){const r=document.createRange();r.selectNodeContents(e);return r.getBoundingClientRect()}return e.getBoundingClientRect()})
        boxes.forEach((a,i)=>{if(a.right>room.right+1)say(row,'leaves the panel');boxes.slice(i+1).forEach(b=>{if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1)say(row,'parts overlap')})})}
       const ends=new Set([...propertyView.querySelectorAll('.propertyBody [role=switch]')].filter(e=>e.offsetParent&&!e.closest('.fields:has(.keyRow)')).map(e=>Math.round(e.getBoundingClientRect().right-(getComputedStyle(e,'::after').justifySelf==='center'&&e.offsetWidth>40?(parseFloat(getComputedStyle(e).gridTemplateColumns.split(' ')[1])-24)/2:0))))
       if(ends.size>1)bad.push([id,tab,sub,'switches do not line up'].join(' / '))
      }}}
    return [...new Set(bad),seen]""")
    assert bad.pop() > 60, 'too few rows were looked at'
    equal(bad, [])

@check
def media_that_could_not_be_stored_stays_visible(ctx):
    s = Server(project([text()])); p = Page(ctx, s)
    p(WAV + "const F=fileDB;fileDB=(k,f)=>f?Promise.reject(Error('Penuh')):F(k);await addFiles([wav()]);document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
    assert p.until(lambda: s.saves > 0); p.wait(1500)
    assert 'belum tersimpan' in p("updateHealth();return $('health').textContent"), p("return $('health').textContent")

@check
def saving_only_in_this_browser_is_announced(ctx):
    s = Server(project([text()])); p = Page(ctx, s)
    p("const F=requestJSON;requestJSON=async(...a)=>{const r=await F(...a);return r&&{...r,local:true}};S.clips[0].start=1")
    assert p.until(lambda: s.saves == 1); p.wait(300)
    assert 'browser ini' in p("updateHealth();return $('health').textContent"), p("return $('health').textContent")


@check
def markers_work_from_the_keyboard(ctx):
    p = Page(ctx, Server({**project([text(dur=8)]), 'markers': [{'id': 'k1', 't': 2, 'label': 'Bait'}, {'id': 'k2', 't': 4, 'label': 'Reff'}]}))
    key = "document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'%s',bubbles:true,cancelable:true}));"
    equal(p("const m=ruler.querySelector('.mk[data-k=k2]');m.focus();" + key % 'Enter' + "return [S.t,document.activeElement===m,m.getAttribute('role'),/Reff/.test(m.getAttribute('aria-label'))]"), [4, True, 'button', True])
    equal(p(key % 'Delete' + "return [S.markers.map(m=>m.id),S.clips.length]"), [['k1'], 1])

@check
def every_file_input_has_a_name(ctx):
    p = Page(ctx, Server(project([text()])))
    equal(p("return [...document.querySelectorAll('input[type=file]')].filter(i=>!i.getAttribute('aria-label')).map(i=>i.id)"), [])

@check
def removing_media_drops_its_saved_render(ctx):
    p = Page(ctx, Server(project([text()], {'m1': item(1)})))
    equal(p("await fileDB('last-render:k1',new File(['x'],'a.mp4'));await removeMedia(mediaGroups()[0]);await sleep(300);return !!(await fileDB('last-render:k1').catch(()=>null))"), False)

LONG = [video(id=f'c{i + 1}', start=i * 2, dur=2) for i in range(600)]

@check
def dragging_redraws_once_per_frame(ctx):
    p = Page(ctx, Server(project([video(), text()], {'m1': item()})))
    got = p("""S.pps=40;draw();const h=lay.querySelector('.clip[data-id=c2]'),r=h.getBoundingClientRect();
    h.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:r.x+30,clientY:r.y+5,button:0}));
    let n=0;const seen=new MutationObserver(l=>n+=l.length);seen.observe(lay,{childList:true});
    for(let i=1;i<=40;i++)dispatchEvent(new PointerEvent('pointermove',{clientX:r.x+30+i*4,clientY:r.y+5}));
    await new Promise(requestAnimationFrame);await sleep(30);const during=n,left=parseFloat(lay.querySelector('.clip[data-id=c2]').style.left);
    dispatchEvent(new PointerEvent('pointerup',{}));return [during,left-GUT,S.clips[1].start*40]""")
    assert got[0] <= 2, f'{got[0]} redraws'; assert abs(got[1] - got[2]) < 1 and got[2] > 100, got

@check
def a_long_timeline_draws_what_is_in_view(ctx):
    p = Page(ctx, Server(project(LONG, {'m1': item()}))); p("S.pps=40;draw()")
    shown = "return [...lay.querySelectorAll('.clip')].map(e=>e.dataset.id)"
    got = p(shown); assert 'c1' in got and len(got) < 200, len(got)
    p("tl.scrollLeft=GUT+800*S.pps;await sleep(150)")
    got = p(shown); assert 'c401' in got and len(got) < 200, got[:3]
    equal(p("return [...lay.querySelectorAll('.clip')].filter(e=>e.tabIndex===0).length"), 1, 'tab stops')
    p("sel='c5';grp.clear();draw();lay.querySelector('.clip[data-id=c5]').focus();for(let i=0;i<3;i++)document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}))")
    equal(p("return [sel,document.activeElement.dataset.id]"), ['c8', 'c8'])

@check
def a_long_timeline_redraws_quickly(ctx):
    p = Page(ctx, Server(project(LONG, {'m1': item()}))); p("S.pps=40;draw()")
    ms = p("draw();lay.offsetWidth;const t=performance.now();for(let i=0;i<10;i++){draw();lay.offsetWidth}return (performance.now()-t)/10")
    assert ms < 15, f'{ms:.0f} ms'

@check
def a_long_timeline_seen_whole_redraws_quickly(ctx):
    p = Page(ctx, Server(project(LONG, {'m1': item()})))
    p("S.pps=1.1;sel='c5';draw()")
    ms = p("lay.offsetWidth;const t=performance.now();for(let i=0;i<10;i++){draw();lay.offsetWidth}return (performance.now()-t)/10")
    equal(p("return [lay.querySelectorAll('.clip').length,lay.querySelectorAll('.clip[data-id=c5] [data-h]').length,!!lay.querySelector('.clip[data-id=c9]').getAttribute('aria-label')]"), [600, 2, True])
    assert ms < 35, f'{ms:.0f} ms'


if __name__ == '__main__':
    failed = 0
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
        part, parts = map(int, os.getenv('SHARD', '1/1').split('/'))
        for f in CHECKS[part - 1::parts]:
            name = f.__name__.replace('_', ' ')
            if len(sys.argv) > 1 and sys.argv[1] not in name: continue
            ctx = browser.new_context(viewport={'width': 1400, 'height': 900})
            try: f(ctx); print('ok  ', name, flush=True)
            except Exception as e: failed += 1; print('FAIL', name, '::', str(e).split('\n')[0][:220], flush=True)
            ctx.close()
        browser.close()
    sys.exit(bool(failed))
