const pad = n => String(n).padStart(2,'0')
export function clock(t, ass=false, brief=false) {
  const scale=ass?100:1000, v=Math.round(t*scale/1000)
  const h=Math.floor(v/scale/3600), m=Math.floor(v/scale/60)%60, s=Math.floor(v/scale)%60
  return [ass?h:pad(h),pad(m),pad(s)].join(':')+(brief?'':(ass?'.':',')+String(v%scale).padStart(ass?2:3,'0'))
}
function ms(str) {
  const [h,m,s,f]=str.split(/[:,.]/)
  if (+m>59 || +s>59) throw Error('Invalid timestamp '+str)
  return ((+h*60 + +m)*60 + +s)*1000 + +f.padEnd(3,'0')
}
export function decode(buffer) {
  const [x,y]=new Uint8Array(buffer)
  const enc=x===255&&y===254?'utf-16le':x===254&&y===255?'utf-16be':'utf-8'
  try {return new TextDecoder(enc,{fatal:true}).decode(buffer)}
  catch {throw Error('Save the file as UTF-8 and try again.')}
}
export const plain = text=>text.replace(/<\/?[ibu]>/gi,'')
export function parse(str) {
  const cues=[]
  const pattern=/^(\d{1,4}:\d\d:\d\d[.,]\d{1,3})\s*-->\s*(\d{1,4}:\d\d:\d\d[.,]\d{1,3})(?:[ \t].*)?$/
  const lines=str.replace(/\r\n?/g,'\n').trim().split('\n').map(l=>l.trim())
  for(let i=0;i<lines.length;) {
    if (!lines[i]) {i++;continue}
    if (/^\d+$/.test(lines[i])) i++
    const match=pattern.exec(lines[i])
    if (!match) throw Error('Expected an SRT timestamp near line '+(i+1)+'.')
    const start=ms(match[1]), end=ms(match[2])
    if(end<=start) throw Error('Check the end time on line '+(i+1)+'.')
    const content=[]
    for(i++; i<lines.length && lines[i] && !pattern.test(lines[i]); i++) {
      if (/^\d+$/.test(lines[i])&&pattern.test(lines[i+1])) break
      content.push(lines[i])
    }
    const raw=content.join('\n')
    const text=raw.replace(/\{\\[^}]*\}/g,'').replace(/<\/?font\b[^>]*>/gi,'').replace(/<br\s*\/?>/gi,'\n').trim()
    if (!plain(text).trim()) throw Error('Empty subtitle at '+match[1]+'.')
    cues.push({start,end,text,top:/\{\\an8\}/.test(raw)})
  }
  if(!cues.length) throw Error('This file has no subtitles.')
  return cues.sort((a,b)=>a.start-b.start)
}

// Use source pauses and punctuation only if the duration ratio is plausible.
function splitSentence(v,many){
  const mid=(many[0].end+many[1].start)/2
  const ratio=(mid-v.start)/(v.end-v.start)
  let best=.32,parts=[]
  const wrap=/^<i>[^<>]*<\/i>$/i.test(v.text)
  const raw=wrap?v.text.slice(3,-4):v.text
  for(const match of raw.matchAll(/(?<=[。！？])\s*|(?<=[!?\.])\s+|\n(?=- )/gu)){
    const left=raw.substring(0,match.index).trim(),right=raw.substring(match.index+match[0].length).trim()
    if(!left||!right||/\b(Mr|Ms|Mrs|Dr|Prof|St|hr|fru|fr|bl|f\.eks|m\.fl)\.$/i.test(left)||/\.{2,}$/.test(left))continue
    if([left,right].some(t=>/<[ibu]>/i.test(t)!==/<\/[ibu]>/i.test(t)))continue
    const diff=Math.abs(plain(left).length/plain(raw).length-ratio)
    if(diff<best){best=diff;parts=wrap?['<i>'+left+'</i>','<i>'+right+'</i>']:[left,right]}
  }
  return parts
}

// Find groups of cues with the strongest time overlap, including one-to-many translations.
function align(tracks) {
  if(tracks.some(arr=>arr.some((v,i)=>i && arr[i-1].end>v.start))) return
  const [a,b]=tracks
  const best=new Map()
  function link(x,y,overlap) {
    if(overlap>=Math.min(480,(x.end-x.start)*.42) && overlap>(best.get(x)?.overlap||0))
      best.set(x,{other:y,overlap})
  }
  let i=0,j=0
  while(i<a.length&&j<b.length){
    const x=a[i],y=b[j],d=Math.min(x.end,y.end)-Math.max(x.start,y.start)
    link(x,y,d); link(y,x,d)
    if(x.end<=y.end)i++
    if(y.end<=x.end)j++
  }
  const groups=[]
  const edges=Array.from(best,([x,{other:y}])=>x.track?[y,x]:[x,y]).sort(([x,y],[p,q])=>x.start-p.start||y.start-q.start)
  for(const [x,y] of edges) {
    let g=groups.at(-1)
    if(!g||(!g[0].has(x)&&!g[1].has(y))) {g=[new Set(),new Set()];groups.push(g)}
    g[0].add(x);g[1].add(y)
  }
  const blocks=[]
  for(const group of groups){
    const [xs,ys]=group.map(set=>[...set])
    if(xs.length===ys.length) xs.forEach((v,k)=>blocks.push([[v],[ys[k]]]))
    else if(Math.max(xs.length,ys.length)<=4) {
      // Split only at explicit speaker changes or complete sentence boundaries.
      const one=xs.length===1?xs:ys.length===1?ys:null, many=one===xs?ys:xs
      if(one && many.length===2){
        const v=one[0], pieces=splitSentence(v,many)
        if(pieces.length===2){
          const mid=Math.round((many[0].end+many[1].start)/2)
          if(mid-v.start>=500 && v.end-mid>=500){
            const second={...v,start:mid,text:pieces[1]}
            v.end=mid;v.text=pieces[0]
            tracks[v.track].splice(tracks[v.track].indexOf(v)+1,0,second)
            one.push(second)
            blocks.push([[xs[0]],[ys[0]]],[[xs[1]],[ys[1]]])
            continue
          }
        }
      }
      blocks.push([xs,ys])
    }
  }
  // Match outer boundaries only. Keep the individual changes within a longer translation.
  const assigned=new Set(blocks.flat(2))
  for(const v of [...a,...b]) if(!assigned.has(v)) blocks.push([[v],[v]])
  const spans=blocks.map(([xs,ys])=>({xs,ys,start:Math.min(xs[0].start,ys[0].start),end:Math.max(xs.at(-1).end,ys.at(-1).end)})).sort((p,q)=>p.start-q.start)
  for(let k=1;k<spans.length;k++){
    const p=spans[k-1],q=spans[k]
    if(p.end>q.start) p.end=q.start=Math.round((p.end+q.start)/2)
  }
  for(const {xs,ys,start,end} of spans){
    if(end-start<100||[xs,ys].some(arr=>arr[0].end<=start||arr.at(-1).start>=end)) continue
    for(const arr of [xs,ys]){
      arr[0].start=start;arr.at(-1).end=end
      for(let k=1;k<arr.length;k++)arr[k-1].end=arr[k].start=Math.round((arr[k-1].end+arr[k].start)/2)
    }
  }
}

export function merge(files, offset=0, sync=true) {
  const tracks=files.map((arr,track)=>arr.map((v,id)=>{
    const shift=track?offset:0
    return {...v,track,id,start:Math.max(0,v.start+shift),end:v.end+shift}
  }).filter(v=>v.end>0))
  if(sync){
    // If a track contains simultaneous cues, leave it intact and use the exact event timeline.
    for(const track of tracks)for(let i=1;i<track.length;i++){
      const prev=track[i-1],curr=track[i]
      if(prev.end>curr.start && prev.end-curr.start<100 && curr.start-prev.start>=150)
        prev.end=curr.start
    }
    align(tracks)
  }
  const events=[]
  for(const arr of tracks)arr.forEach(v=>{
    const end=v.end
    events.push({time:v.start,v,on:true},{time:end,v,on:false})
  })
  events.sort((a,b)=>a.time-b.time)
  const active=[new Set(),new Set()], rows=[]
  let start=0
  for(const {time,v,on} of events){
    if(time>start && (active[0].size||active[1].size)){
      rows.push({ids:active.map(set=>[...set].map(c=>c.id)),start,end:time,top:active.some(set=>[...set].some(item=>item.top)),
        lines:active.map(set=>[...set].map(cue=>cue.text).join('\n'))})
    }
    if(on)active[v.track].add(v)
    else active[v.track].delete(v)
    start=time
  }
  return rows
}

const bgr = c=> '&H00'+c.slice(5,7)+c.slice(3,5)+c.slice(1,3)
function assText(text) {
  return text.replace(/\\/g,'\\\u200B').replace(/{/g,'\\{').replace(/}/g,'\\}')
    .replace(/<(\/?)([ibu])>/gi,(_,end,tag)=>'{\\'+tag.toLowerCase()+(end?'0':'1')+'}')
    .replace(/\n/g,'\\N')
}
export function compact(text) {
  return text.replace(/ *\n */g,' ').replace(/ {2,}/g,' ')
}
export function lineSize(text,base) {
  // Estimate full-width and Latin advances in script units, with room for outlines.
  let units=0
  for (const c of plain(text)) units+=/[\u2e80-\u9fff\uf900-\uffff]/u.test(c)?1:/[ilI.,'!:; ]/.test(c)?.28:/[mwMW@]/.test(c)?.85:/[A-Z]/.test(c)?.68:.55
  return Math.max(Math.round(base*.78),Math.min(base,Math.floor(1660/Math.max(1,units))))
}
export function render(rows,colors,format,size=1,pair=[]) {
  if(format==='srt')return '\uFEFF'+rows.map(({start,end,lines,top},i)=>{
    const text=lines.map((l,k)=>l?'<font color="'+colors[k]+'">'+l+'</font>':'').filter(Boolean).join('\n')
    return [i+1,clock(start)+' --> '+clock(end),(top?'{\\an8}':'')+text,''].join('\n')
  }).join('\n').replace(/\n/g,'\r\n')
  const fonts=colors.map((_,k)=>{
    const code=pair[k]||''
    if(/^ja\b/.test(code))return 'Yu Gothic'
    if(/^ko\b/.test(code))return 'Malgun Gothic'
    if(/^zh-(hans|cn|sg)\b/.test(code))return 'Microsoft YaHei'
    if(/^zh\b/.test(code)||rows.some(row=>/[\u3400-\u9fff]/u.test(row.lines[k])))return 'Microsoft JhengHei'
    return 'Arial'
  })
  const sizes=fonts.map(f=>Math.round((f==='Arial'?48:53)*size))
  const styles=colors.map((c,k)=>'Style: Line'+k+','+fonts[k]+','+sizes[k]+','+bgr(c)+',&H000000FF,&H00101010,&H80000000,-1,0,0,0,100,100,0,0,1,2.6,1,2,70,70,46,1')
  const header=['[Script Info]','Title: DualSub Studio','ScriptType: v4.00+','PlayResX: 1920','PlayResY: 1080','WrapStyle: 0','ScaledBorderAndShadow: yes','YCbCr Matrix: TV.709','','[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',...styles,'','[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text']
  for(const {start,end,lines,top} of rows){
    if(clock(start,true)===clock(end,true))continue
    const text=lines.map((l,k)=>l?'{\\rLine'+k+'\\fs'+lineSize(l,sizes[k])+'}'+assText(l):'').filter(Boolean).join('\\N')
    header.push('Dialogue: 0,'+clock(start,true)+','+clock(end,true)+',Line0,,0,0,0,,'+(top?'{\\an8}':'')+text)
  }
  return '\uFEFF'+header.join('\r\n')+'\r\n'
}