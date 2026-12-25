import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage()
const click=name=>page.getByRole('button',{name,exact:true}).click()
page.setDefaultTimeout(7500)
page.on('pageerror',e=>console.log(e.message))
try{
 await page.goto(pathToFileURL('../DualSub Studio.html').href)
 for(const ext of ['wav','flac','ogg','m4a','aac','wma','opus','avi']){
  await page.locator('input[multiple]').setInputFiles(['qa/clip.'+ext,'qa/clip.fr.vtt','qa/clip.de.ass'])
  if(ext==='wav'){
   await click('Add French');await click('Add German');await click('Apply & save')
  }
  await page.getByText('1 of 1 ready').waitFor()
  await page.waitForFunction(()=>document.querySelector('.caption')||document.body.innerText.includes('Create a compatible'))
  const fallback=(await page.locator('body').innerText()).includes('Create a compatible')
  if(fallback){await click('Create a compatible 24-second preview');await page.getByText('Back to original').waitFor()}
  await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2&&document.querySelector('.caption'))
  console.log(ext,fallback?'converted':'native',await page.locator('.caption').innerText())
  await click('Start over')
 }
}catch(e){console.log(e.message,(await page.locator('body').innerText()).slice(-900));process.exitCode=1}finally{await browser.close()}