// Inactive mouth study. Reconnecting requires skipping splitRow in grid(),
// preserving relative face shapes after HighAngle, and driving LipJoin
// with (1 - open) * smooth(open / .22) along with the selected mouth.
import {PI,TAU,abs,sin,sqrt,max,mix,smooth,interp,shapes,grid,group,blend} from './geometry.js';

export function sectionAt(cuts,y){
  let lo=0,hi=1;
  for(let i=0;i<19;i++){
    const v=(lo+hi)/2;
    if(interp(cuts,v)[0]<y)lo=v;else hi=v;
  }
  return (lo+hi)/2;
}

export const mouths=['MouthOpen','MouthO','MouthTriangle'];
const poses=[...mouths,'LipJoin'];

// Redistribute the cheek rows onto two separate lip rims. Their corners and
// the rows outside the slit coincide in every target, even during a crossfade.
export function sculptFace(cuts,faceAt,tex){
  const rims=new Map();
  shapes(poses,(pose,opts)=>{
    const join=pose==='LipJoin';
    if(join)pose=null;
    const round=pose==='MouthO', triangle=pose==='MouthTriangle';
    const width=round?8.2:triangle?15.8:pose?15:13.2;
    const upper=[],lower=[];
    const columns=Array.from({length:209},(_,i)=>{
      const k=i-104,r=abs(k),sign=Math.sign(k);
      const a=sign*PI*(r<=32?r/320:.1+(r-32)/80);
      const x=sin(PI*.5*Math.min(r/32,1)),arc=sqrt(max(0,1-x*x));
      const smile=243.7-4.45*x*x,stroke=join?0:.7*arc*smooth((x-.07)*4);
      const top=round?242-7.7*arc:triangle?236.4+.4*x*x:pose?237.6-1.8*arc:smile-stroke;
      const bottom=round?242+7.7*arc:triangle?236.8+12.7*(1-x**1.32):pose?237.6+10.8*arc:smile+stroke;
      return {a,arc,r,sign,x,up:sectionAt(cuts,top),down:sectionAt(cuts,bottom)};
    });
    grid(208,160,(u,t)=>{
      const i=Math.round(u*208),j=Math.round(t*160);
      const {a,up,down,arc,r,sign,x}=columns[i];
      let v,angle=a,near=0;
      if(j<=78)v=j/150;
      else if(j>=136){
        v=(21+(j-136)/6)/25;
        const corner=mix(Math.asin(17.5/26.5),PI*.1,smooth((j-136)/20));
        angle=sign*(r<=32?r/32*corner:mix(corner,PI,(r-32)/72));
      }
      else {
        const above=j<=100,lip=above?up:down;
        near=above?(j-78)/22:(136-j)/35;
        v=mix(above?13/25:21/25,lip,near);
        // Fan the skin away from the opening in Cartesian space. Blending
        // the angles here folds the last few columns over the mouth corners.
        const w=interp(cuts,v)[1];
        const end=above?60.3*sin(PI*.1):17.5;
        const start=above?sin(r*PI/320)*60.3:sin(r/32*Math.asin(17.5/26.5))*26.5;
        const corner=Math.asin(mix(end,width,near)/w);
        angle=sign*(r<=32?Math.asin(mix(start,width*x,near)/w):mix(corner,PI,(r-32)/72));
      }
      const p=faceAt(angle/TAU,v);
      if(pose){
        const jaw=smooth((p[1]-166)/32)*smooth((p[2]+14)/40);
        p[1]+=(round?4.4:3.9)*jaw;
        const relief=arc**4*(j<=100?.84:2.44);
        p[2]+=relief*near**3*(1+5.4*(1-near))-1.22*jaw;
      }
      if(i>=72&&i<=136&&(j===100||j===101))(j===100?upper:lower).push(p);
      return p;
    },0xffffff,{...opts,loop:true,tex,w:.69,lit:false,splitRow:100,
      uv:(u,v,[x,y])=>abs(u-.5)<.3?[.5+x/.68/240,1-((y-68)/.676+21)/240]:[.03,.03]});
    rims.set(join?'LipJoin':pose,{upper,lower});
  });

  group('01 Mouth');
  // Stitch the cavity to exactly the same rim vertices as the skin. The
  // tongue rises toward the opening, leaving a recess behind the upper lip.
  shapes(poses,(pose,opts)=>{
    const {upper,lower}=rims.get(pose);
    if(pose==='LipJoin')pose=null;
    grid(64,40,(u,v)=>{
      const col=Math.round(u*64),p=upper[col],q=lower[col];
      const t=pose?v:v===0?0:1;
      const out=p.map((e,i)=>mix(e,q[i],t));
      if(pose&&v>0&&v<1){
        const tongue=smooth((v-.46)/.32);
        const radial=sin(PI*u),roll=sin(PI*v);
        out[2]+=1.7*roll*radial-(9.8-4.6*tongue)*roll**.64*radial**5;
      }
      return out;
    },(u,v)=>{
      const edge=Math.min(v,1-v,2*u,2-2*u);
      const tongue=smooth((v-.565-.18*(2*u-1)**2)*36);
      const inside=blend(blend(0x421d36,0x933948,v*1.7),blend(0xef8584,0xd1646b,(v-.58)*2.8),tongue);
      return blend(0x693846,inside,smooth((edge-.026)*19));
    },{...opts,w:0,lit:false});
  });
  group('01 Head');
}
