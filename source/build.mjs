import {tide,haze} from './backdrop.mjs'
import {gzipSync} from 'node:zlib'
import fs from 'node:fs'
import {build} from 'esbuild'
import postcss from 'postcss'
import tailwind from 'tailwindcss'
const read=f=>fs.readFileSync(f,'utf8')
const {version}=JSON.parse(read('package.json'))
const result=await build({entryPoints:['app.jsx'],loader:{'.svg':'dataurl'},bundle:true,write:false,format:'iife',minify:true,define:{__VERSION__:JSON.stringify(version),'process.env.NODE_ENV':'"production"'}})
const css=await postcss([tailwind({content:['./app.jsx','./Settings.jsx','./Movie.jsx']})]).process(read('style.css'),{from:'style.css'})
const font=fs.readFileSync('node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2').toString('base64')
const licenses=['react','react-dom','scheduler','@phosphor-icons/react','@fontsource-variable/geist','tailwindcss','fflate','@audio/decode-eac3'].map(pkg=>read('node_modules/'+pkg+'/LICENSE')).join('\n')+'\n'+read('node_modules/iso-639-2/license')+'\n'+read('node_modules/@audio/decode-eac3/LICENSE.ffmpeg')
const pack=bytes=>gzipSync(bytes,{level:6}).toString('base64')
const core='node_modules/@ffmpeg/core/dist/umd/ffmpeg-core.'
const worker=pack(read(core+'js')+'\n'+read('media-worker.js'))
const wasm=pack(fs.readFileSync(core+'wasm'))
const page=`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; media-src blob:; worker-src blob:; connect-src 'none'">
<title>DualSub Studio</title>
<meta name="generator" content="DualSub Studio ${version}">
<meta name="theme-color" content="#0e1014">
<link rel="icon" href="data:image/svg+xml;base64,${fs.readFileSync('mark.svg').toString('base64')}">
<style>:root{--tide:url("${tide}");--haze:url("${haze}")}@font-face{font-family:Geist;src:url(data:font/woff2;base64,${font});font-weight:100 900}${css.css}</style></head>
<body><div id="root"></div><script type="application/octet-stream" id="ff-worker">${worker}</script><script type="application/octet-stream" id="ff-wasm">${wasm}</script><script>${result.outputFiles[0].text.replaceAll('</script','<\\/script')}</script><!--DualSub Studio v${version} | GPL-2.0-or-later | No warranty.
Source code and codec sources: https://github.com/Firehawk52/DualSub-Studio/releases/tag/v${version}
Includes FFmpeg via @ffmpeg/core 0.12.10 (GPL-2.0-or-later). Source: https://github.com/ffmpegwasm/ffmpeg.wasm\n${read("COPYING.GPLv2").replaceAll("--","- -")}\n${licenses.replaceAll('--','- -')}--></body></html>`
fs.copyFileSync('mark.svg','../DualSub Studio.svg')
fs.writeFileSync(process.env.DUALSUB_OUTPUT||'../DualSub Studio.html',page)