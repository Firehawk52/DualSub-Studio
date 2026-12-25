import React,{useEffect,useRef,useState} from 'react'
import {CaretLeft,CaretRight,ArrowsOut,Play,Pause,SpeakerSlash,SpeakerHigh,X} from '@phosphor-icons/react'
import {audioPattern} from './media.mjs'
import {dolbyPlayer} from './sound.mjs'
import {indexedAudio,readMKV} from './read.mjs'
import {plain,clock,lineSize} from './subtitles.mjs'

export function Captions({row,pair,options,ratio}){
 if(!row)return null
 function captionSize(line,i) {
   const chinese=/^(zh|ko|ja)\b/.test(pair[i]||'')
   const base=(chinese?53:48)*(options.format==='ass'?options.size:1)
   const size=lineSize(line,base)
   if(!ratio)return size/16.5+'cqw'
   // At full size approximate ASS's vertical scale. In small previews keep short lines readable.
   const scale=size/(chinese?53:48)
   return 'min('+2.45*scale+'cqw,max('+13*scale+'px,'+size/(10.8*ratio)*(chinese?.79:.87)+'cqw))'
 }
 return <div className={'caption '+(row.top?'upper':'')}>
   {row.lines.map((l,i)=>l?<div key={i} dir="auto" lang={pair[i]} style={{color:options.colors[i],fontStyle:/^<i>/.test(l)?'italic':'normal',fontSize:captionSize(l,i)}}>{plain(l)}</div>:null)}
 </div>
}
function currentCue(rows,ms){
 let lo=0,hi=rows.length
 while(lo<hi){
   const mid=(lo+hi)>>1
   if(rows[mid].start<=ms)lo=mid+1
   else hi=mid
 }
 return lo-1
}
export function Movie({file,output,pair,options,onFail,offset=0}){
 const player=useRef(),initial=useRef(false),rows=output?.rows||[]
 const [size,resize]=useState(16/9),[time,setTime]=useState(0),[duration,setDuration]=useState(0)
 const [playing,play]=useState(false),[expanded,expand]=useState(false),[muted,mute]=useState(false),[loading,load]=useState(true)
 const audio=useRef(),silent=useRef(false)
 const [audioError,audioWarn]=useState(''),[external,setExternal]=useState(indexedAudio.has(file))
 useEffect(()=>{
   const v=player.current,control=new AbortController()
   audioWarn('');setExternal(indexedAudio.has(file))
   function setup(){
     if(control.signal.aborted)return
     audio.current=dolbyPlayer(file,v,audioWarn)
     if(audio.current){
       audio.current.setMuted(silent.current)
       setExternal(true)
     }
   }
   if(!indexedAudio.has(file)&&/\.(mkv|mka)$/i.test(file.name))
     readMKV(file,()=>{},control.signal).catch(()=>{}).then(setup)
   else setup()
   return ()=>{control.abort();audio.current?.close();audio.current=null}
 },[file])
 function toggleMute(){
   silent.current=!muted
   audio.current?.setMuted(!muted)
   if(muted)audio.current?.unlock()
   mute(!muted)
 }
 const [audioOnly,setAudioOnly]=useState(false)
 const index=currentCue(rows,time+offset),row=rows[index]
 function seek(ms){
   const v=player.current
   v.currentTime=Math.max(0,Math.min(ms,duration))/1000
   setTime(Math.round(v.currentTime*1000))
 }
 function jump(i){
   const cue=rows[i]
   if(!cue)return
   seek(cue.start-offset+Math.min(100,(cue.end-cue.start)/3))
 }
 useEffect(()=>{
   const v=player.current,url=URL.createObjectURL(file)
   initial.current=false;setDuration(0);setTime(0);load(true);play(false)
   v.src=url
   const timeout=setTimeout(()=>{if(v.readyState<2)onFail()},15000)
   return ()=>{clearTimeout(timeout);v.pause();v.removeAttribute('src');v.load();URL.revokeObjectURL(url)}
 },[file])
 useEffect(()=>{
   if(!initial.current&&duration&&rows.length){
     initial.current=true
     if(rows[0].start<duration+offset)jump(0)
   }
 },[duration,rows])
 useEffect(()=>{
   if(!playing)return
   const v=player.current
   let id
   function tick(){
     setTime(Math.round(v.currentTime*1000))
     id=requestAnimationFrame(tick)
   }
   tick()
   return ()=>cancelAnimationFrame(id)
 },[playing])
 useEffect(()=>{
   if(!expanded)return
   const esc=e=>{if(e.key==='Escape')expand(false)}
   window.addEventListener('keydown',esc)
   return ()=>window.removeEventListener('keydown',esc)
 },[expanded])
 const toggle=()=>{
   const v=player.current
   if(v.paused)audio.current?.unlock()
   if(v.paused)v.play().catch(e=>{if(e.name==='NotSupportedError')onFail()})
   else v.pause()
 }
 const nextSingle=()=>{
   const single=r=>r.lines.some(l=>!l)
   const next=rows.findIndex((r,k)=>k>index&&single(r))
   jump(next<0?rows.findIndex(single):next)
 }
 const prev=row&&row.end<=time+offset?index:index-1
 return <>
  <div className={'screen movie '+(expanded?'expanded':'')}>
   <div className="viewport">
    <div className="film" style={{aspectRatio:size,width:Math.min(100,size*56.25)+'%'}} onClick={toggle}>
     <video ref={player} playsInline muted={external||muted} preload="auto" aria-label="Video preview"
       onLoadedMetadata={e=>{
         const v=e.currentTarget
         if(!Number.isFinite(v.duration)||(!v.videoWidth&&!audioPattern.test(file.name))){onFail();return}
         setAudioOnly(!v.videoWidth)
         for(const t of v.textTracks)t.mode='disabled'
         resize(v.videoHeight?v.videoWidth/v.videoHeight:16/9)
         setDuration(Math.round(v.duration*1000))
       }}
       onLoadedData={()=>load(false)} onWaiting={()=>load(true)} onCanPlay={()=>load(false)}
       onPlaying={()=>{load(false);play(true)}} onPause={()=>play(false)} onError={onFail}
       onSeeked={e=>{load(false);setTime(Math.round(e.currentTarget.currentTime*1000))}}
       onTimeUpdate={e=>{if(e.currentTarget.paused)setTime(Math.round(e.currentTarget.currentTime*1000))}}/>
     {audioOnly&&!loading&&<div className="audioOnly"><span>Audio preview</span><b>{file.name}</b></div>}
     {loading?<span className="sample">Loading video…</span>:<Captions row={row&&time+offset<row.end?row:null} pair={pair} options={options} ratio={size}/>}
    </div>
   </div>
   <div className="controls flex items-center">
    <button aria-label="Previous subtitle" disabled={prev<0||rows[prev].start<offset} onClick={()=>jump(prev)}><CaretLeft size={17} weight="bold"/></button>
    <button aria-label={playing?'Pause':'Play video'} disabled={!duration} onClick={toggle}>{playing?<Pause weight="fill" size={18}/>:<Play weight="fill" size={18}/>}</button>
    <button aria-label="Next subtitle" disabled={index>=rows.length-1||rows[index+1].start>=offset+duration} onClick={()=>jump(index+1)}><CaretRight size={17} weight="bold"/></button>
    <span className="time">{clock(time+offset,false,true)}</span>
    <input aria-label="Video position" type="range" min="0" max={duration} value={time} onChange={e=>seek(+e.target.value)} style={{'--progress':100*time/Math.max(1,duration)+'%'}}/>
    <span className="count">{clock(duration+offset,false,true)}</span>
    <button aria-label={muted?'Unmute':'Mute'} onClick={toggleMute}>{muted?<SpeakerSlash size={18}/>:<SpeakerHigh size={18}/>}</button>
    <button aria-label={expanded?'Close preview':'Expand preview'} onClick={()=>expand(!expanded)}>{expanded?<X size={20}/>:<ArrowsOut size={18}/>}</button>
   </div>
  </div>
  {audioError&&<p className="error" role="alert">{audioError}</p>}
  {output&&<div className="hint mt-2 flex justify-between items-center flex-wrap"><span>{rows.length-output.singles} paired cues · {output.singles} single-language cues</span>{output.singles>0&&<button className="link small" onClick={nextSingle}>Next single<CaretRight size={14}/></button>}</div>}
 </>
}