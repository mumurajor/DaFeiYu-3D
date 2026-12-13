import * as T from 'three';
import {rig,forward} from './hair-rig.js';
import {blush} from './skin-paint.js';
import {skinTo,model} from './geometry.js';
import { crown, skull, hairline, ornaments } from './fringe.js';
import { TAU,PI,sin,cos,sqrt,abs,pow,max,min,group,loft,ell,tube,grid,lock,stroke,sample,both,mirror,skin,hair,hairDark,hairDeep,ink,white,ribbon,shade,blend,tint,mix,clamp,smooth,interp,sp } from './geometry.js';

// Two cubics can describe both halves of a circle. Convert the original
// quadratic to the same format so a blink can close both lids on one arc.
function upperArc(a,q,b){
  return [[1293.7,a],[1299.133,(2*a+q)/3],[1304.542,(5*a+6*q+b)/12],
    [1309.925,(a+2*q+b)/4],[1315.308,(a+6*q+5*b)/12],[1320.667,(2*b+q)/3],[1326,b]];
}
const upperRest=upperArc(193,181.2,194);
const lowerRest=[[1293.7,193],[1296.23,202.33],[1301.17,206.87],[1308.5,206.6],
  [1313.23,206.68],[1318.1,204.79],[1323,201]];
// Radius 15.65 x 15.5. The lower arc ends at the pointed outer lash;
// the final 30 degrees of the circle are the inside of that lash.
const upperRound=[[1294.25,195.6],[1294.25,187.04],[1301.26,180.1],[1309.9,180.1],
  [1318.54,180.1],[1325.55,187.04],[1325.55,195.6]];
const lowerRound=[[1294.25,195.6],[1294.25,204.16],[1301.26,211.1],[1309.9,211.1],
  [1315.49,211.1],[1320.66,208.14],[1323.45,203.35]];

function eyelids(open,smile){
  const closed=clamp(1-open),wide=clamp((open-1)/.4),lift=smile*closed;
  const fold=(rest,shut)=>mix(rest,shut,closed);
  const point=(x0,y0,x1,y1)=>[mix(x0,x1,wide),mix(y0,y1,wide)];
  const shut=upperArc(198,206.8-smile*15,199.8-2.1*smile);
  const lid=(rest,round)=>rest.map(([x0,y0],i)=>point(
    fold(x0,shut[i][0]),fold(y0,shut[i][1]),...round[i]));
  const upper=lid(upperRest,upperRound),lower=lid(lowerRest,lowerRound);
  const inside=upper[0],outside=upper[6],tip=lower[6];
  // Trace the same inner edge for the white, iris, highlights and ink.
  const wing=wide?`M${tip} C${point(1324,201-7/3,1324.8,201)}
    ${point(1325,194+7/3,1325.55,198.32)} ${outside}`:`M${tip} L${outside}`;
  const upperEdge=`C${upper[5]} ${upper[4]} ${upper[3]} C${upper[2]} ${upper[1]} ${inside}`;
  const lowerEdge=`C${lower[1]} ${lower[2]} ${lower[3]} C${lower[4]} ${lower[5]} ${lower[6]}`;
  const aperture=new Path2D(wing+upperEdge+lowerEdge+'Z');

  // Lift the ink with the lid instead of scaling it vertically.
  const u=fold(181,200)-lift*11,v=fold(180.3,201)-lift*11,w=fold(186.5,197.6)-lift*2.7;
  const a=fold(193,198);
  const peak=point(1310.613,.064*a+.288*u+.432*v+.216*w,1309.9,175.4);
  // Retract the fork as the outer corner closes. The return curve meets
  // the closed lid along its tangent, including on the smiling arc.
  const fork=1-smooth(closed/.74);
  const end=point(fold(1336,1331.2),fold(189,194.3+2.2*smile),1335.2,188.3);
  const tangent=shut[6].map((p,i)=>p+(p-shut[5][i])*(.62-.17*smile));
  const sweep=point(fold(1327,tangent[0]),fold(199,tangent[1]),1328.25,200.1);
  const lash=wing+upperEdge+`
    C${point(1296.58,mix(a,u,.6),1293,184.9)} ${point(1303.312,.16*a+.48*u+.36*v,1299.15,175.4)} ${peak}
    C${point(1315.48,.16*u+.48*v+.36*w,1316.25,175.4)} ${point(1320.6,mix(v,w,.6),1321.65,178.45)} ${point(1325,w,1325,183.25)}
    Q${point(fold(1331,1328.4),fold(190,196.85-.97*smile),1329.42,188.45)} ${end}
    l${-3*fork} ${2*fork} ${2*fork} ${fork} ${-5*fork} ${2*fork}
    Q${sweep} ${tip}Z`;
  const flick=(root,dx,dy,rx,ry)=>`M${root}
    q${dx*.5+.5*closed} ${dy*.5+.6*closed} ${dx} ${dy} l${rx} ${ry}Z`;
  const lashes=flick(point(fold(1320.8,1319.6),fold(186,199.7)-lift*4.1,1321.2,180.8),
    fold(2.6,4.45),fold(-3.3,-3.8)+lift*1.45,fold(-.4,-.95),fold(4.3,3.55))+
    flick(point(fold(1325,1324),fold(188,198.3)-lift*2.35,1325.2,184.9),
      fold(3.6,3.95),fold(-2.3,-3.15)+lift*1.1,fold(-.6,-.95),fold(3.3,2.8));
  const crease=mix(fold(182.8,194.8)-lift*2.85,175.6,wide);
  const shadow=`M${outside} ${upperEdge} V160 H${outside[0]}Z`;
  const lowerInk=new Path2D(`M${inside} ${lowerEdge}`);
  return {aperture,lash,lashes,shadow,crease,lowerInk,lower,center:lower[3][0],closed,wide};
}

// Only the eyelids deform. The iris and its reflections move under one
// shared clipping path, while the cheek is painted in skin coordinates.
function portrait(eyeDepth,initial={}) {
  const canvas=document.createElement('canvas');
  canvas.width=1536;canvas.height=1536;
  const c=canvas.getContext('2d');
  c.scale(1536/240,1536/240);c.translate(-1155,-48);
  const draw=(d,fill)=>{
    const p=new Path2D(d);
    c.fillStyle=fill;c.fill(p);
    return p;
  };
  const oval=(x,y,rx,ry,col)=>{
    c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fillStyle=col;c.fill();
  };
  const lash='#27203e';
  // Hard cel edge across the cheekbones, with a short break at the bridge.
  // Both passes use this same boundary so the shadow stays on the face.
  const shadeEdge=new Path2D(`M1200 76 H1350 V230 L1322 216.4
    Q1300 215.4 1281 211.3 L1278.4 214.4 L1273.7 216.1 L1270.7 211.9
    Q1249 215.2 1227 217.9 L1200 230 Z`);
  const shadeWash=c.createLinearGradient(0,150,0,220);
  shadeWash.addColorStop(0,'#31283e');
  shadeWash.addColorStop(.68,'#604450');
  shadeWash.addColorStop(1,'#926358');
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=8;tex.name='Painted eyes and face';
  let pose,turn=0,eyeYaw=0;
  function voicedLip(lip,half,bottom,opening,center=0){
    c.fillStyle='#853c52';c.fill(lip);
    c.save();c.clip(lip);
    oval(center,bottom+opening,half*1.02,6.7*opening,'#ed9093');
    c.restore();
    c.lineWidth=.9;c.lineJoin='round';c.strokeStyle='#5d3348';c.stroke(lip);
  }
  function catSmile(mid,length,curve,opening){
    const lerp=(a,b)=>mix(a,b,opening);
    const w=lerp(13.5*length,clamp(13*length,8.4,17.6));
    const scale=sqrt(length),peak=lerp(-1.6*scale,-4.6);
    const corner=lerp((-1-1.8*curve)*scale,-1.8-2*curve);
    const dip=(2.65+curve)*scale,upper=lerp(dip,-.55);
    // Split the single profile sweep so the two front lobes can blend
    // into it without collapsing the far lobe into a hook.
    const side=abs(turn),profile=(front,edge)=>mix(front,edge,side);
    const split=(a,b,c,d)=>{
      const lerp=(p,q)=>mix(p,q,.31);
      const ab=lerp(a,b),bc=lerp(b,c),cd=lerp(c,d);
      const left=lerp(ab,bc),right=lerp(bc,cd);
      return [a,ab,left,lerp(left,right),right,cd,d];
    };
    const sx=split(-1,-.58,.19,lerp(.54,.75));
    const sy=split(lerp(-.55*scale,-3.2),lerp(.7*scale,-4.35),lerp(1.75*scale,-3.4),corner);
    const xs=[-1,-.81,-.2,0,.2,.81,1].map((x,i)=>w*profile(x,sx[i]));
    const ys=[corner,upper,upper,peak,upper,upper,corner].map((y,i)=>profile(y,sy[i]));
    const center=(xs[6]-w)/2,half=(xs[6]+w)/2,far=ys[0];
    const p=i=>[xs[i],ys[i]];
    const top=`M${p(0)} C${p(1)} ${p(2)} ${p(3)} C${p(4)} ${p(5)} ${p(6)}`;
    c.save();c.translate(1275,mid);
    if(turn<0)c.scale(-1,1);
    if(opening){
      const x=half*lerp(.2,.46),bottom=lerp(-1.6*scale,7.2);
      const inner=profile(lerp(dip,7.2),bottom),outer=lerp(dip,4);
      const lip=new Path2D(top+` C${center+half*.81} ${outer} ${center+x} ${inner} ${center} ${bottom}
        C${center-x} ${inner} ${center-half*.81} ${outer} ${-w} ${far}Z`);
      voicedLip(lip,half,bottom,opening,center);
    }else{
      c.lineWidth=.96*scale;c.lineJoin='round';c.lineCap='round';c.strokeStyle='#6f4750';
      c.stroke(new Path2D(top));
    }
    c.restore();
  }
  function symbolEye(style,s,blend){
    // Invert the visible cheek projection for each point of the ink.
    // Stop correcting the far eye before it turns past the silhouette.
    const angle=clamp(s*eyeYaw,-.63,PI/2),sn=sin(angle),cs=cos(angle);
    const side=angle>0?1-cs:0,cy=(style==='squeeze'?198.3:196.5)+1.6*side;
    const project=(x,y)=>x*cs-eyeDepth(x,y)*sn;
    const inner=project(19.6-7*side*side,cy),outer=project(48.4-1.4*side+min(0,sn)*6,cy);
    const center=(inner+outer)/2,ry=14.3-3.7*side,rx=min(ry*1.01,(outer-inner)/2);
    const inkPath=new Path2D();
    function point(x,y,start,fromX,fromY){
      let a=6,b=55;
      for(let k=0;k<11;k++){
        const u=(a+b)*.5;
        if(project(u,y+cy)<center+x)a=u;else b=u;
      }
      const u=mix(fromX,1275+(a+b)/2,blend),v=mix(fromY,cy+y,blend);
      if(start)inkPath.moveTo(u,v);else inkPath.lineTo(u,v);
    }
    if(style==='squeeze'){
      // Open the two strokes out of the same closed smiling lid.
      for(let i=-20;i<=20;i++){
        const t=abs(i/20),q=1-t;
        point(rx*(1.76*t-.94),ry*.72*i/20,i===-20,
          1293.7*q*q+2*1310*q*t+1326*t*t,198*q*q+2*191.8*q*t+197.7*t*t);
      }
      c.globalAlpha=smooth(blend/.18);
      c.lineWidth=mix(2.5,4.05-side*.8,blend);c.lineJoin='round';c.lineCap='round';
      c.strokeStyle=lash;c.stroke(inkPath);
    }else{
      const ring=(inset,color)=>{
        for(let i=0;i<72;i++){
          const a=TAU*i/72;
          // Match the fully open aperture before growing the outline.
          point((rx-inset)*cos(a),(ry-inset)*sin(a),!i,1309.9+15.65*cos(a),195.6+15.5*sin(a));
        }
        inkPath.closePath();
        c.fillStyle=color;c.fill(inkPath,'evenodd');
      };
      ring(0,'#fffafd');ring(2.45-.45*side,lash);
    }
  }
  function paint(options={}){
    pose=options;
    const {open:bothOpen=1,gazeX=0,gazeY=0,size=.75,smile=0,wink=0,glint=true,curve=.4,length=1,height=0,
      mouthOpen=0,eyeStyle='normal',eyeBlend=1,catMouth=false,pressedLip=false,flush=0,faceShade=0}=pose;
    c.fillStyle='#fbd9c7';c.fillRect(1155,48,240,240);
    const squint=eyeStyle==='squint',symbol=eyeStyle==='squeeze'||eyeStyle==='hollow';
    const common=eyelids(squint||eyeStyle==='squeeze'?0:eyeStyle==='hollow'?1.4:bothOpen,smile);
    const left=wink&&eyeStyle==='normal'?eyelids(bothOpen*(1-wink),mix(smile,1,wink)):common;
    const foldInk=faceShade
      ? `rgb(${mix(179,47,faceShade)},${mix(125,28,faceShade)},${mix(118,46,faceShade)})`
      : squint?'#ab756b':'#b37d76';
    // One continuous wash behind both cheeks, centered on the nose.
    if(flush)blush(c,1275,216.6,62,19.5,.56*flush,0,0);
    both(s=>{
      const {wide,closed}=s<0?left:common;
      const lift=eyeStyle==='hollow'?1-eyeBlend:wide;
      c.save();if(s<0){c.translate(2550,0);c.scale(-1,1)}
      blush(c,1310.4,211.7+lift*2.4-closed*1.35+2*flush,24.5+4*flush,13.4+3*flush,.2+.46*flush);
      c.restore();
    });
    if(faceShade){
      c.save();
      c.globalAlpha=.88*faceShade;c.fillStyle=shadeWash;c.fill(shadeEdge);
      c.restore();
    }
    both(s=>{
      const lids=s<0?left:common;
      const {crease,lower}=lids,open=s<0?bothOpen*(1-wink):bothOpen;
      const fold=`M1294 ${crease} q15 -8 32 1.2 q-16 -7 -32 -1.2`;
      c.save();if(s<0){c.translate(2550,0);c.scale(-1,1)}
      if(symbol){
        symbolEye(eyeStyle,s,eyeBlend);
        // Retire the lash before the two strokes visibly separate.
        const ink=1-smooth(eyeBlend/(eyeStyle==='hollow'?.62:.18));
        if(ink>0){
          c.globalAlpha=ink;
          if(eyeStyle==='hollow'){
            c.save();c.clip(lids.aperture);c.translate(0,5.1);
            draw(lids.shadow,'rgba(58,41,88,.26)');
            c.restore();
          }
          draw(lids.lash,lash);
          draw(lids.lashes,lash);
          draw(fold,foldInk);
        }
        c.restore();
        return;
      }
      if(squint){
        draw('M1295 186.5 Q1306 185.4 1325 191 Q1307 187 1295 186.5',foldInk);
        draw(`M1295.5 189.3 Q1309 189.5 1324.1 194.4
          L1322.4 194.8 L1326.1 196.6 L1323 197.4 L1326.4 199.7
          L1323.8 200.1 L1325.2 202.9 Q1308.6 200.1 1294.7 199.1
          L1295.1 197.4 L1293.6 196.6 L1295.3 193.9 L1294.4 193.6 Z`,lash);
        c.restore();
        return;
      }
      draw(fold,foldInk);
      if(faceShade&&open>.012){
        // Follow the lower lid through a blink, fading the fold as it closes.
        const underEye=new Path2D(lids.lowerInk);
        const depth=2*lower[3][1]-(lower[0][1]+lower[6][1])/2+5.5;
        underEye.quadraticCurveTo(lids.center,depth,...lower[0]);
        c.save();c.globalAlpha=.22*faceShade*min(1,open*4);
        c.fillStyle='#2b152b';c.fill(underEye);c.restore();
      }
      if(open>.012){
        c.save();c.clip(lids.aperture);
        c.fillStyle='#fffafd';c.fillRect(1287,171,55,49);
        c.save();
        const move=s*gazeX;
        const eyeX=1308.5+move*(move>0?10:8);
        const eyeY=194.2+(gazeY<0?5.6:7)*gazeY*(1-.44*move*move);
        c.translate(eyeX,eyeY);
        // Below the old minimum shrink the entire eye detail together.
        const scale=(.55+.45*max(.35,size))*min(1,size/.35);
        c.scale(scale,scale);
        const iris=c.createLinearGradient(0,-11.2,0,12.8);
        iris.addColorStop(0,'#1d1e41');iris.addColorStop(.42,'#313b76');iris.addColorStop(.8,'#7494d3');iris.addColorStop(1,'#b6d6ff');
        oval(0,0,10.4,13.6,lash);oval(0,0,9.4,12.7,iris);
        oval(0,1.3,2.6*max(.35,size),4.15*max(.35,size),'#1e2248');
        c.globalAlpha=(1-faceShade)*Number(glint);
        if(glint)oval(.5,9.6,6.1,4,'#abc9fa');
        c.restore();
        c.save();c.translate(0,5.1);
        draw(lids.shadow,'rgba(58,41,88,.26)');
        c.restore();
        c.translate(eyeX,eyeY);
        c.scale(scale,scale);
        if(glint){
          c.globalAlpha=(1-faceShade)*Number(glint);
          oval(-3.6,-3,2.23,2.43,'#fff');oval(5.1,3,.87,1.03,'#eef0ff');
        }
        c.restore();
      }
      draw(lids.lash,lash);
      draw(lids.lashes,lash);
      c.globalAlpha=min(1,open*2);
      const accent=c.createLinearGradient(lids.center-8.25,0,lids.center+8.25,0);
      accent.addColorStop(0,'#76485500');accent.addColorStop(.5,'#764855');accent.addColorStop(1,'#76485500');
      c.strokeStyle=accent;c.lineWidth=.52;c.stroke(lids.lowerInk);
      c.restore();
    });
    // Shade the eyes more lightly than the skin so a lowered gaze stays legible.
    if(faceShade){
      c.save();
      c.globalCompositeOperation='multiply';c.globalAlpha=.48*faceShade;
      c.fillStyle='#503b56';c.fill(shadeEdge);
      c.restore();
    }
    oval(1275,220.4,.78,1.93,'#ad7766');
    // Preserve the two tapered strokes and their central gap. Normalize
    // the arc so changing curvature doesn't also change the line length.
    const slope=1.66*curve;
    const arc=slope===0?1:(Math.hypot(1,slope)+Math.asinh(slope)/slope)/2;
    const width=14.16*length/arc,rise=width*slope/2,mid=241.55-6*height;
    if(catMouth){
      catSmile(mid,length,curve,mouthOpen);
    }else if(mouthOpen>0){
      // Express both lips as cubics starting on the same closed parabola.
      // Interpolate their control points, including at zero curvature.
      const lerp=(a,b)=>mix(a,b,mouthOpen);
      const wide=clamp(width*.95,8.4,17.6),end=clamp(-rise*.5,-4.2,2.5);
      const half=lerp(width,wide),corner=lerp(-rise*.5,end);
      const top=lerp(rise/2,-4.5),bottom=lerp(rise/2,7.2);
      const ux=lerp(width*2/3,wide),uy=lerp(rise/6,end-2),tx=lerp(width/3,wide*.57);
      const lx=lerp(width*2/3,wide*.88),ly=lerp(rise/6,4),bx=lerp(width/3,wide*.46);
      c.save();
      c.translate(1275,mid);
      const lip=new Path2D(`M${-half} ${corner}
        C${-ux} ${uy} ${-tx} ${top} 0 ${top}
        S${ux} ${uy} ${half} ${corner}
        C${lx} ${ly} ${bx} ${bottom} 0 ${bottom}
        S${-lx} ${ly} ${-half} ${corner}Z`);
      voicedLip(lip,half,bottom,mouthOpen);
      c.restore();
    }else if(pressedLip){
      const end=-rise*.5,bend=rise*.83;
      c.save();c.translate(1275,mid);
      draw(`M${-width} ${end+.9}
        C${-.52*width} ${bend-1.8} ${.72*width} ${bend+.35} ${width} ${end-1}
        C${.72*width} ${bend+1.95} ${-.52*width} ${bend-.55} ${-width} ${end+.9}Z`,'#593645');
      c.restore();
    }else both(s=>{
      const weight=.78*sqrt(length);
      const end=1275+s*width,inner=1275+s*width*.12,control=1275+s*width*.56;
      const corner=mid-rise*.5,join=mid+rise*.486,bend=mid+rise*.38;
      draw(`M${end} ${corner} Q${control} ${bend-weight} ${inner} ${join} Q${control} ${bend+weight} ${end} ${corner}`,'#6f4750');
    });
    tex.needsUpdate=true;
  }
  function viewAngle(amount,yaw=0){
    const next=Math.round(amount*96)/96,angle=Math.round(yaw*180)/180;
    const symbol=pose.eyeStyle==='squeeze'||pose.eyeStyle==='hollow';
    const repaint=(pose.catMouth&&turn!==next)||(symbol&&eyeYaw!==angle);
    turn=next;eyeYaw=angle;
    if(repaint)paint(pose);
  }
  paint(initial);
  return {tex,paint,viewAngle,frontTexture:()=>portrait(eyeDepth,pose).tex};
}

function brow(s,cuts,faceAt){
  const name=s>0?'01 Brow_L':'01 Brow_R';
  group(name);skinTo();
  const point=(u,t,span=38,lift=0,tilt=0,curve=0)=>{
    const x=s*(35+span*(t-.5)),taper=pow(max(0,sin(PI*t)),.75);
    // -50% flattens the resting arch, -100% reverses it.
    const arch=20.6*curve*(curve<0?2:1);
    const y=166.4-17.2*t+20.6*t*t+2.45*taper*(u-.5)-lift*9+tilt*11*(.5-t)-arch*(t*(1-t)-.1);
    let lo=0,hi=1;
    for(let i=0;i<18;i++){
      const v=(lo+hi)/2;
      if(interp(cuts,v)[0]<y)lo=v;else hi=v;
    }
    const v=(lo+hi)/2,w=interp(cuts,v)[1];
    const p=faceAt(Math.asin(x/w)/TAU,v);
    p[2]+=.095;
    return p;
  };
  grid(5,72,(u,t)=>point(u,t),0x463858,{flip:s>0,lit:false,w:0});
  // Preserve arc length on the curved forehead rather than fixing the
  // horizontal projection, which would stretch when the brow tilts.
  function length(span,lift,tilt,curve){
    let d=0,prev;
    for(let i=0;i<=72;i++){
      const p=point(.5,i/72,span,lift,tilt,curve);
      p[2]+=forward(p[1]);
      if(prev)d+=Math.hypot(...p.map((x,i)=>x-prev[i]));
      prev=p;
    }
    return d;
  }
  const target=length(38,0,0);
  return (lift,tilt,curve)=>{
    let lo=26,hi=46;
    for(let i=0;i<16;i++){
      const span=(lo+hi)/2;
      if(length(span,lift,tilt,curve)<target)lo=span;else hi=span;
    }
    const g=model.getObjectByName(name).geometry,p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const [x,y,z]=point(i%6/5,Math.floor(i/6)/72,(lo+hi)/2,lift,tilt,curve);
      p.setXYZ(i,x,-y,z+forward(y));
    }
    p.needsUpdate=true;
    g.computeBoundingSphere();
  };
}
function face(){
  group('01 Head');
  // A convex midface with a broad cheekbone and a smoothly rolled jaw.
  // Section: drawing y, half width, cheek depth, lateral depth, nose/lip relief.
  const cuts=[
    [87,.2,0,0,0],[96,32,30,-4,0],[111,52,48,-6,0],
    [136,64,56,-7,0],[154,66,60,-7,0],[174,65,60,-7,0],
    [185,64,59.5,-6,.2],[196,63.4,60,-5,.7],[204,63.3,61.7,-3,1.7],
    [210,63,63.8,-2,5.4],[214,62.7,65,-1,10.6],[216,62.4,65.4,-.3,11.5],
    [218.5,61.9,65.7,.4,10.5],[223,60.3,65.8,1.8,8.1],
    [229,57.4,65.4,4,4.9],[234,54.5,65,6,3.3],[239,51.4,64.7,8,3.8],
    [242,49,64.3,10,2.2],[245.5,46,63.6,12.5,2.1],
    [250,41.2,62.3,16,1],[255,34.5,60.9,20.8,.6],
    [260,26.5,59.7,26,.3],[265,17.7,58.7,33,0],[269,9.2,57.2,40,0],
    [271,4.1,55.4,46,0],[271.7,.1,51.5,51,0]
  ];
  const faceAt=(u,v)=>{
    const [y,w,z,temple,relief]=interp(cuts,v),a=TAU*u;
    const x=w*sin(a),q=cos(a);
    const p=2+.5*smooth((y-120)/47)*smooth((230-y)/38);
    const ellipse=pow(max(0,1-pow(abs(sin(a)),p)),1/p);
    const nose=relief*Math.exp(-((x/12.8)**2));
    const depth=q>=0?temple+(z-temple)*ellipse+nose*q:temple+min(42,w*.65)*q;
    // A shallow eye plane keeps the iris round on oblique views without
    // moving the lashes with the camera. Leave bridge and temples alone.
    const orbit=q>0?smooth((y-157)/21)*smooth((229-y)/21):0;
    const inset=2.6*orbit*smooth(abs(x)/20)*smooth((50-abs(x))/28);
    return [x*.68,68+(y-69)*.676,(depth-inset)*.68];
  };
  // Cache the depth of the small patch carrying the symbolic eyes in
  // face texture coordinates, including the neck's forward inclination.
  const rows=new Map();
  function row(y){
    if(rows.has(y))return rows.get(y);
    let lo=0,hi=1;
    for(let i=0;i<15;i++){
      const v=(lo+hi)*.5;
      if(interp(cuts,v)[0]<y)lo=v;else hi=v;
    }
    const w=interp(cuts,lo)[1];
    const depths=Array.from({length:57},(_,x)=>{
      const p=faceAt(Math.asin(x/w)/TAU,lo);
      return (p[2]+forward(p[1]))/.68;
    });
    rows.set(y,depths);
    return depths;
  }
  const eyes=portrait((x,y)=>{
    const i=Math.floor(x),j=Math.floor(y),a=row(j),b=row(j+1);
    return mix(mix(a[i],a[i+1],x-i),mix(b[i],b[i+1],x-i),y-j);
  });
  grid(160,152,faceAt,0xffffff,{loop:true,tex:eyes.tex,w:.69,lit:false,
    uv:(u,v,[x,y])=>cos(u*TAU)>0?[.5+x/.68/240,1-((y-68)/.676+21)/240]:[.03,.03]});
  skinTo('neck');
  loft([[182,15,16,6],[193,15,18,4],[205,14.4,18,4],[214,14.15,18,4],[220,16,18.75,3.5],[227,23,20,2]],
    (u,v)=>v<=.4?0xd19e90:0xffdac4,{w:.65,lit:false,n:72,m:98,
      form:([x,y,z])=>[x,y+4.9*(1-abs(x)/14.4)*smooth((y-193)/12)*smooth((214-y)/9),z]});
  crown();hairline();
  const brows=[-1,1].map(s=>brow(s,cuts,faceAt));
  ornaments();
  return {...eyes,brows:(lift,tilt,curve,offset=0)=>brows.forEach((place,i)=>
    place(lift+(i?offset:-offset),tilt,curve))};
}

// Each panel wraps one lock, from its underside through the back ridge
// (u = .5) to the outside. Ink follows that lock when the springs bend.
function rearPaint(){
  const paper=document.createElement('canvas');
  paper.width=2048;paper.height=1404;
  const c=paper.getContext('2d');
  c.scale(2,3);
  c.fillStyle='#6b679e';c.fillRect(0,0,1024,468);
  const shade=(path,color='#434269')=>{c.fillStyle=color;c.fill(new Path2D(path))};
  // Broad outer waves. The highlight turns back in just before the curl.
  shade('M0 0 H56 C67 213 144 321 102 388 Q92 404 137 437 H0 Z');
  shade('M256 0 H242 C214 273 198 286 189 310 C180 355 190 391 137 411 Q128 424 196 443 L256 456 Z','#494874');
  shade('M160 308 Q192 375 130 410 Q175 369 160 308','#494874');
  c.translate(256,0);
  // Intermediate fold, tucked under the outer wave.
  shade('M0 0 H65 C96 205 91 300 115 347 C133 382 89 401 142 436 H0 Z');
  shade('M256 0 H242 Q218 278 179 346 C156 384 174 396 121 423 Q130 431 164 440 H256 Z','#494874');
  shade('M150 172 Q138 205 150 258 Q129 212 150 172');
  c.translate(256,0);
  // The shadow beside the central part is narrow at the nape.
  shade('M0 0 H102 C129 162 122 204 119 251 C117 313 133 345 83 410 L0 441 Z');
  shade('M256 0 H245 C215 211 153 239 163 311 C170 353 149 402 93 425 L118 446 H256 Z');
  c.translate(256,0);
  both(s=>{
    c.save();c.translate(128,0);c.scale(s,1);
    shade('M128 0 H86 C72 127 40 197 29 314 C24 363 16 383 0 412 L-1 450 H128 Z','#424169');
    c.restore();
  });
  const tex=new T.CanvasTexture(paper);tex.name='Long hair / curved folds';
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
  return panel=>({tex,mapName:'locks',uv:(u,v,p)=>[(panel+.01+u*.98)/4,1-p[1]/468]});
}

function longHair(){
  group('04 Long hair');
  const back=rearPaint();
  function dome([x,y,z]){
    const {center,w,rear}=skull(y);
    const r=Math.hypot(x/max(.01,w),(z-center)/max(.01,rear));
    const scale=mix(1,min(1,.96/max(r,.001)),smooth((207-y)/71));
    return [x*scale,y,center+(z-center)*scale];
  }
  function backPath(name,rows,s=1){
    const start=rows.findLastIndex(p=>p[1]<=164);
    const path=rows.slice(max(start,0));
    const top=path[0][1],height=path.at(-1)[1]-top;
    const count=max(6,Math.round(height/27));
    // Sample by height so even the sharply curled ends have strictly
    // ordered joints and the same blend interval on either side.
    skinTo(rig.chain(name,'rear',sample(count,t=>{
      const y=top+height*t;
      let lo=0,hi=1;
      for(let k=0;k<15;k++){
        const v=(lo+hi)/2;
        if(interp(path,v)[1]<y)lo=v;else hi=v;
      }
      const [x,,z]=interp(path,t===0||t===1?t:(lo+hi)/2);
      return dome([x*s,y,z]);
    })));
  }
  // Horizontal sections: x, height, depth, half width, half thickness,
  // and the turn of the outer edge towards the shoulder.
  function fall(name,s,rows,panel){
    backPath(name,rows,s);
    const sections=sample((rows.length-1)*10,t=>interp(rows,t));
    const at=(u,v)=>{
      const [x,y,z,w,d,turn]=sections[Math.round(v*(sections.length-1))];
      const a=TAU*(u-.5),q=sin(a);
      return dome([s*(x+q*w),y,z+turn*q-d*cos(a)]);
    };
    grid(80,sections.length-1,at,0xffffff,{...back(panel),loop:true,flip:s>0,
      pointed:true,lit:false,w:.65,tipLength:8,
      outlineScale:(_i,y)=>smooth((y-194)/82)});
  }
  // Deepen only the body-facing side of the curtain under the nape.
  // At the small of the back it rests on the dress, then rolls over the knot.
  backPath('Back_Lining',[[0,150,-48],[0,209,-52],[0,259,-67],[0,311,-71],[0,347,-64],[0,366,-67],[0,380,-88],[0,414,-108]]);
  loft([[96,12,9,-37],[144,54,34,-47],[193,59,37,-50],[213,62,38,-52],
    [236,65,33,-61],[275,76,31.5,-70.5],[310,82,29,-71],[332,76,30,-66],[345,71,32,-64],
    [357,69,34.5,-64.5],[365,67,37,-67],[368,66.5,37.5,-68.6],
    [371,66,37,-70.8],[374,65.4,33,-75],[380,64,22,-86],
    [393,58,13,-97],[406,43,10,-103],[414,1,1,-108]],
    hairDeep,{n:104,m:135,w:.52,lit:false,form:([x,y,z],a)=>{
      const lap=smooth((y-227)/54)*smooth((341-y)/27)*smooth((z+75)/23);
      const wing=smooth((abs(x)-15)/26)*smooth((61-abs(x))/12);
      const bow=smooth((y-337)/29)*smooth((386-y)/13)*smooth((abs(x)-9)/26);
      return dome([x,y,z+lap*(1.8+10*wing)-27*bow*max(0,cos(a))**3]);
    }});
  // Separate nape locks settle against the back before rolling over the bow.
  both(s=>{
    const under=(id,rows,tone)=>{
      backPath('Back_Nape_'+(s>0?'L':'R')+id,rows,s);
      lock(mirror(rows,s),(u,v)=>{
        const q=s*sin(TAU*u),front=cos(TAU*u);
        const edge=.6+.24*sin(2.6*PI*v)-.32*smooth((v-.72)/.28);
        const light=smooth((front-.18)/.21)*smooth((q+edge)/.13);
        return blend(hairDeep,tone,light*smooth((v-.13)/.22));
      },{n:60,m:72,pointed:true,lit:false,w:.43,form:dome,
        outlineScale:(_i,y)=>smooth((y-176)/39)});
    };
    // The inner pair overlaps on the centreline and rests just inside
    // the neck and bodice. The next pair fans over the shoulder blades.
    under(0,[[12,141,-32,4,5],[10,174,-24,14,12],[7,196,-21,14,12],
      [7,212,-22,15,12],[8,224,-27,16,12],[10,239,-37,16,11],
      [12,258,-41,16,10.5],[13,277,-46,16,10],[13,298,-49,16,10],
      [12,317,-47,15,9],[11,338,-43,13,7],
      [12,346,-45,10,5],[12,354,-55,7,4],[9,366,-71,0,0]],0x525180);
    under(1,[[28,141,-32,6,6],[31,171,-29,12,11],[32,191,-26,14,9],
      [30,211,-28,14,10],[29,231,-34,15,10],[30,253,-40,16,10],
      [32,283,-45,16,10],[33,308,-44,16,9],[34,328,-42,15,8],
      [34,339,-42,13,6],[33,347,-44,11,5],[32,354,-55,8,4],
      [29,364,-70,5,3],[25,383,-78,0,0]],0x595889);
  });
  both(s=>{
    const side=s>0?'L':'R';
    function curl(id,rows){
      backPath('Back_'+side+id,rows,s);
      const color=(u,v,p)=>{
        const a=TAU*u;
        const rim=s*.45*sin(a)-.88*cos(a);
        const y=p[1];
        const edge=id===3?.22-.36*smooth((y-243)/78)+.79*smooth((y-336)/83):
          -.22+.91*smooth((y-330)/83);
        const tone=id===0?.94:.89*smooth((edge-rim)/.08);
        return blend(0x6b679e,hairDeep,tone*smooth((p[1]-173)/70));
      };
      lock(mirror(rows,s),color,{w:.72,n:88,m:(rows.length-1)*13,
        pointed:true,tipLength:7,lit:false,form:dome,
        outlineScale:(_i,y)=>smooth((y-176)/69)});
    }
    // Recessed underside, one open loop and two flicks at the outer edge.
    curl(0,[[35,109,-37,1,1],[45,155,-39,13,19],[48,192,-39,17,23],
      [52,232,-62,18,14],[64,282,-65,20,13],[74,312,-64,22,15],
      [76,337,-61,23,16],[74,359,-74,22,14],[73,390,-90,15,16],
      [76,406,-95,7,10],[80,415,-95,0,0]]);
    curl(1,[[40,122,-47,1,1],[52,162,-54,7,9],[60,191,-61,6,9],
      [74,226,-72,6,10],[100,264,-96,4.9,8],[119,296,-117,4.5,6],
      [121,314,-120,3.7,5],[115,330,-113,2.1,3.1],[105,342,-103,0,0]]);
    curl(2,[[38,112,-48,1,1],[50,160,-51,9,13],[55,197,-57,13,16],
      [66,249,-69,12,15],[87,302,-77,13,19],[112,342,-87,11,18],
      [128,372,-92,5.6,11],[125,390,-98,3,5],[116,399,-108,0,0]]);
    curl(3,[[34,105,-50,1,1],[49,163,-56,12,15],[55,207,-62,12,17],
      [69,256,-74,14,21],[87,306,-79,18,30],[98,333,-71,19,29],
      [103,354,-70,19,28],[105,382,-74,14,22],[108,402,-86,7,12],
      [119,412,-103,3.7,5],[131,412,-119,0,0]]);
    fall('Back_'+side+'4',s,[
      [34,103,-45,1,1,0],[46,145,-48,14,21,13],[48,191,-49,14,24,13],
      [56,227,-67,16,19,10],[63,268,-79,20,22,7],[74,316,-94,23,33,9],
      [81,349,-97,26,34,11],[82,377,-101,24,31,9],[78,401,-98,19,24,5],
      [78,418,-88,11,15,2],[83,427,-84,6,8,1],[95,431,-78,0,0,0]],0);
    fall('Back_'+side+'5',s,[
      [14,90,-42,1,1,0],[32,128,-64,21,19,11],[39,179,-71,22,21,11],
      [42,224,-77,22,23,10],[49,273,-87,24,26,10],[56,322,-100,26,28,8],
      [57,350,-107,25,29,7],[53,380,-109,24,26,5],[46,405,-102,21,21,4],
      [46,420,-94,15,14,2],[52,427,-94,8,7,1],[64,430,-100,0,0,0]],1);
    fall('Back_'+side+'6',s,[
      [10,92,-57,1,1,0],[20,133,-71,22,18,5],[22,173,-75,23,17,4],
      [23,217,-79,24,20,3],[25,261,-87,24,24,4],[29,308,-100,24,27,6],
      [32,345,-112,25,25,3],[30,379,-115,24,23,4],[29,403,-112,20,18,4],
      [23,419,-108,14,13,2],[12,426,-104,0,0,0]],2);
    // Two long front tendrils frame the bib.
    const front=[[46,149,-20,.2,.2],[48,168,-20,7.5,7],[46,188,-14,9,10],
      [45,208,0,8.5,7.4],[43.5,225,19,8.4,6],[42.4,244,37.4,8.3,6.2],[42.7,264,51,8,6.6],
      [47,282,62,7.1,7.1],[54,301,62.5,5.5,7],[55,317,56,3.1,4.8],[52,338,44,.05,.05]];
    skinTo(rig.chain('Front_'+side,'front',mirror(front.slice(1),s)));
    const bang=lock(mirror(front,s),0x6b679e,{w:.73,n:44,m:(front.length-1)*9,lit:.12,
      pointed:true,axis:t=>[1,0,s*.56*smooth((t-.38)/.23)*smooth((.91-t)/.21)]});
    grid(4,90,(u,v)=>{
      const p=bang(s*(.189-.033*u*sin(v*PI)),v);
      const taper=smooth((1-v)/.07);
      return [p[0]+s*.3*taper,p[1],p[2]+.32*taper];
    },hairDeep,{lit:false,w:0});
  });
  fall('Back_Part',1,[
    [0,91,-58,1,1,0],[0,124,-73,22,19,0],[0,169,-81,26,16,0],[0,217,-86,25,18,0],
    [0,258,-96,24,19,0],[0,303,-110,25,21,0],[0,345,-120,27,21,0],
    [0,375,-122,25,20,0],[0,401,-118,19,18,0],[0,417,-113,11,11,0],
    [0,425,-114,6,6,0],[0,432,-121,0,0,0]],3);
}
export function head(){longHair();return face()}
