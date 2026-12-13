import * as T from 'three';
import {BodyMotion} from './body-motion.js';
import {
  VRMSpringBoneJoint, VRMSpringBoneCollider, VRMSpringBoneColliderShapeCapsule
} from '@pixiv/three-vrm-springbone';

const V=(x,y,z)=>new T.Vector3(x,-y,z);
const sat=x=>Math.max(0,Math.min(1,x));
const ramp=(v,a,b)=>T.MathUtils.smoothstep(v,a,b);
// Forward inclination from the base of the neck. Use the same bind pose
// for the hair guides and both shells of the portrait.
export const forward=y=>Math.max(0,238-y)*.065;
const origin=V(0,0,0), pivot=V(0,187,forward(187));
const tmp=new T.Vector3(), aim=new T.Vector3(), rel=new T.Vector3(), target=new T.Vector3();
const up=new T.Vector3(0,1,0);
const inverseParent=new T.Quaternion();
const frame=new T.Quaternion(),rootRotation=new T.Quaternion(),invRoot=new T.Quaternion();
const fitted=new T.Vector3(),offset=new T.Vector3(),rootPoint=new T.Vector3();
export const defaults={gravity:1, stiffness:1, damping:1, wind:0};
export const step=1/90;

// Spring rate, drag, maximum excursion, aerodynamic response, gravity response.
// Rest shapes already include the sag of the designed hairstyle.
const types={
  bang:   [.186,.275,3.3,.021,.023],
  temple: [.23,.31,2.4,.017,.019],
  curl:   [.14,.15,23,.058,.062],
  front:  [.112,.21,16,.045,.058],
  rear:   [.061,.204,36,.059,.051]
};
function bone(parent,name,delta){
  const b=new T.Bone();
  b.name=name;b.position.copy(delta);parent?.add(b);return b;
}
function capsule(a,b,radius){
  return new VRMSpringBoneCollider(new VRMSpringBoneColliderShapeCapsule({
    offset:V(...a),tail:V(...b),radius
  }));
}
export class HairRig {
  constructor(){
    this.root=bone(null,'Body',origin);
    this.head=bone(this.root,'Head',pivot);
    this.bones=[this.root,this.head];
    this.body=new BodyMotion(this);
    // x, height, depth, local bend at full lift, local flutter amplitude
    const finGuide=[[54,146,-16,.12,.012],[59,156,-23,.58,.07],
      [65,166,-32,.67,.15],[75,176,-45,.42,.20],[86,184,-57,.19,.23]];
    this.fins=[-1,1].map(s=>{
      let parent=this.head,prev=pivot;
      return finGuide.map(([x,y,z,lift,wave],j)=>{
        const point=V(s*x,y,z+forward(y));
        parent=bone(parent,'EarFin_'+(s<0?'R':'L')+'_'+j,tmp.subVectors(point,prev));
        prev=point;
        return {bone:parent,index:this.bones.push(parent)-1,lift,wave};
      });
    });
    this.head.position.z=pivot.z;
    this.chains=[];
    this.params={...defaults};
    this.time=0;
    this.enabled=true;
    this.actor=new T.Group();
    this.debug=new T.Group();
    this.colliders=[
      capsule([0,193,0],[0,228,2],19),
      capsule([-21,262,2],[21,262,2],36),
      capsule([-14,301,12],[14,301,12],55),
      capsule([-26,346,2],[26,346,2],39),
    ];
    for(const s of [-1,1]){
      this.colliders.push(capsule([44*s,244,3],[64*s,251,1],19),
        capsule([66*s,263,-8],[74*s,310,-6],23),
        capsule([74*s,311,-6],[89*s,412,1],19),
        capsule([52*s,268,4],[52*s,293,4],42));
    }
    const {hips,neck,chest,sides}=this.body;
    this.anchors=[neck,chest,chest,hips,...sides.flatMap(s=>[s.clavicle,s.upper,s.elbow,chest])];
  }
  // Author in the same (right, down, forward) frame as the mesh generators.
  chain(name,kind,rows){
    return this.bindChain(name,kind,rows.map(([x,y,z])=>V(x,y,z+forward(y))));
  }
  bindChain(name,kind,points){
    const first=this.bones.length;
    let parent=this.head;
    for(const [i,p] of points.entries()){
      parent=bone(parent,name+'_'+i,tmp.subVectors(p,i?points[i-1]:pivot));
      this.bones.push(parent);
    }
    const chain={name,kind,points,first,joints:[]};
    if(kind==='rear'){
      // Run the spring on an unskinned guide. Fitting its output to the
      // back must not feed contact corrections into the next Verlet step.
      const guide=chain.guide=new T.Object3D();
      guide.matrixAutoUpdate=false;
      let parent=guide;
      chain.drivers=points.map((p,i)=>parent=bone(parent,name+'_'+i,this.bones[first+i].position));
      chain.inner=name.startsWith('Back_Nape')||name==='Back_Lining';
      const variation=Math.sin(points[0].x*.17+points.at(-1).z*.09);
      chain.response=(chain.inner?1.12:1)+.115*variation;
    }
    this.chains.push(chain);
    return chain;
  }
  // Each vertex is blended between the two neighboring segment frames. Use
  // sweep sections on the looped forelock; all other paths are monotone in y.
  paint(g,part){
    const pos=g.attributes.position, n=pos.count;
    const indices=new Uint16Array(4*n), weights=new Float32Array(4*n);
    const pts=part?.points;
    for(let i=0;i<n;i++){
      const k=4*i, y=-pos.getY(i),x=pos.getX(i);
      const z=pos.getZ(i);
      if(typeof part==='function'){
        part(x,y,z,indices,weights,k);
        continue;
      }
      if(!pts){
        indices[k]=1;
        weights[k]=part==='neck'?1-ramp(y,185,208):1;
        indices[k+1]=this.body.neck.index;
        weights[k+1]=1-weights[k];
        continue;
      }
      let t=0;
      if(part.sectionAt)t=part.sectionAt(i);
      else{
        for(let j=1;j<pts.length;j++){
          t=j-1+sat((y+pts[j-1].y)/(pts[j-1].y-pts[j].y));
          if(y<=-pts[j].y)break;
        }
      }
      // Pin the base of the fringe and cowlick to the skull. Ease in the
      // first spring toward the free length, including the ink geometry.
      if((part.kind==='bang'||part.kind==='curl')&&t<1){
        t*=ramp(t,.34,1);
      }
      if(part.kind==='rear'){
        // Use both endpoints of the last span, including the terminal
        // bone. Only the wide undersheet needs a per-vertex sleeve lift.
        const j=Math.min(Math.floor(t),pts.length-2),u=t-j;
        const lift=part.name==='Back_Lining'?.61*ramp(Math.abs(x),20,61)*ramp(y,190,338):0;
        indices[k]=part.first+j;indices[k+1]=part.first+j+1;
        weights[k]=(1-lift)*(1-u);weights[k+1]=(1-lift)*u;
        if(lift){
          indices[k+2]=this.body.sides[x<0?0:1].drape.index;
          weights[k+2]=lift;
        }
        continue;
      }
      const blend=t<1?t*1.5-1:t-.5;
      const a=Math.floor(blend),f=blend-a;
      indices[k]=a<0?1:part.first+a;
      indices[k+1]=part.first+a+1;
      if(part.kind==='front'){
        // Let the middle of the lock ride on the curved shoulder and
        // chest. Gradually return control to the spring at the loose tip.
        const support=ramp(y,190,225)*(1-ramp(y,297,345));
        const below=ramp(y,268,310);
        indices[k+2]=this.body.chest.index;
        indices[k+3]=this.body.spine.index;
        weights[k]=(1-support*.94)*(1-f);weights[k+1]=(1-support*.94)*f;
        weights[k+2]=support*.94*(1-below);weights[k+3]=support*.94*below;
        continue;
      }
      weights[k]=1-f;weights[k+1]=f;
    }
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  }
  init(model,lines){
    model.add(this.root);this.actor.add(model,lines);
    this.actor.updateMatrixWorld(true);
    const skeleton=this.skeleton=new T.Skeleton(this.bones);
    this.bindPositions=new Map(this.bones.map(b=>[b.name,b.position.clone()]));
    for(const mesh of [...model.children,...lines.children]){
      if(!mesh.isSkinnedMesh)continue;
      mesh.bind(skeleton,new T.Matrix4());
      mesh.frustumCulled=false;
    }
    for(const chain of this.chains){
      const {kind,points,first,guide,drivers}=chain;
      if(guide){guide.matrix.copy(this.head.matrixWorld);guide.updateMatrixWorld(true)}
      // The arch has short spans near both ends. Grade its flexibility by
      // actual distance along the strand, keeping the root close to the scalp.
      const arc=kind==='curl'?points.slice(1).reduce((d,p,i)=>d+p.distanceTo(points[i]),0):0;
      let distance=0;
      for(let i=0;i<points.length-1;i++){
        const b=drivers?drivers[i]:this.bones[first+i], child=drivers?drivers[i+1]:this.bones[first+i+1];
        const p=points[i+1], length=child.position.length();
        distance+=length;
        const t=arc?distance/arc:(i+1)/(points.length-1);
        const radius=kind==='front'?6.6:kind==='rear'?10:0;
        // Don't let approximation volumes push a rest strand out of shape.
        const hits=radius?this.colliders.filter(c=>{
          c.updateWorldMatrix(false,false);
          return c.shape.calculateCollision(c.colliderMatrix,p,radius,tmp)>.1;
        }):[];
        // A side lock sweeps across the curved temple, so it has less
        // lateral clearance than the center of the raised fringe.
        const limit=kind==='bang'&&chain.name.startsWith('Fringe_')?1.55:types[kind][2];
        const travel=kind==='front'?3+14*ramp(-p.y,237,329):
          kind==='curl'?limit*(.035+.965*t**1.65):limit*(.22+.78*t);
        const shell=capsule([0,0,0],[0,0,0],radius+travel);
        shell.shape.inside=true;
        const joint=new VRMSpringBoneJoint(b,child,{hitRadius:radius,stiffness:0},[{colliders:[shell,...hits]}]);
        joint.setInitState();
        chain.joints.push({joint,length,t,p,shell,axis:child.position.clone().normalize()});
      }
    }
    this.makeHelpers();
    this.reset();
  }
  makeHelpers(){
    this.links=new T.BufferGeometry();
    this.visibleLinks=this.bones.filter(b=>b!==this.root&&b.parent!==this.head&&
      (b.parent!==this.root||b===this.body.hips.bone));
    this.links.setAttribute('position',new T.BufferAttribute(new Float32Array(this.visibleLinks.length*6),3));
    const edges=new T.LineSegments(this.links,new T.LineBasicMaterial({color:0x0ce1d1,depthTest:false}));
    const marks=new T.Points(this.links,new T.PointsMaterial({color:0xff805c,size:5,sizeAttenuation:false,depthTest:false}));
    this.boneView=new T.Group();this.volumeView=new T.Group();
    this.debug.add(this.boneView,this.volumeView);this.boneView.add(edges,marks);
    edges.frustumCulled=marks.frustumCulled=false;
    edges.renderOrder=80;marks.renderOrder=81;
    this.boneView.visible=this.volumeView.visible=false;
    const mat=new T.MeshBasicMaterial({color:0xeb5c43,transparent:true,opacity:.28,
      depthTest:false,depthWrite:false,wireframe:true});
    for(const c of this.colliders){
      const {offset,tail,radius}=c.shape,d=tmp.subVectors(tail,offset);
      const mesh=new T.Mesh(new T.CapsuleGeometry(radius,d.length(),4,10),mat);
      mesh.position.lerpVectors(offset,tail,.5);mesh.quaternion.setFromUnitVectors(up,d.normalize());
      const helper=new T.Group();c.helper=helper;
      mesh.renderOrder=60;helper.add(mesh);this.volumeView.add(helper);
    }
  }
  refresh(){
    if(this.volumeView.visible)for(const c of this.colliders){
      c.helper.position.copy(c.position);c.helper.quaternion.copy(c.quaternion);
    }
    if(!this.boneView.visible)return;
    const attr=this.links.attributes.position;
    let j=0;
    for(const b of this.visibleLinks){
      tmp.setFromMatrixPosition(b.parent.matrixWorld);attr.setXYZ(j,tmp.x,tmp.y,tmp.z);
      tmp.setFromMatrixPosition(b.matrixWorld);attr.setXYZ(j+1,tmp.x,tmp.y,tmp.z);
      j+=2;
    }
    attr.needsUpdate=true;
  }
  fitRear({points,drivers,first,inner,name}){
    const {spine,chest,sides}=this.body;
    const lining=name==='Back_Lining';
    for(let i=0;i<points.length;i++){
      const p=points[i],y=-p.y,t=i/(points.length-1);
      const b=this.bones[first+i],parent=b.parent.matrixWorld;
      // Orient the section with the moving back. Keep the cap rigid,
      // then let each guide deliver its own lateral lag and rebound.
      const neck=1-ramp(y,160,224),back=ramp(y,246,307),waist=ramp(y,307,381);
      fitted.subVectors(p,chest.rest).applyMatrix4(chest.bone.matrixWorld);
      fitted.lerp(tmp.subVectors(p,spine.rest).applyMatrix4(spine.bone.matrixWorld),back);
      fitted.lerp(tmp.copy(p).applyMatrix4(this.root.matrixWorld),waist);
      fitted.lerp(tmp.subVectors(p,pivot).applyMatrix4(this.head.matrixWorld),neck);
      frame.setFromRotationMatrix(chest.bone.matrixWorld)
        .slerp(inverseParent.setFromRotationMatrix(spine.bone.matrixWorld),back).slerp(rootRotation,waist)
        .slerp(inverseParent.setFromRotationMatrix(this.head.matrixWorld),neck);
      offset.setFromMatrixPosition(drivers[i].matrixWorld).sub(fitted).applyQuaternion(invRoot);
      const loose=ramp(y,162,236)*t**1.16;
      const sway=(inner?1.06:1.45)*loose;
      offset.x*=sway;
      offset.y=Math.max(-1,offset.y*loose*(inner?.07:.22))+offset.x**2/(2*(y-95));
      // Contact only limits forward compression. In the other direction
      // the strand can lift off the back and settle independently.
      const gap=inner?.65:2+4*ramp(Math.abs(p.x),54,85);
      offset.z*=loose*.67;
      if(offset.z>0)offset.z=gap*Math.tanh(offset.z/gap);
      // A sweeping lock rides up and over the bow and the tail root,
      // without sacrificing its sideways travel or pinning the tip.
      const travel=Math.abs(offset.x),side=Math.abs(p.x+offset.x);
      const bowEdge=ramp(Math.abs(p.x),46,78)*(1-ramp(side,72,94));
      offset.z-=ramp(travel,1,21)*ramp(y,307,357)*(inner?5:8+7*bowEdge);
      const crossing=ramp(y,360,415)*(1-ramp(side,19,52));
      offset.z-=crossing*ramp(travel,4,32)*20;
      offset.y+=ramp(y,348,420)*ramp(this.body.current?.lean??0,.09,.14)*4;
      if(!lining){
        const {drape}=sides[p.x<0?0:1];
        const lift=.64*ramp(Math.abs(p.x),18,61)*ramp(y,190,339);
        offset.z+=lift*(drape.bone.position.z-drape.offset.z);
        offset.y+=lift*(drape.bone.position.y-drape.offset.y);
      }
      fitted.add(offset.applyQuaternion(rootRotation));
      inverseParent.setFromRotationMatrix(parent).invert();
      b.position.subVectors(fitted,rootPoint.setFromMatrixPosition(parent)).applyQuaternion(inverseParent);
      b.quaternion.multiplyQuaternions(inverseParent,frame);
      b.updateMatrix();b.matrixWorld.multiplyMatrices(parent,b.matrix);
    }
  }
  advance(yaw,pitch,turn,tilt=0,movement=null){
    this.time+=step;
    const {gravity,wind,stiffness,damping}=this.params;
    this.actor.rotation.y=turn;
    this.body.place(movement,step);
    const heading=turn+(movement?.hips||0);
    if(this.enabled||movement)this.outfit.advance(step,this.time,heading,tilt,this.body,this.enabled);
    else this.outfit.reset(turn);
    this.head.rotation.set(pitch+.72*(movement?.nod||0),yaw+.68*(movement?.look||0),.72*(movement?.roll||0),'YXZ');
    this.root.updateWorldMatrix(true,true);
    rootRotation.setFromRotationMatrix(this.root.matrixWorld);
    invRoot.copy(rootRotation).invert();
    for(const [i,c] of this.colliders.entries()){
      const {bone,rest}=this.anchors[i];
      c.quaternion.setFromRotationMatrix(bone.matrixWorld);
      c.position.setFromMatrixPosition(bone.matrixWorld).sub(tmp.copy(rest).applyQuaternion(c.quaternion));
      c.updateWorldMatrix(false,false);
    }
    for(const chain of this.chains){
      const {kind,joints,guide}=chain;
      if(kind==='curl'&&this.curlLocked)continue;
      if(guide){
        guide.matrix.copy(this.head.matrixWorld);
        guide.updateMatrixWorld(true);
      }
      const [rate,drag,,air,weight]=types[kind];
      for(const {joint,length,t,p,shell,axis} of joints){
        const b=joint.bone;
        // Update both endpoints before measuring the length after parent rotation.
        b.matrixWorld.multiplyMatrices(b.parent.matrixWorld,b.matrix);
        joint.child.matrixWorld.multiplyMatrices(b.matrixWorld,joint.child.matrix);
        // The guide follows the head near the scalp and the torso by the shoulders.
        const follow=kind==='rear'?1-.86*ramp(-p.y,152,312):
          kind==='front'?1-ramp(-p.y,170,239)+.16*ramp(-p.y,259,330):1;
        target.subVectors(p,pivot).applyMatrix4(this.head.matrixWorld);
        const anchor=kind==='front'?this.body.chest:this.body.spine;
        const base=tmp.subVectors(p,anchor.rest).applyMatrix4(anchor.bone.matrixWorld);
        if(kind==='rear')base.lerp(rel.copy(p).applyMatrix4(this.root.matrixWorld),ramp(-p.y,270,389));
        target.lerp(base,1-follow);
        if(!this.enabled){
          // Keep the drape even in the kinematic comparison pose.
          inverseParent.setFromRotationMatrix(b.parent.matrixWorld).invert();
          aim.subVectors(target,tmp.setFromMatrixPosition(b.matrixWorld)).normalize().applyQuaternion(inverseParent);
          b.quaternion.setFromUnitVectors(axis,aim);b.updateMatrix();
          b.matrixWorld.multiplyMatrices(b.parent.matrixWorld,b.matrix);
          continue;
        }
        shell.position.copy(target);shell.updateWorldMatrix(false,false);
        const gust=.63+.27*Math.sin(this.time*3.2-.017*p.x-2*t)+.1*Math.sin(this.time*7.3-3*t);
        const profile=kind==='curl'?1.36-.83*t:1.25-.55*t;
        const gain=rate*stiffness*profile*(chain.response??1);
        const settings=joint.settings;
        const dragRate=kind==='curl'?drag+.065*(1-t):drag;
        settings.dragForce=Math.min(.86,dragRate*damping);
        // Use the VRM external force channel for a curved rest guide, not a
        // straight spring. Compensate gravity in the original upright pose.
        aim.subVectors(target,tmp.setFromMatrixPosition(b.matrixWorld)).multiplyScalar(gain);
        rel.copy(up).transformDirection(this.head.matrixWorld);
        rel.y-=gravity;
        aim.addScaledVector(rel,weight*length*(.4+.6*t));
        aim.x+=wind*gust*air*length*t;
        if(tilt){
          tmp.set(0,0,kind==='front'?Math.abs(tilt):tilt).applyQuaternion(this.actor.quaternion);
          aim.addScaledVector(tmp,air*length*t*.86);
        }
        settings.gravityPower=aim.length()/step;
        settings.gravityDir.copy(aim).normalize();
        joint.update(step);
      }
      if(guide){
        guide.updateMatrixWorld(true);
        this.fitRear(chain);
      }
    }
    this.root.updateMatrixWorld(true);
  }
  reset(){
    this.time=0;
    this.body.reset();
    this.outfit.reset();
    this.head.quaternion.identity();this.actor.quaternion.identity();
    for(const c of this.chains)for(const {joint} of c.joints){
      joint.bone.quaternion.identity();joint.bone.updateMatrix();
    }
    for(const b of this.bones){
      if(b.name.startsWith('Back_')){
        b.position.copy(this.bindPositions.get(b.name));
        b.quaternion.identity();
      }
    }
    this.actor.updateMatrixWorld(true);
    for(const {guide} of this.chains)if(guide){
      guide.matrix.copy(this.head.matrixWorld);
      guide.updateMatrixWorld(true);
    }
    for(const c of this.colliders){
      c.position.set(0,0,0);c.quaternion.identity();c.updateWorldMatrix(false,false);
    }
    for(const c of this.chains)for(const {joint} of c.joints)joint.reset();
    this.refresh();
  }
}
export const rig=new HairRig();
