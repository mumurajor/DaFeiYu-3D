import * as T from 'three';
import {handBones,poseHand} from './hand-shape.js';

const {sin,cos,PI,sqrt,max,min,abs,floor}=Math;
const {lerp,clamp,smoothstep:smooth}=T.MathUtils;
const tau=2*PI;
const v=(x=0,y=0,z=0)=>new T.Vector3(x,-y,z);
const floorY=990.25;
const cycle=x=>x-floor(x);
export const durations={idle:5.6,walk:1.08,run:.71,dance:32*60/112};

// Channels are stage displacements and joint angles. Keep foot contacts in
// stage space until the last step, after the pelvis and chest have moved.
function neutral(){
  return {x:0,bob:0,hips:0,twist:0,lean:0,tilt:0,look:0,nod:0,roll:0,
    swish:0,beat:0,breath:0, left:limb(),right:limb()};
}
function limb(){
  return {stride:0,side:0,lift:0,rock:0,open:0,raise:0,reach:0,bend:0,wave:0,palm:0,grip:0,fan:0};
}
function mixPose(a,b,t){
  const out={};
  for(const key of Object.keys(a)){
    out[key]=typeof a[key]==='number'?lerp(a[key],b[key],t):mixPose(a[key],b[key],t);
  }
  return out;
}
function idle(p,a){
  p.x=6*sin(a);p.bob=-.85*(1-cos(2*a));
  p.breath=1.55*sin(2*a);p.tilt=.024*sin(a+.4);
  p.twist=.041*sin(a);p.look=.091*sin(a-.85);
  p.nod=.023*sin(2*a-.4);p.roll=-.048*sin(a);
  p.swish=.082*sin(a-.46)+.024*sin(2*a);p.beat=.015*sin(2*a-.8);
  for(const s of [-1,1]){
    const arm=s>0?p.left:p.right;
    // Counterbalance the ribcage so the hanging hands stay by the skirt.
    arm.raise=.006-.59*s*p.tilt+.004*sin(2*a-.9);
    arm.bend=.009+.007*cos(2*a-.8);
    arm.reach=s*.013*sin(a-.2)-.01;arm.wave=.016*sin(2*a+s*.44);
    arm.grip=.012+.009*sin(2*a+s*.36);arm.fan=0;
  }
}
function gait(p,t,run){
  const a=t*tau,stance=run?.36:.60,mid=cos(a-PI*stance);
  const swing=sin(a-PI*stance);
  p.x=(run?6:10)*mid;p.hips=(run?.115:.091)*swing;
  p.twist=-(run?.274:.185)*swing;p.look=-.56*(p.hips+p.twist);
  p.tilt=-(run?.046:.036)*mid;
  p.lean=(run?.146:.04)+.013*sin(2*a);
  p.nod=-p.lean*.75+.021*sin(2*a-.7);
  p.bob=run?-11+18*cos(2*a+.86):-9-3.5*sin(2*a+.45);
  p.swish=(run?.155:.123)*sin(a-1.13);
  p.beat=(run?.16:.065)*cos(2*a-.8);
  for(const s of [-1,1]){
    const l=s>0?p.left:p.right;
    const u=cycle(t+(s<0?.5:0)),f=clamp((u-stance)/(1-stance),0,1);
    const step=run?115:87;
    const heel=sin(PI*f);
    l.stride=u<stance?step*(1-2*u/stance):step*(2*smooth(f,run?.31:.1,.94)-1)-(run?37:12)*sin(tau*f);
    l.side=s*((run?5:4)+4*heel);
    const fold=sin(PI*smooth(f,0,.84))**2;
    l.lift=run?136*(.98-f)*fold+11*heel**2:30*heel**2*(1+.5*sin(tau*f));
    l.rock=(run?.84*fold+.1*heel**2:.31*heel**2*(1+.66*sin(tau*f)))-.08*sin(PI*min(1,u/.08));
    l.open=s*.037;
    l.reach=(run?-.117:-.048)+(run?.535:.305)*s*sin(a-PI*stance-.16);
    l.raise=(run?.157:.086)+.029*s*mid+.14*smooth(-l.reach,.25,.8);
    l.bend=(run?1.19:.24)+(run?.21:.15)*s*sin(a-PI*stance-.42);
    l.palm=-s*(run?.85:.26);l.wave=.06*sin(2*a+s);
    l.grip=run?.90+.07*s*swing:.16+.058*s*swing;
    l.fan=run?.013:.126+.044*s*mid;
  }
}
// A 32-count phrase: paired step-touches, out-taps, traveling slides,
// then a four-beat wave to either side. Each foot only moves on its own count.
const danceSteps=[
  [94,0],[94,45],[0,45],[0,0],
  [94,0],[94,45],[0,45],[0,0],
  [98,0],[0,0],[0,-98],[0,0],
  [88,0],[0,0],[0,-88],[0,0],
  [122,0],[122,96],[122,96],[122,96],
  [122,-60],[-34,-60],[-34,-60],[-34,-60],
  [66,-60],[66,-60],[66,-60],[66,-60],
  [66,-60],[66,-60],[0,-60],[0,0]
];
function dance(p,t){
  const beat=32*t,i=floor(beat),f=beat-i;
  const from=danceSteps[(i+31)%32],to=danceSteps[i];
  const phase=PI*beat/2, pulse=cos(tau*beat),bounce=(1-pulse)*.5;
  const slide=i>=16&&i<24;
  const u=smooth(f,.02,.96),foot=sin(PI*u);
  const wave=sin(phase-.58),finish=smooth(beat,23,24)*(1-smooth(beat,31,32)),width=16+15*finish;
  p.x=lerp(from[0]+from[1],to[0]+to[1],u)*.5+width*wave;
  p.bob=-18+11*sin(tau*beat-.7)-7*finish;
  p.hips=.164*wave;p.twist=-.29*sin(phase-.22);
  p.lean=.055+.045*bounce;p.tilt=-.105*wave;
  p.look=.26*sin(phase+.44);p.roll=-.074*sin(phase-.3);
  p.nod=-.045+.067*sin(tau*beat-.86);
  p.swish=.238*sin(phase-1);p.beat=.11*cos(tau*beat-1.35);p.breath=1.3*pulse;
  for(const s of [-1,1]){
    const l=s>0?p.left:p.right,j=s>0?0:1;
    const moving=from[j]!==to[j],slideIn=slide&&(i===17||i===21);
    l.side=lerp(from[j],to[j],u);
    l.lift=moving?(slideIn?2:26)*foot:0;
    l.stride=moving&&!slideIn?foot*(i>=8&&i<16?44:12):0;
    l.rock=foot*(moving?(slideIn?.18:.29):0);
    l.open=.08*s+.12*wave;
    const accent=.5+.5*s*sin(phase-.69);
    const reach=.5+.5*s*cos(PI*(beat-.6)/4);
    const bar=i>>3;
    const motifs=[
      [.22+.65*accent,.05+.45*(1-accent),.38+.88*accent],
      [.18+1.24*accent,.18+.49*(1-accent),.38+.78*(1-accent)],
      [.5+1.39*reach,.16+.16*accent,.26+.56*(1-reach)],
      [.41+1.87*accent,.15+.23*reach,.32+.72*reach]
    ];
    const blend=smooth(beat%8,0,1.28);
    const [raise,forward,bend]=motifs[bar].map((b,k)=>lerp(motifs[(bar+3)%4][k],b,blend));
    l.raise=raise+.092*sin(tau*beat-.4);
    l.reach=forward+.12*cos(tau*beat-.7);
    l.bend=bend+.15*sin(tau*beat-.9);
    l.wave=.31*sin(phase-1.9)+.16*sin(tau*beat-1.1);
    l.palm=-s*(.72+.52*cos(phase-1.4));
    const flourish=smooth(raise,.28,1.68);
    l.grip=.255-.22*flourish+.057*sin(phase-1.1)*s;
    l.fan=.24+.54*flourish+.12*sin(tau*beat-.96);
  }
}
export function samplePose(name,seconds){
  const p=neutral(),t=cycle(seconds/durations[name]);
  if(name==='idle')idle(p,t*tau);
  else if(name==='dance')dance(p,t);
  else gait(p,t,name==='run');
  return p;
}
export class Player{
  constructor(){this.mode='idle';this.speed=1;this.clear()}
  clear(){this.time=0;this.transition=0;this.current=neutral();this.from=this.current}
  select(mode){
    this.from=this.current;this.mode=mode;this.time=0;this.transition=0;
  }
  step(dt){
    this.time+=dt;this.transition+=dt;
    const target=samplePose(this.mode,this.time);
    this.current=this.transition<.36?mixPose(this.from,target,smooth(this.transition,0,.36)):target;
    return this.current;
  }
}

const a=new T.Vector3(), b=new T.Vector3(), dir=new T.Vector3(), target=new T.Vector3();
const q=new T.Quaternion(),q2=new T.Quaternion();
export class BodyMotion{
  constructor(rig){
    this.rig=rig;
    this.segments=[];
    const joint=(name,parent,point)=>{
      const bone=new T.Bone();
      bone.name=name;bone.position.subVectors(point,parent.rest);
      parent.bone.add(bone);
      const node={bone,rest:point,index:rig.bones.length,offset:bone.position.clone()};
      this.segments.push(node);rig.bones.push(bone);return node;
    };
    const base={bone:rig.root,rest:v()};
    const hips=this.hips=joint('Hips',base,v(0,422,0));
    const spine=this.spine=joint('Spine',hips,v(0,359,0));
    const chest=this.chest=joint('Chest',spine,v(0,292,0));
    const neck=this.neck=joint('Neck',chest,v(0,211,0));
    neck.bone.add(rig.head);rig.head.position.set(0,24,0);
    this.sides=[-1,1].map(s=>{
      const suffix=s>0?'L':'R';
      const bone=(name,p,x,y,z)=>joint(name+'_'+suffix,p,v(s*x,y,z));
      const drape=bone('HairLift',spine,62,278,-85);
      const clavicle=bone('Clavicle',chest,21,241,-4);
      const upper=bone('UpperArm',clavicle,63,254,-10);
      const elbow=bone('ForeArm',upper,83.7,368,-6.8);
      const wrist=bone('Hand',elbow,111,489,5);
      const thigh=bone('Thigh',hips,27,422,0);
      const shin=bone('Shin',thigh,32,676,5);
      const ankle=bone('Foot',shin,22.8,916,0);
      return {s,drape,clavicle,upper,elbow,wrist,thigh,shin,ankle,...handBones(s,wrist,bone),
        knee:v(),foot:v(),rotation:new T.Quaternion(),stride:0,lift:0};
    });
    this.current=null;
    this.weights=(region,x,y,z,ids,w,k)=>{
      const side=this.sides[x<0?0:1];
      let lo,hi,f;
      switch(region){
        case 'sash':lo=hi=hips;f=0;break;
        case 'bodice':
          if(y>310){lo=spine;hi=hips;f=smooth(y,310,361)}
          else {lo=chest;hi=spine;f=smooth(y,268,310)}
          break;
        case 'collar':lo=chest;hi=neck;f=smooth(238-y,0,32);break;
        case 'armhole':
          lo=chest;hi=side.clavicle;f=smooth(abs(x),35,62)*(1-smooth(y,244,268));
          if(y>268){hi=spine;f=smooth(y,268,310)}
          break;
        case 'shoulder':{
          // Fade across the armhole as well as down the arm. The base of
          // the deltoid stays sewn in when the arm swings above horizontal.
          const lateral=smooth(abs(x),34,64);
          const free=smooth(y,248,276);
          const arm=lerp(lateral*smooth(y,229,264),1,free);
          ids[k]=chest.index;ids[k+1]=side.clavicle.index;ids[k+2]=side.upper.index;
          w[k]=(1-arm)*(1-lateral);w[k+1]=(1-arm)*lateral;w[k+2]=arm;
          return;
        }
        case 'arm':
          if(y<289){lo=side.clavicle;hi=side.upper;f=smooth(y,234,267)}
          else if(y<451){lo=side.upper;hi=side.elbow;f=smooth(y,333,401)}
          else {lo=side.elbow;hi=side.wrist;f=smooth(y,474,500)}
          break;
        case 'leg':
          if(y<806){lo=side.thigh;hi=side.shin;f=smooth(y,638,711)}
          else {lo=side.shin;hi=side.ankle;f=smooth(y,904,923)}
          break;
        case 'shoe':lo=hi=side.ankle;f=0;break;
        default:throw Error('Missing skin region');
      }
      ids[k]=lo.index;ids[k+1]=hi.index;w[k]=1-f;w[k+1]=f;
    };
  }
  bind(region){return this.weights.bind(null,region)}
  reset(){
    const root=this.rig.root;
    root.position.set(0,0,0);root.quaternion.identity();
    for(const {bone,offset} of this.segments){
      bone.quaternion.identity();bone.position.copy(offset);
    }
    this.current=null;
  }
  // Heel and forefoot supports from the Mary Jane sole. Pitch is around
  // the ankle; compensate its height so the lowest support stays planted.
  place(p,dt){
    if(!p){if(this.current)this.reset();return}
    this.current=p;
    const root=this.rig.root;
    root.rotation.y=p.hips;
    let height=p.bob;
    for(const side of this.sides){
      const {s,ankle,thigh,shin,foot,rotation}=side,l=s>0?p.left:p.right;
      rotation.setFromEuler(new T.Euler(l.rock,l.open,0,'YXZ'));
      const c=cos(l.rock),r=sin(l.rock);
      let sole=0;
      for(const [,y,z] of this.supports)sole=max(sole,(y+ankle.rest.y)*c+z*r);
      foot.set(ankle.rest.x+l.side,-floorY+sole+l.lift,l.stride);
      a.copy(thigh.rest).applyQuaternion(root.quaternion);a.x+=p.x;
      const maxLen=shin.offset.length()+ankle.offset.length()-.05;
      height=min(height,foot.y-a.y+sqrt(max(0,maxLen**2-(a.x-foot.x)**2-(a.z-foot.z)**2)));
      side.stride=l.stride;side.lift=l.lift;
    }
    root.position.set(p.x,height,0);
    this.spine.bone.rotation.set(.46*p.lean,.53*p.twist,.47*p.tilt,'YXZ');
    this.chest.bone.rotation.set(.54*p.lean,.47*p.twist,.53*p.tilt,'YXZ');
    this.chest.bone.position.y=this.chest.offset.y+p.breath;
    this.neck.bone.rotation.set(.28*p.nod,.32*p.look,.28*p.roll,'YXZ');
    for(const side of this.sides){
      const {s,upper,elbow,wrist,clavicle}=side,l=s>0?p.left:p.right;
      // An arm passing behind the shoulder lifts the outside hair layer.
      // Release it more slowly than it is pushed back by the sleeve.
      const {bone,offset}=side.drape;
      const sweep=218*max(0,-l.reach)*(l.drapeScale??1)+p.lean*80;
      const gap=max(sweep,T.MathUtils.damp(offset.z-bone.position.z,sweep,14,dt));
      bone.position.copy(offset);
      bone.position.z-=gap;bone.position.y+=gap*.17;
      clavicle.bone.rotation.z=s*.12*smooth(l.raise,.5,2.3);
      upper.bone.rotation.set(-l.reach,0,s*l.raise,'ZXY');
      elbow.bone.rotation.set(-l.bend,-s*.06,s*.07*l.bend,'ZXY');
      wrist.bone.rotation.set(-l.wave,l.palm,s*l.wave*.56,'ZXY');
      poseHand(side,l);
      this.solveLeg(side);
    }
  }
  solveLeg(side){
    const {foot,knee,rotation,thigh,shin,ankle}=side,root=this.rig.root;
    const L=shin.offset.length(),M=ankle.offset.length();
    q.copy(root.quaternion).invert();
    target.subVectors(foot,root.position).applyQuaternion(q);
    dir.subVectors(target,thigh.rest);
    const distance=dir.length();
    dir.normalize();
    const h=(L*L-M*M+distance**2)/(2*distance);
    const toward=a.set(.09*side.s,0,1);
    toward.addScaledVector(dir,-toward.dot(dir)).normalize();
    knee.copy(thigh.rest).addScaledVector(dir,h).addScaledVector(toward,sqrt(max(0,L*L-h*h)));
    thigh.bone.quaternion.setFromUnitVectors(a.copy(shin.offset).normalize(),b.subVectors(knee,thigh.rest).normalize());
    q2.setFromUnitVectors(a.copy(ankle.offset).normalize(),b.subVectors(target,knee).normalize());
    shin.bone.quaternion.copy(thigh.bone.quaternion).invert().multiply(q2);
    ankle.bone.quaternion.copy(q2).invert().multiply(q).multiply(rotation);
    side.anklePosition=side.anklePosition||v();
    side.anklePosition.copy(target);
  }
}
