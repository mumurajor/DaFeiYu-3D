const { chromium }=require('playwright');
const { pathToFileURL }=require('node:url');
const path=require('node:path');
const fs=require('node:fs');
const {PNG}=require('pngjs');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const args=process.argv.slice(2);
function validate(filename){
 const file=fs.readFileSync(filename);
 assert.equal(file.toString('ascii',0,4),'glTF');assert.equal(file.readUInt32LE(4),2);
 assert.equal(file.readUInt32LE(8),file.length);
 const offset=20+file.readUInt32LE(12),meta=JSON.parse(file.toString('utf8',20,offset));
 assert.ok(meta.images?.length===3&&meta.images.every(m=>m.bufferView!=null&&!m.uri));
 assert.ok(meta.skins?.length>=4);
 assert.deepEqual(meta.animations.map(a=>a.name),['idle','walk','run','dance']);
 for(const clip of meta.animations){
   const names=clip.channels.map(c=>meta.nodes[c.target.node].name);
   for(const digit of ['Thumb','Index','Middle','Ring','Little']){
     for(const s of ['L','R'])for(let n=1;n<=3;n++){
       const name=digit+n+'_'+s;
       assert.ok(names.includes(name),clip.name+' missing phalanx '+name);
     }
   }
   for(const prefix of ['Thigh_L','UpperArm_R','Back_L','Tail_','Apron_','Skirt_','Fluke_L_']){
     assert.ok(names.some(n=>n.startsWith(prefix)),clip.name+' missing '+prefix);
   }
   console.log(clip.name,clip.channels.length,'tracks');
 }
 for(const skin of meta.skins){
   assert.ok(skin.joints.length>=100&&skin.joints.every(i=>meta.nodes[i]));
   assert.equal(meta.accessors[skin.inverseBindMatrices].count,skin.joints.length);
 }
 for(const n of meta.nodes.filter(n=>n.skin!=null)){
   for(const {attributes:a} of meta.meshes[n.mesh].primitives){
     assert.equal(meta.accessors[a.JOINTS_0].count,meta.accessors[a.POSITION].count);
     assert.equal(meta.accessors[a.WEIGHTS_0].count,meta.accessors[a.POSITION].count);
   }
 }
 console.log('Rig:',meta.skins.length,'skins,',meta.skins[0].joints.length,'joints');
 const brows=['01 Brow_L','01 Brow_R'].map(name=>meta.nodes.find(n=>n.name===name));
 assert.ok(brows.every(b=>b?.skin!=null)&&brows[0].mesh!==brows[1].mesh,'Separate eyebrows');
 assert.equal(meta.nodes.filter(n=>n.name?.startsWith('01 Brow_')).length,2,'No overlay copies in GLB');
 for(const name of ['02 Fringe','02 Fringe / contour','03 Headband and ribbon','03 Headband and ribbon / contour']){
   const mesh=meta.meshes[meta.nodes.find(n=>n.name===name).mesh];
   assert.ok(mesh.primitives.every(p=>!p.targets?.length),name+' must only follow bones');
 }
 for(const name of ['01 Head / face','01 Brow_L','01 Brow_R','02 Fringe / parting','03 Ear fins','03 Temple bows']){
   const mesh=meta.meshes[meta.nodes.find(n=>n.name===name).mesh];
   const poses=name==='02 Fringe / parting'?['TempleProfile','TempleArc']:
     name==='01 Head / face'?['HighAngle','JawOpen']:['HighAngle'];
   assert.deepEqual(mesh.extras?.targetNames,poses,name);
   if(name==='02 Fringe / parting'){
     for(const p of mesh.primitives)for(const t of p.targets){
       const {min,max}=meta.accessors[t.POSITION];
       assert.ok(Math.max(...min.map(Math.abs),...max.map(Math.abs))<60,'Temple ink was exported as absolute coordinates');
     }
   }
   assert.deepEqual(mesh.weights,poses.map(()=>0),name+' starts neutral');
   for(const p of mesh.primitives)for(const t of p.targets)assert.equal(meta.accessors[t.POSITION].count,meta.accessors[p.attributes.POSITION].count);
 }
 for(const b of brows){
   const primitive=meta.meshes[b.mesh].primitives[0];
   const rgba=meta.materials[primitive.material].pbrMetallicRoughness?.baseColorFactor;
   assert.equal(rgba?.[3]??1,1,'Viewer fade must not affect the exported brow');
 }
 for(const key of ['08 Hands','10 Fluted dress','11 Apron','13 Tail']){
   assert.ok(meta.nodes.some(n=>n.name===key&&n.skin!=null),key);
 }
 for(const name of ['05 Dress bodice','06 Collar and clasp','07 Sleeves','10 Fluted dress','11 Apron','12 Sash','15 Mary Janes']){
   const contour=meta.nodes.find(n=>n.name===name+' / contour');
   assert.ok(contour?.skin!=null,'Missing rigged outline: '+name);
   const mat=meta.materials[meta.meshes[contour.mesh].primitives[0].material];
   assert.ok(mat.extensions?.KHR_materials_unlit&&!mat.doubleSided,'Invalid contour material: '+name);
 }
 for(const prefix of ['Skirt_','Apron_','Tail_','Fluke_L_','Fluke_R_','Hips','Spine','Chest','Thigh_R','Shin_L','Foot_R','UpperArm_L','ForeArm_R','Hand_L']){
   assert.ok(meta.skins[0].joints.some(id=>meta.nodes[id].name.startsWith(prefix)),prefix);
 }
 for(const name of ['13 Tail','01 Head / face','02 Fringe','04 Long hair / locks']){
   assert.ok(meta.nodes.some(n=>n.name===name&&n.mesh!=null),name);
 }
 for(const a of meta.accessors)if(a.componentType===5126){
    const view=meta.bufferViews[a.bufferView], start=offset+8+(view.byteOffset||0)+(a.byteOffset||0);
    for(let i=start;i<start+view.byteLength;i+=4)assert.ok(Number.isFinite(file.readFloatLE(i)));
 }
 const faces=meta.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+meta.accessors[p.indices].count/3,0);
 console.log('GLB:',meta.meshes.length,'meshes,',faces,'triangles');
}
async function main() {
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']});
 try{
 const page=await browser.newPage({viewport:{width:1060,height:1026},deviceScaleFactor:1,reducedMotion:'reduce',acceptDownloads:true});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',msg=>{if(msg.type()!=='warning')console.log(msg.type(),msg.text().slice(0,370))});
 await page.goto(pathToFileURL(path.resolve('index.html')).href);
 await page.waitForSelector('body.ready',{timeout:12000});
 const wait=()=>page.waitForTimeout(240);
 const canvasCheck=async()=>page.evaluate(()=>{
   const buf=document.createElement('canvas'),src=document.querySelector('#view');
   buf.width=src.width;buf.height=src.height;
   const c=buf.getContext('2d');c.drawImage(src,0,0);
   const data=c.getImageData(0,0,buf.width,buf.height).data;
   let minX=buf.width,minY=buf.height,maxX=-1,maxY=-1,n=0,hash=0;
   for(let i=0;i<data.length;i+=4){
     if(data[i+3]<110)continue;
     const x=(i/4)%buf.width,y=Math.floor(i/4/buf.width);
     minX=Math.min(x,minX);maxX=Math.max(x,maxX);minY=Math.min(y,minY);maxY=Math.max(y,maxY);
     hash=(Math.imul(31,hash)+i+data[i])|0;n++;
   }
   if(n<5000||minX<1||minY<1||maxX>=buf.width-1||maxY>=buf.height-1)throw Error('Empty or clipped model '+JSON.stringify({n,minX,minY,maxX,maxY,w:buf.width,h:buf.height}));
   return {hash,n,box:[minX,minY,maxX,maxY]};
 });
 const stop=async (n,opts={})=>{
   await wait();
   const p=await page.screenshot({path:n+'.png',...opts});
   const {data,width,height}=PNG.sync.read(p);
   let ink=0,x1=width,x2=0,y1=height,y2=0;
   for(let y=0;y<height;y++)for(let x=0;x<width;x++){
     const i=(x+y*width)*4;
     if(data[i]<178&&data[i+1]<168){
       ink++;x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y);
     }
   }
   if(ink<800)throw new Error('Blank screenshot '+n);
   if(n==='back'){
     for(let y=136;y<=166;y++)for(let x=200;x<210;x++)assert.ok(data[(y*width+x)*4]>95,'Inner hair visible');
   }
   console.log(n,width,height,ink,[x1,x2,y1,y2]);
 };
 const go=async n=>{
   const selector='[data-view="'+n+'"]';
   await page.locator(selector).click();
   await page.waitForSelector(selector+'[aria-pressed="true"]',{timeout:4500});
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
 };
 const small={clip:{x:325,y:0,width:410,height:1026}};
 if(args.includes('orbit')){
   for(const [width,height,suffix] of [[1366,820,'desktop'],[390,844,'mobile']]){
     await page.setViewportSize({width,height});
     await page.locator('#head').click();
     await page.mouse.move(width/2,height/2);
     await stop('closeup-'+suffix);
     const sample=()=>page.evaluate(()=>{
       const c=document.createElement('canvas');c.width=c.height=96;
       const ctx=c.getContext('2d');ctx.drawImage(document.querySelector('#view'),0,0,96,96);
       const rgba=ctx.getImageData(32,32,32,32).data;
       let opaque=0,h=0;
       for(let i=0;i<rgba.length;i+=4){
         if(rgba[i+3]>128)opaque++;
         h=(Math.imul(31,h)+rgba[i])|0;
       }
       return {opaque,h};
     });
     const states=[await sample()];
     for(const [a,b,label] of [[66,0,'angle'],[0,219,'overhead']]){
       await go(0);await page.mouse.move(width/2,height/2);await page.mouse.down();
       await page.mouse.move(width/2-a,height/2+b);await page.mouse.up();
       await stop(label+'-'+suffix);states.push(await sample());
     }
     console.log('Orbit',suffix,states);
     assert.equal(new Set(states.map(s=>s.h)).size,3);
     assert.ok(states.every(s=>s.opaque>700));
     await page.locator('#fit').click();
     await page.waitForSelector('[data-view="0"][aria-pressed="true"]',{timeout:6000});
     await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
     assert.equal(await page.locator('#head').getAttribute('aria-pressed'),'false');
     await canvasCheck();
   }
   await page.setViewportSize({width:1060,height:1026});
 }
 if(args.includes('portrait')){
   await page.mouse.move(530,21);
   await page.mouse.wheel(0,-730);
   await page.waitForTimeout(430);
   const face={clip:{x:204,y:0,width:666,height:828}};
   await stop('face',face);
   await go(1);await stop('profile',{clip:{x:260,y:0,width:658,height:828}});
   await page.mouse.move(530,343);await page.mouse.down();await page.mouse.move(637,343);await page.mouse.up();
   await stop('three-quarter',face);
   await go(0);await page.mouse.move(530,386);await page.mouse.down();await page.mouse.move(610,366);await page.mouse.up();
   await stop('opposite',face);
   await page.reload();await page.waitForSelector('body.ready');
 }
 if(args.includes('sheet')){
   await page.addStyleTag({content:'canvas{height:100%!important} #player{display:none!important}'});
   await page.evaluate(()=>window.dispatchEvent(new Event('resize')));
   await page.evaluate(()=>{
     Object.defineProperty(window,'devicePixelRatio',{value:2.5,configurable:true});
     window.dispatchEvent(new Event('resize'));
     const sheet=document.createElement('canvas');
     sheet.width=3072;sheet.height=2048;window.sheet=sheet;
     const ctx=sheet.getContext('2d');ctx.fillStyle=getComputedStyle(document.body).backgroundColor;
     ctx.fillRect(0,0,sheet.width,sheet.height);
   });
   const angles=[];
   await page.evaluate(()=>{
     const strip=document.createElement('canvas');strip.width=3030;strip.height=1140;
     window.detailStrip=strip;
     const ctx=strip.getContext('2d');ctx.fillStyle=getComputedStyle(document.body).backgroundColor;ctx.fillRect(0,0,3030,1140);
   });
   const captureHead=async i=>{
     await page.evaluate(async i=>{
       const img=new Image();img.src=document.querySelector('#view').toDataURL();
       await img.decode();
       const ctx=window.detailStrip.getContext('2d');
       ctx.save();ctx.beginPath();ctx.rect(i*1010,0,1010,1140);ctx.clip();
       ctx.imageSmoothingQuality='high';
       const factor=3.43, center=[505,478,461][i];
       ctx.drawImage(img,1010*i+center-530*factor,48-27*factor,1060*factor,1026*factor);
       ctx.restore();
     },i);
   };
   for(let side=0;side<3;side++){
     await go(side);
     angles.push((await canvasCheck()).hash);
     if(side<2)await captureHead(side*2);
     await page.evaluate(async i=>{
       const src=new Image(),ctx=window.sheet.getContext('2d');
       src.src=document.querySelector('#view').toDataURL();await src.decode();
       const x=[204,507,844][i];
       ctx.imageSmoothingQuality='high';ctx.setTransform(2,0,0,2,0,0);
       ctx.drawImage(src,x-530,-7,1060,1026);
       if(i<2){
         const z=i?1.49:1.44, pos=i?1257:1275;
         ctx.save();ctx.beginPath();ctx.rect(1055,i?481:0,481,i?526:477);ctx.clip();
         ctx.drawImage(src,pos-530*z,(i?493:9)-26*z,1060*z,1026*z);
         ctx.restore();
       }
     },side);
   }
   assert.equal(new Set(angles).size,3);
   await go(0);await page.mouse.move(530,334);await page.mouse.down();await page.mouse.move(470,334);await page.mouse.up();
   await page.waitForFunction(()=>!document.querySelector('[data-view][aria-pressed=true]'));
   await wait();await captureHead(1);
   const detail=await page.evaluate(()=>window.detailStrip.toDataURL().split(',')[1]);
   fs.writeFileSync('portraits.png',Buffer.from(detail,'base64'));
   const png=await page.evaluate(()=>window.sheet.toDataURL().split(',')[1]);
   fs.writeFileSync('preview.png',Buffer.from(png,'base64'));
   await page.reload();await page.waitForSelector('body.ready');
   await go(0);
 }
 if(!args.length||args.includes('views')){
   await stop('front',small);await go(1);await stop('side',small);await go(2);await stop('back',small);
   await go(0);await page.mouse.move(530,540);await page.mouse.down();await page.mouse.move(434,545);await page.mouse.up();await stop('angle',small);
   await go(2);await page.mouse.move(530,540);await page.mouse.down();await page.mouse.move(637,561);await page.mouse.up();await stop('rear-angle',small);await go(0);
 }
 if(args.includes('zoom')){
   await go(0);await page.mouse.move(530,135);
   await page.mouse.wheel(0,-1000);await stop('head',{clip:{x:100,y:0,width:860,height:640}});
   await go(1);await stop('head-side',{clip:{x:24,y:0,width:1000,height:635}});
   await page.locator('#fit').click();await wait();
   await page.mouse.move(530,372);await page.mouse.wheel(0,-650);
   await stop('torso',{clip:{x:150,y:0,width:760,height:960}});
   await page.locator('#fit').click();await wait();
 }
 if(args.includes('all')){
   await page.locator('#fit').click();await wait();
   await page.setViewportSize({width:1366,height:820});
   await stop('desktop');
   console.log('Desktop pixels',await canvasCheck());
   await page.setViewportSize({width:390,height:844});
   await stop('mobile');
   const saved=await canvasCheck();console.log('Mobile pixels',saved);
   await page.locator('#spin').click();await page.waitForTimeout(900);
   await stop('mobile-angle');await page.locator('#spin').click();
   assert.notEqual((await canvasCheck()).hash,saved.hash);
   await page.locator('#fit').click();await wait();
   await page.setViewportSize({width:360,height:740});await go(2);await stop('mobile-back');
   for(const [id,filename] of [['photo','snap.png'],['model','character.glb']]){
     const downloaded=page.waitForEvent('download',{timeout:30000});
     await page.locator('#'+id).click();
     const file=await downloaded;await file.saveAs(path.resolve(filename));
     console.log(filename,fs.statSync(filename).size);
     if(id==='model')validate(filename);
   }
 }
 if(args.includes('replay')){
   await page.goto('about:blank');
   await page.setContent('<input type="file">');
   await page.locator('input').setInputFiles(path.resolve('character.glb'));
   const js=buildSync({stdin:{resolveDir:process.cwd(),contents:`
     import * as T from 'three';
     import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
     window.replay=async()=>{
       const bytes=await document.querySelector('input').files[0].arrayBuffer();
       const {scene,animations}=await new GLTFLoader().parseAsync(bytes,'');
       const mixer=new T.AnimationMixer(scene);
       const r=new T.WebGLRenderer({antialias:true});
       r.setSize(408,620);r.setClearColor(0xfbf0e7);
       const eye=new T.OrthographicCamera(-.62,.62,.942,-.942,.1,20);
       eye.position.set(1,.87,3);eye.lookAt(0,.87,0);
       const out=document.createElement('canvas');out.width=408*4;out.height=620;
       const ctx=out.getContext('2d');
       for(const [i,clip] of animations.entries()){
         mixer.stopAllAction();
         mixer.clipAction(clip).play();
         const head=scene.getObjectByName('Head'),hand=scene.getObjectByName('Hand_R');
         mixer.setTime(0);
         const first=hand.getWorldPosition(new T.Vector3());
         mixer.setTime(clip.duration*[.25,.33,.14,.44][i]);
         const at=head.getWorldPosition(new T.Vector3()),moved=hand.getWorldPosition(new T.Vector3());
         if(!(.94<at.y&&at.y<1.65&&first.distanceTo(moved)>.001))throw Error('Invalid playback '+clip.name);
         r.render(scene,eye);
         ctx.drawImage(r.domElement,408*i,0);
       }
       r.dispose();
       return out.toDataURL().split(',')[1];
     };`},bundle:true,format:'iife',write:false}).outputFiles[0].text;
   await page.addScriptTag({content:js});
   const data=await page.evaluate(()=>window.replay());
   fs.writeFileSync('glb-playback.png',Buffer.from(data,'base64'));
   console.log('Reloaded four animated GLB clips');
 }
 assert.deepEqual(errors,[]);
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
