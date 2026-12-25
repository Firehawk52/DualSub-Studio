import React,{useState,useMemo} from 'react'
import {X,Swap,Plus,ArrowRight,Check,Waves,Subtitles,ArrowCounterClockwise} from '@phosphor-icons/react'
import {available,codesIn,display,savedPairs} from './languages.mjs'
import {WaveLayer,useReducedMotion} from './Waves.jsx'

function Background({motion,previewWaves}){
 const reduced=useReducedMotion()
 const {enabled,speed}=motion
 const setSpeed=value=>previewWaves({...motion,speed:value})
 return <section className="backgroundSettings">
   <div className="waveSample"><WaveLayer motion={motion}/></div>
   <label className="setting"><b>Animate waves</b><input type="checkbox" className="toggle" role="switch" checked={enabled} onChange={e=>previewWaves({...motion,enabled:e.target.checked})}/></label>
   {reduced&&<p className="hint">Your device has reduced motion turned on. Waves will stay still while it’s enabled.</p>}
   <div className="setting speedLabel"><label htmlFor="waveSpeed">Wave speed</label>
     <output htmlFor="waveSpeed">{speed}×</output>
     <button className="icon" aria-label="Reset wave speed" title="Reset to 1×" disabled={!enabled||speed===1} onClick={()=>setSpeed(1)}><ArrowCounterClockwise size={17}/></button>
   </div>
   <input id="waveSpeed" type="range" min="0.25" max="3" step="0.25" value={speed} aria-valuetext={speed+'×'} disabled={!enabled} onChange={e=>setSpeed(+e.target.value)}/>
   <div className="hint flex justify-between"><span>0.25×</span><span>3×</span></div>
 </section>
}

function allPairs(codes){
 return codes.flatMap((a,i)=>codes.slice(i+1).map(b=>[a,b]))
}
export default function Settings({jobs,options,apply,close,motion,previewWaves}){
 const [background,showBackground]=useState(false)
 const [codes,choose]=useState(()=>codesIn(options.pairs))
 const [pairs,setPairs]=useState(options.pairs),[search,find]=useState('')
 const [prefs,set]=useState(options)
 const [more,expand]=useState(false)
 const list=useMemo(()=>available(jobs,codes),[jobs,codes])
 const visible=(search||more||!list.detected.length?list.all:list.detected)
   .filter(k=>!codes.includes(k)&&(display(k)+' '+k).toLowerCase().includes(search.trim().toLowerCase()))
 const shown=visible
 function toggle(k){
   if(codes.includes(k)){
     choose(codes.filter(c=>c!==k));setPairs(pairs.filter(p=>!p.includes(k)))
   }else{
     choose([...codes,k]);setPairs([...pairs,...codes.map(c=>[c,k])]);find('')
   }
 }
 function update(key,value){set(old=>({...old,[key]:value}))}
 const chosen=codesIn(pairs)
 const wavesOnly=(background||motion!==options.motion) && prefs===options && pairs===options.pairs
 return <div className="settings">
   <div className="seg settingsNav" role="group" aria-label="Settings section">
     <button aria-pressed={!background} onClick={()=>showBackground(false)}><Subtitles size={17}/>Subtitle settings</button>
     <button aria-pressed={background} onClick={()=>showBackground(true)}><Waves size={17}/>Background</button>
   </div>
   {background&&<Background motion={motion} previewWaves={previewWaves}/>}
   <div hidden={background}>
   <h3>Languages</h3>
   <p className="hint">Select two or more languages. Each new language pairs with the ones already selected.</p>
   <div className="chips selectedLanguages">{codes.map(k=><button key={k} aria-label={'Remove '+display(k)} onClick={()=>toggle(k)}>{display(k)} <X size={14}/></button>)}</div>
   <input type="search" aria-label="Find a language" placeholder="Search languages or codes" value={search} onChange={e=>find(e.target.value)}/>
   <div className="flex items-center justify-between mt-2"><span className="hint">{search?'Search results':list.detected.length&&!more?'Detected in your files ('+list.detected.length+')':'All languages'}</span>
   {list.detected.length>0&&<button className="link small" onClick={()=>{expand(!more);find('')}}>{more?'Detected only':'All languages'}</button>}</div>
   <div className="chips choices">{shown.map(k=><button key={k} aria-label={'Add '+display(k)} onClick={()=>toggle(k)}><Plus size={12}/>{display(k)}</button>)}
   {!shown.length&&<p className="hint">No more matches. Try another name or code.</p>}</div>
   {!!list.variants.length&&<details><summary>Regional and script variants</summary><div className="chips choices">{list.variants.map(k=><button key={k} aria-pressed={codes.includes(k)} onClick={()=>toggle(k)}>{display(k)}</button>)}</div></details>}
   <div className="flex items-center justify-between mt-4"><h3>Language pairs ({pairs.length})</h3><button className="link small" disabled={codes.length<2} onClick={()=>setPairs(allPairs(codes))}>All combinations</button></div>
   <p className="hint">Top line first. Swap the order or remove any pair.</p>
   <div className="pairEditor">{pairs.map(([a,b],i)=><div className="editPair" key={a+'_'+b}>
    <span>{display(a)}</span><ArrowRight size={14}/><span>{display(b)}</span>
    <button className="icon" aria-label={'Swap '+display(a)+' and '+display(b)} title="Swap top and bottom" onClick={()=>setPairs(savedPairs(pairs.map((p,j)=>j===i?[b,a]:p)))}><Swap/></button>
    <button className="icon" aria-label={'Remove pair '+display(a)+' and '+display(b)} onClick={()=>setPairs(pairs.filter((_,j)=>i!==j))}><X/></button>
   </div>)}</div>
   <label className="setting"><b>Save next to each media file</b><input type="checkbox" checked={prefs.auto} onChange={e=>update('auto',e.target.checked)}/></label>
   <p className="hint">Use Open folder to allow automatic saving. Existing files are kept.</p>
   <label className="setting"><b>Match timestamps</b><input type="checkbox" checked={prefs.sync} onChange={e=>update('sync',e.target.checked)}/></label>
   <label className="setting"><b>Text size (ASS)</b><select value={prefs.size} onChange={e=>update('size',+e.target.value)}><option value="0.85">Small</option><option value="1">Standard</option><option value="1.15">Large</option></select></label>
   {!!jobs.length&&!!chosen.length&&<details><summary>Timing adjustments for this file</summary><p className="hint">Positive milliseconds delay a track.</p>
   {chosen.map(k=><label key={k} className="setting">{display(k)}<input type="number" step="50" defaultValue={options.offsets[k]||0} onChange={e=>update('offsets',{...prefs.offsets,[k]:+e.target.value})}/></label>)}</details>}
   </div>
   <div className="modalActions"><button className="link" onClick={close}>Cancel</button><button className="browse" disabled={!wavesOnly&&!pairs.length} onClick={()=>apply({...prefs,pairs,motion},wavesOnly)}><Check size={16}/>{!wavesOnly&&prefs.auto&&jobs.length?'Apply & save':'Apply settings'}</button></div>
 </div>
}