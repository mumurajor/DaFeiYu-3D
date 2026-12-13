import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import {clone as cloneRig} from 'three/addons/utils/SkeletonUtils.js';
import {rig,step,defaults} from './hair-rig.js';
import {Waves, Orbit, RotateCcw, RotateCw, X, MoveHorizontal, MoveVertical, Bone, Boxes, Play, Hand} from 'lucide';
import {Player} from './body-motion.js';
import {motionClips} from './motion-clips.js';
import { createIcons, Maximize, Minimize, Rotate3d, Pause, ZoomIn, ZoomOut, Scan, ScanFace, Box, ImageDown } from 'lucide';
import { model,lines,finish, clamp, PI, TAU, sin, cos } from './geometry.js';
import { head } from './head.js';
import { expressions } from './expressions.js';
import { Smile, Crosshair } from 'lucide';
import { portraitView } from './portrait-view.js';
import { body } from './body.js';
import { skirtSet } from './skirt.js';

const $=s=>document.querySelector(s);
const viewer=$('#view');
const renderer=new T.WebGLRenderer({canvas:viewer,antialias:true,alpha:true,stencil:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
renderer.outputColorSpace=T.SRGBColorSpace;
const scene=new T.Scene();
const camera=new T.OrthographicCamera(-1,1,1,-1,1,5000);
const center=new T.Vector3(0,-505,0);
const portrait=head();
body();skirtSet();finish();
rig.init(model,lines);
scene.add(rig.actor,rig.debug);
model.name='Character';lines.name='Ink';
portraitView(scene,model,lines,rig,portrait);
createIcons({icons:{Maximize,Minimize,Rotate3d,Pause,ZoomIn,ZoomOut,Scan,ScanFace,Smile,Crosshair,Box,ImageDown,
  Waves,Orbit,RotateCcw,RotateCw,X,MoveHorizontal,MoveVertical,Bone,Boxes,Play,Hand}});
// The wrist view isolates the sleeve and hand; the torso cannot mask the palm.
for(const root of [model,lines])for(const obj of root.children){
  if(/^0[78] /.test(obj.name))obj.layers.enable(1);
}
rig.boneView.traverse(obj=>obj.layers.enable(1));
const wrist=rig.body.sides[1].wrist.bone;
const axis=new T.Vector3(0,1,0);
let coupled=true, orbitAngle=0, pendingYaw=0, pendingPitch=0, spinTime=0;
const quarter=t=>(Math.floor(t/2.25)+T.MathUtils.smootherstep(t%2.25,0,1.24))*PI/2;
function engage(horizontal,vertical=0){
  if(!coupled||!rig.enabled||paused||closeup==='hand')return;
  pendingYaw=clamp(pendingYaw+horizontal,-.5,.5);
  pendingPitch=clamp(pendingPitch+vertical,-.36,.36);
  tailTime=4;
}
$('#couple').onclick=()=>{
  coupled=!coupled;pendingPitch=pendingYaw=0;
  $('#couple').setAttribute('aria-pressed',String(coupled));
};
let closeup='',savedAngles=[0,0];
let yaw=0,pitch=0,zoom=1,dx=0,dy=0,spin=false,aspect=1,unit=1,baseH=1028;
let motion=null,last=0,queued=false,dirty=true;
const viewButtons=[...document.querySelectorAll('[data-view]')];
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
const player=new Player(),headCenter=new T.Vector3();
const face=expressions(portrait,change,framing);
let active=!reduce,paused=false,transitionView=null;
const modes=[...document.querySelectorAll('[data-act]')];
function syncPlayer(){
  const label=active&&!paused?'暂停动作':'播放动作';
  $('#play').title=label;$('#play').setAttribute('aria-label',label);
  for(const b of modes)b.setAttribute('aria-pressed',String(player.mode===b.dataset.act));
}
function playAction(name){
  const starting=!active;
  active=true;paused=false;
  if(name!==player.mode){
    const start=baseH;
    player.select(name);framing();
    if(!reduce&&start!==baseH){
      transitionView={start,end:baseH};baseH=start;
    }
  }else if(starting)framing();
  syncPlayer();change();
}
for(const b of modes)b.onclick=()=>{
  motion=null;zoom=1;dx=dy=0;
  playAction(b.dataset.act);
};
$('#play').onclick=()=>{
  if(!active||paused)playAction(player.mode);
  else{paused=true;syncPlayer();change()}
};
$('#speed').onchange=e=>{player.speed=Number(e.target.value)};
syncPlayer();
function render(){
  rig.refresh();
  const hand=closeup==='hand';
  if(hand){
    center.set(5,-40,0).applyMatrix4(wrist.matrixWorld);
  }else if(closeup&&active){
    headCenter.set(0,face.raised?78:42,-12).applyMatrix4(rig.head.matrixWorld);
    center.copy(headCenter);
  }else if(!closeup){
    // Let the camera travel a little with wide steps on portrait displays.
    const follow=active&&(player.mode==='dance'||transitionView)?
      .88*(1-T.MathUtils.smoothstep(baseH*aspect,856,1090)):0;
    center.set(rig.root.position.x*follow,center.y,0).applyAxisAngle(axis,rig.actor.rotation.y);
  }
  const H=baseH/zoom,W=H*aspect;
  camera.top=H/2+dy;camera.bottom=-H/2+dy;
  camera.left=-W/2+dx;camera.right=W/2+dx;
  camera.position.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch));
  camera.layers.set(hand?1:0);
  camera.near=hand?1810:1;camera.far=hand?1990:5000;
  camera.up.copy(axis);
  // Split the orbit between camera and actor. The projected view is unchanged,
  // but the rig now experiences actual angular acceleration in world space.
  if(hand){
    camera.position.transformDirection(wrist.matrixWorld);
    camera.up.transformDirection(wrist.matrixWorld);
  }else camera.position.applyAxisAngle(axis,-orbitAngle);
  camera.position.multiplyScalar(1900).add(center);
  camera.lookAt(center);camera.updateProjectionMatrix();
  renderer.render(scene,camera);
  for(const b of viewButtons) {
    const selected=+b.dataset.view;
    b.setAttribute('aria-pressed',String(Math.cos(yaw-selected*PI/2)>.99998&&Math.abs(pitch)<.004));
  }
  $('#larger').disabled=zoom>=6;$('#smaller').disabled=zoom<=.63;
}
function frame(time) {
  queued=false;
  if(playing()){
    accumulator+=Math.min(.1,Math.max(0,(time-(physicsTime||time-16))/1000))*player.speed;
    physicsTime=time;
    while(accumulator>=step){
      tick();accumulator-=step;
    }
    dirty=true;
  }else physicsTime=0;
  if(spin){
    const dt=clamp((time-last)/1000,0,.1);
    const delta=coupled&&rig.enabled?quarter(spinTime+dt)-quarter(spinTime):dt*.47;
    spinTime+=dt;
    yaw+=delta;engage(delta);dirty=true;
  }
  if(motion){
    const f=clamp((time-motion.time)/(reduce?1:430)),k=f*f*(3-2*f);
    [yaw,pitch,zoom,dx,dy]=motion.from.map((v,i)=>v+(motion.to[i]-v)*k);
    if(f>=1)motion=null;
    dirty=true;
  }
  const expression=face.update(time);
  last=time;if(dirty||expression.dirty){render();dirty=false}
  if(motion||spin||playing()||expression.animate)schedule();
}
function schedule(){if(!queued){queued=true;requestAnimationFrame(frame)}}
function change(){dirty=true;schedule()}
function framing(){
  transitionView=null;
  const {clientWidth:w,clientHeight:h}=viewer;
  aspect=w/h;
  center.set(0,closeup?(face.raised?-109:-145):(face.raised?-475:-505),closeup?-12:0);
  const phone=w<650&&innerHeight>540;
  const span=active&&player.mode==='dance'?856:active&&player.mode==='run'?620:active?510:464;
  baseH=closeup==='hand'?Math.max(phone?147:124,82/aspect):
    closeup?Math.max((phone&&$('#expressions').hidden?370:296)+(face.raised?58:0),280/aspect):
    Math.max(((active?1080:1026)+(face.raised?70:0))/(phone?Math.max(.67,1-100/h):1),span/aspect);
  if(phone&&!closeup)center.y+=baseH*28/h;
  unit=baseH/h;
}
function resize(){
  const {clientWidth:w,clientHeight:h}=viewer;
  framing();
  renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio,1.6),2.5,3000/Math.max(w,h)));
  renderer.setSize(w,h,false);
  change();
}
window.addEventListener('resize',resize);
const actions=[...document.querySelectorAll('[data-move]')];
const sliders=[...document.querySelectorAll('#physics input')];
let demo='',demoTime=0,tailTime=0,physicsTime=0,accumulator=0;
const pose=[0,0,0];
function playing(){
  return !paused&&(active||!!demo||tailTime>0||(rig.enabled&&(rig.params.wind!==0||rig.outfit.moving())));
}
function setDemo(next){
  demo=next;demoTime=0;tailTime=3;
  for(const b of actions)b.setAttribute('aria-pressed',String(b.dataset.move===demo));
  change();
}
function tick(){
  demoTime+=step;
  const a=demoTime*3.6, blend=1-Math.exp(-step*14);
  const drive=[demo==='shake'?.32*sin(a*1.27):0,
    demo==='nod'?.05+.174*sin(a):0,demo==='turn'?1.18*sin(a*.56):0];
  for(let i=0;i<3;i++)pose[i]+=(drive[i]-pose[i])*blend;
  const dyaw=clamp(pendingYaw*.22,-4*step,4*step);
  const dpitch=clamp(pendingPitch*.21,-3*step,3*step);
  pendingYaw-=dyaw;pendingPitch-=dpitch;
  orbitAngle+=dyaw;
  rig.advance(pose[0],pose[1],pose[2]-orbitAngle,dpitch/(3*step),active?player.step(step):null);
  if(transitionView){
    const {start,end}=transitionView;
    const mix=T.MathUtils.smoothstep(player.transition,0,.36);
    baseH=T.MathUtils.lerp(start,end,mix);unit=baseH/viewer.clientHeight;
    if(mix===1)transitionView=null;
  }
  tailTime=Math.max(0,tailTime-step);
}
function facePanel(open){
  if(open&&!$('#physics').hidden)tuning(false);
  $('#expressions').hidden=!open;
  document.body.classList.toggle('express',open);
  $('#expression').setAttribute('aria-pressed',String(open));
  $('#expression').setAttribute('aria-expanded',String(open));
  if(open){
    focusDetail('head');
    yaw=pitch=0;
  }
  resize();
}
$('#expression').onclick=()=>facePanel($('#expressions').hidden);
$('#faceClose').onclick=()=>{facePanel(false);$('#expression').focus()};
function tuning(open){
  if(open&&!$('#expressions').hidden)facePanel(false);
  $('#physics').hidden=!open;document.body.classList.toggle('tune',open);
  zoom=1;dx=dy=0;
  $('#tune').setAttribute('aria-pressed',String(open));
  $('#tune').setAttribute('aria-expanded',String(open));resize();
}
$('#tune').onclick=()=>tuning($('#physics').hidden);
$('#close').onclick=()=>{tuning(false);$('#tune').focus()};
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('#physics').hidden)tuning(false);
  if(e.key==='Escape'&&!$('#expressions').hidden)facePanel(false);
});
for(const b of actions)b.onclick=()=>{
  stop();paused=false;syncPlayer();setDemo(demo===b.dataset.move?'':b.dataset.move);
};
function readSlider(input){
  rig.params[input.id]=Number(input.value)/100;
  input.nextElementSibling.value=input.value+'%';
}
for(const input of sliders){
  readSlider(input);
  input.oninput=()=>{readSlider(input);tailTime=3;change()};
}
function resetPhysics(){
  pendingYaw=pendingPitch=orbitAngle=0;
  setDemo('');tailTime=physicsTime=accumulator=0;
  pose.fill(0);rig.reset();player.clear();player.mode='idle';active=!reduce;paused=false;
  syncPlayer();framing();change();
}
$('#enable').onclick=()=>{
  rig.enabled=!rig.enabled;
  $('#couple').disabled=!rig.enabled;
  $('#enable').setAttribute('aria-pressed',String(rig.enabled));
  for(const input of sliders)input.disabled=!rig.enabled;
  if(!active)resetPhysics();
  else{rig.outfit.reset(rig.actor.rotation.y+rig.root.rotation.y);change()}
};
for(const [id,helper] of [['bones',rig.boneView],['volumes',rig.volumeView]]){
  $('#'+id).onclick=()=>{
    helper.visible=!helper.visible;
    $('#'+id).setAttribute('aria-pressed',String(helper.visible));change();
  };
}
$('#restore').onclick=()=>{
  for(const input of sliders){
    input.value=defaults[input.id]*100;readSlider(input);
  }
  if(!rig.enabled)$('#enable').click();
  if(!coupled)$('#couple').click();
  for(const b of ['bones','volumes'])if($('#'+b).getAttribute('aria-pressed')==='true')$('#'+b).click();
  resetPhysics();
};
function stop(){
  motion=null;spin=false;
  $('#spin').setAttribute('aria-pressed','false');$('#spin').setAttribute('aria-label','自动旋转');
}
function focusDetail(next) {
  stop();
  if(closeup==='hand')[yaw,pitch]=savedAngles;
  if(next==='hand'){savedAngles=[yaw,pitch];yaw=PI/2;pitch=0}
  closeup=next;
  zoom=1;dx=dy=0;
  for(const [id,label] of [['head','头部特写'],['hand','手部特写']]){
    $('#'+id).setAttribute('aria-pressed',String(next===id));
    $('#'+id).setAttribute('aria-label',next===id?'切换全身':label);
  }
  framing();change();
}
for(const id of ['head','hand'])$('#'+id).onclick=()=>focusDetail(closeup===id?'':id);
function goto(angle,fit=false) {
  stop();
  if(fit&&!$('#expressions').hidden)facePanel(false);
  if(fit){resetPhysics();if(!$('#physics').hidden)tuning(false)}
  if(fit&&closeup)focusDetail('');
  const delta=Math.atan2(sin(angle-yaw),cos(angle-yaw));
  motion={from:[yaw,pitch,zoom,dx,dy],to:[yaw+delta,0,fit?1:zoom,fit?0:dx,fit?0:dy],time:performance.now()};
  schedule();
}
viewButtons.forEach(b=>b.onclick=()=>goto(Number(b.dataset.view)*PI/2));
$('#fit').onclick=()=>goto(0,true);
$('#spin').onclick=()=>{
  motion=null;spin=!spin;last=performance.now();spinTime=0;
  if(spin&&demo)setDemo('');
  $('#spin').setAttribute('aria-pressed',String(spin));
  $('#spin').setAttribute('aria-label',spin?'暂停旋转':'自动旋转');schedule();
};
function magnify(scale,x=0,y=0){
  motion=null;
  const old=zoom;zoom=clamp(zoom*scale,.63,6);
  dx+=x*unit*(1/old-1/zoom);dy-=y*unit*(1/old-1/zoom);
  change();
}
$('#larger').onclick=()=>magnify(1.32);
$('#smaller').onclick=()=>magnify(1/1.32);
viewer.addEventListener('wheel',e=>{
  e.preventDefault();
  magnify(Math.exp(-e.deltaY*(e.deltaMode?.045:.0014)),e.clientX-viewer.clientWidth/2,e.clientY-viewer.offsetTop-viewer.clientHeight/2);
},{passive:false});
viewer.ondblclick=()=>goto(0,true);
viewer.oncontextmenu=e=>e.preventDefault();
const touches=new Map();
function pair(){
  const [a,b]=touches.values();
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)};
}
viewer.onpointerdown=e=>{
  stop();viewer.setPointerCapture(e.pointerId);
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
};
viewer.onpointermove=e=>{
  const old=touches.get(e.pointerId);if(!old)return;
  const prev=touches.size===2?pair():null;
  const a=e.clientX-old.x,b=e.clientY-old.y;
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(prev){
    const p=pair();
    magnify(p.d/Math.max(1,prev.d),p.x-viewer.clientWidth/2,p.y-viewer.offsetTop-viewer.clientHeight/2);
    dx-=(p.x-prev.x)*unit/zoom;dy+=(p.y-prev.y)*unit/zoom;
  } else if(e.shiftKey||e.buttons>1) {
    dx-=a*unit/zoom;dy+=b*unit/zoom;
  } else {
    const next=clamp(pitch+b*.006,-1.33,1.33);
    engage(-a*.0085,next-pitch);yaw-=a*.0085;pitch=next;
  }
  change();
};
viewer.onpointerup=viewer.onpointercancel=viewer.onlostpointercapture=e=>touches.delete(e.pointerId);
window.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey||e.target.matches('input,select'))return;
  const a=['1','2','3'].indexOf(e.key);
  if(a!==-1)goto(a*PI/2);
  if(e.key==='0'||e.key==='Home')goto(0,true);
  if(e.key==='='||e.key==='+')magnify(1.2);
  if(e.key==='-')magnify(1/1.2);
  if(e.key.startsWith('Arrow')){
    e.preventDefault();stop();
    const oldYaw=yaw,oldPitch=pitch;
    if(e.key==='ArrowLeft')yaw-=.1;
    if(e.key==='ArrowRight')yaw+=.1;
    pitch=clamp(pitch+(e.key==='ArrowUp'?.08:e.key==='ArrowDown'?-.08:0),-1.33,1.33);
    engage(yaw-oldYaw,pitch-oldPitch);change();
  }
});
$('#full').onclick=async()=>{
  if(document.fullscreenElement)await document.exitFullscreen();
  else if(document.fullscreenEnabled)await document.documentElement.requestFullscreen();
  else document.body.classList.toggle('focus');
};
document.addEventListener('fullscreenchange',()=>{
  const on=!!document.fullscreenElement;
  $('#full').setAttribute('aria-pressed',String(on));$('#full').setAttribute('aria-label',on?'退出全屏':'全屏');
});
function download(blob,name){
  const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(blob);a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
$('#photo').onclick=()=>{
  const s=renderer.getSize(new T.Vector2()), r=renderer.getPixelRatio();
  renderer.setPixelRatio(Math.min(4,4096/Math.max(s.x,s.y)));render();
  viewer.toBlob(b=>download(b,'character.png'),'image/png');
  renderer.setPixelRatio(r);render();
};
export async function glb(){
  // Clone both groups together so all contours follow the same animated bones.
  const node=cloneRig(rig.actor);
  node.quaternion.identity();
  // Freeze the current expression without baking the camera's profile drawing.
  const skin=node.getObjectByName('01 Head / face');
  skin.material=skin.material.clone();
  skin.material.map=portrait.frontTexture();
  node.traverse(obj=>{
    const morph=obj.morphTargetDictionary;
    for(const key of ['HighAngle','TempleProfile','TempleArc']){
      if(morph?.[key]!=null)obj.morphTargetInfluences[morph[key]]=0;
    }
    if(obj.isBone){
      obj.position.copy(rig.bindPositions.get(obj.name));
      if(!obj.name.startsWith('EarFin_'))obj.quaternion.identity();
      obj.updateMatrix();
    }
  });
  node.scale.setScalar(.00175);node.position.y=990*.00175;
  const animations=await motionClips(rig);
  return new GLTFExporter().parseAsync(node,{binary:true,maxTextureSize:2048,animations});
}
$('#model').onclick=async()=>{
  const b=$('#model'); b.disabled=true;b.setAttribute('aria-label','正在导出动作');
  try{download(new Blob([await glb()],{type:'model/gltf-binary'}),'character.glb')}
  finally{b.disabled=false;b.setAttribute('aria-label','下载带动作的 GLB')}
};
resize();render();document.body.classList.add('ready');
