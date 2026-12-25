import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
const server=http.createServer((req,res)=>{res.setHeader('content-type','text/html');res.end(fs.readFileSync('../DualSub Studio.html'))})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage()
const click=name=>page.getByRole('button',{name,exact:true}).click()
page.setDefaultTimeout(9000)
page.on('pageerror',e=>console.log(e.message))
try{
 await page.goto('http://127.0.0.1:'+server.address().port)
 const files=await Promise.all(['one/clip.mp4','two/clip.mkv'].map(p=>fs.readFileSync('qa/'+p).toString('base64')))
 await page.evaluate(async files=>{
   const root=await navigator.storage.getDirectory()
   for(let i=0;i<2;i++){
    const child=await root.getDirectoryHandle('set'+i,{create:true})
    const write=async(n,v)=>{const s=await(await child.getFileHandle(n,{create:true})).createWritable();await s.write(v);await s.close()}
    await write('clip.'+(i?'mkv':'mp4'),Uint8Array.from(atob(files[i]),ch=>ch.charCodeAt(0)))
    if(!i)await write('clip.fr-es.ass','existing subtitle file')
   }
   window.showDirectoryPicker=async()=>root
 },files)
 await click('Open folder')
 await click('Open selected (2)')
 for(const lang of ['French','Spanish','German'])await click('Add '+lang)
 await click('Apply & save')
 await page.getByText('6 saved next to the media.').waitFor()
 const read=()=>page.evaluate(async()=>{
   const r=await navigator.storage.getDirectory(),out={}
   for await (const d of r.values()){
    const data={}
    for await(const f of d.values())if(f.name.endsWith('ass'))data[f.name]=(await(await f.getFile()).text()).slice(0,23)
    out[d.name]=data
   }
   return out
 })
 const result=await read()
 console.log(result)
 assert.equal(result.set0['clip.fr-es.ass'],'existing subtitle file')
 assert.equal(Object.keys(result.set0).length,4)
 assert.equal(Object.keys(result.set1).length,3)
 await page.reload();await page.evaluate(()=>window.showDirectoryPicker=()=>navigator.storage.getDirectory())
 await page.getByRole('button',{name:'French + Spanish',exact:true}).waitFor()
 await click('Open folder')
 await click('Open selected (2)')
 await page.getByText('6 already up to date.').waitFor()
 assert.deepEqual(result,await read())
 await page.screenshot({path:'qa/save.png',fullPage:true})
 console.log('Folder selection, nested writes, collision protection, persistence, no duplicates OK')
}catch(e){console.log(e.message,(await page.locator('body').innerText()).slice(-950));process.exitCode=1}finally{server.close();await browser.close()}