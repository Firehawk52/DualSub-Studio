import {identify} from './languages.mjs'
export {choose,stem} from './languages.mjs'
import {parse,decode,plain} from './subtitles.mjs'

const fail = msg=>{throw new Error(msg)}
const utf8=new TextDecoder()
function text(arr){return utf8.decode(arr).replace(/\0+$/,'')}
function number(data){
  let n=0
  for(const byte of data)n=n*256+byte
  return n
}
// EBML IDs retain their marker bit. Element sizes and track numbers omit it.
function vint(buf,pos,id=false){
  const first=buf[pos],bytes=Math.clz32(first)-23
  if(!first||bytes>8||pos+bytes>buf.length) fail('Invalid or truncated MKV header.')
  const marker=256>>bytes
  let value=id?first:first-marker, unknown=value===marker-1
  for(let i=1;i<bytes;i++){
    const b=buf[pos+i]
    value=value*256+b
    unknown=unknown&&b===255
  }
  return [!id&&unknown?Infinity:value,pos+bytes]
}
function header(buf,pos){
  const [id,p]=vint(buf,pos,true),[size,start]=vint(buf,p)
  return [id,start,size]
}
function* children(buf) {
  for(let p=0;p<buf.length;){
    const [id,start,len]=header(buf,p)
    if(start+len>buf.length)fail('An MKV element is incomplete.')
    yield [id,buf.subarray(start,start+len)]
    p=start+len
  }
}
function metadata(data){
  const fields=new Map(children(data))
  const str=k=>text(fields.get(k)||new Uint8Array())
  const num=k=>number(fields.get(k)||[])
  if(num(0x83)===2)return {audio:true,id:num(0xd7),codec:str(0x86),preferred:num(0x88),encoded:fields.has(0x6d80)}
  if(num(0x83)!==17)return
  const codec=str(0x86),name=str(0x536e),lang=str(0x22b59d)||str(0x22b59c)
  const id=num(0xd7), supported=['S_TEXT/UTF8','S_TEXT/ASS','S_TEXT/SSA','S_TEXT/WEBVTT','D_WEBVTT/SUBTITLES','D_WEBVTT/CAPTIONS','D_WEBVTT/DESCRIPTIONS'].includes(codec)&&!fields.has(0x6d80)
  return {id,name,lang,codec,supported,forced:num(0x55aa),cc:num(0x55ab),duration:num(0x23e383)/1e6,cues:[]}
}
function clean(raw,ass) {
  if(ass)raw=raw.replace(/^(?:[^,]*,){8}/,'').replace(/\\[Nn]/g,'\n').replace(/\\h/g,' ')
  const top=/\{\\an8\}/.test(raw)
  const value=raw.replace(/\{\\[^}]*\}/g,'').replace(/<\/?font\b[^>]*>/gi,'').replace(/\r/g,'').trim()
  return plain(value).trim()?{text:value,top}:null
}
function packet(buf,ticks,duration,scale,tracks,offset){
  if(!buf.length)return
  const [id,p]=vint(buf,0),track=tracks.get(id)
  if(!track?.supported||buf.length<p+3)return
  const flags=buf[p+2]
  const delta=(buf[p]<<24|buf[p+1]<<16)>>16
  const start=Math.round((ticks+delta)*scale)
  if(track.audio){
    if(offset===undefined)return
    let at=p+3
    // A laced Block contains one lace header followed by consecutive Dolby sync frames.
    if(flags&6){
      const count=buf[at++]
      if((flags&6)===2){for(let i=0;i<count;i++)while(buf[at++]===255){}}
      if((flags&6)===6){for(let i=0;i<count;i++)at=vint(buf,at)[1]}
    }
    if(at>=buf.length)return
    if(track.used>=track.frames.length){
      const next=new Float64Array(track.frames.length*2)
      next.set(track.frames);track.frames=next
    }
    track.frames[track.used++]=start/1000
    track.frames[track.used++]=offset+at
    track.frames[track.used++]=buf.length-at
    return
  }
  if(flags&6){track.unsupported=true;return}
  const end=Math.round((ticks+delta)*scale+(duration*scale||track.duration||0))
  let raw=text(buf.subarray(p+3))
  if(track.codec.startsWith('D_WEBVTT'))raw=raw.replace(/^[^\n]*\n[^\n]*\n/,'')
  const value=clean(raw,/ASS|SSA/.test(track.codec))
  if(value&&end>=0)track.cues.push({...value,start:Math.max(0,start),end})
}
const max=32*1024*1024
// Keep only subtitle text and compact seek offsets for the current Dolby track.
export const indexedAudio=new WeakMap()
export async function readMKV(file,progress,signal){
  let windowStart=-1,windowBuf=new Uint8Array(),last=-1
  const tracks=new Map(),audioTracks=[]
  async function load(pos,needed){
    if(signal?.aborted) throw new DOMException('Stopped','AbortError')
    if(needed>max)fail('This MKV contains an unusually large metadata block.')
    windowStart=pos
    windowBuf=new Uint8Array(await file.slice(pos,pos+Math.max(needed,8*1024*1024)).arrayBuffer())
    const pct=Math.floor(pos/file.size*100)
    if(last!==pct)progress(last=pct)
  }
  let pos=0,limit=file.size,inSegment=false,clusterEnd=-1,ticks=0,scale=1
  while(pos<limit){
    if(pos<windowStart||pos+16>windowStart+windowBuf.length)await load(pos,16)
    const p=pos-windowStart
    const [key,offset,len]=header(windowBuf,p)
    const start=windowStart+offset, end=len===Infinity?limit:start+len
    if(!pos&&key!==0x1a45dfa3)fail('This file does not have a Matroska header.')
    if(end>limit)fail('This MKV appears to be incomplete. Wait for the file to finish downloading.')
    if(key===0x18538067){limit=end;pos=start;inSegment=true;continue}
    if(key===0x1f43b675){clusterEnd=end;pos=start;ticks=0;continue}
    const cluster=pos<clusterEnd
    pos=end
    if(!inSegment||!(key===0x1654ae6b||key===0x1549a966||(cluster&&(key===0xe7||key===0xa3||key===0xa0))))continue
    if(key===0xa3&&start+9<=windowStart+windowBuf.length){
      const [id]=vint(windowBuf,offset)
      if(!tracks.get(id)?.supported)continue
    }
    if(end>windowStart+windowBuf.length)await load(start,len)
    const buf=windowBuf.subarray(start-windowStart,end-windowStart)
    if(key===0x1549a966){
      for(const [k,v] of children(buf)) if(k===0x2ad7b1)scale=number(v)/1e6
    }else if(key===0x1654ae6b){
      for(const [k,v] of children(buf))if(k===0xae){
        const t=metadata(v)
        if(t?.audio)audioTracks.push(t)
        else if(t)tracks.set(t.id,t)
      }
      const a=audioTracks.find(t=>t.preferred)||audioTracks[0]
      if(a&&!a.encoded&&['A_AC3','A_EAC3'].includes(a.codec)){
        a.frames=new Float64Array(3*8192);a.used=0;a.supported=true
        tracks.set(a.id,a)
      }
    }else if(key===0xe7)ticks=number(buf)
    else if(key===0xa3)packet(buf,ticks,0,scale,tracks,start)
    else{
      let block,duration=0
      for(const [k,v] of children(buf)){
        if(k===0xa1)block=v
        if(k===0x9b)duration=number(v)
      }
      if(block)packet(block,ticks,duration,scale,tracks,start+block.byteOffset-buf.byteOffset)
    }
  }
  for(const a of audioTracks)if(a.used)indexedAudio.set(file,a.frames.slice(0,a.used))
  const found=[...tracks.values()].filter(t=>!t.audio&&t.cues.length&&!t.unsupported)
  if(!found.length)fail('No usable text subtitles found. Try adding extracted SRT files.')
  for(const t of found){
    t.cues.sort((a,b)=>a.start-b.start)
    t.cues.forEach((v,i)=>{if(v.end<=v.start)v.end=Math.min(t.cues[i+1]?.start||Infinity,v.start+3000)})
    t.label=(t.name||t.lang||'Subtitle')+(t.lang&&t.name?' ('+t.lang+')':'')+' · #'+t.id
    identify(t)
  }
  progress(100)
  return found
}
export function readSRT(file,buffer){
  return identify({name:file.name,label:file.name,lang:'',source:'srt',cues:parse(decode(buffer))})
}