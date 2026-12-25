import React,{useEffect,useRef,useMemo,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {DownloadSimple,ShieldCheck,Question,GearSix,Translate,MonitorPlay,MusicNotes,FilmStrip,FileText,TextAa,CaretDown,CheckCircle,ArrowLineDown,Stack,CaretRight,CaretLeft,Check,X,Plus,SlidersHorizontal,ArrowsOut,FolderOpen,ArrowCounterClockwise,FileVideo,Subtitles,FileZip,WarningCircle,Swap,Play,Pause,Files} from '@phosphor-icons/react'
import {zipSync,strToU8} from 'fflate'
import {Movie,Captions} from './Movie.jsx'
import mark from './mark.svg'
import {paint} from './scene.mjs'
import {merge,compact,render,clock} from './subtitles.mjs'
import {choose,stem} from './read.mjs'
import {display,codesIn,matches,label,savedPairs} from './languages.mjs'
import {canSave,collectDrop,chooseFiles,scanFolders,folderPicker,openEntries,findParent,writable,writeSidecar} from './folders.mjs'
import {readMedia,readSidecar,mediaPattern,subPattern,inspect,accept} from './media.mjs'
import Settings from './Settings.jsx'
import {WaveLayer} from './Waves.jsx'

function download(blob,name){
 const url=URL.createObjectURL(blob),a=document.createElement('a')
 a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),30000)
}
const defaults={colors:['#ffffff','#ffe477'],size:1,sync:true,format:'ass',pairs:[],auto:true,motion:{enabled:true,speed:1}}
function Modal({title,close,children}){
 const ref=useRef()
 useEffect(()=>{ref.current.showModal()},[])
 return <dialog ref={ref} onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}>
  <section className="p-6"><div className="flex items-center justify-between mb-5"><h2>{title}</h2><button className="icon" aria-label="Close" onClick={close}><X size={20}/></button></div>{children}</section>
 </dialog>
}
// Illustrative captions only. No languages are selected or saved by the demo.
const demo=[
 ['We made it just in time.','Llegamos justo a tiempo.'],
 ['Can you see the light?','¿Ves la luz?'],
 ['There, above the trees.','Ahí, sobre los árboles.'],
 ['We’re almost home.','Ya casi llegamos.']
].map((lines,i)=>({lines,start:i*3200,end:(i+1)*3200}))
function Preview({output,pair,options,textOnly}){
 const scene=useRef(),box=useRef(),[idx,setIdx]=useState(0),[expanded,expand]=useState(false),[playing,play]=useState(false)
 const rows=output?.rows||demo
 const blocked=textOnly&&!output
 const index=Math.min(idx,rows.length-1),row=rows[index]
 useEffect(()=>{if(scene.current)paint(scene.current)},[textOnly])
 useEffect(()=>{
  if(!playing)return
  const t=setTimeout(()=>{if(index===rows.length-1)play(false);else setIdx(index+1)},Math.max(300,row.end-row.start))
  return ()=>clearTimeout(t)
 },[playing,index,output])
 useEffect(()=>{
  if(!expanded)return
  const esc=e=>{if(e.key==='Escape')expand(false)}
  window.addEventListener('keydown',esc)
  return ()=>window.removeEventListener('keydown',esc)
 },[expanded])
 const move=n=>{play(false);setIdx(n)}
 const nextSingle=()=>{const single=r=>r.lines.some(line=>!line);const i=rows.findIndex((r,k)=>k>index&&single(r));move(i<0?rows.findIndex(single):i)}
 return <><div ref={box} className={'screen '+(expanded?'expanded':'')}>
  <div className="film">
    {!textOnly&&<canvas ref={scene} aria-hidden="true"/>}
    <span className="sample">{textOnly?'Text only':'Sample · EN / ES'}</span>
    {textOnly&&!output?<p className="noPair">Choose two tracks to preview this pair.</p>:<Captions row={row} pair={output?pair:['en','es']} options={options}/>}
  </div>
  <div className="controls flex items-center">
   <button aria-label="Previous subtitle" disabled={blocked||!index} onClick={()=>move(index-1)}><CaretLeft size={17} weight="bold"/></button>
   <button aria-label={playing?'Pause':'Play subtitles'} disabled={blocked} onClick={()=>{if(index===rows.length-1)setIdx(0);play(!playing)}}>{playing?<Pause weight="fill" size={18}/>:<Play weight="fill" size={18}/>}</button>
   <button aria-label="Next subtitle" disabled={blocked||index>=rows.length-1} onClick={()=>move(index+1)}><CaretRight size={17} weight="bold"/></button>
   <span className="time">{clock(row.start,false,true)}</span>
   <input aria-label="Subtitle position" type="range" min="0" max={rows.length-1} disabled={blocked} value={index} onChange={e=>move(+e.target.value)} style={{'--progress':100*index/Math.max(1,rows.length-1)+'%'}}/>
   <span className="count">{blocked?0:index+1} / {blocked?0:rows.length}</span>
   <button aria-label={expanded?'Close preview':'Expand preview'} onClick={()=>expand(!expanded)}>{expanded?<X size={20}/>:<ArrowsOut size={18}/>}</button>
  </div>
 </div>
 {output&&<div className="hint mt-2 flex justify-between items-center flex-wrap"><span>{output.rows.length-output.singles} paired cues · {output.singles} single-language cues</span>{output.singles>0&&<button className="link small" onClick={nextSingle}>Next single<CaretRight size={14}/></button>}</div>}
 </>
}
const prefsKey='DualSubStudio.preferences.v3'
const emptyJob={name:'',source:'',movie:null,original:null,tracks:[],sel:{},offsets:{},error:''}
function initialSettings(){
 try{
   const saved=JSON.parse(localStorage.getItem(prefsKey)||localStorage.getItem('DualSub.preferences.v3'))
   const speed=saved?.motion?.speed
   const motion={enabled:saved?.motion?.enabled!==false,speed:Number.isFinite(speed)?Math.min(3,Math.max(.25,speed)):1}
   return {...defaults,...saved,motion,pairs:savedPairs(saved?.pairs)}
 }catch{return defaults}
}
function selectTracks(job,pairs){
 const sel={}
 for(const key of codesIn(pairs)){
   sel[key]=key in job.sel?job.sel[key]:choose(job.tracks,key)
 }
 return {...job,sel}
}
const usable=(job,[a,b])=>!!(job.sel[a]&&job.sel[b]&&job.sel[a]!==job.sel[b])
function makeOutput(job,settings,p){
 if(!p||!usable(job,p))return null
 const [a,b]=p
 const shifted=p.map(k=>job.sel[k].cues.map(v=>({...v,start:v.start+(job.offsets[k]||0),end:v.end+(job.offsets[k]||0)})))
 const rows=merge(shifted,0,settings.sync)
 if(!rows.length)return null
 for(const r of rows)r.lines=r.lines.map(compact)
 const suffix='.'+a+'-'+b+'.'+settings.format
 return {rows,filename:job.name+suffix,suffix,data:render(rows,settings.colors,settings.format,settings.size,p),singles:rows.filter(r=>!r.lines.every(Boolean)).length}
}
function distinctName(filename,jobs){
 const base=stem(filename).replace(/[\\/]/g,'_')||'Episode'
 const used=new Set(jobs.map(j=>j.name.toLowerCase()))
 let candidate=base,n=1
 while(used.has(candidate.toLowerCase()))candidate=base+' ('+(++n)+')'
 return candidate
}
function episodeTitle(name){
 const code=name.match(/s\d{1,3}e\d{1,4}/i)?.[0]
 return code?code.toUpperCase()+' · '+name:name
}
function App(){
 const [jobs,setJobs]=useState([]),[current,setCurrent]=useState(0),[settings,configure]=useState(initialSettings)
 const job=jobs[current]||emptyJob,{tracks,sel,name,source,movie}=job
 const {pairs}=settings,keys=codesIn(pairs)
 const countPairs=j=>pairs.filter(p=>usable(j,p)).length
 const options=useMemo(()=>({...settings,offsets:job.offsets}),[settings,job.offsets])
 const [pair,setPair]=useState(0),[progress,update]=useState(null),[drag,setDrag]=useState(false),[packing,pack]=useState(false)
 const [error,warn]=useState(''),[modal,open]=useState(''),[note,notify]=useState(''),[failed,setFailed]=useState(false)
 const [entries,setEntries]=useState([]),[checked,check]=useState(new Set())
 const [clip,setClip]=useState(null),[converting,convert]=useState(false)
 const picker=useRef(),aborter=useRef(),videoPicker=useRef(),previewAbort=useRef()
 const active=useMemo(()=>makeOutput(job,settings,pairs[pair]),[job,settings,pair])
 const busy=progress!==null||packing||converting
 const ready=countPairs(job),total=jobs.reduce((sum,j)=>sum+countPairs(j),0)
 const batch=jobs.length>1,hasMedia=jobs.some(j=>j.original)
 const [waveDraft,previewWaves]=useState(null)
 const close=()=>{previewWaves(null);open('')}
 useEffect(()=>{try{localStorage.setItem(prefsKey,JSON.stringify(settings))}catch{}},[settings])
 function change(values){configure(old=>({...old,...values}));notify('')}
 function edit(values){
   setJobs(old=>old.map((j,i)=>i===current?{...j,...values}:j))
   notify('')
 }
 function attach(file){edit({movie:file});setClip(null);setFailed(false)}
 function show(i,list=jobs,ps=pairs){
   setCurrent(i);setFailed(false);setClip(null);warn('');notify('')
   if(!ps[pair]||!usable(list[i]||emptyJob,ps[pair]))setPair(Math.max(0,ps.findIndex(p=>usable(list[i]||emptyJob,p))))
 }
 function removeCurrent(){
   const rest=jobs.filter((_,i)=>i!==current)
   setJobs(rest);show(Math.min(current,rest.length-1),rest)
 }
 function reset(){
   aborter.current?.abort();previewAbort.current?.abort();setJobs([]);setCurrent(0);setFailed(false);setClip(null);warn('');notify('');setPair(0)
 }
 async function saveJobs(items,opts,action='auto'){
   if(!items.length||!opts.pairs.length||action==='auto'&&!opts.auto)return
   const zip=action==='zip',entries=Object.create(null)
   let saved=0,unchanged=0,access=0,skipped=0,errors=[],processed=0
   pack(true);notify(zip?'Preparing ZIP…':'Saving subtitles…')
   try{
    for(const j of items){
     let dir
     if(!zip){
       if(!j.original)continue
       dir=await findParent(j.original)
       if(!await writable(dir)){access++;continue}
     }
     for(const p of opts.pairs){
       if(!usable(j,p)){skipped++;continue}
       try{
         const item=makeOutput(j,opts,p)
         if(!item){skipped++;continue}
         if(zip)entries[item.filename]=strToU8(item.data)
         else{
           const result=await writeSidecar(dir,j.original,item.suffix,item.data)
           if(result==='saved')saved++;else unchanged++
         }
       }catch(e){errors.push(j.name+' — '+e.message)}
       if(++processed%6===0)await new Promise(r=>setTimeout(r,0))
     }
    }
    const parts=[]
    if(zip&&Object.keys(entries).length){
      download(new Blob([zipSync(entries)],{type:'application/zip'}),items.length>1?'DualSub Studio.zip':items[0].name+'.subtitles.zip')
      parts.push('ZIP download started.')
    }
    if(saved)parts.push(saved+' saved next to the media.')
    if(unchanged)parts.push(unchanged+' already up to date.')
    if(access)parts.push('Folder access needed for '+access+' file'+(access===1?'':'s')+'.')
    if(skipped)parts.push(skipped+' unavailable pairs skipped.')
    if(errors.length)parts.push(errors[0])
    notify(parts.join(' '))
   }catch(e){notify(e.message)}finally{pack(false)}
 }
 async function authorize(){
   try{
    const pending=[]
    for(const j of jobs)if(j.original&&!await writable(await findParent(j.original)))pending.push(j)
    if(pending.length){
      const known=await findParent(pending[0].original)
      if(!known||!await writable(known,true))await folderPicker()
    }
    await saveJobs(jobs,settings,'save')
   }catch(e){if(e.name!=='AbortError')warn(e.message)}
 }
 function apply({offsets,...next},wavesOnly){
   // Background changes must never reselect tracks or write subtitle files.
   if(wavesOnly){
     if(next.motion!==settings.motion)configure(old=>({...old,motion:next.motion}))
     close()
     return
   }
   const list=jobs.map((j,i)=>selectTracks(i===current?{...j,offsets}:j,next.pairs))
   configure(next);setJobs(list);show(current,list,next.pairs);close()
   saveJobs(list,next)
 }
 async function load(files){
   if(busy||!files.length)return
   const list=Array.from(files),videos=list.filter(f=>mediaPattern.test(f.name)),srts=list.filter(f=>subPattern.test(f.name))
   warn('');notify('')
   if(srts.length+videos.length!==list.length)return warn('Choose supported media or SRT, WebVTT, ASS or SSA subtitles.')
   const belongs=(s,v)=>stem(v.name).toLowerCase()===stem(s.name).toLowerCase()
   if(videos.length>1&&srts.some(f=>videos.filter(v=>belongs(f,v)).length!==1))
     return warn('Match each subtitle filename to its media file or add subtitles separately to the selected episode.')
   const control=aborter.current=new AbortController()
   const queue=videos.length?videos:[null]
   const completed=jobs.slice(),start=completed.length,added=[]
   let focus=current,problems=[]
   update({index:1,total:queue.length,percent:0})
   try{
    for(const [index,video] of queue.entries()){
     const report=percent=>update({index:index+1,total:queue.length,percent,file:video?.name})
     report(0)
     const extras=queue.length===1?srts:srts.filter(f=>belongs(f,video))
     const incoming=[]
     try{
       if(video)incoming.push(...await readMedia(video,report,control.signal))
     }catch(err){
       if(control.signal.aborted)break
       problems.push(video.name+' — '+err.message)
       if(!extras.length)continue
     }
     for(const f of extras){
       try{incoming.push(await readSidecar(f))}
       catch(e){problems.push(f.name+' — '+e.message)}
     }
     if(control.signal.aborted)break
     if(!video&&!incoming.length)continue
     const combine=!video||(queue.length===1&&!source&&tracks.length&&!incoming.some(t=>t.source!=='srt'))
     if(video){
       try{
         const dir=await findParent(video)
         // Include matching single-language sidecars, never previously exported bilingual files.
         if(dir&&await dir.queryPermission({mode:'read'})==='granted'){
           const root=stem(video.name).toLowerCase()
           for await(const h of dir.values()){
             if(h.kind!=='file'||!subPattern.test(h.name)||!h.name.toLowerCase().startsWith(root+'.'))continue
             if(stem(h.name).toLowerCase()!==root||extras.some(f=>f.name===h.name))continue
             const tail=h.name.slice(root.length+1).replace(/\.[^.]+$/,'')
             if(/^[a-z]{2,3}-[a-z]{2,3}$/.test(tail)&&!/-[A-Z]{2}$/.test(tail))continue
             try{
               const external=await readSidecar(await h.getFile())
               if(external.code)incoming.push({...external,source:'neighbor'})
             }catch{}
           }
         }
       }catch{}
     }
     const all=[...(combine?tracks.filter(t=>!extras.some(f=>t.source==='srt'&&f.name===t.label)):[]),...incoming]
     const chosen={}
     if(combine)for(const k of keys)if(all.includes(sel[k])&&!incoming.some(t=>matches(t,k)))chosen[k]=sel[k]
     const next=selectTracks({
       name:video?distinctName(video.name,completed):name||stem(extras[0].name),
       source:video?.name||source,movie:video||movie,original:video||job.original,tracks:all,sel:chosen,
       offsets:combine?job.offsets:{},error:all.length?'':'No embedded text subtitles. Add matching subtitle files.'
     },pairs)
     if(combine&&jobs.length)completed[current]=next
     else{if(completed.length===start)focus=completed.length;completed.push(next)}
     added.push(next);report(100)
    }
    setJobs(completed);show(focus,completed)
    if(control.signal.aborted)problems.push('Stopped. Finished files are still available.')
    warn(problems.join(' • '))
    if(added.some(j=>j.tracks.length)&&(!pairs.length||added.every(j=>!countPairs(j))))open('settings')
    else if(!control.signal.aborted)await saveJobs(added,settings)
   }catch(e){setJobs(completed);warn(e.message||'Cannot open the selected files.')}
   finally{update(null)}
 }
 async function pick(){
   if(!canSave||!window.showOpenFilePicker){picker.current.click();return}
   try{await load(await chooseFiles(accept))}
   catch(e){if(e.name!=='AbortError')picker.current.click()}
 }
 async function folder(dirs){
   try{
     if(!dirs)dirs=[await folderPicker()]
     const control=aborter.current=new AbortController()
     update({index:1,total:1,percent:0,file:'Finding media files…'})
     const found=await scanFolders(dirs,mediaPattern,control.signal)
     if(!found.length){warn('No supported media in this folder.');return}
     setEntries(found);check(new Set(found.filter(e=>!/(?:^|[. _-])sample[.]/i.test(e.h.name))))
     open('folder')
   }catch(e){if(e.name!=='AbortError')warn(e.message)}
   finally{update(null)}
 }
 async function startFolder(){
   try{
     for(const dir of new Set([...checked].map(e=>e.dir)))if(!await writable(dir,true))throw Error('Allow folder access to save subtitles alongside your media.')
     const files=await openEntries(entries.filter(e=>checked.has(e)))
     close();setEntries([]);check(new Set());await load(files)
   }catch(e){close();warn(e.message)}
 }
 async function drop(e){
   e.preventDefault();setDrag(false)
   if(busy)return
   try{
     const {files,dirs}=await collectDrop(e.dataTransfer)
     if(dirs.length&&files.length)return warn('Drop folders or files separately.')
     if(dirs.length)await folder(dirs)
     else await load(files)
   }catch(e){warn(e.message)}
 }
 function assign(key,field){
   const value=field===''?null:tracks[+field],next={...sel,[key]:value}
   edit({sel:next})
   if(!usable({sel:next},pairs[pair]))setPair(Math.max(0,pairs.findIndex(p=>usable({sel:next},p))))
 }
 async function previewClip(){
   const control=previewAbort.current=new AbortController()
   const offset=Math.max(0,(active?.rows[0].start||0)/1000-.3)
   convert(true);warn('')
   try{
    const result=await inspect(movie,()=>{},control.signal,true,offset)
    setClip({file:result.clip,offset:Math.round(offset*1000)});setFailed(false)
   }catch(e){if(e.name!=='AbortError')warn(e.message)}finally{convert(false)}
 }
 return <div className={jobs.length?'app loaded':'app'} onDragOver={e=>{e.preventDefault();if(!busy)setDrag(true)}} onDragLeave={e=>{if(!e.relatedTarget)setDrag(false)}} onDrop={drop}>
  <WaveLayer motion={waveDraft||settings.motion}/>
  <header><div className="wrap flex items-center justify-between">
    <h1 className="brand"><img src={mark} alt=""/><span>DualSub <em>Studio</em></span></h1>
    <div className="tools">
      <span className="private" title="All processing stays on this device"><ShieldCheck size={18}/>Local processing</span>
      <button className="link guide" aria-label="How it works" onClick={()=>open('help')}><Question size={19}/><span>How it works</span></button>
      <button className="settingsToggle" disabled={busy} onClick={()=>open('settings')}><GearSix size={18}/>Settings</button>
    </div>
  </div></header>
  <main className="wrap">
    {batch&&progress===null&&<div className="queue">
     <div className="queueTitle"><Files size={20}/><b>{jobs.length} media files</b><span>{total} of {jobs.length*pairs.length} files ready</span></div>
     <div className="queueSelect">
      <button className="icon" aria-label="Previous episode" disabled={busy||!current} onClick={()=>show(current-1)}><CaretLeft size={17}/></button>
      <select aria-label="Episode" value={current} disabled={busy} onChange={e=>show(+e.target.value)}>
       {jobs.map((j,i)=><option key={i} value={i}>{i+1}. [{countPairs(j)}/{pairs.length}] {episodeTitle(j.name)}</option>)}
      </select>
      <button className="icon" aria-label="Next episode" disabled={busy||current===jobs.length-1} onClick={()=>show(current+1)}><CaretRight size={17}/></button>
      <button className="icon" aria-label="Remove episode" title="Remove from queue" disabled={busy} onClick={removeCurrent}><X size={17}/></button>
     </div>
    </div>}
    <div className="grid studio">
     <section className="inputs min-w-0">
      <div className="heading"><h2><Stack size={20}/>Source files</h2>{!!(tracks.length||movie)&&!busy&&<button className="link small" onClick={reset}><ArrowCounterClockwise/>Start over</button>}</div>
      <input hidden ref={picker} type="file" multiple accept={accept} onChange={e=>{load(e.target.files);e.target.value=''}}/>
      {progress?<div className="drop processing"><FileVideo size={36}/><b>{progress.total>1?'Episode '+progress.index+' of '+progress.total:'Reading subtitles'} · {progress.percent}%</b><span className="queueFile" title={progress.file}>{progress.file}</span><progress value={(progress.index-1)*100+progress.percent} max={progress.total*100}/><button className="link" onClick={()=>aborter.current.abort()}>Cancel</button></div>:
       !jobs.length?<div className={'drop '+(drag?'drag':'')} onClick={pick}>
        <div className="art" aria-hidden="true"><i><MusicNotes size={23} weight="duotone"/></i><i><FileText size={23} weight="duotone"/></i><i><FilmStrip size={30} weight="duotone"/></i></div>
        <b>{drag?'Release to add your files':'Drop files here'}</b>
        <span>Video, audio or subtitle files</span>
        <div className="importButtons"><button className="browse" onClick={e=>{e.stopPropagation();pick()}}>Browse files</button>
        {canSave&&<button className="browse highlighted" onClick={e=>{e.stopPropagation();folder()}}><FolderOpen size={18}/>Open folder</button>}</div>
       </div>:<div className={'tracks '+(drag?'drag':'')}>
        <div className="flex items-center gap-2 mb-3">{source?<FileVideo size={20}/>:<Files size={20}/>}<b className="truncate flex-1" title={source}>{source?episodeTitle(source):tracks.length+' subtitle files'}</b>
        {canSave&&<button className="icon" title="Open folder" aria-label="Open folder" onClick={()=>folder()}><FolderOpen size={18}/></button>}<button className="link small" onClick={pick}><Plus/>Add files</button></div>
        <div className="trackList">{keys.map(k=><label key={k} className="track"><span>{display(k)}</span>
         <select title={sel[k]?.label} aria-label={display(k)+' track'} value={sel[k]?tracks.indexOf(sel[k]):''} onChange={e=>assign(k,e.target.value)}>
          <option value="">Select track…</option>
          {[...tracks].sort((a,b)=>Number(matches(b,k))-Number(matches(a,k))).map(t=><option key={tracks.indexOf(t)} value={tracks.indexOf(t)}>{t.source==='srt'&&t.label.length>30?t.label.slice(0,8)+'…'+t.label.slice(-18):t.label} · {t.cues.length} cues</option>)}
         </select></label>)}</div>
         <p className="hint">{drag?'Release to add files':!pairs.length?'Select languages in Settings.':ready===pairs.length?'All selected pairs are available.':'Check missing or duplicate tracks, or add subtitles.'}</p>
       </div>}
      {(error||job.error)&&<div className="error" role="alert"><WarningCircle size={20}/>{error||job.error}</div>}
      <section className="pairSection"><div className="heading"><h2><Translate size={20}/>Language pairs</h2>
      {!!pairs.length&&<button className="link small" onClick={()=>open('settings')} disabled={busy}><SlidersHorizontal/>Edit pairs</button>}</div>
      {!pairs.length&&<button className="noPairs" onClick={()=>open('settings')} disabled={busy}><span><Plus size={19}/></span><b>Choose language pairs</b><CaretRight size={16}/></button>}<div className="pairs">
       {pairs.map((p,i)=><div key={i} className={'pair '+(pair===i?'selected':'')}>
        <button className="pairChoice" aria-pressed={pair===i} onClick={()=>setPair(i)}>
         <span className="radio"/><span>{display(p[0])} <span className="plus">+</span> {display(p[1])}</span>
         {usable(job,p)&&<Check weight="bold" size={16}/>}
        </button>
        <button className="icon save" disabled={busy||!usable(job,p)} aria-label={'Download '+label(p)} title={'Download '+label(p)} onClick={()=>{const item=makeOutput(job,settings,p);if(item)download(new Blob([item.data]),item.filename)}}><DownloadSimple size={19}/></button>
       </div>)}
      </div>
      {pairs.length>0&&jobs.length>0&&<p className="hint pairCount">{ready} of {pairs.length} ready</p>}
      </section>
      <section className="delivery">
        <div className="heading"><h2><ArrowLineDown size={20}/>Output</h2></div>
        <div className="prefRow"><span>Subtitle format</span><div className="seg">{['ass','srt'].map(f=><button key={f} aria-pressed={options.format===f} onClick={()=>change({format:f})}>{f.toUpperCase()}</button>)}</div></div>
        {canSave&&<label className="prefRow"><span>Auto-save beside media</span><input type="checkbox" className="toggle" role="switch" checked={settings.auto} onChange={e=>change({auto:e.target.checked})}/></label>}
        {options.format==='srt'&&<p className="hint">Some players ignore SRT colors.</p>}
      </section>
     </section>
     <section className="min-w-0 preview">
       <div className="heading"><h2><MonitorPlay size={20}/>Preview</h2><div className="flex items-center gap-4">
        <input ref={videoPicker} type="file" hidden accept={accept.split(',').slice(0,-4).join(',')} onChange={e=>{if(e.target.files[0])attach(e.target.files[0]);e.target.value=''}}/>
        {(tracks.length>0||movie)&&<button className="link small" onClick={()=>videoPicker.current.click()} title={movie?.name||'Use a different file for preview only'}><FileVideo/>{movie?'Change media':'Add media'}</button>}

       </div></div>
       {movie&&!failed?<Movie key={current+'-'+(clip?'clip':'original')} file={clip?.file||movie} offset={clip?.offset||0} output={active} pair={pairs[pair]||[]} options={options} onFail={()=>setFailed(true)}/>:
        <Preview key={pair+'-'+name} output={active} pair={pairs[pair]||[]} options={options} textOnly={!!(tracks.length||failed)}/>}
       {movie&&<div className="previewTools"><span className="hint">{failed?'Preview unavailable':''}</span>
         {clip?<button className="link small" onClick={()=>{setClip(null);setFailed(false)}}>Back to original</button>:
          <button className="link small" onClick={()=>converting?previewAbort.current.abort():previewClip()} disabled={busy&&!converting}>{converting?'Cancel conversion':failed?'Create a compatible 24-second preview':'Playback issues? Convert a short preview'}</button>}
       </div>}

       <div className="stylebar">
        <div className="styleHeading"><TextAa size={20}/><span>Appearance</span></div>
        <div className="colorTools">
          {['Top','Bottom'].map((title,i)=><React.Fragment key={title}>
            {i===1&&<button className="icon swap" title="Swap colors" aria-label="Swap colors" onClick={()=>change({colors:[...options.colors].reverse()})}><Swap size={17}/></button>}
            <label className="color" style={{"--swatch":options.colors[i]}}><input type="color" value={options.colors[i]} aria-label={title+' color'} onChange={e=>{const colors=[...options.colors];colors[i]=e.target.value;change({colors})}}/><span>{title} line</span></label>
          </React.Fragment>)}
        </div>
        <label className="sizePicker"><select aria-label="Preview text size" title="ASS text size" disabled={options.format!=='ass'} value={options.size} onChange={e=>change({size:+e.target.value})}><option value="0.85">Small</option><option value="1">Standard</option><option value="1.15">Large</option></select><CaretDown size={13}/></label>
       </div>
     </section>
    </div>
    <footer>
      <div className="summary">
       <span className="statusIcon">{total?<CheckCircle weight="duotone" size={23}/>:<Subtitles size={23} weight="duotone"/>}</span>
       <div><b>{busy?progress?'Reading files…':converting?'Converting preview…':'Preparing files…':!jobs.length?'Ready to import':total?total+' subtitle '+(total===1?'file':'files')+' ready':'Waiting for language pairs'}</b>
       <p className="foot" role="status">{note||(canSave&&(!jobs.length||hasMedia)?settings.auto?'Open a folder to save automatically. Existing files are kept.':'Automatic saving is off.':'Download all available pairs as a ZIP file.')}</p>
       </div>
      </div>
       {hasMedia&&canSave?<div className="saveRow">
        <button className="primary" disabled={!total||busy} onClick={authorize}><FolderOpen size={20}/>{packing?'Saving…':'Save beside media'}</button>
        <button className="browse" disabled={!total||busy} onClick={()=>saveJobs(jobs,settings,'zip')}><FileZip size={19}/>ZIP</button>
       </div>:<button className="primary" disabled={!total||busy} onClick={()=>saveJobs(jobs,settings,'zip')}><DownloadSimple size={19}/>{packing?'Preparing ZIP…':'Download subtitles'}</button>}
    </footer>
  </main>
  {modal==='help'&&<Modal title="How it works" close={close}><div className="help">
    <h3>1. Choose media</h3><p>Open a folder in Chrome or Edge on desktop and grant write access. Select files from the folder or its subfolders. Matching external subtitle files are included when available. You can also drop files, then use Save beside media to authorize their parent folder.</p>
    <h3>2. Select your languages</h3><p>Use Settings to select languages, swap the top and bottom lines or remove pairs. Settings are remembered in this browser. Check the detected tracks for each episode, especially if a language has multiple versions.</p>
    <p>For external subtitles use a language code, such as movie.fr.srt or movie.es.vtt. A file without text tracks needs separate subtitles. DualSub Studio does not translate audio or read image subtitles.</p>
    <h3>3. Save your subtitles</h3><p>Automatic saving creates one file per available pair next to the original media. Identical results are skipped. Changed results get numbered copies. ZIP and individual downloads are always optional. Track and timing choices apply to the selected file.</p>
    <p>Playback varies by codec. Try a short converted preview if the browser cannot play your file. All processing stays on your device.</p>
  <p>DualSub Studio v{__VERSION__} · GPL-2.0-or-later</p>
  </div></Modal>}
  {modal==='settings'&&<Modal title="Settings" close={close}><Settings jobs={jobs} options={options} apply={apply} close={close} motion={waveDraft||settings.motion} previewWaves={previewWaves}/></Modal>}
  {modal==='folder'&&<Modal title="Choose media" close={close}>
   <p className="hint">Select files from this folder and its subfolders. Sample clips start unchecked.</p>
   <div className="flex justify-between my-3"><button className="link small" onClick={()=>check(new Set(entries))}>Select all</button><button className="link small" onClick={()=>check(new Set())}>Clear all</button></div>
   <div className="fileList">{entries.map((e,i)=><label key={i}><input type="checkbox" checked={checked.has(e)} onChange={()=>{const n=new Set(checked);if(n.has(e))n.delete(e);else n.add(e);check(n)}}/>{e.path}</label>)}</div>
   <div className="modalActions"><button className="link" onClick={close}>Cancel</button><button className="browse" disabled={!checked.size} onClick={startFolder}>Open selected ({checked.size})</button></div>
  </Modal>}
 </div>
}
createRoot(document.getElementById('root')).render(<App/>)