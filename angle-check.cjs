const fs=require('node:fs');
const {chromium}=require('playwright');
const {buildSync}=require('esbuild');
const {PNG}=require('pngjs');
const assert=require('node:assert/strict');
const args=process.argv.slice(2);
function checkParting({width,data}){
  const ink=(x,y)=>{
    const k=(y*width+x)*4;
    return data[k]<85&&data[k+1]<82&&data[k+2]<132;
  };
  // At this zoom, each central seam must reach the bangs below the split
  // with a connected path of dark pixels, not two separate tapered strokes.
  for(const sign of [-1,1]){
    let prev=[];
    for(let y=210;y<=438;y++){
      const next=[];
      for(let dx=80;dx<=165;dx++){
        const x=400+sign*dx;
        if(ink(x,y)&&(y===210||prev.some(p=>Math.abs(p-x)<=1)))next.push(x);
      }
      assert.ok(next.length,'Broken center seam at '+sign+', '+y);
      prev=next;
    }
    for(const [y,r] of [[170,206],[200,223],[230,238],[255,249]]){
      const mark=Array.from({length:17},(_,i)=>400+sign*(r+i-8));
      assert.ok(mark.some(x=>ink(x,y)),'Outer parting off front guide at '+y);
    }
  }
}
// Measure solid lash ink in the fixed-scale front view, excluding AA, hair
// outlines and thin tips. Use both eyes so an off-center change is caught.
function eyeSpacing({width,data}){
  const span=offset=>{
    const columns=[];
    for(let x=offset+80;x<offset+320;x++){
      let ink=0;
      for(let y=541;y<=620;y++){
        const i=4*(y*width+x);
        if(data[i]===39&&data[i+1]===32&&data[i+2]===62)ink++;
      }
      if(ink>=3)columns.push(x);
    }
    assert.ok(columns.length>160,'Missing upper lash');
    return [columns[0],columns.at(-1)];
  };
  const [a,b]=span(0),[c,d]=span(400);
  const left=b-a+1,right=d-c+1,gap=c-b-1;
  assert.ok(Math.abs(left-right)<4,'Asymmetric eye widths');
  return {left,right,gap,ratio:2*gap/(left+right)};
}
const probe=fs.readFileSync('viewer.js','utf8')+`
window.checkTips=()=>{
  // After geometry merging, a tip is the one vertex shared by every
  // triangle in a cross-section fan. Match its full deformation data.
  function tips(g){
    const {position,skinIndex,skinWeight}=g.attributes;
    const uses=new Uint16Array(position.count);
    for(const i of g.index.array)uses[i]++;
    const found=new Set();
    for(let i=0;i<uses.length;i++)if(uses[i]>=28){
      const signature=[position,skinIndex,skinWeight,...(g.morphAttributes.position||[])]
        .flatMap(a=>Array.from(a.array.subarray(i*a.itemSize,(i+1)*a.itemSize)));
      found.add(signature.join(','));
    }
    return found;
  }
  const stats={};
  for(const name of ['02 Fringe','03 Headband and ribbon','04 Long hair','04 Long hair / locks']){
    const ends=tips(model.getObjectByName(name).geometry);
    const hull=tips(lines.getObjectByName(name+' / contour').geometry);
    for(const key of hull)if(!ends.has(key))throw Error('Detached tip: '+name);
    stats[name]=[ends.size,hull.size];
  }
  return stats;
};
// Hold the pose and yaw fixed. Only the projection of the fringe should
// change with elevation, not the positions of the hair, ink or outlines.
window.checkPitch=()=>{
  const locks=[...model.children,...lines.children].filter(m=>m.isMesh&&
    /^(02 |03 Headband|04 )/.test(m.name));
  const cam=new T.OrthographicCamera(-110,110,110,-110,1,2500);
  const point=new T.Vector3(),base=new T.Vector3();
  const peaks={};
  for(const angle of [0,36,-57,90,158]){
    const a=angle*PI/180;
    const samples=locks.map(m=>new Float64Array(m.geometry.attributes.position.count*3));
    let peak=0;
    for(const deg of [0,-37,8,19,33,45,55,69,76]){
      const p=deg*PI/180;
      cam.position.set(sin(a)*cos(p),sin(p),cos(a)*cos(p));
      cam.lookAt(0,0,0);cam.updateMatrixWorld();
      scene.onBeforeRender(renderer,scene,cam);
      for(const [k,m] of locks.entries()){
        const buf=samples[k];
        for(let i=0;i<buf.length/3;i++){
          m.getVertexPosition(i,point);
          if(!deg)point.toArray(buf,i*3);
          else peak=Math.max(peak,point.distanceTo(base.fromArray(buf,i*3)));
        }
      }
    }
    peaks[angle]=peak;
  }
  return peaks;
};
window.backTips=()=>rig.chains.filter(c=>/^Back_(Part|[LR][456])$/.test(c.name))
  .map(c=>-c.points.at(-1).y);
window.checkFaceContour=()=>{
  // A zero morph delta leaves these regions fixed at every blend weight.
  for(const mesh of [model.getObjectByName('01 Head / face'),lines.getObjectByName('01 Head / face / contour')]){
    const g=mesh.geometry,p=g.attributes.position,delta=g.morphAttributes.position[0];
    for(let i=0;i<p.count;i++){
      const d=-p.getY(i),r=Math.abs(p.getX(i));
      const eye=d>=141&&d<=162&&r>=11;
      const jaw=d>=195||(d>=171&&r>=23);
      if((eye||jaw)&&Math.hypot(delta.getX(i),delta.getY(i),delta.getZ(i))>1e-5)
        throw Error(mesh.name+' high-angle correction moved '+(eye?'eye':'jaw')+' at '+i);
    }
  }
};
window.elevate=(views,size,columns,portrait=false)=>{
  const sheet=document.createElement('canvas');
  sheet.width=size*columns;sheet.height=size*Math.ceil(views.length/columns);
  const ctx=sheet.getContext('2d');ctx.fillStyle='#fbf0e7';ctx.fillRect(0,0,sheet.width,sheet.height);
  const temple=portrait==='temple';
  const profile=portrait==='profile';
  const tips=portrait==='tips';
  const body=typeof portrait==='number';
  const r=body?portrait:tips?22:profile?88.9:temple?61:portrait?54.4:107;
  const cam=new T.OrthographicCamera(-r,r,r,-r,1,2500);
  renderer.setPixelRatio(2);renderer.setSize(size,size,false);
  for(const [i,[pitch,yaw,focus,hide]] of views.entries()){
    if(body)for(const root of [model,lines])for(const obj of root.children){
      if(obj.isMesh)obj.visible=!hide?.includes(obj.name.slice(0,2));
    }
    const p=pitch*PI/180,a=yaw*PI/180;
    const center=focus?new T.Vector3(...focus):profile?new T.Vector3(0,-146.2,-4):temple?new T.Vector3(0,-128,29):portrait?new T.Vector3(0,-125,27):new T.Vector3(0,-133,7);
    cam.position.set(sin(a)*cos(p),sin(p),cos(a)*cos(p)).multiplyScalar(1200).add(center);
    cam.lookAt(center);renderer.render(scene,cam);
    if(profile){
      const ray=new T.Raycaster();
      // Sample the area below the ear that the old crown covered.
      window.lockHits=[];
      for(const [x,y] of [[375,478],[338,533],[316,615],[275,710],[235,758]]){
        ray.setFromCamera(new T.Vector2(2*x/size-1,1-2*y/size),cam);
        window.lockHits.push(ray.intersectObjects(model.children,false)[0]?.object.name);
      }
    }
    const ink=scene.children.filter(m=>m.name.startsWith('01 Brow_'));
    if(ink.length&&!tips&&!body){
      const weight=model.getObjectByName('01 Head / face').morphTargetInfluences[0];
      if(!yaw&&pitch===33&&weight<.99)throw Error('Missing high-angle correction');
      if((!pitch||Math.abs(yaw)>=85)&&weight!==0)throw Error('Unintended portrait deformation');
      if(!yaw&&[0,33].includes(pitch)){
        const pixels=()=>{
          ctx.drawImage(viewer,0,0,size,size);
          return ctx.getImageData(0,0,size,size).data;
        };
        const top=pixels();
        for(const m of ink)m.material.visible=false;
        renderer.render(scene,cam);
        const base=pixels(),diff=[0,0];
        for(let k=0;k<base.length;k+=4){
          if(base[k]-top[k]>10)diff[Number((k/4)%size>=size/2)]++;
        }
        if(diff.some(n=>n<25||n>size*size*.004))throw Error('Brow visibility: '+diff);
        for(const m of ink)m.material.visible=true;
        renderer.render(scene,cam);
      }
    }
    ctx.drawImage(viewer,i%columns*size,Math.floor(i/columns)*size,size,size);
  }
  return sheet.toDataURL().split(',')[1];
};
window.checkBrowTurn=()=>{
  const ink=['01 Brow_L','01 Brow_R'].map(name=>scene.children.find(m=>m.name===name));
  const cam=new T.OrthographicCamera(-90,90,90,-90,1,2500);
  const center=new T.Vector3(0,-134,0);
  const tile=document.createElement('canvas');tile.width=tile.height=360;
  const ctx=tile.getContext('2d',{willReadFrequently:true});
  renderer.setPixelRatio(1);renderer.setSize(360,360,false);
  const pixels=()=>{
    renderer.render(scene,cam);
    ctx.clearRect(0,0,360,360);ctx.drawImage(viewer,0,0);
    return ctx.getImageData(0,0,360,360).data;
  };
  const counts={};
  for(const yaw of [-90,-52,52,90,180]){
    const a=yaw*PI/180;
    cam.position.set(sin(a),0,cos(a)).multiplyScalar(1200).add(center);
    cam.lookAt(center);
    const top=pixels();
    counts[yaw]=ink.map(m=>{
      m.material.visible=false;
      const base=pixels();
      m.material.visible=true;
      let n=0;
      for(let i=0;i<base.length;i+=4)if(base[i]-top[i]>10)n++;
      return n;
    });
  }
  return counts;
};`;
async function main(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']});
  try{
    const page=await browser.newPage({reducedMotion:'reduce'});
    const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
    await page.setContent(fs.readFileSync('template.html','utf8'));
    await page.addScriptTag({content:buildSync({stdin:{contents:probe,resolveDir:process.cwd()},bundle:true,write:false,format:'iife'}).outputFiles[0].text});
    const shot=async(views,size,columns,portrait=false)=>Buffer.from(await page.evaluate(opts=>window.elevate(...opts),[views,size,columns,portrait]),'base64');
    if(args.includes('drape')){
      const before=args.includes('baseline'),label=before?'before':'after';
      if(!before){
        const tips=await page.evaluate(()=>window.backTips());
        assert.equal(tips.length,7);
        assert.ok(Math.max(...tips)-Math.min(...tips)<=10,'Uneven rear locks: '+tips);
      }
      if(args.includes('close')){
        const close=[[0,-90,[0,-311,-80]],[0,180,[0,-311,-80]],[0,-134,[0,-311,-80]]];
        fs.writeFileSync('drape-close.png',await shot(close,614,3,145));
        return;
      }
      const portraits=await shot([[12,-12,[0,-114,19]],[0,0,[0,-114,19]],[20,33,[0,-114,19]]],484,3,83);
      const locks=await shot([[0,-90],[0,180],[0,129],[0,0],[0,90],[16,-145]].map(([p,a])=>[p,a,[0,-247,-27]]),546,3,218);
      for(const [name,pic] of [['scalp',portraits],['drape',locks]]){
        fs.writeFileSync(name+'-'+label+'.png',pic);
        if(before||!fs.existsSync(name+'-before.png'))continue;
        const old=PNG.sync.read(fs.readFileSync(name+'-before.png')),now=PNG.sync.read(pic);
        const size=old.width/3;
        const out=new PNG({width:2*size,height:2*size});
        for(const [row,src] of [old,now].entries())PNG.bitblt(src,out,0,0,2*size,size,0,row*size);
        fs.writeFileSync(name+'-compare.png',PNG.sync.write(out));
      }
      assert.deepEqual(errors,[]);
      return;
    }
    if(args.includes('jaw')){
      const views=[[25,31,[0,-162,34]],[25,0,[0,-162,34]]];
      const pic=await shot(views,590,2,true);
      const before=args.includes('baseline');
      fs.writeFileSync(before?'jaw-before.png':'jaw-after.png',pic);
      if(!before){
        await page.evaluate(()=>window.checkFaceContour());
        const proof=new PNG({width:1180,height:1180});
        PNG.bitblt(PNG.sync.read(fs.readFileSync('jaw-before.png')),proof,0,0,1180,590,0,0);
        PNG.bitblt(PNG.sync.read(pic),proof,0,0,1180,590,0,590);
        fs.writeFileSync('jaw-compare.png',PNG.sync.write(proof));
      }
      assert.deepEqual(errors,[]);
      return;
    }
    if(args.includes('pitch')){
      const before=args.includes('baseline');
      const views=[[0,0],[16,0],[28,0],[42,0],[58,0],[30,32],[37,-56],[19,87]];
      const png=await shot(views,384,4);
      fs.writeFileSync(before?'pitch-v18.png':'pitch-views.png',png);
      const peaks=await page.evaluate(()=>window.checkPitch());
      console.log('Max camera-only hair displacement by yaw:',peaks);
      if(!before){
        const out=new PNG({width:1536,height:768});
        PNG.bitblt(PNG.sync.read(fs.readFileSync('pitch-v18.png')),out,0,0,1536,384,0,0);
        PNG.bitblt(PNG.sync.read(png),out,0,0,1536,384,0,384);
        fs.writeFileSync('pitch-comparison.png',PNG.sync.write(out));
        assert.ok(Object.values(peaks).every(d=>d<.0001),'Pitch changes hair geometry');
        const around=[[-22,0],[-31,-35],[-14,65],[-18,121],[26,-24],[47,51],[35,-113],[51,180]];
        fs.writeFileSync('pitch-orbit.png',await shot(around,380,4));
      }
      assert.deepEqual(errors,[]);
      return;
    }
    if(args.includes('body')){
      const baseline=args.includes('baseline');
      const torso=[0,-346,-8],cut=['04'],bare=['04','07','08'];
      const views=[[0,90,torso],[0,90,torso,bare],[0,150,torso,cut],
        [0,0,torso],[4,54,torso],[0,180,torso]];
      fs.writeFileSync(baseline?'torso-v17.png':'torso.png',await shot(views,566,3,191));
      if(args.includes('quick'))return;
      const side=PNG.sync.read(await shot([[0,90,[0,-512,0]]],1024,1,512));
      fs.writeFileSync(baseline?'side-v17.png':'side-v18.png',PNG.sync.write(side));
      if(!baseline){
        const out=new PNG({width:1092,height:1024});
        for(const [i,img] of [PNG.sync.read(fs.readFileSync('docs/body-reference.png')),PNG.sync.read(fs.readFileSync('docs/iterations/side-v17.png')),side].entries()){
          PNG.bitblt(img,out,i===0?364:369,0,364,1024,i*364,0);
        }
        fs.writeFileSync('side-comparison.png',PNG.sync.write(out));
        const rear=[[0,90],[0,125],[0,180],[0,-105],[-19,-142],[25,152]];
        fs.writeFileSync('tail-views.png',await shot(rear.map(([p,a])=>[p,a,[0,-521,-85]]),430,3,199));
      }
      const detail=[[0,90,[61,-272,0]],[20,55,[61,-268,0]],[22,124,[61,-267,0],cut],
        [0,90,[0,-380,-38],['04','07','08']],[8,145,[0,-389,-36],cut],[0,20,[0,-374,22]]];
      fs.writeFileSync(baseline?'bodice-v17.png':'bodice.png',await shot(detail,452,3,79));
      assert.deepEqual(errors,[]);
      return;
    }
    if(args.includes('tips')){
      const views=[
        [0,0,[-33,-182,16]],[0,-42,[-33,-182,16]],[0,-89,[-33,-182,16]],
        [0,-82,[-5,-149,42]],[-11,62,[6,-154,46]],[0,0,[-7,-152,47]],
        [0,0,[52,-318,55]],[0,140,[118,-403,-92]],[0,-90,[0,-39,57]]
      ];
      const pic=await shot(views,448,3,'tips');
      const before=args.includes('baseline');
      fs.writeFileSync(before?'tips-before.png':'tips-after.png',pic);
      if(!before){
        const old=PNG.sync.read(fs.readFileSync('tips-before.png')),now=PNG.sync.read(pic);
        const tips=await page.evaluate(()=>window.checkTips());
        console.log('Tip counts [hair, contour]:',tips);
        assert.deepEqual(tips,{
          '02 Fringe':[9,9],'03 Headband and ribbon':[1,1],
          '04 Long hair':[14,12],'04 Long hair / locks':[7,7]
        });
        const proof=new PNG({width:1344,height:820});
        for(const [i,source] of [old,now].entries()){
          for(const [j,x,y] of [[0,0,24],[1,0,462],[2,448,464]]){
            PNG.bitblt(source,proof,x,y,448,410,448*j,i*410);
          }
        }
        fs.writeFileSync('tips-compare.png',PNG.sync.write(proof));
      }
      assert.deepEqual(errors,[]);
      return;
    }
    if(args.includes('sweep')){
      const views=[[0,0],[0,20],[0,30],[0,40],[0,49],[0,55],[0,62],[0,70],[0,80]];
      fs.writeFileSync('parting-sweep.png',await shot(views,480,3,'temple'));
      assert.deepEqual(errors,[]);
      return;
    }
    if(args.includes('profile')){
      const before=args.includes('baseline');
      const img=await shot([[-1,-77]],850,1,'profile');
      fs.writeFileSync(before?'profile-v15.png':'profile-detail.png',img);
      if(!before){
        const hit=await page.evaluate(()=>window.lockHits);
        assert.ok(hit.every(name=>name&&name!=='02 Crown'),'Crown still covers the side locks: '+hit);
        const side=PNG.sync.read(img);
        const marked=(y,left,right)=>{
          for(let x=left;x<=right;x++){
            const k=4*(y*side.width+x);
            if(side.data[k]<83&&side.data[k+1]<80&&side.data[k+2]<126)return true;
          }
          return false;
        };
        for(const [y,x] of [[102,555],[150,542],[230,538],[305,539],[412,553]]){
          assert.ok(marked(y,x-8,x+8),'Temple sweep off guide at '+y);
        }
        for(let y=354;y<=386;y++)assert.ok(!marked(y,533,554),'Expected a gap above the outer eye');
        const proof=new PNG({width:1700,height:850});
        PNG.bitblt(PNG.sync.read(fs.readFileSync('profile-v15.png')),proof,0,0,850,850,0,0);
        PNG.bitblt(side,proof,0,0,850,850,850,0);
        fs.writeFileSync('profile-compare.png',PNG.sync.write(proof));
      }
      assert.deepEqual(errors,[]);
      return;
    }
    if(args.includes('temple')){
      const before=args.includes('baseline');
      const img=await shot([[0,0],[0,-44],[0,-84],[0,-90],[-8,63],[31,25]],520,3,'temple');
      fs.writeFileSync(before?'temple-v16.png':'temple-turn.png',img);
      if(!before){
        const proof=new PNG({width:1560,height:1040});
        PNG.bitblt(PNG.sync.read(fs.readFileSync('temple-v16.png')),proof,0,0,1560,520,0,0);
        PNG.bitblt(PNG.sync.read(img),proof,0,0,1560,520,0,520);
        fs.writeFileSync('temple-v17-compare.png',PNG.sync.write(proof));
      }
      assert.deepEqual(errors,[]);
      return;
    }
    if(args.includes('detail')){
      const before=args.includes('baseline');
      const front=await shot([[0,0]],800,1,true);
      fs.writeFileSync(before?'face-v13.png':'face-detail.png',front);
      if(!before){
        const face=PNG.sync.read(front),previous=PNG.sync.read(fs.readFileSync('face-v13.png'));
        const spacing=eyeSpacing(face);
        checkParting(face);
        console.log('Eye spacing:',eyeSpacing(previous),'->',spacing);
        assert.ok(Math.abs(spacing.ratio-1)<.06,'Expected a one-eye gap');
        const proof=new PNG({width:1600,height:760});
        PNG.bitblt(previous,proof,0,0,800,760,0,0);
        PNG.bitblt(face,proof,0,0,800,760,800,0);
        fs.writeFileSync('face-compare.png',PNG.sync.write(proof));
      }
      fs.writeFileSync(before?'face-turn-v13.png':'face-turn.png',await shot([[6,34],[-9,-58],[0,90],[25,12]],460,2,true));
      assert.deepEqual(errors,[]);
      return;
    }
    const before=args.includes('before');
    if(!before&&!args.includes('single')){
      const counts=await page.evaluate(()=>window.checkBrowTurn());
      console.log('Visible brow pixels [L, R] per yaw:',counts);
      for(const sign of [-1,1]){
        const near=sign>0?0:1;
        assert.ok(counts[sign*52][near]>40,'Missing three-quarter brow');
        assert.ok(counts[sign*90][near]>20,'Missing profile brow');
        assert.equal(counts[sign*90][1-near],0,'Far brow shows through head');
      }
      assert.deepEqual(counts[180],[0,0],'Brows visible from behind');
    }
    const img=await shot([[33,0]],600,1);
    fs.writeFileSync(before?'high-before.png':'high-after.png',img);
    if(!before){
      const ref=PNG.sync.read(fs.readFileSync('docs/high-angle-reference.png'));
      const proof=new PNG({width:1800,height:600});
      for(let j=0;j<600;j++)for(let i=0;i<600;i++){
        const start=4*(Math.floor(j*ref.height/600)*ref.width+Math.floor(i*ref.width/600));
        proof.data.set(ref.data.subarray(start,start+4),4*(i+1800*j));
      }
      PNG.bitblt(PNG.sync.read(fs.readFileSync('high-before.png')),proof,0,0,600,600,600,0);
      PNG.bitblt(PNG.sync.read(img),proof,0,0,600,600,1200,0);
      fs.writeFileSync('high-compare.png',PNG.sync.write(proof));
    }
    if(!args.includes('single')){
      const views=[[0,0],[20,0],[38,-4],[51,0],[68,0],[34,38],[29,-59],[0,90]];
      const sheet=await shot(views,406,4);
      fs.writeFileSync(before?'high-angles-before.png':'high-angles.png',sheet);
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
