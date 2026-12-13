import { TAU,PI,sin,cos,sqrt,abs,max,min,pow,group,loft,ell,tube,grid,lock,stroke,sample,both,mirror,skin,hair,hairDark,hairDeep,ink,white,ribbon,shade,navy,dark,gold,blue,pearl,blend,tint,mix,clamp,smooth,interp,table,sp } from './geometry.js';

import {frilled,rim,skinTo} from './geometry.js';
import {rig} from './hair-rig.js';
import {hands} from './hands.js';
import {shoulderPaint} from './skin-paint.js';

function ribbonBow(blouse,front){
  group('06 Collar and clasp');
  skinTo(rig.body.bind('collar'));
  // The stand closes around the neck. Each folded leaf opens away from
  // the V at centre front, then flares onto the sloping shoulder.
  const neckEdge=a=>210.6+11.6*(1-abs(sin(a)))*max(0,cos(a));
  grid(112,10,(u,v)=>{
    const a=TAU*u;
    return blouse(a,mix(neckEdge(a),222.8+7.8*cos(a),v),.78);
  },shade,{loop:true,w:0,lit:false});
  both(s=>{
    const leaf=(u,v)=>{
      const a=PI*u, q=cos(a);
      const h=mix(neckEdge(a),223.6+8.8*q+1.2*sin(a),v);
      return blouse(s*(a+.149*v*max(q,0)**3),h,1.05+.9*sin(PI*v)+.84*v);
    };
    grid(72,18,leaf,(u,v)=>blend(white,shade,.53*smooth((u-.38)/.25)+.21*v),
      {w:.4,lit:.09,sheet:true,flip:s<0});
    rim(72,t=>leaf(t,0),.51,ink);
    rim(72,t=>leaf(t,1),.46,0x67576c);
    rim(18,t=>leaf(0,t),.4,0x67576c);
  });

  // The loops and the brooch lie in the same inclined plane. The return
  // layer folds underneath; no solid knot pokes out behind the setting.
  skinTo(rig.body.bind('bodice'));
  const mount=y=>31.2+.47*(y-235);
  const corner=pt=>ell(...pt,.56,.56,.56,ink,{n:10,m:8,w:0,lit:false});
  both(s=>{
    const loop=(u,v,back=false)=>{
      const h=mix(5,10.2,smooth(v));
      const x=2.7+22.2*v+1.1*v*sin(PI*u)+1.15*v*(.5-u);
      const y=236.2+(.46*sin(PI*v)-.34)*v+(2*u-1)*h;
      const fold=1.56*cos(3*PI*u+.72)*sin(PI*u)*(1-v);
      const frontLift=3.2+4.1*sin(PI*v)-1.95*v*v+fold*(.47+.53*v);
      return [s*x,y,mount(y)+frontLift-(back?3.9*sin(PI*v)+1.7*(1-v):0)];
    };
    grid(32,32,loop,(u,v)=>{
      const pleat=sin(PI*u)*smooth((.7-v)/.64);
      return blend(navy,dark,pleat*(.5+.48*cos(4*PI*u)));
    },{w:0,lit:.16,flip:s>0});
    grid(16,32,(u,v)=>loop(u,v,true),dark,{w:0,lit:false});
    for(const edge of [0,1]){
      const hem=(u,v)=>{
        const [x,y,z]=loop(edge,v);
        return [x,y+(edge?1:-1)*.46*sin(PI*u),mix(z,loop(edge,v,true)[2],u)];
      };
      grid(5,32,hem,edge?dark:navy,{w:0,lit:false});
      rim(32,t=>hem(0,t),.54,ink);
      rim(32,t=>hem(1,t),.35,ink);
      corner(loop(edge,1));
    }
    rim(32,t=>loop(t,1),.59,ink);
    grid(3,30,(u,v)=>{
      const [x,y,z]=loop(.51-.1*v+(u-.5)*.185*sin(PI*v),.1+.66*v);
      return [x,y,z+.13];
    },0x2c2a49,{w:0,lit:false});
    const end=(u,v)=>{
      const x=mix(1.4+4.1*u,11.3+14.6*u,v)+2.35*u*sin(PI*v);
      const y=237.4+v*(36.9-7.1*u)+.8*sin(PI*u)*v;
      const lift=3.45+1.65*sin(PI*v)+1.15*sin(PI*u)-1.2*sin(TAU*u)*smooth(1-v*2);
      return [s*x,y,front(x,y)+lift];
    };
    grid(22,44,end,(u,v)=>blend(navy,dark,smooth((.47-v+.11*u)/.26)),{w:.39,sheet:true,lit:.21,flip:s<0});
    for(const u of [0,1]){
      rim(44,t=>end(u,t),.53,ink);
      corner(end(u,1));
    }
    rim(22,t=>end(t,1),.53,ink);
  });
  // Radius and forward relief through the rolled gold bezel and cabochon.
  const bezel=[[0,2.4],[.89,2.5],[1,3.5],[1,6.4],[.966,7.15],[.78,7.65],
    [.774,7.65],[.754,8.05],[.65,8.65],[.44,9.27],[.22,9.63],[0,9.74]];
  grid(64,bezel.length-1,(u,v)=>{
    const [r,d]=bezel[Math.round(v*(bezel.length-1))],a=TAU*u;
    const y=235.2-8.65*r*cos(a);
    return [7.04*r*sin(a),y,mount(y)+d];
  },(u,v)=>v<=5/11?gold:0x505b8b,{loop:true,pointed:true,w:.55,tipLength:1,lit:.31});
  const dome=bezel.slice(6).reverse();
  const glint=(cx,cy,w,h,lift,color)=>grid(36,10,(u,v)=>{
    const x=cx+w*(1-v)*sin(TAU*u), y=cy-h*(1-v)*cos(TAU*u);
    const r=Math.hypot(x/7.04,(y-235.2)/8.65);
    return [x,y,mount(y)+table(dome,r)[1]+lift];
  },color,{loop:true,pointed:true,w:0,lit:false});
  glint(-.74,234.6,3.6,4.15,.045,0x779cd0);
  glint(-1.85,232.1,1.57,1.69,.088,white);
}
// Shared dress block: the small of the back is higher than the skirt flare.
// [height, half-width, half-depth, forward offset]
const waistRows=[[326.7,51.8,51.4,12.1],[333,49,49.6,12.5],[344,46,47.1,13.1],
  [356,43.5,45.5,13.4],[366,42.25,44.9,13.2],[375,42,44.8,12.6],
  [382,42.8,45.8,11.7],[389,45.1,47.2,10.4],[396,49,49,8]];
export const waistSection=y=>table(waistRows,y);
function torso(){
  group('05 Dress bodice');
  skinTo(rig.body.bind('bodice'));
  const profile=[[210,14,18,5.8],[216,14.65,18.6,5.35],[220,16.6,19.4,4.7],
    [223,20,20.6,4],[226,26,22.5,3.2],[229,34,24.6,2.5],[232,43,26.7,1.8],
    [235,49.6,28.35,1.47],[239,54.6,30.2,1.22],[244,57.9,32.4,1.77],
    [251,59.5,35.4,2.98],[259,60,39,4.5],[270,59,45.9,7.5],
    [283,57,53.7,12.1],[293,56,58,15.2],[300,55.3,59.1,16.3],[307,54.7,58.2,15.8],
    [315,53.5,55.8,14.6],[322,52,52.9,13.1],[327,50.6,49.1,12.2],[336,46,45,11],[354,41,41,11],[383,39,40,9]];
  const blouse=(a,y,h=0)=>{
    const [,w,d,z]=table(profile,y),x=(w+h)*sin(a);
    const swell=4.7*Math.exp(-(((abs(x)-22)/20)**2)-((y-299)**2)/820);
    return [x,y,z+(d+h)*cos(a)+max(0,cos(a))*(swell+1.1*cos(35*a)*smooth((y-263)/20))];
  };
  const sideSeam=Math.acos(.43);
  const angle=u=>{
    const i=Math.round(min(u,1-u)*154);
    if(i===27||i===28)return (u<.5?1:-1)*(sideSeam+(i-27.5)*.004);
    return TAU*u;
  };
  // Anchor the top of the gathered bib to the trim, including its scallops.
  const bib=a=>260+8*cos(a)-8*sin(a)**4*smooth((.46-cos(a))/.23)
    +1.5*cos(14*PI*a/1.08)*smooth((cos(a)-.38)/.09);
  grid(154,90,(u,v)=>{
    const a=angle(u), edge=306-3*cos(2*a);
    const y=table([[0,211],[7,222],[16,235],[23,247],[29,bib(a)],[30,bib(a)+.17],
      [45,299],[49,edge],[50,edge+.17],[54,313],[61,326.7],[90,383]],v*90)[1];
    return blouse(a,y);
  },(u,v,[x,y,z])=>{
    const a=angle(u);
    if(v<30/90)return skin;
    if(y>330||cos(a)<.43)return navy;
    return v<.55?white:0xdfd4df;
  },{loop:true,w:.65,lit:.22});
  // Front yoke and the covered midriff.
  const seam=(u,v)=>{
    const a=(2*u-1)*1.08;
    return blouse(a,bib(a)+5.4*(v-.5),1.65+.55*cos(u*TAU*14));
  };
  grid(180,5,seam,white,{w:.39,sheet:true,lit:.4});
  for(const a of [0,1])rim(180,t=>seam(t,a),.47,0x98849a);
  both(s=>{
    rim(46,t=>blouse(s*sideSeam,mix(bib(sideSeam),326.7,t),.3),.54,0x443951);
    rim(68,t=>{
      const a=mix(sideSeam,PI,t);
      return blouse(s*a,bib(a),.16);
    },.44,ink);
    for(const a of [.115,.3,.49,.689,.89]){
      tube(sample(23,t=>blouse(s*(a-.015*sin(t*PI)),mix(269-4*a,326.7,t),1)),a===.115?.55:.45,0xa79caf);
    }
    for(let i=0;i<7;i++){
      stroke(sample(6,t=>blouse(s*(.118+.074*t),274+i*8+1.2*t,1.15)),.52,0xa599a8);
    }
    // The facing runs from the bib over the deltoid to the back. A second,
    // gathered edge rolls out of the same seam and falls back onto it.
    // [bodice height/angle, outside edge of the fitted facing x/y/z]
    const armhole=[[326,.99,52,326,31],[306,.974,57,305,36],[286,.961,59,286,28],
      [265,.91,60,265,17],[248,.938,61,249,13.4],[237.6,1.134,61.6,239.2,5.4],
      [232.7,1.57,61.9,235,-8.3],[234.4,2.06,61.8,239.2,-22],
      [244,2.28,61,249.4,-30.6],[260,2.35,60,265,-33],
      [281,2.36,57,281,-32],[303,2.28,54,303,-29],[326,2.16,50,326,-24]];
    const waves=v=>TAU*(10.5*v+.065*sin(4*PI*v)+.032*sin(10*PI*v));
    const strap=(u,v,free=true)=>{
      const [y,a,ox,oy,oz]=interp(armhole,v), f=waves(v);
      const [x,,z]=blouse(a,y,1.15);
      const crest=cos(f)*(.88+.12*sin(6*PI*v));
      const wrap=PI*smooth((v-.251)/.488);
      const drape=sin(PI*u);
      const lift=1.24*drape+(free?u*(6.8+2.6*crest)+1.75*drape:0);
      return [s*(mix(x,ox,u)+(free?(3.65+2.05*crest)*u+.7*drape:0)),
        mix(y,oy,u)-lift*sin(wrap)+(free?.86*u*sin(f)*cos(wrap):0),
        mix(z,oz,u)+lift*cos(wrap)];
    };
    skinTo(rig.body.bind('armhole'));
    grid(14,120,(u,v)=>strap(u,v,false),shade,{w:.28,sheet:true,lit:.13,flip:s<0});
    rim(120,t=>strap(1,t,false),.5,0x514563);
    grid(16,198,strap,(u,v)=>{
      const fold=smooth((.15-cos(waves(v)-.23)-.49*u)/.64);
      return blend(white,0xb5a7bc,.62*fold+.15*(1-u));
    },{w:.4,sheet:true,lit:.14,flip:s<0});
    for(const u of [0,1])rim(198,t=>strap(u,t),u?.58:.46,u?ink:0x71647f);
    for(const v of [0,1])rim(16,t=>strap(t,v),.47,ink);
    for(let i=0;i<11;i++){
      let f=(i+.5)/10.5;
      for(let j=0;j<6;j++)f+=((i+.5)-waves(f)/TAU)/10.5;
      stroke(sample(10,t=>strap(.08+(.64+.12*sin(3*i))*t,f+.009*t)),.42,0xaea0b1);
    }
    skinTo(rig.body.bind('bodice'));
  });
  for(const y of [276,294,313]) {
    const p=blouse(0,y,1.25);
    // Set each button tangent to the yoke, including the steep upper row.
    const slope=(blouse(0,y+2)[2]-blouse(0,y-2)[2])/4;
    ell(...p,2.9,3.1,2.4,navy,{w:.44,n:22,m:14,form:([x,h,z])=>[x,h,z+(h-y)*slope]});
  }
  const corset=(a,y,h=0)=>{
    const [,w,d,z]=waistSection(y);
    return [(w+h)*sin(a),y,z+(d+h)*cos(a)];
  };
  grid(108,46,(u,v)=>corset(TAU*u,mix(326.7,384,v)),navy,{w:.71,loop:true,lit:.35});
  rim(108,t=>corset(TAU*t,326.7),.67,ink,true);
  both(s=>{
    for(const y of [338.5,361]){
      const [,w,d,z0]=waistSection(y);
      const z=z0+d*sqrt(1-(20.5/w)**2)+1;
      const face=([x,h,d])=>[x,h,d-.49*(s*x-20.5)-.12*(h-y)];
      ell(20.5*s,y,z,4.15,4.9,2.6,gold,{w:.43,form:face});
      rim(28,t=>face([s*20.5+4.1*sin(TAU*t),y+4.9*cos(TAU*t),z+.52]),.41,0x342940,true);
    }
    for(const a of [.78,2.36])stroke(sample(30,t=>corset(s*(a+.038*sin(PI*t)),327+45*t,.36)),.52,dark);
  });
  ribbonBow(blouse,(x,y)=>{
    const [,w,d,z]=table(profile,y);
    return z+d*sqrt(1-(x/w)**2)+2.8*smooth((y-250)/30);
  });
}

function arms(s,shoulderMap){
  group('07 Sleeves');
  // Rotate the cross sections from the clavicle into the upper arm. The
  // medial edge stays inside the bodice instead of pinching to a pole.
  // [outer x/y, inner x/y, centre depth, front-to-back radius]
  const shoulder=[[26,229,28,260,-2,14.5],[41,232.7,36,262,-2.8,17.2],
    [53,234.6,42,264,-4.8,19.6],[63,236.1,45.5,266,-7.6,20.9],
    [71,238.4,47,268,-8.7,21.9],[77.4,242.9,48,270,-9,22.5],
    [81.6,249.4,48.4,272,-9.2,22.7],[83.8,258,48.9,274,-9.4,22.5],
    [84.4,268,49.6,276,-9.6,22.2],[84.1,278,50.1,278,-9.8,21.8],
    [83.8,290,52.8,290,-10,20.4],[82,303,56,303,-10,17]];
  skinTo(rig.body.bind('shoulder'));
  grid(72,66,(u,v)=>{
    const [ox,oy,ix,iy,z,r]=interp(shoulder,v);
    const a=TAU*u,side=.5+.5*s*sin(a),x=mix(ix,ox,side);
    const inset=4.8*smooth((x-35)/11)*smooth((59-x)/10)*smooth((.44-v)/.24);
    return [s*x,mix(iy,oy,side),z+r*cos(a)+inset*min(0,cos(a))**2];
  },0xffffff,{loop:true,w:.68,lit:false,outlineScale:(_,y)=>smooth((y-230)/15),
    tex:shoulderMap,mapName:'shoulders',uv:(u,v,[,y])=>[s>0?u:1-u,1-(y-224)/96]});
  skinTo(rig.body.bind('arm'));
  // Even 10-unit sections from y=276: half-width, half-depth, depth, lateral centre.
  // Keep the elbow near the shoulder-wrist axis. The inside of the elbow
  // hollows before the forearm swells, while the back edge stays straighter.
  const rows=[
    [17.7,22.6,-9.8,67.6],[19.3,24.3,-9.7,69.5],[23.7,28.5,-9.5,72],
    [27,31.9,-9.2,73.6],[24.7,29.8,-8.8,74.6],[17.2,21,-8.2,76.2],
    [16.2,18.8,-7.4,78.1],[16,18.5,-6.7,79.9],[15.6,17.8,-6.4,81.6],
    [15.3,17,-6.6,83.3],[15.9,16.9,-5.9,85.2],[17.1,17.8,-4.3,87.4],
    [17.6,18.3,-2.8,89.6],[17.1,17.9,-1.7,91.6],[16.1,17,-.9,93.5],
    [15,15.9,.1,95.4],[13.9,14.9,1.2,97.4],[13,14.2,2.3,99.5],
    [12.5,13.8,3.3,101.6],[12.4,13.6,4.3,103.8],[12.6,13.8,5.3,106],
    [12.8,14,6.2,108.2]
  ];
  const sleeve=(u,v,h=0)=>{
    const a=u*TAU;
    const y=276+202*v+11.1*(1-abs(cos(a)))*smooth(1-v*5);
    const [rw,rd,z,x]=interp(rows,(y-276)/(10*(rows.length-1)));
    const p=smooth((y-291)/22)*smooth((346-y)/21);
    const pleat=p*(1.24*cos(7*a)+.55*cos(11*a));
    // Rotate the long axis slightly toward the thumb just below the elbow.
    const bias=s*.9*cos(a)*smooth((y-360)/30)*smooth((452-y)/54);
    return [x*s+(rw+h+pleat)*sin(a)+bias,y,z+(rd+h+pleat)*cos(a)];
  };
  grid(112,96,(u,v)=>{
    const a=TAU*u;
    const fold=cos(6*a)+.5*sin(9*a);
    const edge=319+3.8*fold,base=331+2*fold;
    const y=table([[0,276],[6,289],[12,301],[18,311],[23,edge],[24,edge+.2],
      [30,base],[31,base+.2],[36,343],[48,365],[57,385],[68,407],[81,441],[90,465],[96,478]],96*v)[1];
    return sleeve(u,(y-276)/202);
  },(u,v)=>v>=24/96&&v<=30/96?0x333052:navy,{loop:true,w:.98,lit:.54});
  rim(112,t=>sleeve(t,0),.76,ink,true);
  rim(112,t=>sleeve(t,.026,.72),1.04,gold,true);
  for(const a of [.05,.233,.392,.575,.76,.91]){
    const length=.117+.038*cos(5*TAU*a);
    stroke(sample(12,t=>sleeve(s*(a+.01*sin(.8*PI*t)),.24+length*t,.27)),.4,0x312d50);
  }
  stroke(sample(18,t=>{
    const y=365+4.5*t-1.35*sin(PI*t);
    return sleeve(s*(.22*t-.105),(y-276)/202,.12);
  }),.43,0x353252);
  // One cross-stitch wraps around the outer-front quadrant of each sleeve.
  const center=.25*s;
    for(const dir of [-1,1]) {
      const line=sample(10,t=>{
        const a=center+s*(t-.5)*.093;
        const y=296.5+dir*7.3*(t-.5);
        let v=(y-276)/202;
        for(let i=0;i<4;i++)v+=(y-sleeve(a,v)[1])/202;
        const pt=sleeve(a,v,1.07);
        return pt;
      });
      tube(line,.91,gold);
      for(const i of [0,10])ell(...line[i],1.23,1.23,1.23,gold,{w:0,n:10,m:7});
    }
  const cuff=(u,v)=>{
    const a=TAU*u,x=sin(a)*(18.85+v*.67);
    return [s*(102.5+5.5*v)+x,460+v*24-s*.244*x-1.78*cos(a),3.8+2.25*v+21.5*cos(a)];
  };
  for(const [height,r,col] of [[460,.72,ink],[465,.92,gold],[473,1.18,gold],[484,.73,ink]]){
    rim(64,t=>cuff(t,(height-460)/24),r,col,true);
  }
  grid(64,9,cuff,navy,{w:.7,loop:true});
  // Turn the top lip back into the tight sleeve, following the cuff's tilt.
  grid(64,6,(u,v)=>{
    const [x,y,z]=cuff(u,0),a=TAU*u;
    return [x-8*v*sin(a),y+1.6*v+2*v*sin(a)*s+.7*v*cos(a),z-9.5*v*cos(a)];
  },dark,{loop:true,w:0,lit:false});
  const frill=(u,v)=>{
    const a=TAU*u,p=cos(a*11),flare=smooth((v-.18)/.82);
    const x=(15.9+7.7*flare+.68*p*flare)*sin(a);
    return [s*(107.1+3.25*v)+x,480+v*(21.6+.8*p)-s*.244*x+(-1.78+.53*flare)*cos(a),
      6+1.4*flare+(17+7.3*flare+1.05*p*flare)*cos(a)];
  };
  frilled(frill,11,.57,0xd6c7d6);
  for(let i=0;i<11;i++){
    stroke(sample(9,t=>frill((i+.5+.1*t)/11,.25+.73*t)),.38,0x9d8da2);
  }
}

// Control sections around half of the shoe, toe to heel. Each row is
// [opening xyz, vamp xyz, roll height, welt xz, heel seat xz].
// The same cubic spline runs around the opening, upper, sole and heel.
const last=[
  [0,959.7,44,    0,961.4,58,   963.6, 0,70.5,   0,-1.5],
  [6.5,959,43,    9,961.2,56,   964.9,10,69,      3,-1.5],
  [12,957,39,    16,960.5,50,   966.2,18,64,      6,-1.7],
  [14.1,954,31,  18,959,39,     966.5,21,53,      9,-2.1],
  [14.5,950,21,  18,954.5,24,   965,  19.6,33,   11.5,-3.9],
  [14.2,945,11,  16.9,949,12,   959,  17.2,17,   13.15,-6.7],
  [13.8,939,1,   16.4,943,1,    952,  15.8,5,    13.85,-10],
  [12.8,933,-7,  16.9,937,-9,   945,  16.2,-6,   14,-14],
  [10.2,927,-13, 15.6,932,-19,  942,  16.4,-18,  12.85,-18.7],
  [5.6,923,-16.5, 9.8,929,-24,  941,  11,-26.6,   8.8,-23.9],
  [0,922,-17.5,   0,928,-25,    940,   0,-28.6,   0,-26.4]
];
function shoeSection(u){
  const half=last.length-1,t=u*2*half,i=Math.floor(t),f=t-i,g=1-f;
  const row=new Array(last[0].length).fill(0);
  const weights=[g**3,4-6*f*f+3*f**3,4-6*g*g+3*g**3,f**3];
  for(let k=0;k<4;k++){
    const j=(i+k-1+2*half)%(2*half),mirror=j>half;
    const p=last[mirror?2*half-j:j];
    for(let l=0;l<p.length;l++){
      const across=l===0||l===3||l===7||l===9;
      row[l]+=(mirror&&across?-1:1)*weights[k]*p[l]/6;
    }
  }
  return row;
}

const arch=z=>smooth((z+7)/37);
const weltY=z=>957.6+23.1*arch(z)-2.2*smooth((z-48)/26);
const soleY=(x,z)=>962.4+arch(z)*(27.85-2.1*(x/20)**4)-3.85*smooth((z-49)/25);
const upperRings=64,crease=upperRings+4,postStart=crease+8+8+32+8;
const reflection=u=>(u>.5?u-1:u)/.081;

// A continuous sweep turns under the ball of the foot, follows the arch,
// then rolls down the heel block. Shared rings give the ink a single normal.
function shoeProfile(u,axis){
  const [x,y,z,X,Y,Z,roll,wx,wz,hx,hz]=shoeSection(u);
  const before=shoeSection(u-.0001),after=shoeSection(u+.0001);
  function outward(k){
    const dx=after[k]-before[k],dz=after[k+1]-before[k+1],len=Math.hypot(dx,dz);
    return [-dz/len,dx/len];
  }
  const [nx,nz]=outward(7),[ax,az]=outward(9);
  const edge=weltY(wz);
  // Concentrate four existing rows on the tapered highlight so even its
  // narrow tips stay crisp in the vertex colours of the exported mesh.
  const d=reflection(u)**2;
  const arc=.756-.086*min(d,1.35),half=.028*sqrt(max(.014,1-d));
  const spacing=[[0,0],[42,.609],[46,arc-half-.008],[47,arc-half],[49,arc+half],[50,arc+half+.008],[upperRings,.981]];
  const points=sample(upperRings,i=>{
    const v=table(spacing,i*upperRings)[1];
    const t=1-v;
    return [axis+t**3*x+3*t*t*v*X+v*v*(3-2*v)*wx,
      t**3*y+3*t*t*v*Y+3*t*v*v*roll+v**3*edge,
      t**3*z+3*t*t*v*Z+v*v*(3-2*v)*wz];
  });
  function sweep(n,at){
    for(let k=1;k<=n;k++){
      const [a,b,c]=at(k/n);
      points.push([axis+a,b,c]);
    }
  }
  // Put the crease right on the leather, between matched pairs of rings.
  for(const d of [-.53,-.37,.37,.53])points.push([axis+wx,edge+d,wz]);
  const radius=.7+3.75*smooth((wz-1)/50);
  sweep(8,t=>[wx,mix(edge+.53,soleY(wx,wz)-radius,t),wz]);
  sweep(8,t=>{
    const d=radius*(1-cos(t*PI/2)),a=wx-nx*d,c=wz-nz*d;
    return [a,soleY(a,c)-radius*(1-sin(t*PI/2)),c];
  });
  const seat=.5+1.65*smooth((hz+9)/8);
  sweep(32,t=>{
    const a=mix(wx-nx*radius,hx+ax*seat,t);
    const c=mix(wz-nz*radius,hz+az*seat,t);
    return [a,soleY(a,c),c];
  });
  sweep(8,t=>{
    const d=seat*(1-sin(t*PI/2)),a=hx+ax*d,c=hz+az*d;
    return [a,soleY(a,c)+seat*(1-cos(t*PI/2)),c];
  });
  const post=soleY(hx,hz)+seat;
  sweep(16,t=>{
    const f=smooth(t);
    return [hx*(1-.163*f),mix(post,988.45,t),hz-(hz+10.1)*.17*f];
  });
  const bx=hx*.837,bz=hz-(hz+10.1)*.17;
  sweep(8,t=>{
    const d=1.8*(1-cos(t*PI/2));
    return [bx-ax*d,988.45+1.8*sin(t*PI/2),bz-az*d];
  });
  // At the heel counter the edge flows straight into the post. Blend out
  // the horizontal shelf that is only needed under the arch and forefoot.
  const rear=smooth((-wz-11)/14);
  if(rear){
    const start=crease,end=points.length-9;
    for(let i=start+1;i<end;i++){
      const p=points[i];
      const f=mix((p[1]-edge-.53)/(988.45-edge-.53),(i-start)/(end-start),.1*rear);
      const t=smooth(f);
      p[0]=mix(p[0],axis+mix(wx,bx,t),rear);
      p[1]=mix(edge+.53,988.45,f);
      p[2]=mix(p[2],mix(wz,bz,t),rear);
    }
  }
  points.push([axis,990.25,-13]);
  return points;
}

function leather(u,i,s){
  if(i===crease-2||i===crease-1)return 0x292643;
  if(i>=crease)return 0x383657;
  // Paint both reflections in surface coordinates. No floating strokes
  // or additional geometry at the silhouette, even at grazing angles.
  const a=(u>.5?u-1:u)*s;
  const stripe=i>=47&&i<=49?1-smooth((abs(reflection(u))-.91)/.1):0;
  const fleck=((a-.081)/.013)**2+((i-39)/2.55)**2;
  return blend(0x46456e,0x8685aa,max(.75*stripe,.9*(1-smooth((fleck-.44)/.82))));
}

function legs(s){
  group('14 Stockings');
  skinTo(rig.body.bind('leg'));
  const leg=[[418,21,24,0,27],[472,23,25,0,28],[570,22,22,3,30],[642,18,20,5,31],[675,17,19,5,32],
    [698,17.5,19,4,32],[733,21,22,2,32],[779,21.8,23,1,30.5],[804,21.1,22.3,-.5,29],
    [837,17.3,19.3,-1,26.5],[870,13.3,16.7,-1.6,23.7],[891,12.1,14.9,-1.4,21.9],
    [903,12,14.4,-.8,21.2],[911,12.7,14.9,-.5,21.3],[918,12.65,16.1,.4,21.5]];
  const n=200,axis=22.8*s;
  const legAt=loft(leg.map(p=>[...p.slice(0,4),p[4]*s]),
    (u,v,[x,y])=>blend(0xcbbccc,white,smooth((y-820+4*sin(TAU*u)**2)/2)),
    {w:.73,n,m:84,lit:false});
  // Sweep the stocking all the way to the U-shaped throat, with a concave
  // instep and a much shorter transition at the Achilles tendon.
  const foot=(u,v)=>{
    const [x,y,z]=shoeSection(u),[ax,ay,az]=legAt(u,1);
    const forward=max(0,cos(TAU*u));
    const t=mix(v,v*v*(1.5-.5*v),.75*forward);
    return [mix(ax,axis+x,v)+.44*sin(TAU*u)*sin(PI*v),
      mix(ay,y,v),mix(az,z,t)];
  };
  grid(n,26,foot,white,{loop:true,w:.72,lit:false});
  group('15 Mary Janes');
  skinTo(rig.body.bind('shoe'));
  const profiles=sample(n,u=>shoeProfile(u,axis));
  const rings=profiles[0].length-1;
  grid(n,rings,(u,v)=>profiles[Math.round(u*n)][Math.round(v*rings)],
    (u,v)=>leather(u,Math.round(v*rings),s),{
      loop:true,pointed:true,lit:.24,w:.73,
      outlineScale:(i,y)=>{
        const row=Math.floor(i/(n+1));
        if(row<crease)return smooth(row/5);
        const z=profiles[i%(n+1)][row][2];
        // Soften the inner heel-seat crease without thinning the toe or post.
        return 1-.95*smooth((-z-3)/6)*smooth((z+24)/5)*smooth((y-959)/3)*smooth((970-y)/5)
          *smooth((postStart+4-row)/5);
      }
    });
  rim(n,u=>profiles[Math.round(u*n)][0],.55,ink,true);
  if(s===1)rig.body.supports=[...profiles[0].slice(upperRings),...profiles[n/2].slice(upperRings)];
  strap(s,axis);
}

function strap(s,axis){
  const band=(u,v)=>{
    const a=(u-.5)*PI,arch=cos(a);
    const tuck=1.35*smooth((s*sin(a)-.935)/.065);
    return [axis+(16.05+.4*v-tuck+1.2*arch)*sp(sin(a),.85),
      942+6.9*v-12*arch,4.6+3.6*v+(19.4+2.3*v)*sp(arch,.82)];
  };
  grid(60,8,band,navy,{w:.43,sheet:true,lit:.25});
  for(const k of [0,1]){
    rim(60,t=>band(t,k),.58,ink);
    rim(8,t=>band(k,t),.44,ink);
  }
  // A thin, tilted bezel keeps the gold ring visible in front and profile.
  const clasp=(u,r,h)=>{
    const a=u*TAU,d=r*cos(a);
    return [axis+s*(17.68+.91*h-.415*d),944.6+1.06*r*sin(a),6+.415*h+.91*d];
  };
  grid(48,6,(u,v)=>clasp(u,6,-1.3+2.4*v),0xbb8564,{w:0,loop:true,lit:false});
  grid(48,3,(u,v)=>clasp(u,6-1.45*v,-1.3),gold,{w:0,loop:true,lit:false});
  grid(48,3,(u,v)=>clasp(u,4.55*(1-v),-1.3),navy,{w:0,loop:true,lit:false});
  grid(48,4,(u,v)=>clasp(u,6-1.86*v,1.1+.48*sin(PI*v)),gold,{w:0,loop:true,lit:false});
  grid(48,4,(u,v)=>clasp(u,4.14*(1-v),1.1),navy,{w:0,loop:true,lit:false});
  rim(48,u=>clasp(u,6,1.1),.54,ink,true);
  rim(48,u=>clasp(u,6,-1.3),.36,ink,true);
}
export function body(){
  torso();
  const shoulderMap=shoulderPaint();
  both(s=>arms(s,shoulderMap));
  both(hands);both(legs);
}
