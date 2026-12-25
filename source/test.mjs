import {spawnSync} from 'node:child_process'
import {existsSync} from 'node:fs'

const tests=['waves-test.mjs','studio-test.mjs','qa.mjs','fs-test.mjs','media-test.mjs']
if(process.env.SUBBASE && existsSync(process.env.SUBBASE+'.mkv') &&
   existsSync(process.env.SUBBASE.replace(/s01e01/ig,s=>s.slice(0,-1)+'2')+'.mkv')){
  tests.push('batch-test.mjs','audio-test.mjs')
}
for(const test of tests){
  const run=spawnSync(process.execPath,[test],{stdio:'inherit'})
  if(run.status!==0)process.exit(run.status||1)
}