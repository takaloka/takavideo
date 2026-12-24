/* ---------- catalog: the one list of names ----------
 * Every place that names a transition, an entrance, an effect or a mask reads it
 * from here: the editor's menus, the server's checks, the AI's validation and the
 * tool text. Add a name here, then give it its behaviour (renderer, tune spec,
 * abilities text, library group); tests.mjs fails until every one of those knows it.
 */
const CATALOG={
 transitions:['Cross Dissolve','Dip hitam','Wipe','Whip','Zoom punch','Flash','Geser','Larut kabur','Lewat putih','Cahaya hangat','Piksel','Pita','Belah'],
 // Entrance and exit animations, with their label in the editor.
 animations:{fade:'Fade',geser:'Geser',naik:'Naik',zoom:'Zoom',putar:'Putar',fokus:'Fokus'},
 effects:['Retro Shake','Diamond','Play Day','Glitch','Zoom','Fade','Cahaya bocor','Kilau','Hentakan','Denyut','Kilat','Belah warna','Dorong pelan','Bingkai film','Kabut','Cahaya hangat','Pendar','Kamera'],
 masks:['circle','rrect','linear','mirror','star','heart','sobek']
}
