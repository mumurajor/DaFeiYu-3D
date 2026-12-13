const {chromium}=require('playwright');
const {buildSync}=require('esbuild');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const inject=fs.readFileSync('viewer.js','utf8')+`
import {durations,samplePose} from './body-motion.js';
window.elevations=()=>{
  const w=310,h=520;
  const out=document.createElement('canvas');out.width=w*3;out.height=h;
  const ctx=out.getContext('2d');ctx.fillStyle='#fbf0e7';ctx.fillRect(0,0,out.width,h);
  renderer.setPixelRatio(2);renderer.setSize(w,h,false);
  rig.reset();
  const cam=new T.OrthographicCamera(-31,31,52,-52,1,1200);
  for(const [i,offset] of [110,-10,-113].entries()){
    const angle=i*Math.PI/2;
    const target=new T.Vector3(offset*cos(angle),-530,-offset*sin(angle));
    cam.position.set(500*sin(angle),0,500*cos(angle)).add(target);cam.lookAt(target);
    renderer.render(scene,cam);ctx.drawImage(viewer,w*i,0,w,h);
  }
  return out.toDataURL().split(',')[1];
};
window.hands=()=>{
  const w=326,h=420;
  const out=document.createElement('canvas');out.width=w*4;out.height=h*2;
  const ctx=out.getContext('2d');
  ctx.fillStyle='#fbf0e7';ctx.fillRect(0,0,out.width,out.height);
  renderer.setPixelRatio(2);renderer.setSize(w,h,false);
  const view=new T.OrthographicCamera(-41,41,53,-53,1,1100);
  const views=[['',0,0],['',0,1.57],['idle',.22,2.52],['idle',.7,-1.4],
    ['walk',.23,1.18],['run',.35,.62],['run',.72,-1.44],['dance',.445,1.5]];
  for(const [i,[mode,t,a]] of views.entries()){
    rig.reset();
    for(let k=-16;mode&&k<=0;k++)rig.advance(0,0,0,0,samplePose(mode,t*durations[mode]+k*step));
    const wrist=rig.body.sides[1].wrist.bone;
    const base=new T.Vector3(5,-41,0).applyMatrix4(wrist.matrixWorld);
    for(const root of [model,lines])for(const mesh of root.children){
      if(mesh.isMesh)mesh.visible=i===0||/^0[78] /.test(mesh.name);
    }
    view.position.set(Math.sin(a)*112,0,Math.cos(a)*112).transformDirection(wrist.matrixWorld).multiplyScalar(i===0?550:75).add(base);
    view.up.set(0,1,0).transformDirection(wrist.matrixWorld);
    view.lookAt(base);renderer.render(scene,view);
    ctx.drawImage(viewer,(i%4)*w,Math.floor(i/4)*h,w,h);
  }
  return out.toDataURL().split(',')[1];
};`;
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']});
  try{
    const page=await browser.newPage({viewport:{width:900,height:700},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    const js=buildSync({stdin:{contents:inject,resolveDir:process.cwd()},bundle:true,format:'iife',write:false}).outputFiles[0].text;
    await page.setContent(fs.readFileSync('template.html','utf8'));
    await page.addScriptTag({content:js});
    if(process.argv.includes('ui')){
      for(const [width,height,id] of [[1160,820,'desktop'],[375,812,'mobile']]){
        await page.setViewportSize({width,height});
        await page.locator('#hand').click();
        await page.waitForTimeout(200);
        assert.equal(await page.locator('#hand').getAttribute('aria-pressed'),'true');
        const pixels=()=>page.evaluate(()=>{
          const p=document.createElement('canvas');p.width=200;p.height=200;
          const c=p.getContext('2d');c.drawImage(document.querySelector('#view'),0,0,200,200);
          const d=c.getImageData(0,0,200,200).data;
          let n=0,hash=0;
          for(let i=3;i<d.length;i+=4)if(d[i]>100){n++;hash=(Math.imul(31,hash)+i+d[i-1])|0}
          if(n<1600)throw Error('Empty hand');
          return hash;
        });
        await page.screenshot({path:'hand-'+id+'.png'});
        const rest=await pixels();
        await page.locator('[data-act=run]').click();
        await page.waitForTimeout(1100);
        await page.locator('#play').click();
        await page.waitForTimeout(150);
        const grip=await pixels();
        await page.screenshot({path:'hand-'+id+'-run.png'});
        await page.mouse.move(width*.5,height*.45);
        await page.mouse.down();await page.mouse.move(width*.5+195,height*.45);await page.mouse.up();
        await page.waitForTimeout(180);
        const turned=await pixels();
        console.log(id,rest,grip,turned);
        assert.equal(new Set([rest,grip,turned]).size,3);
        await page.locator('#head').click();
        assert.equal(await page.locator('#hand').getAttribute('aria-pressed'),'false');
        await page.locator('#fit').click();await page.waitForTimeout(280);
      }
    }else{
      const views=await page.evaluate(()=>window.elevations());
      fs.writeFileSync('hand-views.png',Buffer.from(views,'base64'));
      if(process.argv.includes('--reference')){
        // Raster proof for the 1536 x 1024 turnaround. Each reference unit
        // spans the same five pixels in the source and orthographic rows.
        await page.evaluate(()=>{
          const input=document.createElement('input');input.type='file';input.id='sheet';
          document.body.append(input);
        });
        await page.locator('#sheet').setInputFiles(process.argv[process.argv.indexOf('--reference')+1]);
        const proof=await page.evaluate(async views=>{
          const original=await createImageBitmap(document.querySelector('#sheet').files[0]);
          const render=new Image();render.src='data:image/png;base64,'+views;await render.decode();
          const proof=document.createElement('canvas');proof.width=930;proof.height=1042;
          const ctx=proof.getContext('2d');
          ctx.fillStyle='#d4c4c1';ctx.fillRect(0,0,proof.width,proof.height);
          ctx.imageSmoothingQuality='high';
          [315,497,731].forEach((x,i)=>ctx.drawImage(original,x-31,478,62,104,i*310,0,310,520));
          ctx.drawImage(render,0,522);
          return proof.toDataURL().split(',')[1];
        },views);
        fs.writeFileSync('hand-match.png',Buffer.from(proof,'base64'));
      }
      const pic=await page.evaluate(()=>window.hands());
      fs.writeFileSync('hand-preview.png',Buffer.from(pic,'base64'));
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
