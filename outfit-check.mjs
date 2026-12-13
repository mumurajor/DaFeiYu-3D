import {body} from './body.js';
import {skirtSet} from './skirt.js';
import {rig,step,defaults} from './hair-rig.js';
import {model,lines,finish} from './geometry.js';
import {Vector3,Quaternion} from 'three';
import {samplePose,durations} from './body-motion.js';
import assert from 'node:assert/strict';
body();skirtSet();finish();rig.init(model,lines);
const part=name=>model.children.find(m=>m.name.startsWith(name));
const dress=part('10'),apron=part('11'),tail=part('13'),sash=part('12');
const pos=new Vector3(),{abs,min,max,round,sin,cos}=Math;
const local=new Quaternion(),motion=process.argv.includes('motion');
function vertex(mesh,i){
  pos.fromBufferAttribute(mesh.geometry.attributes.position,i);
  if(mesh.isSkinnedMesh)mesh.applyBoneTransform(i,pos);
  return pos.sub(rig.root.position).applyQuaternion(local);
}
const width=1200,H=900;
const index=(x,y)=>round(2*x+width/2)+round(2*(y-360))*width;
const xy=new Float32Array(width*H),back=xy.slice(),side=xy.slice(),other=xy.slice();
const flap=xy.slice(),flapBack=xy.slice();
// Depth-buffer the actual pleated cloth, not a fitted cylinder.
function raster(a,b,c,D,E){
  const [x,y,z]=a,ax=b[0]-x,ay=b[1]-y,az=b[2]-z,bx=c[0]-x,by=c[1]-y,bz=c[2]-z;
  const det=ax*by-ay*bx;
  if(abs(det)<1e-7)return;
  const left=Math.ceil(min(x,b[0],c[0])),right=max(x,b[0],c[0]);
  const top=Math.ceil(min(y,b[1],c[1])),bottom=max(y,b[1],c[1]);
  for(let v=top;v<=bottom;v++)for(let u=left;u<=right;u++){
    const s=((u-x)*by-(v-y)*bx)/det,t=((v-y)*ax-(u-x)*ay)/det;
    if(s<0||t<0||s+t>1)continue;
    const d=z+az*s+bz*t,i=v*width+u;
    D[i]=max(D[i],d);
    if(E)E[i]=max(E[i],-d);
  }
}
function project(mesh,n,len){
  const front=[],lateral=[],I=mesh.geometry.index.array;
  for(let i=0;i<n;i++){
    const {x,y,z}=vertex(mesh,i);
    front.push([2*x+width/2,2*(-y-360),z]);
    lateral.push([2*z+width/2,2*(-y-360),x]);
  }
  for(let i=0;i<len;i+=3){
    const a=I[i],b=I[i+1],c=I[i+2];
    raster(front[a],front[b],front[c],mesh===dress?xy:flap,mesh===dress?back:flapBack);
    if(mesh===dress)raster(lateral[a],lateral[b],lateral[c],side,other);
  }
}
const extremities=[];
for(const name of ['07','08','14']){
  const mesh=part(name);
  for(let i=0;i<mesh.geometry.attributes.position.count;i++){
    const {x,y,z}=vertex(mesh,i);
    if(-y>264&&-y<905)extremities.push([name,mesh,i]);
  }
}
const cases=[
 ['idle',()=>[0,0]],
 ['spin',a=>[1.18*sin(2.05*a),0]],
 ['drag',a=>[1.5*sin(2.6*a),sin(3*a)]],
 ['wind',a=>[0,0],{wind:1}],
 ['reverse',a=>[1.2*sin(4.5*a),cos(4*a)],{gravity:1.8,wind:-1,damping:.45,stiffness:.45}],
 ['gust',a=>[-1.36*sin(4.3*a),sin(5*a)],{gravity:0,wind:1,damping:.45,stiffness:.45}]
];
let failed=false;
const actions=Object.keys(durations).map(name=>[name,a=>[0,0]]);
if(process.argv.includes('drag'))actions.push(['dance',a=>[1.2*sin(3*a),sin(2*a)]],['run',a=>[sin(4*a),sin(3*a)]]);
for(const [label,drive,params] of motion?actions:cases){
  rig.reset();Object.assign(rig.params,defaults,params);
  const gaps={},peak=[0,0,0],p=new Vector3();
  let f;
  function gap(key,d,x,y,z){
    if(!isFinite(d))throw Error('nonfinite '+key);
    if(!gaps[key]||gaps[key][0]>d)gaps[key]=[+d.toFixed(2),f,round(x),round(y),round(z)];
  }
  const frames=motion?Math.ceil(durations[label]/step):(label==='idle'?1:285);
  for(f=motion?-50:0;f<frames;f++){
    const [turn,tilt]=drive(step*f);
    const pose=motion?samplePose(label,f*step):null;
    rig.advance(0,0,turn,tilt,pose);rig.actor.updateMatrixWorld(true);
    if(f<0||f%(motion?Math.max(2,Math.floor(frames/(label==='dance'?80:20))):13))continue;
    local.copy(rig.root.quaternion).invert();
    if(motion){
      const shoe=part('15'),soles=[1e5,1e5];
      for(let i=0;i<shoe.geometry.attributes.position.count;i+=2){
        const j=shoe.geometry.attributes.position.getX(i)<0?0:1;
        soles[j]=min(soles[j],vertex(shoe,i).y+rig.root.position.y);
      }
      for(let j=0;j<2;j++){
        const error=soles[j]+990.1-rig.body.sides[j].lift;
        gap('feet',-abs(error),j,error,0);
      }
    }
    for(const arr of [xy,back,side,other,flap,flapBack])arr.fill(-1e4);
    project(dress,313*56,312*55*6);
    project(sash,sash.geometry.attributes.position.count,sash.geometry.index.count);
    for(let i=0;i<sash.geometry.attributes.position.count;i++){
      const p=vertex(sash,i),x=p.x,y=-p.y,z=p.z;
      if(y>390)gap('ribbon',-z-back[index(x,y)],x,y,z);
    }
    for(const [key,m,i] of extremities){
      const point=vertex(m,i),x=point.x,y=-point.y,z=point.z;
      if(y<385||y>775||abs(z)>290)continue;
      const d=(x<0?other:side)[index(z,y)];
      if(key==='14'){
        if(y<727||motion&&y<742)gap(key,min(xy[index(x,y)]-z,back[index(x,y)]+z),x,y,z);
      }else gap(key,abs(x)-d,x,y,z);
    }
    for(const mesh of [apron,tail]){
      for(let i=0;i<mesh.geometry.attributes.position.count;i++){
        const p=vertex(mesh,i),x=p.x,y=-p.y,z=p.z,at=index(x,y);
        if(mesh===apron){
          gap('bib',z-xy[at],x,y,z);
          // The hands are outside the apron, but the frills come closest
          // during a reversal. Keep them clear of the inner hand silhouette.
          if(!motion&&y>509&&y<575)gap('hand',103-abs(x),x,y,z);
        }
        else if(y>405){
          gap('tail',-z-back[at],x,y,z);
          // The bow now rests on the dress, between the skirt and tail.
          if(y>430)gap('sash',-z-flapBack[at],x,y,z);
        }
      }
    }
    for(const [i,mesh] of [dress,apron,tail].entries()){
      const idx=mesh===dress?313*55:mesh===apron?105*65+52:mesh.geometry.attributes.position.count-1;
      peak[i]=max(peak[i],round(vertex(mesh,idx).distanceTo(p.fromBufferAttribute(mesh.geometry.attributes.position,idx))));
    }
  }
  console.log(label,JSON.stringify(gaps),'travel',peak);
  if(Object.entries(gaps).some(([k,a])=>a[0]<(k==='feet'?-2:-.6)))failed=true;
  const turn=rig.actor.rotation.y;
  Object.assign(rig.params,defaults);
  for(let i=0;i<360;i++)rig.advance(0,0,turn,0);
  for(const c of rig.outfit.columns)for(const n of c.list)assert.ok(n.pos.distanceTo(n.p)<.06,'rest '+n.b.name);
}
assert.ok(!failed,'Cloth clearance');
