self.onmessage=async({data:{file,wasm,preview,offset}})=>{
 try{
   const core=await createFFmpegCore({wasmBinary:wasm,locateFile:p=>p})
   const fs=core.FS
   fs.mkdir('/media')
   fs.mount(fs.filesystems.WORKERFS,{files:[file]},'/media')
   const path='/media/'+file.name
   const logs=[]
   core.setLogger(({message})=>{if(message&&logs.length<10)logs.push(message)})
   core.setProgress(e=>{if(e.progress>=0&&e.progress<=1)postMessage({progress:Math.round(e.progress*100)})})
   core.ffprobe('-v','error','-show_entries','stream=index,codec_type,codec_name:stream_tags=language,title:stream_disposition=forced,hearing_impaired:format=duration','-of','json','-o','/meta.json',path)
   const meta=JSON.parse(fs.readFile('/meta.json',{encoding:'utf8'}))
   const streams=meta.streams||[]
   if(!streams.length)throw Error('No readable media streams found.')
   const video=streams.some(s=>s.codec_type==='video')
   const audio=streams.find(s=>s.codec_type==='audio')
   const result={video,audio:audio?.codec_name,tracks:[],duration:Number(meta.format?.duration)}
   if(preview){
     const isAudio=!video||preview==='audio'
     const output=isAudio?'audio.mp3':'video.mp4'
     core.reset()
     const args=['-v','error','-ss',String(offset||0),'-i',path,'-sn','-dn','-t','24']
     if(isAudio)args.push('-vn','-c:a','libmp3lame','-b:a','160k')
     else args.push('-vf','scale=854:-2','-pix_fmt','yuv420p','-c:v','libx264','-preset','ultrafast','-crf','25','-c:a','aac')
     args.push('-ac','2','-ar','48000',output)
     core.exec(...args)
     const data=fs.readFile(output)
     if(!data.length)throw Error('This format cannot be previewed.')
     result.clip=new File([data],output,{type:isAudio?'audio/mpeg':'video/mp4'})
   }else{
     const subs=streams.filter(s=>s.codec_type==='subtitle'&&/^(subrip|srt|text|mov_text|webvtt|ass|ssa|microdvd|sami|realtext|subviewer|mpl2|jacosub|vplayer|pjs|stl|subviewer1|aqtitle|ttml)$/.test(s.codec_name))
     if(subs.length){
       core.reset()
       core.exec('-v','error','-i',path,...subs.flatMap(s=>['-map','0:'+s.index,'-c:s','srt',s.index+'.srt']))
       for(const sub of subs){
         try{
           const text=fs.readFile(sub.index+'.srt',{encoding:'utf8'})
           if(text.trim())result.tracks.push({...sub,text})
         }catch{}
       }
     }
   }
   postMessage({result})
 }catch(e){postMessage({error:e.message||'Unable to read this media file.'})}
}