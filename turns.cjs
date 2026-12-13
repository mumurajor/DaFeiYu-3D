const fs = require('node:fs');
const {buildSync} = require('esbuild');
const {chromium} = require('playwright');
const tiles = {
  key:[[0,0],[30,0],[48,0],[67,0],[90,0],[-40,-8],[0,34],[33,49],[0,76]],
  test:[[0,0],[17,1],[32,5],[45,3],[57,0],[70,0],[83,0],[90,0],[-38,1],[-60,3],[-45,24],[45,24],[0,32],[-30,48],[0,66],[0,83],[0,-25],[45,-22],[-65,-20],[135,40]],
  align:[[30,0],[48,0],[67,0],[0,35],[37,50],[0,82]],
  extra:[[90,4],[122,12],[158,42],[180,2],[-18,0],[-40,-8],[-50,20],[-90,2],[0,-37],[52,-37],[-35,65],[90,70]]
};
async function run(){
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']});
 try{
   const page=await browser.newPage({viewport:{width:700,height:700}});
   page.on('pageerror',e=>console.error(e));
   const js=buildSync({stdin:{contents:fs.readFileSync('viewer.js','utf8')+'\nwindow.orient=(a,b)=>{yaw=a;pitch=b;center.set(0,-140,-12);camera.position.set(1900*sin(a)*cos(b),center.y+1900*sin(b),center.z+1900*cos(a)*cos(b));camera.lookAt(center);camera.left=-134+15*sin(a);camera.right=134+15*sin(a);camera.top=134;camera.bottom=-134;camera.updateProjectionMatrix();renderer.render(scene,camera);};',resolveDir:process.cwd()},bundle:true,write:false,format:'iife'}).outputFiles[0].text;
   await page.setContent(fs.readFileSync('template.html','utf8'));
   await page.addScriptTag({content:js});
   await page.waitForSelector('body.ready');
   for (const label of process.argv.slice(2)){
      const mode=label.split('-')[0],angles=tiles[mode],columns=angles.length%3?4:3;
      const result=await page.evaluate(({angles,columns,px})=>{
        const n=document.createElement('canvas'),ctx=n.getContext('2d'),source=document.querySelector('#view');
        n.width=columns*px;n.height=Math.ceil(angles.length/columns)*px;
        ctx.fillStyle=getComputedStyle(document.body).backgroundColor;
        ctx.fillRect(0,0,n.width,n.height);ctx.imageSmoothingQuality='high';
        for(const [i,[x,y]] of angles.entries()){
          window.orient(x*Math.PI/180,y*Math.PI/180);
          ctx.drawImage(source,i%columns*px,Math.floor(i/columns)*px,px,px);
        }
        return n.toDataURL().split(',')[1];
      },{angles,columns,px:mode==='align'?906:mode==='key'?428:338});
      fs.writeFileSync(label+'.png',Buffer.from(result,'base64'));console.log(label);
   }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
