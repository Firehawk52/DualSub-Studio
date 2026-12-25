// Files are linked to a browser-granted directory, never inferred from filenames alone.
export const parents=new WeakMap()
const roots=new Set(),handles=new WeakMap()
export const canSave=typeof window.showDirectoryPicker==='function'
export async function folderPicker(){
 const root=await window.showDirectoryPicker({mode:'readwrite',id:'dualsub-media'})
 roots.add(root)
 return root
}
export function collectDrop(transfer){
 const files=Array.from(transfer.files)
 const tasks=Array.from(transfer.items||[]).filter(i=>i.kind==='file').map(i=>i.getAsFileSystemHandle?.()?.catch(()=>null))
 return Promise.all(tasks).then(async results=>{
   const dirs=[],selected=[]
   for(const [i,h] of results.entries()){
     if(h?.kind==='directory'){dirs.push(h);roots.add(h)}
     else if(files[i]){
       if(h)handles.set(files[i],h)
       selected.push(files[i])
     }
   }
   return {dirs,files:results.length?selected:files}
 })
}
export async function chooseFiles(accept){
 const picked=await window.showOpenFilePicker({multiple:true,types:[{description:'Media and subtitles',accept:{'application/octet-stream':accept.split(',')}}]})
 return Promise.all(picked.map(async h=>{const file=await h.getFile();handles.set(file,h);return file}))
}
export async function scanFolders(dirs,pattern,signal){
 const found=[]
 async function visit(root,prefix){
   for await (const h of root.values()){
     if(signal.aborted)throw new DOMException('Stopped','AbortError')
     if(h.name.startsWith('.')||h.name==='$RECYCLE.BIN'||h.name==='System Volume Information')continue
     if(h.kind==='directory')await visit(h,prefix+h.name+'/')
     else if(pattern.test(h.name))found.push({path:prefix+h.name,dir:root,h})
   }
 }
 for(const root of dirs)await visit(root,root.name+'/')
 return found.sort((a,b)=>a.path.localeCompare(b.path,'en',{numeric:true}))
}
export async function openEntries(entries){
 return Promise.all(entries.map(async e=>{
   const file=await e.h.getFile()
   parents.set(file,e.dir);handles.set(file,e.h)
   return file
 }))
}
export async function findParent(file){
 if(!file)return
 const known=parents.get(file)
 if(known)return known
 for(const root of roots){
   try{
     const handle=handles.get(file)
     if(!handle)continue
     const path=await root.resolve(handle)
     if(!path?.length)continue
     let dir=root
     for(const part of path.slice(0,-1))dir=await dir.getDirectoryHandle(part)
     parents.set(file,dir)
     return dir
   }catch{}
 }
}
export async function writable(dir,request=false){
 if(!dir)return false
 const mode={mode:'readwrite'}
 return await dir.queryPermission(mode)==='granted'||(request&&await dir.requestPermission(mode)==='granted')
}
export async function writeSidecar(dir,source,suffix,data){
 if(!/^\.[a-z0-9-]+\.(ass|srt)$/.test(suffix))throw Error('Invalid output format.')
 const input=await dir.getFileHandle(source.name)
 if(handles.has(source)&&!await input.isSameEntry(handles.get(source)))throw Error('Source file has moved.')
 const check=await input.getFile()
 if(source.size!==check.size||source.lastModified!==check.lastModified)throw Error('Source file changed. Reload it first.')
 const base=source.name.replace(/\.[^.]+$/,'')
 const bytes=new TextEncoder().encode(data)
 for(let n=1;n<10000;n++){
   const name=base+(n>1?' ('+n+')':'')+suffix
   let file
   try{file=await dir.getFileHandle(name)}
   catch(e){if(e.name!=='NotFoundError')throw e}
   if(file){
     const existing=await file.getFile()
     if(existing.size===bytes.length){
       const prior=new Uint8Array(await existing.arrayBuffer())
       if(prior.every((b,i)=>b===bytes[i]))return 'unchanged'
     }
     continue
   }
   const handle=await dir.getFileHandle(name,{create:true})
   if((await handle.getFile()).size)continue
   const stream=await handle.createWritable({mode:'exclusive'})
   try{await stream.write(bytes);await stream.close()}
   catch(err){await stream.abort().catch(()=>{});throw err}
   return 'saved'
 }
 throw Error('Too many files with the same name.')
}