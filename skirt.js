import * as T from 'three';
import {rig} from './hair-rig.js';
import {frilled,rim,skinTo,sp} from './geometry.js';
import {Outfit} from './outfit.js';
import {waistSection} from './body.js';
import {TAU,PI,sin,cos,sqrt,abs,pow,min,max,group,grid,loft,tube,lock,stroke,ell,sample,mirror,both,interp,table,white,ribbon,shade,ink,navy,dark,blue,hairDark,pearl,gold,blend,tint,mix,smooth,clamp} from './geometry.js';

const hem=a=>773-28*sin(a)**2+1.1*cos(12*a)+.85*sin(7*a);
const skirtRows=[[360,42,43,12],[379,44,45,11.7],[389,48.5,49,10.4],
  [399,56,50.4,8],[418,66,54.6,4.1],[440,75,58.9,.7],
  [467,86,63,-2],[575,109,79,-4],[685,135,96,-5],[775,154,108,-6]];
// Cross-sections run down from the waist and roll up into the flukes.
// [center y, center z, half width, underside y and z radii, fin skew]
const tailRibs=[
  [387,-36,6,4,3,0],[402,-59,14,8,10,0],[428,-81,22,8,18,0],
  [463,-97,29,8,25,0],[506,-108,33,7,30,0],[550,-118,34,6,31.5,0],
  [591,-126,33.4,6,31,0],[622,-133,32,10,28,0],[646,-146,30,19,19,0],
  [657,-169,28,24,1,0],[648,-192,25.5,17,-15,0],[627,-203,22.5,6,-20,0],
  [604,-203,20.5,-3,-19.4,0],[583,-197,18.3,-5,-17,0],[565,-190,17,-4,-15.2,1],
  [553,-185,19.6,-2,-14,6],[542,-181,31,0,-13.3,16],[532,-178,47,0,-12,27],
  [524,-176,62,0,-9.5,36],[518,-175,70.5,0,-6,41],[516,-175,73,0,-3,42],
  [515,-175,72,0,0,41]
];
const tailGuide=tailRibs.slice(0,15).map(([y,z])=>[0,y,z]);
function pleats(a,y){
  const f=13*a+.52*sin(4*a);
  const amp=smooth((y-381)/255);
  return (3.7*cos(f)-1.9*cos(2*f)+1.25*cos(23*a))*(amp+.32);
}
function skirt(a,y,h=0){
  const [,w,d,z]=table(skirtRows,y);
  // The pleated outer layer tucks underneath the fitted white waistband.
  const r=pleats(a,y)*smooth((y-385)/32)+h-5.3*(1-smooth((y-383)/16));
  // Give the hands clearance along the full side seam, not a local dent.
  // Fade into the original panel before the apron and vertical gold braid.
  const side=smooth((abs(sin(a))-.74)/.23);
  const flare=48.5+.28*(y-389);
  const hip=w-7*smooth((y-375)/66);
  const width=mix(w,mix(hip,flare,smooth((y-392)/52)),side);
  return [(width+r)*sin(a),y,z+(d+r)*cos(a)];
}
const cloth=(u,v)=>{
  const a=u*TAU, f=13*a+.52*sin(4*a);
  const high=.99-.38*smooth((-.63-cos(f))/.25)+.015*sin(23*a);
  return tint(cos(a)>cos(.54)?blue:navy,high);
};
function dress(){
  group('10 Fluted dress');
  skinTo(rig.outfit.dressSkin);
  grid(312,55,(u,v)=>skirt(TAU*u,mix(361,hem(TAU*u),v)),cloth,{loop:true,w:.94,lit:.39});
  grid(312,10,(u,v)=>{
    const a=TAU*u,p=skirt(a,hem(a));
    return [p[0]*(1-v),p[1]+(738-p[1])*v,-6+(p[2]+6)*(1-v)];
  },dark,{loop:true,w:0,lit:.55});
  for (let i=-6;i<=6;i++){
    const a=(i+.44)*TAU/13;
    if(abs(a)<.54)continue;
    stroke(sample(36,t=>skirt(a+.017*sin(t*4),mix(412,hem(a)-15.5,t),.85)),.64,0x2c2849);
  }
  // Stop the gold band at the vertical braid. A full ring leaks slivers of
  // gold across the blue panel and hides the lower ends of its pleat lines.
  const braid=.556;
  grid(256,3,(u,v)=>{
    const a=mix(braid+.024,TAU-braid-.024,u);
    return skirt(a,hem(a)-15.5+3*v,.86);
  },gold,{w:0,lit:.25});
  rim(312,t=>skirt(t*TAU,hem(t*TAU)),.72,ink,true);
  both(s=>{
    for(const [i,r,col] of [[-.017,1.14,ink],[.006,1.32,gold],[.023,.5,dark]]) {
      const a=(braid+i)*s;
      rim(48,t=>skirt(a,mix(505,hem(a)-r*.5,t),.84),r,col);
    }
    for(const a of [.11,.28,.4])stroke(sample(36,t=>skirt(a*s,mix(472,hem(a*s),t),.78)),.56,0x3f426c);
  });
  // Wavy petticoat tucked under the navy hem.
  const skirtRuffle=(u,v)=>{
    const a=TAU*u,f=34*a,k=cos(f),y=hem(a)-3+v*(28+1.72*k);
    const base=skirt(a,hem(a)-1);
    const radial=-5.3+8.1*v+2.2*k*v;
    return [base[0]+sin(a)*radial,y,base[2]+cos(a)*radial];
  };
  frilled(skirtRuffle,34,.64,0xd3c5d4);
  for(let i=0;i<34;i++) {
    const a=(i+.5)/34;
    stroke(sample(10,t=>skirtRuffle(a+.0015*sin(PI*t),mix(1,.17,t))),.53,0x897a93);
  }
}

function apronPt(x,y,h=0) {
  const [,w,d,z]=table(skirtRows,y);
  const a=Math.asin(clamp(x/(w+4),-.965,.965));
  const ripple=1.55*cos(x*.14+.001*y)*smooth((y-386)/53)+1.7*cos(x*.29)*(1-smooth((y-391)/91));
  // A gently convex front falls from the gathered waist, then hangs free.
  const t=clamp((y-387)/235);
  const depth=60.4+44*(1-(1-t)**2.33);
  const cloth=z+(depth-z)*cos(a)+ripple+h+4.7*smooth((abs(x)-50)/22);
  const attach=10.4+47.8*sqrt(max(0,1-(x/46.5)**2));
  return [x,y,mix(attach+.33*h,cloth,1-(1-clamp((y-386)/19))**2)];
}
const apronSpan=v=>42+23*(1-(1-v)**2.6);
function bib(u,v){
  const y=mix(387,530+72*sqrt(max(0,1-u*u)),v);
  return [apronSpan(v)*u,y];
}
function apron(){
  group('11 Apron');
  skinTo(rig.outfit.apronSkin);
  grid(104,65,(u,v)=>apronPt(...bib(sin((u-.5)*PI),v)),(u,v)=>blend(white,shade,.07+.11*cos(u*23)*sin(v*6)),{w:.78,lit:.35});
  grid(70,42,(u,v)=>apronPt(...bib(sin((u-.5)*PI),v),-1.6),0xd6cad9,{w:.56,lit:.33,flip:true});
  const outline=t=>{
    if(t<.32)return bib(-1,t/.32);
    if(t>.68)return bib(1,(1-t)/.32);
    const a=(t-.32)/.36*PI;
    return [-65*cos(a),530+72*sin(a)];
  };
  const ruffle=(u,v)=>{
    const [x,y]=outline(u);
    const a=outline(clamp(u-.001)), b=outline(clamp(u+.001));
    const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
    const f=u*TAU*29;
    const dist=v*(21.1+1.63*cos(f)-.44*cos(2*f))*mix(.16,1,smooth((y-387)/32));
    const X=x-sin(angle)*dist, Y=y+cos(angle)*dist*1.24*smooth((y-387)/21);
    return apronPt(X,Y,-.34+(v*3.5+2.65*cos(f)*v+.45*sin(3*f))*(1-.85*smooth((Y-556)/59)));
  };
  frilled(ruffle,29,.67,0xd5c7d6,false);
  for(const u of [0,1])rim(12,t=>ruffle(u,t),.56,0x685c77);
  for(let i=0;i<29;i++) {
    const u=(i+.5)/29;
    stroke(sample(9,v=>{const [x,y,z]=ruffle(u+.002*v,v);return [x,y,z+.39]}),.54,0x9d92a2);
  }
  for(const [offset,r,c] of [[0,.68,0x726579],[2.4,.48,0xbba8b9]]){
    tube(sample(105,t=>{const [x,y]=outline(t);return apronPt(x*(1-offset/67),y-smooth((y-525)/80)*offset,1.22)}),r,c,{m:188});
  }
  function fold(points,width,color){
    const at=(u,v)=>{
      const [x,y]=interp(points,v);
      const w=pow(max(0,sin(PI*v)),.7)*width*u;
      return apronPt(x+w,y,.81);
    };
    grid(3,42,at,color,{w:0,lit:false});
  }
  fold([[-39,390],[-32,424],[-25,451],[-17,478]],3,0xcdc1ce);
  fold([[38,390],[26,445],[16,492],[0,537]],3.5,0xdbcedc);
  fold([[-43,462],[-38,504],[-30,540],[-21,565]],5,0xd9cddc);
  fold([[-37,391],[0,408],[36,392]],2.3,0xbfb0c2);
  fold([[37,395],[18,421],[6,431]],1.6,0xdfd0de);
  // Embroidery drawn on the actual curved cloth, subdivided before projection.
  const glyph=(outline,c,depth=1.9)=>{
    const poly=new T.Shape();
    poly.moveTo(...outline[0]);
    for (const row of outline.slice(1)) row.length===2?poly.lineTo(...row):poly.bezierCurveTo(...row);
    const tri=new T.ShapeGeometry(poly,12).toNonIndexed().attributes.position;
    const pt=(i)=>[tri.getX(i),tri.getY(i)];
    const lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)];
    for(let i=0;i<tri.count;i+=3) {
      const a=pt(i),b=pt(i+1),d=pt(i+2);
      grid(4,6,(u,v)=>apronPt(...lerp(lerp(a,b,u),d,v),depth),c,{w:0,lit:false});
    }
  };
  const w=0x52558c;
  glyph([[-2,568],[-5,552,9,545,22,550],[31,554,33,566,41,562],[44,561,45,558,44,556],[42,555,38,551,41,548],[45,547,46,551,46,553],[49,550,54,549,53,552],[53,556,49,557,47,557],[44,571,34,574,27,574],[28,576,30,577,31,578],[27,578,24,577,23,576],[12,581,2,576,-2,568]],w);
  glyph([[-1,568],[4,568,12,568,17,572],[20,574,22,576,23,576],[10,581,1,574,-1,568]],white,2.5);
  glyph([[20,543],[16,534,14,541,13,539],[12,535,17,531,20,543]],w);
  glyph([[21,541],[25,531,31,537,26,538],[23,538,23,539,21,541]],w);
  for (const [x,y,r,col] of [[9,562,1.3,white],[20,545,.9,w],[15,542,1.3,w],[25,542,1.6,ribbon]])ell(...apronPt(x,y,2.45),r,r,.46,col,{n:12,m:8,w:0,lit:false});
}

function waist(){
  group('12 Sash');
  skinTo(rig.body.bind('sash'));
  // Follow the waist seam with a little compression in the middle, and
  // rolled hems that turn in against the dress rather than a flat annulus.
  const belt=(u,v,h=0)=>{
    const a=TAU*u,side=sin(a),back=max(0,-cos(a));
    const y=369+18.6*v+1.6*cos(2*a)-1.5*back+1.2*back*v;
    const [,w,d,z]=waistSection(y);
    const roll=1.42+.96*(2*v-1)**2+.3*cos(PI*4*v);
    const r=roll+h+.59*side*side*cos(PI*3*v+1.13*side);
    return [(w+r)*side,y,z+(d+r)*cos(a)];
  };
  grid(128,20,belt,(u,v)=>blend(white,shade,.35*sin(v*PI)**2),{w:.62,loop:true,lit:.18});
  for(const v of [0,1]){
    grid(128,5,(u,t)=>{
      const p=belt(u,v,-3.6*t*t);p[1]+=(v?1:-1)*.52*sin(t*PI);return p;
    },white,{loop:true,w:.4,flip:v===0});
    rim(128,t=>belt(t,v),.55,0x5a4c65,true);
  }
  both(s=>{
    for(const edge of [0,1])stroke(sample(16,t=>belt(s*(.216-.113*t),edge?.88-.21*t:.13+.18*t,.42)),.56,0xcebfce);
    // Let each ribbon fall off the knot and fan along the hip.
    skinTo(rig.outfit.dressSkin);
    const sash=(u,v)=>{
      const a=interp([[1,385,-42],[8,399,-51],[15,426,-59],[23,468,-72],[32,502,-86]],v);
      const b=interp([[12,380,-40],[30,397,-45],[44,421,-48],[59,453,-46],[74,482,-43]],v);
      const x=mix(a[0],b[0],u),y=mix(a[1],b[1],u);
      const fold=(2.6*cos(4*PI*u)-6.6*sin(PI*u))*(.29+.71*sin(v*PI));
      const h=y+v**4*(2.2*sin(PI*3*u)-6.7*sin(PI*u));
      const [,w,d,cz]=table(skirtRows,h);
      const outer=cz-(d+4.5)*sqrt(1-(x/(w+3))**2)-2.3;
      const free=mix(a[2],b[2],u)+fold;
      // Smooth minimum with the dress envelope, including the pleat peaks.
      const z=(free+outer-Math.hypot(free-outer,4))*.5;
      return [s*x,h,z];
    };
    grid(36,36,sash,(u,v)=>{
      const crease=smooth((.235-abs(u-.38)-.34*v)/.035);
      return blend(white,0xbfaec2,.3*(1-smooth(v*1.35))+.59*crease);
    },{w:.65,sheet:true,lit:.29,flip:s>0});
    rim(36,t=>sash(t,1),.64,ink);
    for(const u of [0,1])rim(36,t=>sash(u,t),.65,ink);
    skinTo(rig.body.bind('sash'));
    const loop=(u,v)=>{
      const w=6+20.1*v+3.2*sin(PI*v)-2.1*v**9;
      const x=4+52*v+3.1*sin(u*PI)*v;
      const z=-42-14.6*v-4.7*sin(PI*v)-2.2*cos(3*PI*u)-2.7*sin(2*PI*u)*v;
      return [s*x,380.5+(2*u-1)*w+9.3*v+3*sin(v*PI)*(u-.5),z];
    };
    grid(28,24,loop,(u,v)=>blend(white,0xb6a7bc,.52*(1-smooth(v*1.15))*pow(.5-.5*cos(PI*4*u),2)),{w:.61,lit:.29,flip:s<0});
    grid(28,24,(u,v)=>{
      const p=loop(u,v);
      p[2]+=21*pow(sin(PI*v)*sin(PI*u),.67);
      return p;
    },(u,v)=>blend(white,0xbfaebf,.72*smooth((.16-abs(u-.4-.14*v)-.16*v)/.043)),{w:.61,lit:.2,flip:s>0});
    for(const u of [0,1])rim(24,t=>loop(u,t),.64,ink);
    rim(28,t=>loop(t,1),.64,ink);
    stroke(sample(18,t=>{const p=loop(.41+.1*t,.61*t);p[2]-=.7;return p}),1.52,0xbeb2c2);
  });
  loft([[371,.01,.01,-42],[372,6,6,-42],[374,8,9,-42],[387,8,9,-42],
    [390,6,7,-42],[390.5,.01,.01,-42]],white,{w:.72,power:.61,lit:.23});
  rim(48,t=>[7.9*sp(sin(TAU*t),.47),380.7+9.15*sp(cos(TAU*t),.47),-46],.46,0x574966,true);
}
function tail(){
  group('13 Tail');
  const n=176, steps=10, segments=tailRibs.length-1;
  // The return bend puts two parts of the tail at the same height. Paint
  // weights by the ring they belong to rather than by world height.
  skinTo((x,y,z,ids,w,k)=>rig.outfit.tailSkin(x,Math.floor(k/(4*(n+1)))/steps,ids,w,k));
  function flukes(u,v){
    const [y,z,w,dy,dz,skew]=interp(tailRibs,v);
    const c=cos(TAU*u),l=sin(TAU*u),t=abs(l);
    const fin=smooth((v*segments-14)/7);
    const edge=29*(2*sqrt(t)-t)+10*t**5+3*t**16+5*l;
    return [l*w-c*dz*.52*fin,y+c*dy-edge*fin,z+c*dz+skew*l];
  }
  grid(n,segments*steps,flukes,(u,v)=>{
    const t=v*segments,c=cos(TAU*u);
    // Narrow the pale underside along the upturned part, leaving a blue rim.
    const rimWidth=.26*smooth((t-9)/3)*(1-smooth((t-14)/3));
    const belly=smooth((c-1.04+.28*smooth((t-4)/2)+.56*smooth((t-6)/3)-rimWidth)/.08);
    const fin=smooth((t-14.9-2.3*abs(sin(TAU*u)))/.27);
    return blend(hairDark,0xffdfd6,belly*(1-fin));
  },{loop:true,w:.82,lit:false,outlineScale:i=>min(1,(steps*segments-Math.floor(i/(n+1)))/2)});
}
export function skirtSet(){
  rig.outfit=new Outfit(rig,y=>table(skirtRows,y),tailGuide);
  dress();apron();waist();tail();
}
