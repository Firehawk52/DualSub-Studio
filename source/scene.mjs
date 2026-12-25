// A deterministic, offline illustration for the preview.
export function paint(canvas){
  const c=canvas.getContext('2d'), w=canvas.width=1440,h=canvas.height=810
  let seed=683
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  function rect(x,y,a,b,color){c.fillStyle=color;c.fillRect(x,y,a,b)}
  function gradient(y,end,colors){
    const g=c.createLinearGradient(0,y,0,end)
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g
  }
  function poly(points,color){
    c.fillStyle=color;c.beginPath();for(const [x,y] of points)c.lineTo(x,y)
    c.closePath();c.fill()
  }
  function circle(x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
  rect(0,0,w,h,gradient(0,540,['#143348','#316282','#7899aa','#f6b092','#ffce8b']))
  for(let i=0;i<340;i++)circle(rand()*w,rand()*290,rand()**3*1.7+.3,'rgba(255,244,215,'+rand()*.78+')')
  const glow=c.createRadialGradient(473,315,38,473,315,345)
  glow.addColorStop(0,'#ffd899c4');glow.addColorStop(1,'#ffb17800')
  rect(0,0,w,h,glow);circle(473,315,66,'#fff2c9')
  for(let i=0;i<45;i++){
    let x=rand()*w,y=100+rand()*305,width=rand()*230+40
    c.globalAlpha=rand()*.23
    for(let k=0;k<16;k++){
      const dx=rand()*width
      c.beginPath();c.ellipse(x+dx,y+rand()*9-dx*.09,rand()*width*.58,1+rand()*5,-.075,0,Math.PI*2)
      c.fillStyle=y>240?'#ffcdab':'#c3cad0';c.fill()
    }
    c.globalAlpha=1
  }
  function tree(x,y,s,color){
    rect(x-s*.009,y-s*.86,s*.018,s*.86,color)
    for(let j=0;j<12;j++){
      const a=s*(.038+j*.011),b=y-s+j*s*.068
      poly([[x,b],[x-a,b+s*.22],[x,b+s*.18],[x+a,b+s*.22]],color)
    }
  }
  function ridge(points,amp,col,trees=0){
    const pts=[]
    function segment(a,b,noise){
      if(b[0]-a[0]<3){pts.push(a);return}
      const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2+(rand()-.5)*noise]
      segment(a,mid,noise*.67);segment(mid,b,noise*.67)
    }
    points.slice(1).forEach((q,i)=>segment(points[i],q,amp))
    poly([...pts,[w,points.at(-1)[1]],[w,h],[0,h]],col)
    if(trees)for(const [x,y] of pts)if(rand()>.26)tree(x,y+5,trees*(.2+rand()*.86),col)
    return pts
  }
  const back=ridge([[0,268],[150,324],[290,259],[340,301],[465,383],[566,333],[612,351],[790,208],[844,268],[910,245],[1030,368],[1320,208],[1440,260]],65,gradient(225,460,['#536f87','#d59989']))
  for(const [x,y] of back)if(y<310&&rand()>.42)poly([[x,y],[x+5,y+2],[x-8-rand()*45,y+rand()*(325-y)]],'#ffd1b05c')
  ridge([[0,300],[198,342],[420,440],[683,375],[841,318],[1045,440],[1440,260]],68,gradient(306,540,['#34536c','#a78985']))
  ridge([[0,294],[254,403],[427,474],[696,418],[857,460],[1440,343]],55,gradient(303,552,['#264659','#627889']),17)
  ridge([[0,397],[270,476],[529,518],[736,490],[1123,386],[1440,274]],35,gradient(360,550,['#14384a','#466276']),26)
  rect(0,523,w,290,gradient(524,790,['#ba9791','#546e80','#1c374a']))
  for(let i=0;i<850;i++){
    const x=rand()*w,y=524+rand()*220
    rect(x,y,rand()*68,rand()*2,Math.abs(x-450)<rand()*180?'#fac49d70':'#f9d5a620')
  }
  const dark='#102e3a'
  ridge([[0,480],[238,584],[678,655],[913,516],[1140,458],[1440,366]],38,dark,43)
  c.save();c.translate(1100,328)
  for(const x of [-47,41])rect(x,0,7,160,'#101f2a')
  for(const y of [26,88]){
    poly([[-45,y],[-40,y-3],[44,y+60],[43,y+66]],'#112635')
    poly([[44,y],[39,y-4],[-44,y+61],[-42,y+66]],'#112635')
  }
  rect(-80,18,160,9,'#0b202e');rect(-56,-39,112,59,'#122737')
  rect(-47,-33,94,32,'#ffbd68')
  for(let x=-42;x<50;x+=17)rect(x,-33,4,36,'#553e37')
  rect(15,-108,3,80,dark);rect(-32,-76,10,36,dark)
  poly([[-80,-36],[0,-73],[80,-36]],'#0c1e2b')
  rect(-79,-38,158,5,'#132a36')
  for(let x=-78;x<81;x+=13)rect(x,-3,3,22,'#142d37')
  rect(-79,-5,158,3,dark)
  const lamp=c.createRadialGradient(0,-16,4,0,-16,108)
  lamp.addColorStop(0,'#ffb54973');lamp.addColorStop(1,'#ff993000');rect(-125,-145,250,250,lamp);c.restore()
  ridge([[0,515],[221,655],[579,744],[831,704],[1175,537],[1440,519]],35,'#0a1e2b',74)
  for(let i=0;i<45;i++){
    const x=rand()*236
    tree(x,730,rand()*330+120-x*.45,'#091c27')
    tree(w-x,660,rand()*394+110-x*.7,'#091c27')
  }
  for(const [x,y,r] of [[612,226,11],[673,198,16],[633,244,7],[724,211,8]]){
    c.beginPath();c.moveTo(x-r,y-r*.4);c.quadraticCurveTo(x-r*.4,y-r*.4,x,y);c.quadraticCurveTo(x+r*.34,y-r*.65,x+r,y-r*.6);c.strokeStyle='#233f50';c.lineWidth=2.7;c.stroke()
  }
  const img=c.getImageData(0,0,w,h)
  for(let i=0;i<img.data.length;i+=4){
    const n=(rand()-.5)*10
    for(let j=0;j<3;j++)img.data[i+j]+=n
  }
  c.putImageData(img,0,0)
}