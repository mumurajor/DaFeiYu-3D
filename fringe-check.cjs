const {chromium}=require('playwright');
const {buildSync}=require('esbuild');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {PNG}=require('pngjs');
const args=process.argv.slice(2);
const inject=fs.readFileSync('viewer.js','utf8')+`
import {samplePose,durations} from './body-motion.js';
window.clearance=()=>{
  // Project the actual face in bind space at 1/4 unit resolution.
  const face=model.getObjectByName('01 Head / face').geometry;
  const W=400,H=388;
  function depthMap(amount){
    const map=new Float32Array(W*H).fill(-Infinity);
    const pos=face.attributes.position.clone(),I=face.index.array;
    const delta=face.morphAttributes.position[0].array;
    for(let i=0;i<pos.array.length;i++)pos.array[i]+=amount*delta[i];
    for(let i=0;i<I.length;i+=3){
      const a=I[i],b=I[i+1],c=I[i+2],x=4*pos.getX(a)+200,y=-4*pos.getY(a)-440;
      const ax=4*(pos.getX(b)-pos.getX(a)),ay=-4*(pos.getY(b)-pos.getY(a));
      const bx=4*(pos.getX(c)-pos.getX(a)),by=-4*(pos.getY(c)-pos.getY(a));
      const det=ax*by-ay*bx;
      if(Math.abs(det)<1e-6)continue;
      for(let v=Math.max(0,Math.ceil(y+Math.min(0,ay,by)));v<=Math.min(H-1,y+Math.max(0,ay,by));v++){
        for(let u=Math.ceil(x+Math.min(0,ax,bx));u<=x+Math.max(0,ax,bx);u++){
          const f=((u-x)*by-(v-y)*bx)/det,g=((v-y)*ax-(u-x)*ay)/det;
          if(f<0||g<0||f+g>1)continue;
          map[v*W+u]=Math.max(map[v*W+u],pos.getZ(a)*(1-f-g)+pos.getZ(b)*f+pos.getZ(c)*g);
        }
      }
    }
    return map;
  }
  const map=depthMap(0),mid=depthMap(.5),high=depthMap(1);
  const bang=model.getObjectByName('02 Fringe'),attrs=bang.geometry.attributes;
  // The brows stay on the forehead even when the bangs move independently.
  let maxOffset=0;
  for(const name of ['01 Brow_L','01 Brow_R']){
    const {position,skinIndex,skinWeight}=model.getObjectByName(name).geometry.attributes;
    for(let i=0;i<position.count;i++){
      if(rig.bones[skinIndex.getX(i)]!==rig.head||skinWeight.getX(i)!==1)throw Error('Brow binding');
      const x=Math.round(4*position.getX(i))+200,y=Math.round(-4*position.getY(i))-440;
      maxOffset=Math.max(maxOffset,Math.abs(position.getZ(i)-map[y*W+x]));
    }
  }
  const vertices=[],locks=new Set(),temples=new Set(),pt=new T.Vector3(),rest=new T.Vector3(),inv=new T.Matrix4();
  const headBind=rig.skeleton.boneInverses[1].clone().invert();
  for(let i=0;i<attrs.position.count;i++){
    const bone=rig.bones[attrs.skinIndex.getY(i)].name;
    if(-attrs.position.getY(i)<102&&/^(Fringe_|Bangs_)/.test(bone)){
      if(rig.bones[attrs.skinIndex.getX(i)]!==rig.head||attrs.skinWeight.getX(i)!==1)throw Error('Unpinned hair root');
    }
    if(-attrs.position.getY(i)>116&&/^(Fringe_|Bangs_)/.test(bone))vertices.push(i);
    if(-attrs.position.getY(i)>151&&bone.startsWith('Cheek_')){
      vertices.push(i);locks.add(i);
    }
    if(-attrs.position.getY(i)>172&&bone.startsWith('Sideburn_')){
      vertices.push(i);temples.add(i);
    }
  }
  const results=[];
  for(const mode of ['rest','nod','turn','gust',...Object.keys(durations)]){
    const frames=mode==='rest'?1:Math.ceil((durations[mode]||3.8)/step);
    rig.reset();Object.assign(rig.params,defaults);
    if(mode==='gust')Object.assign(rig.params,{wind:1,gravity:1.8,damping:.45,stiffness:.45});
    let min=Infinity,peak=0,point=[],cheek=Infinity,tip=[],temple=Infinity,side=[];
    for(let j=0;j<frames;j++){
      const t=j*step;
      const yaw=mode==='turn'?1.2*sin(t*2.3):mode==='gust'?.52*sin(t*5):0;
      const pitch=mode==='nod'||mode==='gust'?.27*sin(t*4):0;
      rig.advance(yaw,pitch,0,0,durations[mode]?samplePose(mode,t):null);
      if(j%3)continue;
      rig.actor.updateMatrixWorld(true);
      inv.copy(rig.head.matrixWorld).invert().multiply(model.matrixWorld).premultiply(headBind);
      for(const i of vertices){
        rest.fromBufferAttribute(attrs.position,i);
        bang.applyBoneTransform(i,pt.copy(rest)).applyMatrix4(inv);
        const x=Math.round(pt.x*4)+200,y=Math.round(-pt.y*4)-440;
        peak=Math.max(peak,pt.distanceTo(rest));
        if(x<0||x>=W||y<0||y>=H)continue;
        const at=y*W+x;
        const d=pt.z-Math.max(map[at],mid[at],high[at]);
        if(temples.has(i)){
          if(d<temple){temple=d;side=pt.toArray().map(Math.round)}
          continue;
        }
        if(locks.has(i)){
          if(d<cheek){cheek=d;tip=pt.toArray().map(Math.round)}
          continue;
        }
        if(d<min){min=d;point=pt.toArray().map(Math.round)}
      }
    }
    results.push({mode,gap:+min.toFixed(2),peak:+peak.toFixed(2),point,cheek:+cheek.toFixed(2),tip,temple:+temple.toFixed(2),side});
  }
  return {results,maxOffset};
};
window.fringeViews=()=>{
  const w=510,h=470;
  const sheet=document.createElement('canvas');
  sheet.width=w*3;sheet.height=h*2;
  const ctx=sheet.getContext('2d');
  ctx.fillStyle='#fbf0e7';ctx.fillRect(0,0,sheet.width,sheet.height);
  renderer.setPixelRatio(2);renderer.setSize(w,h,false);
  const H=157,W=w/h*H;
  const view=new T.OrthographicCamera(-W/2,W/2,H/2,-H/2,1,2500);
  for(const [i,[a,p]] of [[0,0],[.91,.035],[PI/2,0],[-.87,.16],[-1.46,-.15],[.53,.72]].entries()){
    const look=new T.Vector3(0,-130,9);
    view.position.set(sin(a)*cos(p),sin(p),cos(a)*cos(p)).multiplyScalar(1200).add(look);
    view.lookAt(look);renderer.render(scene,view);
    ctx.drawImage(viewer,i%3*w,Math.floor(i/3)*h,w,h);
  }
  return sheet.toDataURL().split(',')[1];
};
`;
async function main(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']});
  try{
    const page=await browser.newPage({reducedMotion:'reduce'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.setContent(fs.readFileSync('template.html','utf8'));
    const script=buildSync({stdin:{contents:inject,resolveDir:process.cwd()},bundle:true,write:false,format:'iife'}).outputFiles[0].text;
    await page.addScriptTag({content:script});
    const png=Buffer.from(await page.evaluate(()=>window.fringeViews()),'base64');
    fs.writeFileSync(args.includes('before')?'fringe-before.png':'fringe-views.png',png);
    if(args.includes('compare')){
      const out=new PNG({width:1200,height:432});
      for(const [row,pic] of [PNG.sync.read(fs.readFileSync('docs/iterations/brows-v12.png')),PNG.sync.read(png)].entries()){
        PNG.bitblt(pic,out,55,156,400,216,0,row*216);
        PNG.bitblt(pic,out,529,156,400,216,400,row*216);
        PNG.bitblt(pic,out,1024,156,400,216,800,row*216);
      }
      fs.writeFileSync('brows-profile-compare.png',PNG.sync.write(out));
    }
    if(args.includes('test')){
      const {results,maxOffset}=await page.evaluate(()=>window.clearance());
      console.log(results,'Brow depth bias (including sampling error):',maxOffset);
      assert.ok(maxOffset<.5,'Brow not on skin');
      assert.ok(results.every(r=>Number.isFinite(r.gap)&&r.gap>.8&&Number.isFinite(r.peak)));
      assert.ok(results.every(r=>Number.isFinite(r.cheek)&&r.cheek>.8),'Cheek lock intersects face');
      assert.ok(results.every(r=>r.temple>.8),'Lower sideburn intersects face');
      assert.ok(results[0].peak<.05&&results[2].peak>1);
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
