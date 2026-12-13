const {chromium}=require('playwright');
const {buildSync}=require('esbuild');
const fs=require('node:fs');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:840},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
    await page.setContent(fs.readFileSync('template.html','utf8'));
    const contents=fs.readFileSync('viewer.js','utf8')+'\nwindow.qa={model,lines,rig,face,portrait,renderer,scene,camera,T};';
    await page.addScriptTag({content:buildSync({stdin:{contents,resolveDir:process.cwd()},bundle:true,write:false,format:'iife'}).outputFiles[0].text});
    await page.waitForSelector('body.ready');
    await page.click('#expression');
    const metrics=await page.evaluate(()=>{
      const {model,rig,face,T}=window.qa;
      const byId=id=>document.getElementById(id);
      const set=(id,x)=>{
        const el=byId(id);el.value=x;el.dispatchEvent(new Event('input'));
      };
      function draw(time=performance.now()){
        face.update(time);
        rig.actor.updateMatrixWorld(true);
      }
      function length(name){
        const p=model.getObjectByName(name).geometry.attributes.position;
        let prev,d=0;
        for(let i=0;i<p.count;i+=6){
          const point=new T.Vector3().fromBufferAttribute(p,i+2).lerp(new T.Vector3().fromBufferAttribute(p,i+3),.5);
          if(prev)d+=point.distanceTo(prev);
          prev=point;
        }
        return d;
      }
      const names=['01 Brow_L','01 Brow_R'],rest=length(names[0]);
      let maxError=0;
      for(const lift of [-100,0,100])for(const tilt of [-100,0,100])for(const curve of [-100,0,100]){
        set('browLift',lift);set('browTilt',tilt);set('browCurve',curve);
        for(const name of names)maxError=Math.max(maxError,Math.abs(length(name)/rest-1));
      }
      face.reset();draw();
      const canvas=model.getObjectByName('01 Head / face').material.map.image;
      // Read from a copy to avoid switching the source between GPU and
      // software rasterizers during the blink comparison.
      const copy=document.createElement('canvas');
      copy.width=775;copy.height=245;
      const ctx=copy.getContext('2d',{willReadFrequently:true});
      const pixels=(source=canvas)=>{
        ctx.drawImage(source,-390,-810);
        return ctx.getImageData(0,0,copy.width,copy.height).data;
      };
      function changed(a,b){
        let count=0;
        for(let k=0;k<a.length;k+=4)if(Math.abs(a[k]-b[k])>20)count++;
        return count;
      }
      const open=pixels();
      byId('blink').click();
      const start=performance.now();
      draw(start+125);const shut=pixels();
      draw(start+330);const restored=pixels();
      set('gazeX',100);set('gazeY',100);set('pupil',165);draw();
      const gaze=changed(open,pixels());
      set('eyeOpen',0);draw();const leak=changed(shut,pixels());
      // The underside should sweep up to a single tip, short of the hair.
      const scale=canvas.width/240;
      function cleanTips(data,smiling){
        for(const s of [-1,1]){
          let end=0,previous=copy.height;
          for(let dx=Math.round(45*scale);dx<=58*scale;dx++){
            const x=canvas.width/2-390+(s<0?-dx-1:dx);
            let bottom=-1,runs=0,ink=false;
            for(let row=0;row<copy.height;row++){
              const dark=data[4*(row*copy.width+x)]<85;
              if(dark&&!ink)runs++;
              if(dark)bottom=row;
              ink=dark;
            }
            if(!smiling&&bottom>previous+1||dx>53.5*scale&&runs>1)return false;
            if(bottom>=0)end=dx/scale;
            previous=bottom;
          }
          if(end<55||end>57)return false;
        }
        return true;
      }
      face.reset('happy');draw();
      const tips=cleanTips(shut,false)&&cleanTips(pixels(),true);
      face.reset();byId('autoBlink').click();
      const auto=performance.now();
      draw(auto+520);draw(auto+645);
      const autoLeak=changed(shut,pixels());
      const reflections=[17.5,35,100,165].map(size=>{
        face.reset();
        set('pupil',size);draw();
        const bright=pixels();
        byId('glint').click();draw();
        const dark=pixels();
        byId('glint').click();draw();
        return [changed(bright,dark),changed(bright,pixels())];
      });
      // A small, matte iris leaves the upper edge visible. Check the
      // actual painted pixels on both sides, including the shadow band.
      face.reset();set('pupil',17.5);byId('glint').click();
      const heights=[],thickness=[];
      let beyond=0,ratio=0;
      for(let open=100;open<=140;open++){
        set('eyeOpen',open);draw();
        const data=pixels();
        for(const s of [-1,1]){
          const col=x=>Math.round((120+s*x)*scale)-390;
          let left=copy.width,right=0,top=copy.height,bottom=0,ink=0;
          for(let row=0;row<copy.height;row++)for(let x=col(16);s*(x-col(56))<0;x+=s){
            const k=4*(row*copy.width+x),r=data[k],g=data[k+1],b=data[k+2];
            if(x===col(35)&&row<top&&r<85&&g<75&&b<110)ink++;
            if(g<180||b<r-8)continue;
            left=Math.min(left,x);right=Math.max(right,x);
            top=Math.min(top,row);bottom=Math.max(bottom,row);
            if(s*(x-col(51))>0)beyond++;
          }
          thickness.push(ink);
          if(s===1)heights.push(bottom-top+1);
          if(open===140)ratio=(right-left+1)/(bottom-top+1);
        }
      }
      const opening={ratio,beyond,min:Math.min(...thickness),max:Math.max(...thickness),
        continuous:heights.every((h,i)=>!i||h>=heights[i-1]&&h-heights[i-1]<=4)};
      face.reset();draw();
      const lips=(source=canvas)=>{
        ctx.drawImage(source,-390,-1110);
        return ctx.getImageData(0,0,copy.width,copy.height).data;
      };
      const speak=mode=>document.querySelector('[data-speech='+mode+']').click();
      const jaws=[model,window.qa.lines].map(root=>root.children.find(m=>m.morphTargetDictionary?.JawOpen!=null));
      const jawAt=value=>jaws.every(m=>m.morphTargetInfluences[m.morphTargetDictionary.JawOpen]===value);
      set('mouthCurve',0);draw();
      const quiet=lips();
      speak('half');draw();
      const middle=lips(),halfJaw=jawAt(.5);
      speak('open');draw();
      const voiced=lips();
      const speech={pixels:changed(quiet,voiced),half:changed(quiet,middle),
        eyes:changed(open,pixels()),jaw:halfJaw&&jawAt(1)};
      speak('talk');
      const begin=performance.now();
      const cels=[quiet,middle,voiced];
      const samples=[[20,1],[100,2],[163,1],[210,0],[260,1],[340,2],[1720,0],[1930,1],[2010,2]];
      speech.matches=samples.every(([ms,index])=>{
        draw(begin+ms);
        return jawAt(index/2)&&!changed(cels[index],lips());
      });
      byId('mouthReset').click();draw();
      speech.reset=jawAt(0)&&byId('mouthCurve').value==='40'&&!face.update(begin+2100).animate;
      for(const curve of [-2,-1,0,1,2]){
        set('mouthCurve',curve);speak('half');draw();
        if(!jawAt(.5)||changed(middle,lips())>speech.half*.15)speech.matches=false;
      }
      face.reset();draw();
      const restLips=lips();
      byId('autoBlink').click();byId('squint').click();draw();
      const squint=pixels();
      const special={squint:changed(shut,squint),mouthDrift:changed(restLips,lips())};
      byId('catMouth').click();draw();
      const cat=lips();
      special.cat=changed(restLips,cat);
      special.eyeDrift=changed(squint,pixels());
      special.frames=['half','open','closed'].map(mode=>{
        speak(mode);draw();
        return changed(cat,lips());
      });
      // The in-between can graze the center stroke. Check its pixels
      // against both endpoints, and count crossings only at the endpoints.
      const {portrait}=window.qa;
      portrait.viewAngle(.5);
      const midway=lips();
      special.arcs=[1,-1,0].map(turn=>{
        portrait.viewAngle(turn);
        const data=lips(),row=Math.floor((241.55-48)*scale)-1110;
        let cuts=0,ink=false;
        for(let x=0;x<copy.width;x++){
          const dark=data[4*(row*copy.width+x)]<190;
          if(dark&&!ink)cuts++;
          ink=dark;
        }
        if(turn===1){
          special.distinct=changed(cat,midway)>100&&changed(midway,data)>100;
          special.exportDrift=changed(cat,lips(portrait.frontTexture().image));
        }
        return cuts;
      });
      // Compare the green channel at the bridge, beside the nose and on both cheeks.
      const skinSamples=level=>{
        set('flush',level);draw();
        ctx.drawImage(canvas,-390,-970);
        const data=ctx.getImageData(0,0,copy.width,copy.height).data;
        return [[0,215],[3,221],[-35,214],[35,214]].map(([x,y])=>{
          const col=Math.round((120+x)*scale)-390,row=Math.round((y-48)*scale)-970;
          return data[(row*copy.width+col)*4+1];
        });
      };
      special.flush=[0,50,100].map(skinSamples);
      byId('squint').click();set('flush',0);draw();
      special.resume=!byId('eyeOpen').disabled&&!changed(open,pixels())&&!changed(cat,lips());
      face.reset();draw();
      special.reset=!changed(open,pixels())&&!changed(restLips,lips());
      // The center scanline crosses one wedge or two ring edges per eye.
      byId('autoBlink').click();
      const choose=style=>document.querySelector('[data-eye='+style+']').click();
      special.symbols=['squeeze','hollow'].map(style=>{
        choose(style);draw();
        const front=pixels(),row=Math.round((198-48)*scale)-810;
        let runs=0,ink=false;
        for(let x=0;x<copy.width;x++){
          const dark=front[4*(row*copy.width+x)]<85;
          if(dark&&!ink)runs++;
          ink=dark;
        }
        const frozen=byId('eyeOpen').disabled&&!face.update(performance.now()+1000).animate;
        const sides=[-1,1].map(s=>{
          portrait.viewAngle(s,s*Math.PI/2);
          return changed(front,pixels())>500&&!changed(front,pixels(portrait.frontTexture().image));
        });
        portrait.viewAngle(0);
        return {runs,frozen,profile:sides.every(Boolean),restored:!changed(front,pixels())};
      });
      choose('normal');draw();
      special.released=!byId('eyeOpen').disabled&&face.update(performance.now()).animate&&!changed(open,pixels());
      face.reset();draw();
      const browTints=()=>names.flatMap(name=>[
        model.getObjectByName(name).material.color.r,
        window.qa.scene.children.find(m=>m.name===name).material.color.r
      ]);
      document.querySelector('[data-preset=disdain]').click();draw();
      special.browTints=[browTints()];
      // The wider lips() sample includes the edges of the shaded cheeks.
      const mouthOnly=data=>data.subarray(4*copy.width*(Math.round((229-48)*scale)-1110));
      const pressed=mouthOnly(lips());
      special.disdain=+byId('faceShade').value>0&&+byId('eyeOpen').value<50&&changed(mouthOnly(restLips),pressed)>100;
      // Sample the upper face and the unshaded cheek below the cel edge.
      special.shades=[0,50,100].map(level=>{
        set('faceShade',level);draw();
        special.browTints.push(browTints());
        ctx.drawImage(canvas,-390,-935);
        const data=ctx.getImageData(0,0,copy.width,copy.height).data;
        const red=y=>data[4*((Math.round((y-48)*scale)-935)*copy.width+Math.round(130*scale)-390)];
        return [red(202),red(225),changed(pressed,mouthOnly(lips()))];
      });
      byId('mouthReset').click();draw();
      special.lipReset=!changed(mouthOnly(restLips),mouthOnly(lips()))&&byId('faceShade').value==='100';
      face.reset();draw();
      special.shadeReset=!changed(open,pixels())&&!changed(restLips,lips())&&byId('faceShade').value==='0';
      special.browTints.push(browTints());
      const fin=model.getObjectByName('03 Ear fins');
      const tuft=model.getObjectByName('03 Ahoge');
      const sample=(m,i)=>m.getVertexPosition(i,new T.Vector3());
      const points=()=>[...rig.fins.map(chain=>chain[0].bone.getWorldPosition(new T.Vector3())),sample(fin,0),sample(tuft,0),
        sample(fin,fin.geometry.attributes.position.count-1),sample(tuft,tuft.geometry.attributes.position.count-1)];
      const before=points();
      set('finLift',100);draw();
      const raised=points();
      byId('flick').click();byId('flap').click();
      const t=performance.now();
      draw(t+700);const after=points();
      face.reset();draw();
      return {maxError,blink:changed(open,shut),restored:changed(open,restored),leak,tips,autoLeak,gaze,reflections,opening,speech,special,
        drift:Math.max(...before.slice(0,4).map((p,i)=>Math.max(p.distanceTo(raised[i]),p.distanceTo(after[i])))),
        fin:before[4].distanceTo(raised[4]),wave:raised[4].distanceTo(after[4]),flick:before[5].distanceTo(after[5])};
    });
    console.log(metrics);
    assert(metrics.maxError<.001 && metrics.blink>1000 && !metrics.restored && !metrics.leak && metrics.gaze>1000);
    assert(metrics.tips && !metrics.autoLeak);
    assert(metrics.reflections.every(([change,restored])=>change>50 && restored===0));
    const {ratio,beyond,min,max,continuous}=metrics.opening;
    assert(Math.abs(ratio-1)<.04 && !beyond && min>20 && max-min<=2 && continuous);
    const {speech}=metrics;
    assert(speech.pixels>3000 && speech.half>speech.pixels*.3 && speech.half<speech.pixels*.7);
    assert(!speech.eyes && speech.jaw && speech.matches && speech.reset);
    const {squint,cat,frames,flush,eyeDrift,mouthDrift,resume,reset}=metrics.special;
    assert(squint>1000 && cat>100 && !eyeDrift && !mouthDrift && resume && reset);
    assert(frames[0]>0 && frames[1]>frames[0] && frames[2]===0);
    assert(metrics.special.distinct);
    assert.deepEqual(metrics.special.symbols.map(x=>x.runs),[2,4]);
    assert(metrics.special.symbols.every(x=>x.frozen&&x.profile&&x.restored)&&metrics.special.released);
    assert.deepEqual(metrics.special.arcs,[2,2,4]);
    assert.equal(metrics.special.exportDrift,0);
    assert(flush[0].every((v,i)=>v>flush[1][i]+10 && flush[1][i]>flush[2][i]+10));
    const {disdain,shades,lipReset,shadeReset}=metrics.special;
    assert(disdain&&lipReset&&shadeReset);
    const [preset,clear,half,full,restored]=metrics.special.browTints;
    assert(preset.every((v,i)=>full[i]>0&&full[i]<v&&v<half[i]&&half[i]<clear[i]&&clear[i]===1));
    assert.deepEqual(restored,clear);
    assert(shades[0][0]>shades[1][0]+40&&shades[1][0]>shades[2][0]+40);
    assert(shades.every(([,cheek,drift])=>cheek===shades[0][1]&&!drift));
    assert(metrics.drift<.001 && metrics.fin>10 && metrics.wave>1 && metrics.flick>1);
    for(const [width,height] of [[1280,840],[390,844],[320,640],[844,390]]){
      await page.setViewportSize({width,height});
      await page.click('[data-preset=surprise]');
      const report=await page.evaluate(async()=>{
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const panel=document.getElementById('expressions');
        const view=document.getElementById('view');
        const canvas=document.createElement('canvas');canvas.width=view.width;canvas.height=view.height;
        const c=canvas.getContext('2d');c.drawImage(view,0,0);
        const data=c.getImageData(0,0,view.width,view.height).data;
        let n=0,first=view.height;
        for(let i=3;i<data.length;i+=4)if(data[i]>140){n++;first=Math.min(first,Math.floor(i/4/view.width))}
        return {n,first,overflow:panel.scrollWidth-panel.clientWidth};
      });
      console.log(width,report);
      assert(report.n>5000 && report.first>0 && !report.overflow);
      await page.screenshot({path:'expression-panel-'+width+'.png'});
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
