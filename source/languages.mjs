import {iso6392} from 'iso-639-2'

const aliases=new Map(),catalog=new Map()
const intl=new Intl.DisplayNames(['en'],{type:'language',fallback:'none'})
const normal=value=>value.trim().toLowerCase()
export function validCode(value){
 return typeof value==='string' && /^[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,3}$/.test(value)
}
for(const item of iso6392){
 const code=item.iso6391||item.iso6392T||item.iso6392B
 if(!validCode(code)||code.includes('-')||['und','zxx','mis','mul'].includes(code))continue
 const name=intl.of(code)||item.name.split(';')[0]
 catalog.set(code,name)
 for(const alt of [name,item.iso6392B,item.iso6392T,item.iso6391,...item.name.split(';')])if(alt)aliases.set(normal(alt),code)
 try{
   const native=new Intl.DisplayNames([code],{type:'language',fallback:'none'}).of(code)
   if(native&&!aliases.has(normal(native)))aliases.set(normal(native),code)
 }catch{}
}
for(const [alias,code] of Object.entries({chn:'zh',chs:'zh-hans',cht:'zh-hant',cmn:'zh',jp:'ja',kr:'ko',gr:'el',brasil:'pt-br',brazilian:'pt-br',latam:'es-419',klingon:'tlh'}))aliases.set(alias,code)
export function display(code){
 if(catalog.has(code))return catalog.get(code)
 try{return intl.of(code)||code.toUpperCase()}catch{return code}
}
export const label=p=>p.map(display).join(' + ')
export function codesIn(pairs){return [...new Set(pairs.flat())]}
export function savedPairs(value){
 if(!Array.isArray(value))return []
 const seen=new Set()
 return value.filter(p=>{
   if(!Array.isArray(p)||p.length!==2||!p.every(validCode)||p[0]===p[1]||seen.has(p.join('|')))return false
   seen.add(p.join('|'));return true
 })
}
const order=(a,b)=>display(a).localeCompare(display(b),'en')
export function available(jobs,selected){
 const detected=new Set(),variants=new Set()
 for(const job of jobs)for(const t of job.tracks){
   if(t.code)detected.add(t.code)
   if(t.variant&&t.variant!==t.code)variants.add(t.variant)
 }
 const all=new Set([...catalog.keys(),...selected,...variants,...detected])
 return {detected:[...detected].sort(order),variants:[...variants].sort(order),all:[...all].sort(order)}
}
function fileInfo(file){
 const title=file.replace(/\.(?:srt|vtt|ass|ssa)$/i,'').replace(/([. _-](cc|sdh|forced|hoh|default|full|hearing.impaired))+$/i,'')
 const match=title.match(/(?:^|[. _-])([a-z]{2,3})[-_]([a-z]{4}(?:[-_](?:[a-z]{2}|\d{3}))?|[a-z]{2}|\d{3})$/i)
 if(match&&aliases.has(normal(match[1]))){
   const code=aliases.get(normal(match[1]))+'-'+normal(match[2]).replace('_','-')
   if(validCode(code))return {tag:code,base:title.slice(0,match.index)}
 }
 const tail=title.match(/(?:^|[. _\-(\[])([^. _()\[\]-]+)[\])]?$|$/)
 const tag=aliases.get(normal(tail[1]||''))
 return {tag,base:tag?title.slice(0,tail.index):title}
}
export function stem(name){
 if(!/\.(srt|vtt|ass|ssa)$/i.test(name))return name.replace(/\.[^.]+$/,'')
 return fileInfo(name).base||'DualSub Studio'
}
export function identify(t){
 const raw=normal(t.lang||'').replaceAll('_','-')
 let tag=t.source==='srt'?fileInfo(t.name).tag:raw
 if(t.source!=='srt'&&(!tag||['und','mis','mul','zxx'].includes(tag))){
   const words=normal(t.name).replace(/[\[\]()]/g,' ').split(/\s+/)
   tag=aliases.get(normal(t.name))||words.map(w=>aliases.get(w)).find(Boolean)
 }
 if(validCode(tag)){
   const [base,...extra]=tag.split('-')
   t.code=aliases.get(base)||base
   t.variant=[t.code,...extra].join('-')
 }
 t.cc=t.cc||/(?:^|[ ._\[(\-])(cc|sdh|hoh|hearing impaired)(?:$|[ ._\])\-])/i.test(t.name)
 t.forced=t.forced||/forced/i.test(t.name)
 return t
}
export function matches(t,key){return t.code===key||t.variant===key||t.variant?.startsWith(key+'-')}
export function choose(list,key){
 const options=list.filter(t=>matches(t,key))
 const longest=Math.max(0,...options.map(t=>t.cues.length))
 const score=t=>(t.forced?-40:0)+(t.cc?-6:0)+(t.cues.length<longest*.38?-15:0)+(t.source==='srt'?3:0)
 return options.sort((a,b)=>score(b)-score(a))[0]
}