import {parse,decode} from './subtitles.mjs'
import {identify} from './languages.mjs'
import {readMKV,readSRT} from './read.mjs'
export const audioPattern=/\.(mp3|wav|flac|ogg|opus|m4a|m4b|mka|oga|aac|aif|aiff|ac3|eac3|dts|wma|alac|amr|weba)$/i
export const videoPattern=/\.(mkv|mp4|mov|m4v|webm|avi|wmv|mpg|mpeg|ts|m2ts|mts|flv|vob|3gp|ogv|asf|mxf|divx|f4v)$/i
export const mediaPattern=new RegExp(videoPattern.source+'|'+audioPattern.source,'i')
export const subPattern=/\.(srt|vtt|ass|ssa)$/i
export const accept=[videoPattern,audioPattern,subPattern].flatMap(p=>p.source.split('(')[1].split(')')[0].split('|').map(k=>'.'+k)).join(',')
export const details=new WeakMap()
async function unpack(id){
 const data=atob(document.getElementById(id).textContent)
 const bytes=Uint8Array.from(data,c=>c.charCodeAt(0))
 return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
let workerURL,wasm
export async function inspect(file,progress,signal,preview=false,offset=0){
 if(!workerURL)workerURL=URL.createObjectURL(new Blob([await unpack('ff-worker')],{type:'text/javascript'}))
 if(!wasm)wasm=await unpack('ff-wasm')
 if(signal.aborted)throw new DOMException('Stopped','AbortError')
 return new Promise((resolve,reject)=>{
   const w=new Worker(workerURL)
   const done=(fn,v)=>{w.terminate();signal.removeEventListener('abort',cancel);fn(v)}
   const cancel=()=>done(reject,new DOMException('Stopped','AbortError'))
   signal.addEventListener('abort',cancel)
   w.onerror=e=>done(reject,Error(e.message||'Media reader is unavailable.'))
   w.onmessage=({data})=>{
     if(data.progress!=null)progress(data.progress)
     else if(data.error)done(reject,Error(data.error))
     else done(resolve,data.result)
   }
   w.postMessage({file,wasm,preview,offset})
 })
}
export async function readMedia(file,progress,signal){
 if(/\.(mkv|webm|mka)$/i.test(file.name)){
   try{return await readMKV(file,progress,signal)}
   catch(e){if(signal.aborted||!/no usable text subtitles/i.test(e.message))throw e;return []}
 }
 const result=await inspect(file,progress,signal)
 details.set(file,{audio:result.audio,video:result.video})
 return result.tracks.map(s=>{
   const lang=s.tags?.language||'',name=s.tags?.title||lang||'Subtitle'
   return identify({name,lang,label:name+' · #'+s.index,cc:s.disposition?.hearing_impaired,forced:s.disposition?.forced,cues:parse(s.text)})
 })
}
export async function readSidecar(file){
 if(file.size>20*1024*1024)throw Error('Subtitle file exceeds 20 MB.')
 const buf=await file.arrayBuffer()
 if(/\.srt$/i.test(file.name))return readSRT(file,buf)
 const text=decode(buf).replace(/\r/g,'')
 let cues=[]
 if(/\.vtt$/i.test(file.name)){
   const blocks=text.split(/\n\s*\n/).flatMap(block=>{
    const lines=block.trim().split('\n'),idx=lines.findIndex(l=>l.includes('-->'))
    if(idx<0)return []
    return [[lines[idx].replace(/(^| )(\d\d:\d\d\.)/g,'$100:$2'),...lines.slice(idx+1)].join('\n')]
   })
   cues=parse(blocks.join('\n\n'))
 }else{
   const time=t=>{const [h,m,s]=t.split(':').map(Number);return Math.round((h*3600+m*60+s)*1000)}
   for(const line of text.split('\n'))if(/^Dialogue:/i.test(line)){
     const fields=line.split(','),start=time(fields[1]),end=time(fields[2]),raw=fields.slice(9).join(',')
     const str=raw.replace(/\{[^}]*\}/g,'').replace(/\\[Nn]/g,'\n').replace(/\\h/g,' ').trim()
     if(str&&end>start)cues.push({start,end,text:str,top:/\\an8/.test(raw)})
   }
   if(!cues.length)throw Error('No subtitle dialogue found.')
   cues.sort((a,b)=>a.start-b.start)
 }
 return identify({name:file.name,label:file.name,lang:'',source:'srt',cues})
}