const {chromium}=require('playwright');
const {buildSync}=require('esbuild');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const inject=fs.readFileSync('viewer.js','utf8')+`
import {durations,samplePose} from './body-motion.js';
window.sheet=()=>{
  const tile=460, height=680;
  renderer.setPixelRatio(1.4);renderer.setSize(tile,height,false);
  const out=document.createElement('canvas');out.width=tile*4;out.height=height*2;
  const ctx=out.getContext('2d');
  ctx.fillStyle='#fbf0e7';ctx.fillRect(0,0,out.width,out.height);
  const views=[['idle',.19,0],['walk',.07,1.45],['run',.13,.87],['dance',.422,-.21],
    ['dance',.81,.29],['run',.36,1.57],['walk',.72,-2.6],['dance',.63,Math.PI]];
  for(const [i,[name,t,angle]] of views.entries()){
    resetPhysics();yaw=angle;pitch=0;center.set(0,-504,0);
    baseH=1060;aspect=tile/height;
    for(let k=-55;k<=0;k++)rig.advance(0,0,0,0,samplePose(name,t*durations[name]+k*step));
    dx=rig.root.position.x*Math.cos(yaw)+(name==='dance'&&i===3?67:i===4?-40:0);
    render();
    ctx.drawImage(viewer,tile*(i%4),height*Math.floor(i/4),tile,height);
  }
  return out.toDataURL().split(',')[1];
};
window.readState=()=>{
  const c=document.createElement('canvas');c.width=viewer.width;c.height=viewer.height;
  const ctx=c.getContext('2d');ctx.drawImage(viewer,0,0);
  let count=0,hash=0,margin=1e6;
  const data=ctx.getImageData(0,0,c.width,c.height).data;
  for(let i=0;i<data.length;i+=4){
    if(data[i+3]<128)continue;
    const x=i/4%c.width,y=Math.floor(i/4/c.width);
    count++;margin=Math.min(margin,x,y,c.width-1-x,c.height-1-y);
    hash=(Math.imul(31,hash)+i+data[i])|0;
  }
  return {time:player.time,mode:player.mode,paused,speed:player.speed,hash,count,margin};
};`;
async function main(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']});
  try{
    const page=await browser.newPage({viewport:{width:1180,height:800},reducedMotion:'no-preference'});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
    const js=buildSync({stdin:{contents:inject,resolveDir:process.cwd()},bundle:true,format:'iife',write:false}).outputFiles[0].text;
    await page.setContent(fs.readFileSync('template.html','utf8'));
    await page.addScriptTag({content:js});
    await page.waitForSelector('body.ready',{timeout:10000});
    if(!process.argv.includes('interact')){
      const pic=await page.evaluate(()=>window.sheet());
      fs.writeFileSync('motion-preview.png',Buffer.from(pic,'base64'));
    }else{
      for(const [width,height,label] of [[1180,800,'desktop'],[375,812,'mobile']]){
        await page.setViewportSize({width,height});
        const sample=()=>page.evaluate(()=>window.readState());
        for(const name of ['idle','walk','run','dance']){
          await page.locator('[data-act='+name+']').click();
          await page.waitForFunction(name=>window.readState().mode===name&&window.readState().time>.39,name);
          const a=await sample();
          await page.waitForTimeout(340);
          const b=await sample();
          console.log(label,name,b.count,b.margin,b.time.toFixed(2));
          assert.ok(b.count>5000&&b.margin>2&&a.hash!==b.hash);
        }
        await page.locator('#speed').selectOption('0.5');
        await page.locator('#play').click();
        const stopped=await sample();await page.waitForTimeout(320);
        assert.deepEqual(await sample(),stopped);assert.ok(stopped.paused&&stopped.speed===.5);
        await page.screenshot({path:'move-'+label+'.png'});
        await page.locator('#play').click();
        await page.locator('#speed').selectOption('1');
        await page.locator('#tune').click();
        await page.locator('#bones').click();
        await page.waitForTimeout(360);
        assert.ok((await sample()).time>stopped.time);
        await page.screenshot({path:'move-'+label+'-rig.png'});
        await page.locator('#restore').click();await page.locator('#close').click();
      }
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
