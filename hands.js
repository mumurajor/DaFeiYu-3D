import {PI,TAU,sin,cos,abs,max,min,clamp,smooth,mix,sp,interp,blend,skin,
  group,skinTo,grid} from './geometry.js';
import {rig} from './hair-rig.js';
import {fingertip} from './skin-paint.js';
import {webY,knuckleX,fingers,section,thumbRows} from './hand-shape.js';

const shade=0xd29c8c;
const fold=0x533e49;

function binding(bones,ranges){
  return (x,y,z,indices,weights,k)=>{
    let j=0;
    while(j<ranges.length-1&&y>ranges[j][1])j++;
    const [start,end]=ranges[j],w=smooth((y-start)/(end-start));
    indices[k]=bones[j].index;indices[k+1]=bones[j+1].index;
    weights[k]=1-w;weights[k+1]=w;
  };
}

// [height, center x, radius, side-view center, half-width, turn]
const sections=[
  [482,109.5,8.65,6,10.3,0],[495,110.1,8.88,7.15,11.45,.02],
  [503,111.7,8.9,7.2,12.15,.018],[512,113.63,8.79,7.28,12.81,.033],
  [521,115.75,8.68,7.2,13.63,.10],[529,117.91,8.38,6.88,13.94,.18],
  [532,119.27,7.54,6.84,13.72,.138],[535,120.32,7.12,6.75,13.4,.11],
  [webY,knuckleX(6.75),5,6.75,13.4,.098]
];
function palm(s,u,v){
  const [y,x,r,cz,width,turn]=interp(sections,v);
  const t=8*u,h=t<=4?t:8-t,side=t<=4?1:-1;
  const i=min(3,Math.floor(h)),a=(h-i)*PI,f=fingers[i];
  const b=(f.b+f.r*cos(a)-6.75)/13.4,z=cz+b*width;
  const d=side*r*Math.pow(max(0,1-b*b),.39);
  const roots=side*sp(sin(a),.91)*f.depth;
  return [s*(x+turn*b*width+mix(d,roots,smooth((y-531)/6))),y,z];
}
function shaft(s,f,a,y){
  const [,x,z,w,d]=section(f,y);
  const end=f.tip-y,cap=Math.pow(max(.00001,1-clamp(1-end/4.18)**1.58),.556);
  const side=sp(sin(a),.91),b=cos(a)*w*cap;
  return [s*(x+side*d*cap+(knuckleX(z+b)-knuckleX(z))*(1-smooth((y-webY)/12))),y,z+b];
}
function thumb(s,a,t){
  const [x,y,z,r,w]=interp(thumbRows,t);
  return [s*(x+max(.01,r)*sin(a)),y,z+max(.01,w)*cos(a)];
}
function wristTint(x,y,z){
  const edge=505.1-.225*(abs(x)-110)-.095*(z-7);
  return 1-smooth((y-edge+1.3)/2.1);
}

export function hands(s){
  group('08 Hands');
  const {elbow,wrist,digits,thumb:thumbBones}=rig.body.sides[s>0?1:0];
  skinTo(binding([elbow,wrist],[[474,500]]));
  const around=160;
  grid(around,72,(u,v)=>palm(s,u,v),(u,v,[x,y,z])=>{
    const recess=smooth((y-524)/12)*smooth((-sin(TAU*u)-.25)*2);
    return blend(skin,shade,max(.59*wristTint(x,y,z),recess*.24));
  },{loop:true,flip:s<0,w:.56,lit:.045,outlineScale:(i,y)=>{
    // At the webs the ink comes from the sides of the fingers, not the
    // inverted hull of the palm, which would leave three dark diamonds.
    const u=i%(around+1)/around;
    const gap=abs(u*8-Math.round(u*8));
    const web=smooth((abs(sin(TAU*u))-.1)/.3)*(1-smooth((gap-.09)/.18));
    const inner=smooth((u-.16)/.11)*(1-smooth((u-.53)/.1));
    return 1-smooth((y-529)/2.5)*max(web,.61*inner);
  }});
  for(const f of fingers){
    const {pip,dip,tip}=f;
    skinTo(binding([wrist,...digits[f.i]],[[webY,webY+4],[pip-3.6,pip+3.6],[dip-2.7,dip+2.7]]));
    const internal=c=>c>0?f.i>0:f.i<3;
    grid(40,56,(u,v)=>shaft(s,f,TAU*u,webY+(tip-webY)*sin(PI*.5*v)),(u,v,[,y])=>{
      const c=cos(TAU*u),k=sin(TAU*u),depth=smooth((y-webY)/3.3);
      const recess=smooth((-k-.04)*2.1)*.32+(f.i===0?0:.48)*smooth((c-.03)*1.7);
      const ink=internal(c)?smooth((abs(c)-.81)/.17)*.74:0;
      return blend(blend(fingertip(tip-y),shade,recess*(.17+.83*depth)),fold,ink*depth);
    },{loop:true,w:.48,flip:s<0,lit:.034,outlineScale:(i,y)=>{
      const a=TAU*(i%41)/40,c=cos(a);
      const line=internal(c)?mix(1,.82*smooth((y-webY)/2.5),smooth(abs(c)*1.42)):1;
      const fade=f.i<2?0:smooth((sin(a)-.24)/.52)*(1-smooth((y-webY)/24));
      return line*(1-.61*fade);
    }});
  }
  skinTo(binding([wrist,...thumbBones],[[512,525],[525,534],[539,545]]));
  grid(40,68,(u,v)=>thumb(s,TAU*u,v),(u,v,[x,y,z])=>
    blend(fingertip(thumbRows.at(-1)[1]-y),shade,max(.72*wristTint(x,y,z),.49*smooth(-cos(TAU*u)*1.45))),
    {loop:true,w:.49,flip:s<0,lit:.09});
}
