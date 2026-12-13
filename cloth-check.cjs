const {chromium}=require('playwright');
const {buildSync}=require('esbuild');
const {PNG}=require('pngjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const inject=fs.readFileSync('viewer.js','utf8')+`
import {durations,samplePose} from './body-motion.js';
window.outfitSheet=(tiles,cols)=>{
  const w=556,h=500;
  const sheet=document.createElement('canvas');
  sheet.width=w*cols;sheet.height=h*Math.ceil(tiles.length/cols);
  const ctx=sheet.getContext('2d');
  ctx.fillStyle='#fbf0e7';ctx.fillRect(0,0,sheet.width,sheet.height);
  renderer.setPixelRatio(2);renderer.setSize(w,h,false);
  for(const [i,[a,p,y,H,x=0,z=0,mode,t,hide=[]]] of tiles.entries()){
    for(const root of [model,lines])for(const obj of root.children)obj.visible=!hide.includes(obj.name.slice(0,2));
    rig.reset();
    for(let k=-26;mode&&k<=0;k++)rig.advance(0,0,0,0,samplePose(mode,t*durations[mode]+k*step));
    const W=H*w/h;
    const cam=new T.OrthographicCamera(-W/2,W/2,H/2,-H/2,1,3000);
    const target=new T.Vector3(x+rig.root.position.x,-y,z);
    cam.position.set(sin(a)*cos(p),sin(p),cos(a)*cos(p)).multiplyScalar(1200).add(target);
    cam.lookAt(target);
    renderer.render(scene,cam);
    ctx.drawImage(viewer,w*(i%cols),h*Math.floor(i/cols),w,h);
  }
  return sheet.toDataURL().split(',')[1];
};`;
async function main(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']});
  try{
    const page=await browser.newPage({reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const js=buildSync({stdin:{contents:inject,resolveDir:process.cwd()},bundle:true,format:'iife',write:false}).outputFiles[0].text;
    await page.setContent(fs.readFileSync('template.html','utf8'));
    await page.addScriptTag({content:js});
    const sheet=async(name,tiles,cols=3)=>{
      const data=await page.evaluate(([tiles,cols])=>window.outfitSheet(tiles,cols),[tiles,cols]);
      fs.writeFileSync(name+(process.argv.includes('before')?'-before':'')+'.png',Buffer.from(data,'base64'));
    };
    if(process.argv.includes('collar')){
      const bare=['01','02','03','04'];
      if(process.argv.includes('inside')){
        const nape=['01','02','03','05','06','07','08','09','10','11','12','13'];
        await sheet('nape',[
          [0,-.2,245,200,0,0,null,0,nape],[-1.12,-.3,229,145,-25,0,null,0,['01','02','03']],
          [-1.18,-.44,225,114,-27,5],[-1.35,.09,235,117,-31,0],[1.98,.46,229,130,27,0,null,0,bare],
          [.67,.28,235,85,0,33,null,0,bare]
        ]);
      }
      await sheet('collar',[
        [0,0,253,166,0,16],[-Math.PI/2,0,242,154,-32,0],[.92,.18,241,108,0,31],
        [-1.98,-.09,238,153,-28,0],[0,.1,248,170,0,12,null,0,bare],[1.35,.34,248,159,40,0,null,0,bare]
      ]);
      if(process.argv.includes('compare')){
        const proof=new PNG({width:1668,height:840});
        for(const [row,suffix] of ['-before',''].entries()){
          const src=PNG.sync.read(fs.readFileSync('collar'+suffix+'.png'));
          PNG.bitblt(src,proof,0,36,1668,420,0,row*420);
        }
        fs.writeFileSync('collar-compare.png',PNG.sync.write(proof));
      }
      if(process.argv.includes('motion'))await sheet('collar-motion',[
        [-.5,.12,259,195,0,15,'dance',.41],[.76,-.2,243,196,0,0,'run',.35],[1.56,.04,235,173,0,0,'walk',.2],
        [0,.1,245,216,0,0,'dance',.75],[1.92,-.18,238,180,0,0,'run',.11],[-.67,.31,235,189,0,0,'dance',.62]
      ]);
      assert.deepEqual(errors,[]);
      return;
    }
    if(process.argv.includes('profile')){
      await sheet('shoe-profile',[
        [-1.32,.09,949,114,-6,21],[-Math.PI/2,0,949,114,0,21],[-1.91,.02,949,114,-6,18],
        [-.82,.24,949,130,-6,19],[.01,.1,949,114,0,19],[2.77,-.14,949,114,0,20]
      ]);
      if(process.argv.includes('compare')){
        const proof=new PNG({width:1668,height:836});
        for(const [row,suffix] of ['-before',''].entries()){
          const src=PNG.sync.read(fs.readFileSync('shoe-profile'+suffix+'.png'));
          PNG.bitblt(src,proof,0,43,1668,418,0,row*418);
        }
        fs.writeFileSync('shoe-profile-compare.png',PNG.sync.write(proof));
      }
      assert.deepEqual(errors,[]);
      return;
    }
    if(process.argv.includes('shoes')){
      const side=Math.PI/2;
      await sheet('shoes',[
        [0,0,933,135],[side,0,933,135,0,21],[Math.PI,0,933,135],
        [.78,.28,935,153,0,17],[1.96,.1,932,151,0,19],[-.51,.89,939,141,0,17]
      ]);
      await sheet('skirt-line',[[0,0,602,451],[side,0,602,451,0,-42],[Math.PI,0,602,451]]);
      if(process.argv.includes('compare')){
        for(const [name,w,h] of [['shoes',442,381],['skirt-line',474,500]]){
          const proof=new PNG({width:w*3,height:h*2});
          for(const [row,suffix] of ['-before',''].entries()){
            const src=PNG.sync.read(fs.readFileSync(name+suffix+'.png'));
            for(let i=0;i<3;i++)PNG.bitblt(src,proof,556*i+(556-w)/2,500-h,w,h,i*w,row*h);
          }
          fs.writeFileSync(name+'-compare.png',PNG.sync.write(proof));
        }
      }
      if(process.argv.includes('motion'))await sheet('shoes-motion',[
        [1.28,0,895,275,0,5,'walk',.18],[-.26,.22,900,260,0,4,'walk',.54],[2.8,.15,890,279,0,0,'dance',.5],
        [1.57,0,884,310,0,-22,'run',.09],[.5,.1,891,302,0,2,'run',.84],[-.8,.23,910,215,0,4,'dance',.64]
      ]);
      assert.deepEqual(errors,[]);
      return;
    }
    await sheet('cloth-detail',[
      [0,0,309,214],[.89,.1,315,206,24,18],[2.42,-.15,427,214,0,-108],
      [.45,.12,504,270,16,62],[.1,-.07,724,203,47,60],[2.95,.1,640,352,0,-69]
    ]);
    if(process.argv.includes('compare')){
      const proof=new PNG({width:1320,height:808});
      for(const [row,suffix] of ['-before',''].entries()){
        const src=PNG.sync.read(fs.readFileSync('cloth-detail'+suffix+'.png'));
        for(const [col,[x,y]] of [[614,29],[1170,63],[665,592]].entries()){
          PNG.bitblt(src,proof,x,y,440,404,col*440,row*404);
        }
      }
      fs.writeFileSync('cloth-compare.png',PNG.sync.write(proof));
    }
    if(process.argv.includes('motion'))await sheet('cloth-motion',[
      [-.5,.12,310,245,0,15,'dance',.41],[.76,-.2,329,253,0,0,'run',.35],[3.14,.04,425,252,0,-108,'walk',.2],
      [0,.1,581,392,0,65,'dance',.75],[1.45,-.18,710,280,0,0,'run',.11],[-2.15,.31,645,388,0,-88,'dance',.62]
    ]);
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
