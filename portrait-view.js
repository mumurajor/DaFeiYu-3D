import * as T from 'three';
import {clamp,smooth} from './geometry.js';
import {forward} from './hair-rig.js';

const strength=typeof FACE_STRENGTH==='number'?FACE_STRENGTH:1;

// Correct the projected drawing at a downward camera angle of about 33 degrees.
// Coordinates are the same right / down / forward axes as the model sheets.
function highAngle(mesh){
  const name=mesh.name.replace(' / contour','');
  const face=name==='01 Head / face'||name.startsWith('01 Brow_');
  const ear=name==='03 Ear fins',bow=name==='03 Temple bows';
  if(!face&&!ear&&!bow)return false;
  const g=mesh.geometry,p=g.attributes.position;
  const delta=new T.BufferAttribute(new Float32Array(p.count*3),3);
  const jaw=name==='01 Head / face'?new T.BufferAttribute(new Float32Array(p.count*3),3):null;
  if(jaw)jaw.name='JawOpen';
  delta.name='HighAngle';
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),d=-p.getY(i),z=p.getZ(i)-forward(d),r=Math.abs(x);
    if(jaw){
      const drop=smooth((d-184)/17)*smooth((z+6)/33);
      jaw.setXYZ(i,0,-1.45*drop,-.42*drop);
    }
    let dx=0,dy=0,dz=0;
    if(face){
      // Stop above the painted lashes. The eyes and the jaw silhouette
      // must stay in bind space throughout the camera orbit.
      const forehead=smooth((d-103)/22)*smooth((140-d)/15)*smooth((z-5)/21);
      dx=.03*x*forehead*smooth((39-r)/15);
      dy=clamp((33.4-z)*.565,-5.2,15)*forehead;

      // Move each painted feature as a unit. Fade on bare skin, never
      // across the line of the smile or around the tip of the chin.
      const front=smooth((z-26)/15);
      const nose=smooth((d-154)/13)*smooth((182-d)/9)*smooth((10-r)/7)*front;
      const mouth=smooth((d-172)/9)*smooth((194-d)/7)*smooth((22-r)/12)*front;
      dx=strength*(dx-.065*x*mouth);
      dy=strength*(dy-1.9*nose-.65*mouth);
    }else{
      const pivot=ear?-14:-6,a=ear?.39:.79;
      dy=(d-143)*(Math.cos(a)-1)-(z-pivot)*Math.sin(a)+(bow?4.4:0);
      dz=(d-143)*Math.sin(a)+(z-pivot)*(Math.cos(a)-1)+(bow?2.2:0);
    }
    delta.setXYZ(i,dx,-dy,dz+forward(d+dy)-forward(d));
  }
  g.morphTargetsRelative=true;
  g.morphAttributes.position=jaw?[delta,jaw]:[delta];
  mesh.updateMorphTargets();
  return true;
}

export function portraitView(scene,model,lines,rig,portrait){
  // Recenter the ink on the visible cheek as the lips approach the
  // silhouette. All three cels use the same UVs and the skin's depth test.
  const mouthView={value:new T.Vector2()};
  const skin=model.getObjectByName('01 Head / face').material;
  skin.onBeforeCompile=shader=>{
    shader.uniforms.mouthView=mouthView;
    shader.vertexShader='uniform vec2 mouthView;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      // 240-unit portrait atlas: resting lip center at (1275, 241.55).
      // Fade the correction out on bare skin, below the nose.
      vec2 p=vec2(uv.x-.5,1.-uv.y)*240.-vec2(0.,193.55);
      float mask=smoothstep(-18.,-11.,p.y)*(1.-smoothstep(15.,25.,p.y))
                 *(1.-smoothstep(34.,53.,abs(p.x)));
      float turn=mouthView.x, side=abs(turn), tilt=mouthView.y;
      float down=max(tilt,0.);
      float shift=turn*(15.8+3.*down+3.5*(1.-side));
      float x=p.x-shift;
      float shear=clamp(x*turn*tilt*.28,-3.,3.);
      // A straight line painted on the convex muzzle projects as a smile
      // in a high view. Counter that bow without canceling the drawn arc.
      float sag=4.25*x*x/(640.+x*x)-.38;
      float bow=sag*tilt*(2.75+.85*tilt)*(1.-.68*side)
                *(1.-smoothstep(8.,15.,abs(p.y)));
      float squeeze=1.+side*(.22+.32*down);
      vec2 correction=vec2(x*squeeze+turn*(.48-.20*tilt)*p.y,
                           p.y*(1.+side*(.18-.14*tilt))+shear-bow);
      vMapUv+=vec2(1.,-1.)*(correction-p)*mask/240.;
    `);
  };
  const targets=[];
  for(const root of [model,lines])for(const m of root.children){
    if(!m.isMesh)continue;
    if(highAngle(m))targets.push(m);
    // Mark only the nearest visible fringe, so the brow pass never shows
    // through a raised hand, an accessory or the back of the head.
    const isFringe=m.name.startsWith('02 Fringe');
    if(root===lines&&isFringe)m.material=m.material.clone();
    m.material.stencilWrite=true;
    m.material.stencilRef=isFringe?1:0;
    m.material.stencilZPass=T.ReplaceStencilOp;
  }
  for(const name of ['01 Brow_L','01 Brow_R']){
    const brow=model.getObjectByName(name);
    const ink=brow.clone();
    // The strips follow the forehead. Cull only the triangles facing away
    // from the camera, so the near brow survives a turn to full profile.
    ink.material=new T.MeshBasicMaterial({vertexColors:true,side:T.FrontSide,
      depthTest:false,depthWrite:false,transparent:true,opacity:.87,
      stencilWrite:true,stencilWriteMask:0,stencilRef:1,stencilFunc:T.EqualStencilFunc});
    // Share the expression tint, but keep the fringe pass's own opacity.
    ink.material.color=brow.material.color;
    ink.renderOrder=10;
    scene.add(ink);
    targets.push(ink);
  }
  // Only the drawn temple lines change with yaw. The cut and hairline
  // are determined entirely by the head and spring bones at every pitch.
  const seam=model.getObjectByName('02 Fringe / parting');
  seam.geometry.morphTargetsRelative=true;
  const [profile,arc]=seam.geometry.morphAttributes.position;
  profile.name='TempleProfile';
  arc.name='TempleArc';
  seam.updateMorphTargets();
  const parting=seam.morphTargetInfluences;
  const dir=new T.Vector3(),inverse=new T.Matrix4();
  scene.onBeforeRender=(_renderer,_scene,cam)=>{
    inverse.copy(rig.head.matrixWorld).invert();
    dir.setFromMatrixColumn(cam.matrixWorld,2).transformDirection(inverse);
    const pitch=Math.asin(clamp(dir.y,-1,1));
    const signedYaw=Math.atan2(dir.x,dir.z),yaw=Math.abs(signedYaw);
    portrait.viewAngle(Math.sign(dir.x)*smooth((yaw-.32)/.96),signedYaw);
    const side=smooth((yaw-.62)/.95)*(1-smooth((yaw-1.57)/.42))*(1-smooth((Math.abs(pitch)-.6)/.8));
    mouthView.value.set(Math.sign(dir.x)*side,clamp(pitch/.6,-1,1));
    const elevation=smooth((pitch-.025)/.55)*(1-smooth((pitch-.93)/.43));
    const amount=elevation*(1-smooth((yaw-.28)/1.04));
    for(const m of targets)m.morphTargetInfluences[0]=amount;
    const turn=smooth((yaw-.1)/1.12);
    parting[0]=turn;
    // The wing curves away faster near the temple than near the forehead.
    parting[1]=4*turn*(1-turn)*(.85+.45*turn);
  };
}
