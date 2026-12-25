import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true})
try {
 const p=await browser.newPage()
 p.on('console',m=>console.log(m.text().slice(0,200)))
 p.on('pageerror',e=>console.log(e.message))
 await p.addInitScript(()=>{
   const connect=AudioNode.prototype.connect
   AudioNode.prototype.connect=function(node,...args){
     if(node===this.context.destination){
       const meter=this.context.createAnalyser(),silence=this.context.createGain()
       silence.gain.value=0
       connect.call(this,meter);connect.call(meter,silence);connect.call(silence,node)
       window.meter=meter
       return node
     }
     return connect.call(this,node,...args)
   }
 })
 await p.goto(pathToFileURL('../DualSub Studio.html').href)
 await p.locator('input[multiple]').setInputFiles([process.env.SUBBASE+'.mkv',process.env.SUBBASE.replace(/s01e01/ig,s=>s.slice(0,-1)+'2')+'.mkv'])
 for(const lang of ['German','English']){
  await p.getByLabel('Find a language').fill(lang)
  await p.getByRole('button',{name:'Add '+lang,exact:true}).click()
 }
 await p.getByRole('button',{name:'Apply & save'}).click()
 await p.waitForFunction(()=>document.querySelector('video')?.currentTime>18&&document.querySelector('video').readyState>=2)
 const press=name=>p.getByRole('button',{name,exact:true}).click()
 const sample=async()=>{
  const result=await p.evaluate(async()=>{
    let peak=0
    const arr=new Float32Array(2048)
    for(let i=0;i<20;i++){
      await new Promise(r=>setTimeout(r,55))
      if(window.meter){meter.getFloatTimeDomainData(arr);peak=Math.max(peak,...arr)}
    }
    return {peak,time:document.querySelector('video').currentTime,error:document.querySelector('.error')?.innerText}
  })
  console.log(result)
  return result.peak
 }
 await press('Play video')
 assert(await sample()>.001)
 await press('Mute')
 await p.waitForTimeout(140)
 assert.equal(await sample(),0)
 await press('Unmute')
 await p.locator('video').evaluate(v=>v.currentTime=410.1)
 assert(await sample()>.001)
 await press('Pause')
 await p.waitForTimeout(150)
 assert.equal(await sample(),0)
 await press('Next episode')
 await p.waitForFunction(()=>document.querySelector('video')?.readyState>=2&&document.querySelector('.caption'))
 await p.locator('video').evaluate(v=>v.currentTime=85)
 await press('Play video')
 assert(await sample()>.0001)
 await press('Pause')
}finally{await browser.close()}