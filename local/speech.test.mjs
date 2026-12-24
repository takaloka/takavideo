import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const source=readFileSync(new URL('../recognition.js',import.meta.url),'utf8')
const load=name=>Function(source.slice(source.indexOf('function modelProgress'),source.indexOf('self.onmessage'))+';return '+name)()
const word=(text,at,len=.1)=>({text:' '+text,timestamp:[at,at+len]})
const say=(text,from=0,step=.4)=>text.split(' ').map((w,i)=>word(w,from+i*step,step))

// A recogniser that loses the thread repeats itself to the end of the sound.
const withoutLoops=load('withoutLoops')
{
 const good=say('jadi ini masih event')
 const loop=say(Array(30).fill('yang terdapatkan').join(' '),good.at(-1).timestamp[1])
 const {heard,lost}=withoutLoops([...good,...loop])
 assert.deepEqual(heard.map(c=>c.text.trim()),['jadi','ini','masih','event'])
 assert.equal(lost.length,1)
 assert.ok(Math.abs(lost[0][0]-1.6)<.01&&Math.abs(lost[0][1]-loop.at(-1).timestamp[1])<.01)
}
// Speech after a loop survives, and so do two separate losses.
{
 const a=say('kita mulai'),b=say(Array(8).fill('ini').join(' '),1),c=say('lalu lanjut bicara',5),d=say(Array(6).fill('dan yang itu').join(' '),7)
 const {heard,lost}=withoutLoops([...a,...b,...c,...d])
 assert.equal(heard.map(c=>c.text.trim()).join(' '),'kita mulai lalu lanjut bicara')
 assert.equal(lost.length,2)
}
// One endless word is a loop too.
assert.deepEqual(withoutLoops([word('ibarat',0),word('jas'+'j'.repeat(60),1,8)]).heard.map(c=>c.text.trim()),['ibarat'])
// People do repeat themselves: emphasis, laughter and chants stay.
for(const t of ['tidak tidak tidak boleh','ha ha ha ha lucu','pelan pelan saja','satu dua satu dua satu dua mulai','wkwkwkwk lucu','iyaaaaa betul'])
 assert.deepEqual(withoutLoops(say(t)),{heard:say(t),lost:[]},t)
assert.deepEqual(withoutLoops([]),{heard:[],lost:[]})
// The stretch that went wrong is heard once more on its own, and set back in place.
const recognize=load('recognizeSpeech')
{
 const sound=new Float32Array(16000*20).fill(.1),asked=[]
 const start=say('jadi ini masih event'),loop=say(Array(20).fill('yang terdapatkan').join(' '),4)
 const out=await recognize(async(data,o)=>{
  asked.push([data.length/16000,o.return_timestamps,o.no_repeat_ngram_size])
  return {chunks:data.length===sound.length?[...start,...loop]:[{text:' pembayarannya bisa langsung',timestamp:[1,4]}]}
 },sound)
 assert.deepEqual(asked,[[20,'word',undefined],[16,true,3]])
 assert.equal(out.map(c=>c.text.trim()).join(' '),'jadi ini masih event pembayarannya bisa langsung')
 assert.ok(Math.abs(out[4].timestamp[0]-5)<.01&&out.at(-1).timestamp[1]<=8.01)
 for(let i=1;i<out.length;i++)assert.ok(out[i].timestamp[0]>=out[i-1].timestamp[0])
}
// Still stuck: that stretch stays empty rather than filled with words nobody said.
{
 const sound=new Float32Array(16000*20).fill(.1),loop=say(Array(20).fill('yang terdapatkan').join(' '),4)
 const out=await recognize(async(d,o)=>({chunks:o.return_timestamps==='word'?[...say('kita mulai'),...loop]:[{text:Array(20).fill('yang itu').join(' '),timestamp:[0,16]}]}),sound)
 assert.equal(out.map(c=>c.text.trim()).join(' '),'kita mulai')
}
console.log('Speech: loops are recognised, heard again, and real repetition is kept')
assert.match(source,/Xenova\/whisper-small/)
