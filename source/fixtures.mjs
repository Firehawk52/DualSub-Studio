import {execFileSync} from 'node:child_process'
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'

// Generate tiny test clips locally. No external media or user files are needed.
for(const dir of ['qa/one','qa/two'])mkdirSync(dir,{recursive:true})
const lines={
 fr:['Bonjour, comment allez-vous ?','Très bien.'],
 es:['Hola, ¿cómo estás?','Muy bien.'],
 de:['Guten Tag, wie geht es dir?','Sehr gut.']
}
for(const [lang,[first,second]] of Object.entries(lines)){
 const file='qa/clip.'+lang+'.srt'
 if(!existsSync(file))writeFileSync(file,'1\n00:00:00,300 --> 00:00:02,450\n'+first+'\n\n2\n00:00:02,500 --> 00:00:04,800\n'+second+'\n')
}
function create(file,...args){
 if(!existsSync('qa/'+file))execFileSync('ffmpeg',['-nostdin','-v','error','-n',...args,'qa/'+file],{stdio:'inherit'})
}
const audio=['-f','lavfi','-i','sine=frequency=440:duration=5']
const video=['-f','lavfi','-i','color=c=0x14344b:s=320x180:r=24:d=5',...audio]
const tracks=['-i','qa/clip.fr.srt','-i','qa/clip.es.srt','-i','qa/clip.de.srt',
 '-map','0:v','-map','1:a','-map','2:s','-map','3:s','-map','4:s',
 '-metadata:s:s:0','language=fra','-metadata:s:s:1','language=spa','-metadata:s:s:2','language=deu']
for(const file of ['one/clip.mp4','two/clip.mkv','clip.mov','clip.webm']){
 const web=file.endsWith('.webm')
 create(file,...video,...tracks,'-c:v',web?'libvpx-vp9':'libx264','-c:a',web?'libopus':'aac',
   '-c:s',web?'webvtt':file.endsWith('.mkv')?'srt':'mov_text')
}
create('clip.avi',...video,'-c:v','mpeg4','-c:a','mp3')
for(const ext of ['wav','flac','ogg','m4a','aac','wma','opus','mp3'])create('clip.'+ext,...audio)
create('clip.fr.vtt','-i','qa/clip.fr.srt')
create('clip.de.ass','-i','qa/clip.de.srt')
