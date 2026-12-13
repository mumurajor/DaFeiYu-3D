import {Vector3,Matrix4,Box3,Ray} from 'three';
import assert from 'node:assert/strict';
import {body} from './body.js';
import {skirtSet} from './skirt.js';
import {model,lines,finish} from './geometry.js';
import {rig} from './hair-rig.js';
import {samplePose} from './body-motion.js';

body();skirtSet();finish();rig.init(model,lines);
const mesh=model.children.find(m=>m.name.startsWith('08 '));
const {position,skinIndex}=mesh.geometry.attributes;
const ray=new Ray(),target=new Vector3(),bounds=new Box3();

// Sample the transverse edges on each digit against the actual triangles
// of its neighbor. The shared ring where the web joins the palm is excluded.
function hit(a,b,A,B,C){
  ray.origin.copy(a);ray.direction.subVectors(b,a);
  const len=ray.direction.length();ray.direction.normalize();
  return ray.intersectTriangle(A,B,C,false,target)&&target.distanceTo(a)<len-1e-5;
}
function check(a,b,pose){
  for(let i=1;i<a.length-1;i++)for(let j=1;j<b.length-1;j++){
    if(!a[i].box.intersectsBox(b[j].box))continue;
    for(let u=0;u<40;u++){
      const x=a[i].v[u],y=a[i].v[u+1];
      bounds.setFromPoints([x,y]);
      if(!bounds.intersectsBox(b[j].box))continue;
      for(let k=0;k<40;k++){
        const A=b[j].v[k],B=b[j].v[k+1],C=b[j+1].v[k],D=b[j+1].v[k+1];
        if(hit(x,y,A,C,B)||hit(x,y,B,C,D))assert.fail(pose+' at rings '+i+','+j);
      }
    }
  }
}
function rings(list,inverse){
  let start=0;
  while(start<position.count&&skinIndex.getY(start)!==list[0].index)start++;
  const rows=[];
  for(let i=start;i<position.count&&list.some(n=>n.index===skinIndex.getY(i));i+=41){
    const v=Array.from({length:41},(_,j)=>mesh.applyBoneTransform(i+j,
      new Vector3().fromBufferAttribute(position,i+j)).applyMatrix4(inverse));
    rows.push({v,box:new Box3().setFromPoints(v)});
  }
  assert.ok(rows.length>2,list[0].bone.name);
  for(let i=0;i<rows.length-1;i++)rows[i].box.union(rows[i+1].box);
  return rows;
}
const poses=[[0,0],[.04,0],[.15,.1],[.24,.1],[.32,.3],[.55,.1],[.65,0],[.83,0],[.9,.01],[.97,.01],[.02,.8],[.2,.6]];
for(const [grip,fan] of poses){
  const p=samplePose('idle',0);
  for(const arm of [p.left,p.right])Object.assign(arm,{grip,fan});
  rig.advance(0,0,0,0,p);rig.actor.updateMatrixWorld(true);
  for(const hand of rig.body.sides){
    const inverse=new Matrix4().copy(hand.wrist.bone.matrixWorld).invert();
    const bones=[hand.thumb,...hand.digits],rows=bones.map(set=>rings(set,inverse));
    for(let i=1;i<rows.length;i++){
      const context=[grip,fan,bones[i-1][0].bone.name,bones[i][0].bone.name].join(' ');
      check(rows[i],rows[i-1],context);check(rows[i-1],rows[i],context);
    }
  }
}
console.log('Finger clearance:',poses.length,'poses, both hands');
