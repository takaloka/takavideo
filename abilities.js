// What each control does to what a viewer sees, hears or feels. Written as
// abilities, never as recipes: when and how to use them is the AI's decision.
function abilityGuide(){
 return {
  properties:{
   zm:'Scale. Closeness, size against other layers, a slow push or a sudden jump.',x:'Horizontal centre. Placement, travel, making room beside a subject.',y:'Vertical centre; for text, the line the letters stand on. Placement, rising, falling, weight.',
   sz:'Text size as a share of the short side. Loudness of a word.',rot:'Rotation in degrees. Imbalance, spin, a hand-placed look.',crop:'Trims edges. Removes distractions or changes the shape of a picture.',flip:'Mirrors the picture. Changes gaze and direction; never on readable text.',
   op:'Opacity. Presence, memory, one thing dissolving into another.',bl:'How a layer mixes with those behind it; see blends.',
   mask:'Shows only part of a layer: hide, reveal, isolate, divide or frame. On a copy of the speaker it separates one area from the rest of the same shot; see masks.',
   ms:'Mask size: 1 is the full height of the picture for circle, star and heart, and the whole picture for the others. Opening, closing, tightening on a detail.',mx:'Mask position across. Lets the visible area travel or follow something.',my:'Mask position down.',mw:'Mask width once unlocked.',mh:'Mask height once unlocked.',mr:'Mask angle in degrees; 180 keeps the other half of linear. Slanted divides and turning windows.',
   mf:'Mask edge softness. Hard reads as cut paper, soft reads as light or focus.',radius:'Corner roundness of the box mask.',unlockMask:'Frees mask width from height.',invertMask:'Swaps what is hidden and shown: a hole instead of a window.',maskCol:'Fills the hidden area with a colour instead of leaving it open to the layers behind.',
   ck:'Removes one colour so layers behind show through. Needs an evenly lit, saturated backdrop such as green: it compares hue and ignores brightness, so a grey or beige key also removes hair, shirts and skin. t is the tolerance.',
   adj:'Exposure, contrast, temperature, tint, saturation, highlights, shadows, clarity, grain, vignette. Matches shots, directs the eye by light, sets time, mood or distance.',
   wheels:'Colour in shadows, midtones and highlights separately. Gives the whole piece one palette, or marks a different world.',flt:'A ready overall colour look: hangat, sejuk, film, vivid, bw, pudar.',autoColor:'Measures and corrects a shot, or matches it to another clip.',
   sp:'Constant speed. Compress the ordinary, linger on what matters.',curve:'Speed that changes inside a clip. Rush, hang on a moment, release.',rev:'Plays backwards. Undoing, returning, surprise.',stab:'Turns saved stabilisation on or off.',
   ain:'How a layer arrives: fade, geser (slides), naik (rises), zoom, putar (spins).',aout:'How a layer leaves, same choices.',ainDur:'Arrival time. Short feels like a hit, long feels like a breath.',aoutDur:'Departure time.',
   tr:'Join to the next clip on the same lane; see transitions.',tune:'Fine settings of an effect; see effects.',
   vol:'Loudness, keyable. Duck music under a voice, bring in the sound of a place, or drop to silence.',fadeIn:'Sound rises from silence.',fadeOut:'Sound falls to silence.',pan:'Places a sound left or right for the whole clip.',nr:'Reduces background noise in a voice.',gainDb:'Balances one voice clip against another.',joinMs:'Smooths the sound across a cut in speech.',
   col:'Text colour. Meaning, emphasis, belonging to the palette.',ff:'Typeface. Voice and period of the words.',bold:'Heavier words.',italic:'Slanted words: aside, quote, thought.',under:'Underlines words.',strike:'Crosses words out: refuted, undone, too expensive.',bg:'Colour plate behind text. Legibility or a label.',align:'Text alignment: left, center, right.',
   motion:'How words move as they are read; see textMotion.',camera:'Lets the whole frame push in with the stressed word.',layered:'Text keeps its place among the layers, so something can pass in front of it. Without it text is always on top.',focusWord:'Which word carries the stress, by index.'
  },
  masks:{circle:'Round window or spotlight.',rrect:'Card, screen or panel with soft corners.',linear:'One straight edge: split the frame or wipe something away.',mirror:'A band across the frame.',star:'Star shape: playful, celebratory.',heart:'Heart shape: affection, irony.'},
  blends:{screen:'Dark areas vanish, light adds up: glows, smoke, projections.',multiply:'Light areas vanish, dark stains: ink, paper, shadow.',overlay:'Adds contrast and texture in one.',lighten:'Keeps whichever pixel is brighter.',darken:'Keeps whichever pixel is darker.','soft-light':'Gentle tint and texture.',difference:'Inverts against what is behind: tension, error.'},
  effects:{
   'Retro Shake':'Handheld jitter with sepia and scan lines.','Diamond':'Twinkling points of light.','Play Day':'Saturated colour with a warm edge glow.','Glitch':'Broken, displaced digital blocks.','Zoom':'Pushes in and returns; peak sets when.','Fade':'Dips in and out over its length.',
   'Cahaya bocor':'Warm light leaking across the frame.','Kilau':'Travelling glints.','Hentakan':'A single impact shake at its start.','Denyut':'A pulse in scale, like a heartbeat or beat.','Kilat':'A flash of white.','Belah warna':'Red and blue split apart for an instant.',
   'Dorong pelan':'A slow continuous push in.','Bingkai film':'Black bars above and below.','Kabut':'Soft blur with lifted light, distance or haze.','Cahaya hangat':'A warm glow over the picture.'},
  transitions:{
   'Cross Dissolve':'One shot melts into the next: time passing, association.','Dip hitam':'Through black: an ending, a held breath.','Wipe':'An edge replaces the picture, with a direction.','Whip':'Fast blurred swing in a direction: energy, elsewhere.','Zoom punch':'Rush inward into the next shot.','Flash':'Through a white burst: impact, a photograph.',
   'Geser':'Both shots slide together as one strip.','Larut kabur':'Melts through blur: memory, losing focus.','Lewat putih':'Through white: waking, clearing.','Cahaya hangat':'Through a warm bloom of light.'},
  textMotion:'Styles for motion: '+motionStyles().join(', ')+'. They time words to speech when used through edit_dialogue subtitles.',
  sounds:'sfx ids: '+SFX_ALL.map(x=>x.id).join(', ')+'. A sound can announce, land, contradict or continue what is seen. Silence is also a choice.',
  reach:'Masks are shapes: they do not cut out a person automatically. There is no true 3D rotation. Footage cannot be generated here. When an idea needs a shot that does not exist, draw it with graphic and text, find another image for the same meaning, or tell the user exactly what to record.'
 }
}
