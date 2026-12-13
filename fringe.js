import { TAU,PI,sin,cos,sqrt,abs,pow,max,min,group,loft,ell,tube,grid,lock,stroke,sample,both,mirror,hair,hairDark,hairDeep,ink,white,ribbon,shade,blend,tint,mix,clamp,smooth,interp } from './geometry.js';

import {rig} from './hair-rig.js';
import {skinTo,shapes} from './geometry.js';
const paint=0x6b679e, shadow=0x43436d, line=0x2b2547;
const P=(x,y,z)=>[x*.68,68+(y-69)*.676,z*.68];
const surfaces=[];
// All fringe roots and the rear locks lie on the same ovoid. The front and
// rear radii vary with height but share the same tangent at the temples.
export function skull(y){
  const center=-14.2;
  const a=clamp((139-y)/73);
  const r=sqrt(max(0,1-pow(a,2.13)));
  return {center,w:61.5*r+6*smooth((y-172)/68),front:67.4*r,rear:79*r+12*smooth((y-124)/148)};
}
function frontAt(x,y){
  const h=68+(y-69)*.676, {center,w,front}=skull(h);
  const q=sqrt(max(0,1-(.68*x/max(.01,w))**2));
  return (center+front*q)/.68;
}
function wrap(x,y,raw,facing,layer){
  const dome=frontAt(x,y);
  const under=max(0,min(1,facing));
  // Keep the roots inside the cap so their ink hulls do not cross the parting.
  const lift=mix(-2.4,layer+.74*under,smooth((y-94)/27));
  const depth=dome+lift-8*max(0,-facing);
  // Let the locks duck beneath the fringe before the eyebrow, not on it.
  const transition=137+19*smooth((abs(x)-73)/14);
  return mix(depth,raw,smooth((y-transition)/32));
}
function strand(rows,s=1,opts={}){
  const at=(u,v)=>{
    const [y,l,r,b,f,k]=interp(rows,v),a=u*TAU, q=clamp(k,-.999,.999);
    const x=mix(l,r,(1+sin(a))*.5);
    const z=mix(b,f,.5+.5*(q*sin(a)+sqrt(1-q*q)*cos(a)));
    return P(x*s,y,wrap(x,y,z,cos(a),opts.layer||0));
  };
  grid(72,10*(rows.length-1),at,opts.c||paint,{loop:true,pointed:true,tipLength:13,flip:s<0,w:opts.w??.62,lit:false,
    // Both tiers emerge from beneath the cap. Only ink the free edges.
    outlineScale:(_i,y)=>smooth((y-137)/11)});
  return at;
}
// Cubic B-spline with clamped ends. The control sections shape the sweep
// without interpolating a little corner at every change of width or depth.
function sweep(rows,t){
  const n=rows.length,x=clamp(t)*(n+1),i=Math.floor(x),f=x-i;
  const a=rows[clamp(i-2,0,n-1)],b=rows[clamp(i-1,0,n-1)];
  const c=rows[min(n-1,i)],d=rows[min(n-1,i+1)];
  return b.map((v,k)=>(a[k]*(1-f)**3+v*(4-6*f*f+3*f**3)+
    c[k]*(1+3*f+3*f*f-3*f**3)+d[k]*f**3)/6);
}
// Rows: height, left/right silhouette, depth at each edge, camber and
// half-thickness. Only the roots conform to the scalp; tips hang free.
function bang(rows,s=1,width=.57,region=''){
  const depth=([y,l,r,zl,zr,arch,h],x,q,cs)=>{
    const z=mix(zl,zr,(q+1)*.5)+arch*(1-q*q)+h*cs;
    if(y>=120)return z;
    return mix(frontAt(x,y)-1.6+1.2*cs,z,smooth((y-76)/44));
  };
  const at=(u,v)=>{
    const row=sweep(rows,v),[y,l,r]=row;
    const a=u*TAU,q=sin(a),x=mix(l,r,(1+q)*.5);
    return P(x*s,y,depth(row,x,q,cos(a)));
  };
  const segments=80;
  grid(segments,9*(rows.length+1),at,(u,v)=>blend(paint,shadow,
    .54*smooth((-cos(TAU*u)-.07)/.38)*smooth((v-.45)/.26)),
    {loop:true,pointed:true,flip:s<0,w:width,lit:false,outlineScale:(i,y)=>{
      const rim=.32+.68*smooth((y-91)/38);
      // Let the temple seam, rather than a second rim, define the overlap.
      const side=sin(TAU*(i%(segments+1))/segments);
      if(region==='center')return rim*(1-.9*smooth((abs(side)-.92)/.08)*smooth((127-y)/5));
      if(region!=='temple')return rim;
      const tip=smooth((y-140)/10);
      return rim*(1-smooth((side-.18+.8*tip)/.57));
    }});
  at.section=y=>{
    let lo=0,hi=1;
    for(let i=0;i<14;i++){
      const mid=(lo+hi)*.5;
      if(sweep(rows,mid)[0]<y)lo=mid;else hi=mid;
    }
    return sweep(rows,(lo+hi)*.5);
  };
  at.front=(row,x)=>{
    const q=2*(x-row[1])/(row[2]-row[1])-1;
    if(abs(q)>1)return -Infinity;
    return depth(row,x,q,sqrt(1-q*q));
  };
  surfaces.push((x,y)=>{
    if(y<rows[0][0]||y>rows.at(-1)[0])return -Infinity;
    return at.front(at.section(y),x*s);
  });
  return at;
}
// The last span runs tangent to the actual edge of the central bang.
// Keep the ink on its bone chain, including during a forward tilt.
function centerSeam(s,fore){
  grid(8,104,(u,v)=>{
    const y=mix(96.4,161,v),row=fore.section(y);
    const edge=s<0?-row[1]:row[2];
    const rim=smooth((v-.53)/.35);
    const gap=(edge-13)*(1-v)**2.7;
    const width=mix(1.42*sin(PI*v)**.9,.74,rim)*(1-smooth((v-.91)/.09));
    const x=s*(edge-gap+rim*.53-width*(1-u));
    const px=s*min(edge-.01,abs(x));
    const z=max(frontAt(px,y),...surfaces.map(f=>f(px,y)));
    return P(x,y,z+.5-.4*smooth((v-.95)/.05));
  },(u,v)=>blend(0x3e375d,ink,smooth((v-.62)/.32)),{w:0,lit:false});
}
// Separate tapered marks above and below the brow, on the same temple ridge.
// [x, y, half width, upward offset] in the enlarged front drawing. The
// cross-section rotates through the crest before running down the temple.
function templeSeam(s,wing){
  const frontUpper=[
    [4.6,86.4,0,0],[8,82.7,-.35,1.05],[13,82.1,.4,1.8],[19,84.4,1,1.7],
    [24.5,87.4,1.35,1.1],[30,92.4,1.35,.9],[35,98,1,.72],[40,105,.8,.42],
    [44,112,.68,.25],[47.5,119,.46,.16],[50.5,126,.21,.09],[52.5,132,0,0]
  ];
  const sideUpper=[
    [4.6,86.4,0,0],[10,81.8,-.35,1.3],[18,82,.56,2.1],[32.8,88.3,1.15,1.32],
    [47.6,99.3,1.14,.64],[56.4,109.6,.84,.36],[63.5,119.8,.68,.12],
    [68.6,130,.59,0],[71.8,140,.47,0],[72.6,150,.38,0],[71.2,158,.22,0],[70,163,0,0]
  ];
  const frontLower=[
    [60.4,151,0,0],[61.8,163,.3,0],[62.3,175,.66,0],
    [61.85,184,.86,0],[61,190,.68,0],[60.8,191.7,0,0]
  ];
  const sideLower=[
    [65.8,175.5,0,0],[64.9,178,.35,0],[63.65,182.5,.61,0],
    [62.05,187.4,.72,0],[61,190.1,.56,0],[60.8,191.7,0,0]
  ];
  const onWing=(arc,u,v)=>{
    const [cx,cy,width,rise]=sweep(arc,v),offset=2*u-1;
    const y=cy-offset*rise,row=wing.section(y);
    const x=clamp(cx+offset*width,row[1]+.01,row[2]-.01);
    const z=mix(frontAt(x,y),wing.front(row,x),smooth((y-94)/20));
    return P(s*x,y,z+.55);
  };
  for(const [front,side] of [[frontUpper,sideUpper],[frontLower,sideLower]]){
    const mid=front.map((row,i)=>row.map((n,j)=>mix(n,side[i][j],.5)));
    const n=8,m=front.length*10;
    const g=grid(n,m,(u,v)=>onWing(front,u,v),0x403c65,{w:0,lit:false});
    // A straight morph would take a chord through the scalp. Measure its
    // deviation at mid-turn so the ink tracks the curved surface instead.
    const p=g.attributes.position,profile=p.clone(),arc=p.clone();
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const k=j*(n+1)+i;
      const [x,y,z]=onWing(side,i/n,j/m),[a,b,c]=onWing(mid,i/n,j/m);
      profile.setXYZ(k,x-p.getX(k),-y-p.getY(k),z-p.getZ(k));
      arc.setXYZ(k,a-(x+p.getX(k))*.5,(y-p.getY(k))*.5-b,c-(z+p.getZ(k))*.5);
    }
    g.morphTargetsRelative=true;
    g.morphAttributes.position=[profile,arc];
  }
}
function detail(surf,u0,u1,lo,hi,w,c=line){
  const shape=(u,v)=>{
    const a=mix(u0,u1,v)+w*(u-.5)*sin(PI*v)**.65;
    const p=surf(a,mix(lo,hi,v));p[2]+=.29;
    return p;
  };
  grid(5,58,shape,c,{w:0,lit:false});
}
export function crown(){
  group('02 Crown');
  // End the cap inside the hair instead of draping it over the side locks.
  const cap=(u,v)=>{
    const a=TAU*u,t=cos(a);
    const nape=117+34*(1-t)+60*smooth((.59-t)/.81);
    const end=min(nape,151+88*smooth((.08-t)/1.02));
    const y=66.001+(end-66.001)*v*v;
    const {center,w,front,rear}=skull(y);
    const ear=smooth((y-end+10)/10)*smooth((.52-t)/.4)*smooth((.75+t)/.4);
    const temple=smooth((t-.32)/.2)*smooth((.8-t)/.15)*smooth((y-115)/12);
    const tuck=1-.22*ear-.055*temple;
    return [w*sin(a)*tuck,y,center+(t>0?front:rear)*t*tuck];
  };
  grid(180,88,cap,(u,v,[x,y,z])=>blend(paint,shadow,smooth((y-154)/35)*smooth((z+53)/34)),{
    loop:true,w:.68,lit:false,
    // Fade the buried edge by the bows without thinning the outer silhouette.
    outlineScale:(i,y)=>1-smooth((y-124)/14)*smooth((cos(TAU*(i%181)/180)+.26)/.32)
  });
  both(s=>{
    // Follow the scalp all the way around the parting, including the crown.
    const part=sample(50,t=>{
      const x=s*(4+23*(1-(1-t)**2.2)),y=76+61*t;
      const {w,center,rear}=skull(y);
      return [x,y,center-rear*sqrt(1-(x/w)**2)-.23];
    });
    stroke(part,.76,0x3b365d);
  });
}
export function hairline(){
  group('02 Fringe');
  surfaces.length=0;
  const wings=new Map();
  both(s=>{
    const side=s>0?'L':'R';
    const guide=(name,kind,pts)=>rig.chain(name+'_'+side,kind,pts.map(p=>P(s*p[0],p[1],p[2])));
    skinTo(guide('Sideburn','temple',[[68,177,-16],[68,201,-9],[67,227,0],[56,248,10],[36,263,31]]));
    // Outer tier tapers below the jawline; the inner tier curls over the cheek.
    const lower=strand([
      [138,61,62,-8,-7,-.4],[160,57,82,-24,4,-.67],[184,56,82,-37,7,-.75],
      [207,64.5,78,-36,20,-.9],[225,61.8,74,-31,23,-.95],[240,54.1,69,-21,24,-.95],
      [251,46.25,61,-9,25,-.92],[259,39,51,5,27.8,-.85],[263.5,36,36,31,31,-.7]
    ],s,{c:(u,v)=>blend(paint,shadow,smooth((v-.8)*5)*.32)});
    detail(lower,-.08,-.134,.52,.982,.048,shadow);
    stroke(sample(60,t=>lower(-.245,.45+.55*t)),.36,line);
    skinTo(guide('Cheek','temple',[[74,157,13],[74,183,9],[70,207,15],[61,224,33],[41,232,56]]));
    strand([
      [77,27,29,2,3,-.6],[88,36,53,-2,12,-.68],[105,44,68,-10,22,-.72],
      [130,51,80,-20,51,-.74],[153,56,86,-33,44,-.82],[177,62.4,87,-35,38,-.92],
      [194,60.25,85,-27,39.5,-.96],[207,59.1,81,-14,41.4,-.95],[218,56.1,75,3,45,-.94],
      [225,51.65,67,19,49.8,-.94],[230,45.6,56,38,54,-.93],[232,40.68,40.68,56.1,56.1,-.9]
    ],s);
    const wingChain=guide('Fringe','bang',[[47,113,48],[50,141,60],[52,168,56],[60,192,34]]);
    skinTo(wingChain);
    const wing=bang([
      [72,11,19,20,11,1,2],[79,1,39,35,8,3,5],[94,2,58,46,9,5,7],
      [111,9,69,60,15,6,8],[129,20,75,70,22,5,8],[146,26,76,74,29,4,8],
      [161,29,72,73,32.35,3.7,7],[174,38,69,66,30,2.8,5.6],[183,48,66.3,54,30.5,1.2,3.5],
      [189,56.6,63.3,42.5,35.25,.3,1.45],[192,60.55,60.55,39.1,39.1,0,0]
    ],s,.57,'temple');
    wings.set(s,{wing,wingChain});
    stroke(sample(48,t=>wing(-.247,.41+.56*t)),.33,line);
  });
  // A single thin left lock, and the two small splits in the main sweep.
  skinTo(wings.get(-1).wingChain);
  bang([[94,-15,-14,41,41,0,.3],[117,-35,-16,51,60,1,4],[138,-40,-25,63,69,1,4.5],
    [153,-40,-32,64,69,.5,3.9],[168,-37,-33,66,69,.2,2.6],[178,-33,-31,65,67,0,1],
    [181,-29.72,-29.72,65.5,65.5,0,0]],1,.45);
  const center=rig.chain('Bangs','bang',[[0,111,61],[-2,144,77],[0,174,77],[6,195,72],[17,207,73]].map(p=>P(...p)));
  skinTo(center);
  const fore=bang([
    [74,-5,4,21,21,1,2],[82,-16,15,31,31,2,4],[97,-24,23,45,45,3,6],
    [115,-28,26,58.9,58.3,3.1,7.1],[135,-30,27.4,70.6,70,3,8],
    [153,-30,28.2,74.4,74.4,4.3,8],[166,-27.8,26.6,75.3,75.3,4,7.4],
    [178,-21.5,23.5,76.2,75.5,1.7,6],[188,-10,17.6,73.9,73.1,1.25,4.4],
    [196.5,-2,10.4,71.8,71.3,.5,3.1],[202.3,5.85,11.4,71.2,70.8,.2,1.45],
    [205.4,12.9,13.95,72.85,72.45,.04,.24],[207.5,17.41,17.41,74.45,74.45,0,0]
  ],1,.57,'center');
  detail(fore,.073,.14,.505,.72,.019,shadow);
  bang([[133,-23,-21,66,66,0,.2],[156,-27,-15,73,74,1,4.2],[176,-22,-11,72,74,.8,3.8],
    [190,-11,-6,71.4,72.4,.3,2.8],[198,-6,-4,70.5,70.8,.2,1.5],[202,-3.5,-3.5,70.2,70.2,0,0]],1,.46);
  both(s=>centerSeam(s,fore));
  surfaces.length=0;
  group('02 Fringe / parting');
  both(s=>{
    const {wing,wingChain}=wings.get(s);
    skinTo(wingChain);
    templeSeam(s,wing);
  });
}
export function ornaments(){
  group('03 Headband and ribbon');
  const arch=(t,v)=>{
    const a=(t-.5)*PI,cs=cos(a),sn=sin(a);
    const k=TAU*t*15,fold=.5-.5*cos(k);
    const h=14.8-3.2*fold**4+.7*sin(k);
    const r=63.1+v*h*.67-2.1*smooth((abs(sn)-.967)/.033);
    return [r*sn,143-(78+h*v)*cs,-17+19.2*cs**2-v*(5.5+5*cs+2*cos(k))];
  };
  grid(300,14,arch,(u,v)=>blend(white,0xb5a6bc,.66*pow(.5-.5*cos(TAU*u*15),6)*(.94-.5*v)),{w:0,lit:false});
  tube(sample(256,t=>arch(t,1)),.64,ink,{m:355});
  tube(sample(128,t=>arch(t,0)),2.52,white,{w:.6,lit:.13});
  for(let i=0;i<15;i++){
    const u=(i+.5)/15;
    stroke(sample(12,v=>{const p=arch(u-.006*(1-v),v*.7);p[0]+=.36*Math.sign(u-.5);p[2]+=.52;return p}),.62,0xb8abbc);
  }
  // The sweep axis is the thin edge of the ribbon, not its broad face.
  // Turn it gently around the arch while retaining the original centreline.
  const curl=[
    [-1.4,71,-3,.15,.45],[.2,64.6,2.4,.25,1.05],[2.7,53,.12,.65,2.78],
    [2.1,39,-3.4,.86,4.16],
    [-6,29,1,.92,4.48],[-23,24,15,.8,3.96],[-43,28,31,.65,3.18],
    [-64,41,52,.47,2.22],[-76,57,66,.29,1.34],[-77,68,67,.16,.78],
    [-73,74,63,0,0]
  ];
  const raised=[...curl.slice(0,2),[1.7,55,3,.72,2.9],
    [2,39,5,.88,4.3],[-1,21,8,.98,4.6],[-5,5,12,.88,4.2],
    [-6,-11,16,.75,3.55],[-3,-24,20,.6,2.7],[3,-33,23,.48,1.74],
    [11,-38,25,.31,.85],[20,-40,26,0,0]];
  const heart=[[-1.4,71,-3,1,3.6],[1.5,60,1,.92,3.65],[11,51,4,.9,3.75],
    [22,38,6,.91,3.74],[31,19,7,.88,3.52],[32,5,8,.85,3.4],
    [26,-5,9,.84,3.3],[16,-8,9,.8,3.2],[9,-4.6,10,.76,3],
    [4,.1,11,.72,2.88],[0,1.65,11,.7,2.8],[-4,.1,11,.68,2.7],
    [-9,-4.6,10,.66,2.64],[-16,-8,9,.64,2.56],[-26,-5,9,.6,2.43],
    [-32,5,8,.57,2.29],[-31,19,7,.54,2.11],[-22,38,6,.46,1.93],
    [-11,52,5,.4,1.83],[2.1,64,1,0,0]];
  group('03 Ahoge');
  const n=48,steps=19;
  const spring=rig.chain('Ahoge','curl',curl);
  // Give the thin edge, both faces and the ink identical weights per ring.
  spring.sectionAt=i=>Math.floor(i/(n+1))/steps;
  skinTo(spring);
  shapes(['AhogeUp','AhogeHeart'],(pose,opts)=>lock(
    pose==='AhogeUp'?raised:pose==='AhogeHeart'?heart:curl,paint,
    {...opts,w:.54,n,m:steps*(curl.length-1),lit:false,pointed:true,tipLength:6,
    outlineScale:i=>smooth((spring.sectionAt(i)-.24)/.35),
    form:pose==='AhogeHeart'?p=>{
      if(p[1]<16)p[1]+=7.1*max(0,1-abs(p[0])/10)**2;
      return p;
    }:null,
    axis:t=>{
      if(pose)return [.18,0,1];
      const angle=.55+.32*smooth((t-.21)/.47)-.25*smooth((t-.75)/.25);
      return [sin(angle),0,cos(angle)];
    }
  }));
  skinTo();
  both(s=>{
    group('03 Ear fins');
    const fin=rig.fins[s>0?1:0];
    skinTo((x,y,z,indices,weights,k)=>{
      // Quadratic weights keep the ink tangent continuous at each bend.
      const d=.6*(s*x-54)-.8*(z+16);
      const t=(d-3)/15;
      const j=Math.floor(t),f=t-j;
      const index=i=>i<0?1:fin[min(i,fin.length-1)].index;
      indices[k]=index(j-1);indices[k+1]=index(j);indices[k+2]=index(j+1);
      weights[k]=.5*(1-f)**2;weights[k+1]=.75-(f-.5)**2;weights[k+2]=.5*f*f;
      if(d<8){
        const influence=smooth((d-3)/5);
        for(let i=0;i<3;i++)weights[k+i]*=influence;
        indices[k+3]=1;weights[k+3]=1-influence;
      }
    });
    // Top, two-tone seam and lower edge lofted along the fin.
    const guides=[
      [81,177,-25,82,193,-23,72,196,-23],
      [91,188,-37,91,211,-30,73,217,-30],
      [99,203,-52,99,223,-42,81,233,-38],
      [119,222,-73,117,233,-65,101,246,-54],
      [135,239,-92,133,245,-88,127,254,-87],
      [141.6,253,-103,141.7,256,-102,138,261,-100],
      [141,260,-103,141,260.3,-103,140.8,260.5,-103]
    ];
    const ear=(u,v)=>{
      const [x0,y0,z0,x1,y1,z1,x2,y2,z2]=interp(guides,v);
      const k=TAU*u,side=sin(k),t=cos(k),d=pow(sin(PI*v),.61)*4.05;
      const arc=(a,b,c)=>b+(t>0?a-b:c-b)*abs(t);
      return P(s*(arc(x0,x1,x2)+side*d*.7),arc(y0,y1,y2),arc(z0,z1,z2)+side*d*1.8);
    };
    tube(sample(40,v=>ear(.5,v)),.48,ink);
    stroke(sample(40,v=>ear(0,v)),.45,ink);
    grid(64,48,ear,(u,v)=>cos(TAU*u)>.01?paint:0xf9ddd7,{w:.62,flip:s>0,lit:false,loop:true});
    group('03 Temple bows');
    for(const d of [-1,1]){
      const loop=(u,v)=>{
        const a=2*u-1,l=v*(1-.17*a**4);
        return [s*(66.6+(d>0?11:10.7)*d*l+2*sin(PI*v)),143+(2+6.12*v)*a,-6-(d>0?13:21)*d*l+1.25*sin(3*PI*u)];
      };
      grid(16,19,loop,(u,v)=>blend(ribbon,ink,.36*(1-v)*(sin(PI*u)**2)),{w:0,lit:false});
      for(const edge of [t=>loop(t,1),t=>loop(0,t),t=>loop(1,t)])tube(sample(12,edge),.62,ink);
      stroke(sample(10,t=>{const p=loop(.46-.17*t,.47*t);p[2]+=.5;p[0]+=.4*s;return p}),.71,ink);
    }
    ell(66.6*s,143,-6,3.15,3.98,3.65,ribbon,{w:.73,lit:false});
    const tie=(u,v)=>[s*(66+3.6*v+(u-.5)*(3+4*v)),143+v*(17.4+2.2*u),-6+(u-.5)*(3.8+6.3*v)-8.5*v];
    grid(10,18,tie,ribbon,{w:0,lit:.26});
    for(const edge of [t=>tie(t,1),t=>tie(0,t),t=>tie(1,t)])tube(sample(15,edge),.54,ink);
  });
}
