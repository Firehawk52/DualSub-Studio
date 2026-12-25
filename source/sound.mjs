import {decoder} from '@audio/decode-eac3'
import {indexedAudio} from './read.mjs'

// The movie clock owns playback. Keep only a short window of decoded stereo sound.
export function dolbyPlayer(file,video,onError){
  const frames=indexedAudio.get(file)
  if(!frames)return null
  let context,bus,dec,timer,epoch=0,base,muted=false,closed=false,running=false
  const sources=new Set()
  function stop(){
    epoch++;running=false
    clearTimeout(timer)
    for(const node of sources){node.stop();node.disconnect()}
    sources.clear()
    dec?.free();dec=null
  }
  function report(e){
    if(closed)return
    stop()
    onError(e.message||'Audio could not be decoded.')
  }
  function unlock(){
    try{
      if(!context){
        context=new AudioContext({latencyHint:'interactive'})
        bus=context.createGain()
        bus.gain.value=muted?0:1
        bus.connect(context.destination)
      }
      if(context.state==='suspended')context.resume().catch(report)
    }catch(e){report(e)}
  }
  function locate(time){
    let lo=0,hi=frames.length/3
    while(lo<hi){
      const mid=(lo+hi)>>1
      if(frames[mid*3]<=time)lo=mid+1
      else hi=mid
    }
    return Math.max(0,lo-3)*3
  }
  async function pump(token,i){
    if(token!==epoch||closed||video.paused||video.seeking||i>=frames.length)return
    const drift=context.currentTime-video.currentTime-base
    if(Math.abs(drift)>.1){start();return}
    const ahead=frames[i]-video.currentTime
    if(ahead>.85){timer=setTimeout(()=>pump(token,i).catch(report),100);return}
    // Coalesce nearby packets into one disk read without copying video into the decoder.
    const from=frames[i+1]
    let end=i+3,bytes=frames[i+2]
    while(end<frames.length&&frames[end]<frames[i]+.48&&frames[end+1]-from<8388608&&frames[end+1]>=from){
      bytes+=frames[end+2];end+=3
    }
    const block=new Uint8Array(await file.slice(from,frames[end-2]+frames[end-1]).arrayBuffer())
    if(token!==epoch)return
    const packed=new Uint8Array(bytes)
    for(let k=i,at=0;k<end;k+=3){
      const offset=frames[k+1]-from,n=frames[k+2]
      packed.set(block.subarray(offset,offset+n),at);at+=n
    }
    const {channelData:ch,sampleRate}=dec.decode(packed)
    if(!sampleRate||!ch.length)throw Error('The Dolby audio track could not be read.')
    const length=ch[0].length,buffer=context.createBuffer(2,length,sampleRate)
    for(let side=0;side<2;side++){
      const channel=buffer.getChannelData(side),front=ch[side]||ch[0]
      const center=ch.length>=3&&ch.length!==4?ch[2]:null
      const rear=ch.length>=4?ch[ch.length-2+side]:null
      for(let j=0;j<length;j++){
        const mix=front[j]+(center?center[j]*.707:0)+(rear?rear[j]*.5:0)
        channel[j]=Math.min(1,Math.max(-1,mix))
      }
    }
    const when=base+frames[i],late=Math.max(0,context.currentTime-when)
    if(late<buffer.duration){
      const node=context.createBufferSource()
      node.buffer=buffer;node.connect(bus);sources.add(node)
      node.onended=()=>{sources.delete(node);node.disconnect()}
      node.start(Math.max(context.currentTime,when),late)
    }
    if(token===epoch)timer=setTimeout(()=>pump(token,end).catch(e=>{if(token===epoch)report(e)}),10)
  }
  function start(){
    stop()
    if(closed||video.paused||video.seeking)return
    unlock()
    if(!context)return
    running=true
    const token=epoch
    base=context.currentTime-video.currentTime
    decoder().then(d=>{
      if(token!==epoch){d.free();return}
      dec=d
      return pump(token,locate(video.currentTime))
    }).catch(e=>{if(token===epoch)report(e)})
  }
  function resume(){if(!running&&video.readyState>=3)start()}
  const events={pause:stop,seeking:stop,waiting:stop,ended:stop,playing:resume,seeked:resume}
  for(const [event,listener] of Object.entries(events))video.addEventListener(event,listener)
  if(!video.paused)resume()
  return {
    unlock,
    setMuted(value){muted=value;if(bus)bus.gain.value=value?0:1},
    close(){
      closed=true;stop()
      for(const [event,listener] of Object.entries(events))video.removeEventListener(event,listener)
      context?.close()
    }
  }
}