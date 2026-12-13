const {chromium}=require('playwright');
const fs=require('node:fs');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const script=fs.readFileSync('viewer.js','utf8')+
  '\nimport {samplePose,durations} from "./body-motion.js";window.app={rig,model,lines,step,pose,tick,render,camera,renderer,scene,defaults,durations,samplePose};';
async function examine({moving,drag}){
  const {rig,model,lines,step,tick,camera,renderer,scene,defaults,pose,durations,samplePose}=window.app;
  const total=rig.bones.length,point=rig.head.position.clone();
  const chainFor=[];
  for(const c of rig.chains)for(let i=0;i<c.points.length;i++)chainFor[c.first+i]=c;
  const width=500,H=510;
  const torso=new Float32Array(width*H*2),sleeves=torso.slice(),hands=torso.slice(),fin=torso.slice();
  const inv=rig.root.quaternion.clone();
  function depthMap(animated){
  for(const buf of [torso,sleeves,hands,fin])buf.fill(-1e6);
  // Rasterize the actual outfit at half-unit resolution for depth checks.
  for(const mesh of model.children){
    // The outer curtain now hangs past the waist knot, over the tail root.
    if(!/^(0[5678]|12 Sash|13 Tail)/.test(mesh.name))continue;
    const surface=mesh.name.startsWith('07')?sleeves:mesh.name.startsWith('08')?hands:torso;
    const tail=mesh.name.startsWith('13 Tail');
    const attr=mesh.geometry.attributes.position,I=mesh.geometry.index.array;
    const pos=animated?new Float32Array(attr.array.length):attr.array;
    if(animated)for(let i=0;i<attr.count;i++){
      mesh.applyBoneTransform(i,point.fromBufferAttribute(attr,i)).sub(rig.root.position).applyQuaternion(inv).toArray(pos,i*3);
    }
    for(let f=0;f<I.length;f+=3){
      const i=I[f]*3,j=I[f+1]*3,k=I[f+2]*3;
      // Split at the return bend in bind space: the raised fluke and
      // tail root can overlap in projection with air between them.
      const bounds=tail&&mesh.geometry.attributes.skinIndex.getX(i/3)>=rig.outfit.tail.index+9?fin:surface;
      const x=width/2+2*pos[i],y=-pos[i+1]*2-380,z=pos[i+2];
      const ax=2*(pos[j]-pos[i]),ay=2*(pos[i+1]-pos[j+1]),az=pos[j+2]-z;
      const bx=2*(pos[k]-pos[i]),by=2*(pos[i+1]-pos[k+1]),bz=pos[k+2]-z;
      const det=ax*by-ay*bx;
      if(Math.abs(det)<1e-7)continue;
      for(let u=Math.max(0,Math.ceil(x+Math.min(0,ax,bx)));u<=Math.min(width-1,x+Math.max(0,ax,bx));u++)
        for(let v=Math.max(0,Math.ceil(y+Math.min(0,ay,by)));v<=Math.min(H-1,y+Math.max(0,ay,by));v++){
          const a=((u-x)*by-(v-y)*bx)/det,b=(ax*(v-y)-ay*(u-x))/det;
          if(a<0||b<0||a+b>1)continue;
          const idx=2*(v*width+u),depth=z+az*a+bz*b;
          bounds[idx]=Math.max(bounds[idx],depth);bounds[idx+1]=Math.max(bounds[idx+1],-depth);
        }
    }
  }
  }
  depthMap(false);
  const samples=[];
  for(const mesh of [...model.children,...lines.children])if(mesh.isSkinnedMesh){
    const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
    for(let i=0;i<position.count;i++){
      const sum=skinWeight.getX(i)+skinWeight.getY(i)+skinWeight.getZ(i)+skinWeight.getW(i);
      if(!(Math.abs(sum-1)<.0001)||skinIndex.getY(i)>=total)throw Error('Invalid weights '+mesh.name);
      if(!mesh.name.startsWith('04')||mesh.parent===lines||-position.getY(i)<190)continue;
      const c=chainFor[skinIndex.getY(i)];
      if(c)samples.push([mesh,i,c.name,c.kind==='rear'?1:0]);
    }
  }
  const W=380,h=460;
  const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d');
  const faces=document.createElement('canvas');faces.width=4*W;faces.height=2*W;
  const fc=faces.getContext('2d');fc.fillStyle='#fbf0e7';fc.fillRect(0,0,faces.width,faces.height);
  sheet.width=W*4;sheet.height=h*3;
  ctx.fillStyle='#fbf0e7';ctx.fillRect(0,0,sheet.width,sheet.height);
  renderer.setPixelRatio(1.5);renderer.setSize(W,h,false);
  camera.top=230;camera.bottom=-230;camera.left=-190;camera.right=190;camera.updateProjectionMatrix();
  function snap(index,angle){
    camera.position.set(1900*Math.sin(angle),-230,1900*Math.cos(angle));
    camera.lookAt(0,-230,0);renderer.render(scene,camera);
    ctx.drawImage(renderer.domElement,index%4*W,Math.floor(index/4)*h,W,h);
  }
  const report=[];
  function detail(i,a){
    const view=camera.clone();
    view.top=146;view.bottom=-146;view.left=-122;view.right=122;view.updateProjectionMatrix();
    view.position.set(1900*Math.sin(a),-140,1900*Math.cos(a));view.lookAt(0,-140,0);
    renderer.render(scene,view);
    fc.drawImage(renderer.domElement,0,20,renderer.domElement.width,renderer.domElement.width,i%4*W,Math.floor(i/4)*W,W,W);
  }
  const modes=moving?Object.keys(durations):['rest','shake','nod','turn','wind','stress','crosswind','gust','lift','fixedShake','fixedNod'];
  for(const [id,action] of modes.entries()){
    rig.reset();pose.fill(0);
    rig.enabled=id<9;
    Object.assign(rig.params,defaults);
    if(id>=4)rig.params.wind=1;
    if(id===5)Object.assign(rig.params,{gravity:1.8,damping:.45,stiffness:.45});
    if(id===6)Object.assign(rig.params,{gravity:0,wind:-1,damping:.45,stiffness:.45});
    if(id===7)Object.assign(rig.params,{gravity:1.8,wind:-1,damping:.45,stiffness:.45});
    if(id===8)Object.assign(rig.params,{gravity:0,damping:.45,stiffness:.45});
    const key=['turn','turn','shake','nod','shake','nod'][id-5]||action;
    const button=document.querySelector('[data-move="'+key+'"]');button?.click();
    const worst={},peak={},speed={},prev=[];
    let bad=0;
    const count=moving?Math.ceil(durations[action]/step):(id?342:5);
    for(let f=moving?-55:0;f<count;f++){
      if(moving){
        const a=f*step;
        rig.advance(0,0,drag?1.25*Math.sin(a*3.14):0,drag?Math.sin(4*a):0,samplePose(action,a));
      }else tick();
      if(id===0&&f===1){snap(0,0);snap(1,1.57)}
      if(id===1&&f===36){snap(2,0);snap(3,2.65)}
      if(id===2&&f===44){snap(4,1.4);snap(5,.3)}
      if(id===2&&f===122){snap(6,1.57);snap(7,3.14)}
      if(id===3&&f===146){snap(8,0);snap(9,3.14)}
      if(id===4&&f===147){snap(10,0);snap(11,3.14)}
      if(id===7&&f===43){detail(0,.05);detail(1,1.5)}
      if(id===7&&f===95){detail(2,.7);detail(3,-1.7)}
      if(id===8&&f===47){detail(4,0);detail(5,1.43)}
      if(id===8&&f===132){detail(6,-.65);detail(7,-1.5)}
      for(const c of rig.chains){
        const end=c.joints.at(-1),p=end.joint.child;
        point.setFromMatrixPosition(p.matrixWorld);
        const d=point.distanceTo(end.shell.position);
        if(!Number.isFinite(d))throw Error('Nonfinite '+c.name);
        peak[c.kind]=Math.max(peak[c.kind]||0,Math.round(d*10)/10);
        point.applyQuaternion(rig.actor.quaternion.clone().invert());
        if(prev[c.first])speed[c.kind]=Math.max(speed[c.kind]||0,Math.round(point.distanceTo(prev[c.first])*10)/10);
        prev[c.first]=point.clone();
      }
      if(f<0||f%(moving?Math.max(2,Math.floor(count/(id===3?68:22))):6))continue;
      rig.actor.updateMatrixWorld(true);
      if(moving){inv.copy(rig.root.quaternion).invert();depthMap(true)}
      for(const [mesh,i,name,back] of samples){
        point.fromBufferAttribute(mesh.geometry.attributes.position,i);
        mesh.applyBoneTransform(i,point).sub(rig.root.position).applyQuaternion(inv);
        const x=Math.round(point.x*2+width/2),y=Math.round(-point.y*2-380);
        if(x<0||x>=width||y<0||y>=H)continue;
        const index=2*(y*width+x),depth=point.z*(back?-1:1);
        // The raised forearm can overlap a front lock on screen without
        // touching it. Test its near and far surfaces independently.
        let dist=Math.min(depth-torso[index+back],Math.max(point.z-fin[index],-point.z-fin[index+1]));
        for(const buffer of [sleeves,hands]){
          const gap=depth-buffer[index+back];
          dist=Math.min(dist,moving&&!back?Math.max(gap,-depth-buffer[index+1]):gap);
        }
        if(dist<-.5){
          bad++;
          if(!worst[name]||dist<worst[name][0])worst[name]=[+dist.toFixed(1),f,...point.toArray().map(Math.round)];
        }
      }
    }
    button?.click();
    Object.assign(rig.params,defaults);
    for(let f=0;f<270;f++)tick();
    let residual=0;
    for(const c of rig.chains)for(const a of c.joints){
      residual=Math.max(residual,point.setFromMatrixPosition(a.joint.child.matrixWorld).distanceTo(a.p));
    }
    report.push({action,bad,worst,peak,speed,residual:+residual.toFixed(3)});
  }
  return {png:sheet.toDataURL().split(',')[1],face:faces.toDataURL().split(',')[1],report,total,chains:rig.chains.length};
}
// Measure the actual skinned surface in actor space, not the helper bones.
function sway(){
  const {rig,model,renderer,scene,camera,step}=window.app;
  const rows=rig.chains.filter(c=>c.kind==='rear').map(c=>({
    name:c.name,chain:c,samples:[[],[],[],[]],peak:[0,0,0,0]
  }));
  const joint=[];
  for(const row of rows)row.chain.points.forEach((p,i)=>joint[row.chain.first+i]=row);
  const p=rig.head.position.clone();
  for(const mesh of model.children.filter(m=>m.name.startsWith('04'))){
    const {skinIndex,position}=mesh.geometry.attributes;
    for(let i=0;i<position.count;i++){
      const row=joint[skinIndex.getY(i)];
      if(!row)continue;
      const pts=row.chain.points;
      const v=(position.getY(i)-pts[0].y)/(pts.at(-1).y-pts[0].y);
      const band=[.21,.48,.72,.98].findIndex(t=>Math.abs(t-v)<.032);
      if(band>=0)row.samples[band].push([mesh,i,position.getX(i)]);
    }
  }
  const w=430,h=516;
  const sheet=document.createElement('canvas');sheet.width=w*3;sheet.height=h*2;
  const ctx=sheet.getContext('2d');ctx.fillStyle='#fbf0e7';ctx.fillRect(0,0,w*3,h*2);
  renderer.setPixelRatio(1.75);renderer.setSize(w,h,false);
  camera.top=181;camera.bottom=-181;camera.left=-181*w/h;camera.right=181*w/h;camera.updateProjectionMatrix();
  function shot(i,angle){
    const target=p.set(0,-278,i%3===0?-35:-18).clone().applyQuaternion(rig.actor.quaternion);
    camera.position.set(1400*Math.sin(angle),0,1400*Math.cos(angle)).applyQuaternion(rig.actor.quaternion).add(target);
    camera.lookAt(target);renderer.render(scene,camera);
    ctx.drawImage(renderer.domElement,i%3*w,Math.floor(i/3)*h,w,h);
  }
  rig.reset();
  shot(0,-Math.PI/2);shot(1,Math.PI);shot(2,-2.17);
  for(let f=0;f<287;f++){
    rig.advance(0,0,1.18*Math.sin(2.016*f*step));
    if(f===144){shot(3,-Math.PI/2);shot(4,Math.PI);shot(5,-2.17)}
    if(f<16||f%2)continue;
    rig.actor.updateMatrixWorld(true);
    for(const row of rows)row.samples.forEach((samples,k)=>{
      let dx=0,n=0;
      for(let i=0;i<samples.length;i+=Math.max(1,Math.floor(samples.length/80))){
        const [mesh,index,x]=samples[i];
        mesh.applyBoneTransform(index,p.fromBufferAttribute(mesh.geometry.attributes.position,index));
        dx+=p.x-x;n++;
      }
      row.peak[k]=Math.max(row.peak[k],Math.abs(dx/n));
    });
  }
  return {png:sheet.toDataURL().split(',')[1],rows:rows.map(({name,peak})=>[name,...peak.map(d=>+d.toFixed(2))])};
}
async function recordSway(page){
  const {spawn}=require('node:child_process');
  const {once}=require('node:events');
  const encoder=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','30',
    '-i','pipe:0','-an','-c:v','libx264','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',
    'hair-sway.mp4'],{windowsHide:true,stdio:['pipe','ignore','inherit']});
  const done=once(encoder,'close');
  try{
    await page.exposeFunction('sendFrame',async data=>{
      if(!encoder.stdin.write(Buffer.from(data,'base64')))await once(encoder.stdin,'drain');
    });
    await page.evaluate(async()=>{
      const {rig,scene,renderer,camera,step}=window.app;
      rig.reset();
      renderer.setClearColor(0xfbf0e7,1);
      renderer.setPixelRatio(1);renderer.setSize(864,960,false);
      camera.top=240;camera.bottom=-240;camera.left=-216;camera.right=216;camera.updateProjectionMatrix();
      const smooth=x=>{const k=Math.max(0,Math.min(1,x));return k*k*(3-2*k)};
      const center=rig.root.position.clone();
      for(let f=0;f<540;f++){
        const t=f*step,rotate=smooth((t-.42)/1.14),sweep=smooth((t-1.52)/.45)*smooth((5.44-t)/.66);
        const yaw=rotate*Math.PI/2+sweep*Math.sin(3.5*(t-1.7));
        rig.advance(0,0,yaw);
        if(f%3)continue;
        // Track the back after the first turn so inertial motion is visible.
        const a=yaw-Math.PI/2*(1+rotate);
        center.set(0,-240,-34).applyQuaternion(rig.actor.quaternion);
        camera.position.set(1400*Math.sin(a),0,1400*Math.cos(a)).add(center);
        camera.lookAt(center);
        renderer.render(scene,camera);
        await window.sendFrame(renderer.domElement.toDataURL().split(',')[1]);
      }
    });
  }finally{
    encoder.stdin.end();
    assert.equal((await done)[0],0);
  }
}
async function main(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:860},reducedMotion:'reduce',acceptDownloads:true});
    const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,300))});
    if(process.argv.includes('ui')){
      await page.goto(pathToFileURL(path.resolve('index.html')).href);
      await page.waitForSelector('body.ready');
      await page.locator('#tune').click();
      await page.locator('[data-move=shake]').click();
      await page.waitForTimeout(500);
      const sample=()=>page.evaluate(()=>{
        const buf=document.createElement('canvas');buf.width=120;buf.height=120;
        const ctx=buf.getContext('2d');ctx.drawImage(document.querySelector('#view'),0,0,120,120);
        const d=ctx.getImageData(0,0,120,120).data;
        let h=0,n=0;
        for(let i=0;i<d.length;i+=4)if(d[i+3]){h=(h*31+d[i]+i)|0;n++}
        if(n<300)throw Error('Blank');
        return h;
      });
      for(const [w,h,s] of [[1280,860,'desktop'],[390,844,'mobile']]){
        await page.setViewportSize({width:w,height:h});
        const a=await sample();await page.waitForTimeout(550);
        assert.notEqual(await sample(),a);
        await page.screenshot({path:'physics-'+s+'.png'});
        await page.locator('#bones').click();await page.waitForTimeout(250);
        await page.screenshot({path:'bones-'+s+'.png'});
        await page.locator('#volumes').click();
        await page.locator('#wind').fill('90');await page.waitForTimeout(200);
        await page.screenshot({path:'collisions-'+s+'.png'});
        await page.locator('#restore').click();
        await page.locator('[data-move=nod]').click();
      }
      await page.locator('#enable').click();assert.ok(await page.locator('#gravity').isDisabled());
      await page.locator('#restore').click();assert.equal(await page.locator('#wind').inputValue(),'0');
      await page.locator('#close').click();
      console.log('UI ok');
    }else{
      await page.setContent(fs.readFileSync('template.html','utf8'));
      const js=buildSync({stdin:{contents:script,resolveDir:process.cwd()},bundle:true,write:false,format:'iife'}).outputFiles[0].text;
      await page.addScriptTag({content:js});
      if(process.argv.includes('clip')){
        await recordSway(page);
        assert.deepEqual(errors,[]);
        return;
      }
      if(process.argv.includes('sway')){
        const {png,rows}=await page.evaluate(sway);
        const before=process.argv.includes('before');
        fs.writeFileSync(before?'sway-before.png':'sway.png',Buffer.from(png,'base64'));
        for(const [name,...peak] of rows){
          console.log(name,...peak);
          if(!before)assert.ok(peak.every((n,i)=>Number.isFinite(n)&&(!i||n>peak[i-1])),'Pinned length: '+name);
        }
        assert.deepEqual(errors,[]);
        return;
      }
      const moving=process.argv.includes('motion'),drag=process.argv.includes('drag');
      const r=await page.evaluate(examine,{moving,drag});
      if(!moving){
        fs.writeFileSync('motion-check.png',Buffer.from(r.png,'base64'));
        fs.writeFileSync('stress-check.png',Buffer.from(r.face,'base64'));
      }
      console.log('bones',r.total,'chains',r.chains);
      for(const a of r.report)console.log(JSON.stringify(a));
      assert.ok(r.report.every(a=>a.bad===0&&a.residual<.05),'Clearance or rest-pose regression');
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
main().catch(err=>{console.error(err);process.exitCode=1});
