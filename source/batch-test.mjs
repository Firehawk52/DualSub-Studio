import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {unzipSync,strFromU8} from 'fflate'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const base=process.env.SUBBASE,second=base.replace(/s01e01/ig,s=>s.slice(0,-1)+'2')
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
const page=await browser.newPage({viewport:{width:1360,height:970},acceptDownloads:true})
page.on('pageerror',e=>console.log('Error',e))
page.on('console',m=>{if(m.type()==='error')console.log(m.text())})
page.setDefaultTimeout(45000)
const button=name=>page.getByRole('button',{name,exact:true})
await page.goto(pathToFileURL('../DualSub Studio.html').href)
await page.waitForSelector('canvas')
const cdp=await page.context().newCDPSession(page)
async function drop(files){
  for(const type of ['dragEnter','dragOver','drop'])
    await cdp.send('Input.dispatchDragEvent',{type,x:305,y:370,data:{items:[],files,dragOperationsMask:1}})
}
console.time('two episodes')
await drop([base+'.mkv',second+'.mkv'])
await page.getByText('Subtitle settings').waitFor()
await page.screenshot({path:'qa/languages.png',fullPage:true})
for(const lang of ['Chinese','Danish','English']){
 await page.getByLabel('Find a language').fill(lang)
 await button('Add '+lang).click()
}
await button('Apply & save').click()
await page.getByLabel('Episode',{exact:true}).waitFor()
console.timeEnd('two episodes')
console.log(await page.locator('.queue').innerText())
await page.getByText('6 of 6 files ready').waitFor()
await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2&&document.querySelector('.caption'))
await page.screenshot({path:'qa/episodes.png',fullPage:true})
async function verify(format,n){
 const d=page.waitForEvent('download')
 await button('ZIP').click()
 const download=await d
 const bytes=fs.readFileSync(await download.path())
 const files=unzipSync(bytes)
 if(format==='ass'&&process.env.ZIPOUT)fs.writeFileSync(process.env.ZIPOUT,bytes,{flag:'wx'})
 assert.equal(Object.keys(files).length,n)
 for(const [k,v] of Object.entries(files)){
  console.log(k,v.length)
  assert(k.endsWith('.'+format))
  assert(v.length>10000)
  if(format==='ass')assert.match(strFromU8(v),/Dialogue: 0,/)
 }
 if(n===6)for(const e of ['s01e01','s01e02'])for(const pair of ['zh-en','da-en','zh-da']){
   assert(Object.keys(files).find(key=>key.includes(e)&&key.endsWith(pair+'.'+format)))
 }
}
await verify('ass',6)
await button('Next episode').click()
await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2&&document.querySelector('.caption'))
await page.setViewportSize({width:390,height:844})
await page.screenshot({path:'qa/phone.png',fullPage:true})
assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
await page.getByLabel('Danish track').selectOption({index:0})
await page.getByText('4 of 6 files ready').waitFor()
await button('Previous episode').click()
await page.getByText('3 of 3 ready').waitFor()
await button('SRT').click()
await verify('srt',4)
await button('Next episode').click()
await page.getByLabel('Danish track').selectOption({index:1})
await verify('srt',6)
await button('Remove episode').click()
await page.getByText('3 of 3 ready').waitFor()
assert.equal(await page.locator('.queue').count(),0)
}finally{await browser.close()}