const {chromium}=require('playwright');
const {buildSync}=require('esbuild');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const inject=fs.readFileSync('viewer.js','utf8')+`
window.inspect=()=>{
  const fabric=rig.outfit,c=rig.chains.find(c=>c.name==='Front_L');
  const end=c.joints.at(-1);
  const travel=col=>col.list.at(-1).pos.distanceTo(col.list.at(-1).p);
  return {motion:[new T.Vector3().setFromMatrixPosition(end.joint.child.matrixWorld).distanceTo(end.p.clone().applyQuaternion(rig.actor.quaternion)),
      travel(fabric.dress[0]),travel(fabric.apron[3]),travel(fabric.fins[0])],
    yaw,orbitAngle,linked:coupled,count:rig.bones.length};
};
window.capture=()=>{
  resetPhysics();
  const tile=380, height=510;
  renderer.setPixelRatio(1.5);renderer.setSize(tile,height,false);
  baseH=height;aspect=tile/height;
  const out=document.createElement('canvas');out.width=tile*4;out.height=height*2;
  const ctx=out.getContext('2d');
  ctx.fillStyle='#fbf0e7';ctx.fillRect(0,0,out.width,out.height);
  const poses=[];
  for(const [j,angle] of [0,1.45,Math.PI,-2.48].entries()){
    for(let i=0;i<2;i++){
      resetPhysics();yaw=angle;pitch=0;center.set(0,-585,0);
      baseH=height;aspect=tile/height;
      if(i)for(let f=0;f<24;f++){engage(.054,f<17?.022:0);tick()}
      poses.push(window.inspect().motion);render();
      ctx.drawImage(viewer,tile*j,i*height,tile,height);
    }
  }
  return {png:out.toDataURL().split(',')[1],poses};
};`;
async function main(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:842},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
    const js=buildSync({stdin:{contents:inject,resolveDir:process.cwd()},bundle:true,format:'iife',write:false}).outputFiles[0].text;
    await page.setContent(fs.readFileSync('template.html','utf8'));
    await page.addScriptTag({content:js});
    await page.waitForSelector('body.ready');
    const inspect=()=>page.evaluate(()=>window.inspect());
    const rest=await inspect();
    assert.ok(rest.motion.every(d=>d<.001));
    const sheet=await page.evaluate(()=>window.capture());
    fs.writeFileSync('drape-preview.png',Buffer.from(sheet.png,'base64'));
    console.log('joints',rest.count,'excursions',sheet.poses[1]);
    assert.ok(sheet.poses[1].every(d=>d>1));
    if(process.argv.includes('interact')){
      await page.goto('about:blank');
      await page.setContent(fs.readFileSync('template.html','utf8'));
      await page.addScriptTag({content:js});
      await page.locator('#tune').click();
      await page.locator('#bones').click();
      await page.waitForTimeout(260);
      await page.screenshot({path:'outfit-bones.png'});
      await page.locator('#bones').click();
      for(const [w,h,s,x,y] of [[1280,842,'desktop',437,425],[390,844,'mobile',215,250]]){
        await page.setViewportSize({width:w,height:h});
        const drag=async()=>{
          await page.mouse.move(x,y);await page.mouse.down();
          await page.mouse.move(x-135,y+18,{steps:3});await page.mouse.up();
        };
        await drag();
        await page.waitForFunction(()=>window.inspect().motion.every(d=>d>.8),null,{timeout:5000});
        const a=await inspect();console.log(s,a);
        await page.screenshot({path:'outfit-'+s+'.png'});
        await page.locator('#restore').click();await page.locator('#couple').click();
        await drag();const b=await inspect();
        assert.ok(!b.linked&&b.orbitAngle===0&&b.motion.every(d=>d<.001));
        await page.locator('#restore').click();
        await page.locator('[data-view="0"]').click();
        await page.waitForTimeout(250);
      }
      await page.locator('#close').click();
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
