function ribbon(count, color, curve) {
  const paths = Array.from({length: count}, (_, i) => {
    const t = i / (count - 1)
    const coords = curve(t).map(x => Math.round(x * 10) / 10)
    const alpha = .24 + .7 * Math.cos(t * Math.PI * .83) ** 2
    return `<path opacity="${alpha.toFixed(2)}" d="M${coords.slice(0,2).join(' ')}C${coords.slice(2).join(' ')}"/>`
  })
  return `<g stroke="url(#${color})" stroke-width=".92" fill="none">${paths.join('')}</g>`
}

// Rasterize each ribbon separately so CSS can move it without redrawing the paths.
// Extend the lower canvas beyond the page to keep its edge hidden as it rises.
function layer(y, height, paths) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${y} 1440 ${height}" preserveAspectRatio="none">
<defs>
 <linearGradient id="tide" gradientUnits="userSpaceOnUse" x1="0" x2="1440">
  <stop stop-color="#57e5c7" stop-opacity=".62"/>
  <stop offset=".09" stop-color="#58d8ca" stop-opacity=".22"/>
  <stop offset=".25" stop-color="#539db9" stop-opacity=".09"/>
  <stop offset=".42" stop-color="#63c7e0" stop-opacity=".14"/>
  <stop offset=".65" stop-color="#689bda" stop-opacity=".14"/>
  <stop offset=".9" stop-color="#739ae9" stop-opacity=".28"/>
  <stop offset="1" stop-color="#8ec4ff" stop-opacity=".6"/>
 </linearGradient>
 <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1">
  <stop stop-color="#6deade" stop-opacity=".14"/>
  <stop offset=".5" stop-color="#62bdd5" stop-opacity=".04"/>
  <stop offset="1" stop-color="#76a3d8" stop-opacity=".28"/>
 </linearGradient>
</defs>
${paths}
</svg>`
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')
}

export const tide = layer(0, 705, ribbon(44,'tide', t=>[
  -30, 240+340*t,
  115, 680-230*t, 370, 45+285*t, 700, 205-115*t,
  1045, 385-420*t, 1130, 1050-380*t, 1470, 455-270*t
]))
export const haze = layer(517, 517, ribbon(27,'haze', t=>[
  -30, 740+280*t,
  185, 515+355*t, 375, 1110-380*t, 740, 885-125*t,
  1050, 715+75*t, 1190, 575+525*t, 1470, 710+165*t
]))
