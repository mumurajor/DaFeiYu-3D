import * as T from 'three';
import {model,lines,smooth} from './geometry.js';
import {rig} from './hair-rig.js';

const $=id=>document.getElementById(id);
// Keep the syllable timing, using the first part of each beat to pass
// through the same in-between cel on the way in and out.
const beats=[145,235,405,490,615,795,980,1085,1215,1325,1510,1910];
const mouthPoses={closed:0,half:.5,open:1};
function speechPose(elapsed){
  const phase=Math.max(0,elapsed)%beats.at(-1);
  const i=beats.findIndex(end=>phase<end);
  const start=beats[i-1]??0;
  if(phase-start<Math.min(55,(beats[i]-start)*.45))return mouthPoses.half;
  return i%2===0?mouthPoses.open:mouthPoses.closed;
}
const presets={
  neutral:{},
  happy:{eyeOpen:0,smile:1,browLift:32,browTilt:-24,browCurve:25,finLift:43,mouthCurve:78,mouthLength:120},
  surprise:{eyeOpen:138,pupil:64,browLift:93,browTilt:-16,browCurve:30,curl:'AhogeUp',finLift:94,mouthCurve:-8,mouthLength:58},
  love:{eyeOpen:111,gazeY:19,pupil:132,browLift:41,browTilt:-35,curl:'AhogeHeart',finLift:56,mouthCurve:61},
  smug:{eyeStyle:'squint',catMouth:true,flush:60,browLift:20,browTilt:15,browCurve:-16},
  disdain:{faceShade:88,eyeOpen:38,gazeY:-80,pupil:85,browLift:-39,browTilt:17,browCurve:-18,pressedLip:true,mouthCurve:-7,mouthLength:82}
};

export function expressions(portrait,change,reframe){
  const ranges=[...document.querySelectorAll('#expressions input[type=range]')];
  const checks=[...document.querySelectorAll('#expressions input[type=checkbox]')];
  const eyeControls=document.querySelectorAll('#eyes input,#eyes button');
  const defaults={eyeStyle:'normal',eyeBlend:1,smile:0,wink:0,browOffset:0,pressedLip:false,curl:'rest',speech:'closed',...Object.fromEntries(ranges.map(b=>[b.id,+b.defaultValue])),
    ...Object.fromEntries(checks.map(b=>[b.id,b.defaultChecked]))};
  const state={...defaults};
  const switches=['autoBlink','flick','flap'];
  const buttons=[...document.querySelectorAll('[data-curl],[data-preset],[data-speech]')];
  const eyeButtons=[...document.querySelectorAll('[data-eye]')];
  const affected=[...model.children,...lines.children].filter(m=>m.morphTargetDictionary?.AhogeUp!=null);
  const jaws=[...model.children,...lines.children].filter(m=>m.morphTargetDictionary?.JawOpen!=null);
  const browTints=['01 Brow_L','01 Brow_R'].map(name=>model.getObjectByName(name).material.color);
  const curl=rig.chains.find(c=>c.kind==='curl');
  const axes=[-1,1].map(s=>new T.Vector3(.8,0,s*.6));
  let blinkStart=null,nextBlink=Infinity,paintKey='',browKey='',flickStart=0,flapStart=0,speechStart=0;
  const pressed=(b,on)=>b.setAttribute('aria-pressed',String(on));
  function sync(preset=''){
    for(const b of ranges){
      b.value=state[b.id];
      b.nextElementSibling.value=b.value+'%';
    }
    for(const id of switches)pressed($(id),!!state[id]);
    for(const b of checks)b.checked=state[b.id];
    for(const b of eyeControls)b.disabled=state.eyeStyle!=='normal';
    for(const b of eyeButtons)pressed(b,state.eyeStyle===b.dataset.eye);
    for(const b of buttons){
      const {curl,speech,preset:name}=b.dataset;
      pressed(b,curl?curl===state.curl:speech?speech===state.speech:preset===name);
    }
  }
  function apply(changes,preset){
    const old=state.curl;
    if(changes.speech==='talk'&&state.speech!=='talk')speechStart=performance.now();
    Object.assign(state,changes);
    if(old!==state.curl)reframe();
    if('eyeOpen' in changes||'eyeStyle' in changes)blinkStart=null;
    if('autoBlink' in changes||'eyeStyle' in changes)nextBlink=state.autoBlink&&state.eyeStyle==='normal'?performance.now()+500:Infinity;
    if(changes.flick)flickStart=performance.now();
    if(changes.flap)flapStart=performance.now();
    sync(preset);
    for(const m of affected){
      const dict=m.morphTargetDictionary;
      // Film tracks can blend the same shapes the viewer selects individually.
      for(const key of ['AhogeUp','AhogeHeart']){
        m.morphTargetInfluences[dict[key]]=typeof state.curl==='object'?state.curl[key]??0:Number(key===state.curl);
      }
    }
    if('faceShade' in changes){
      const tint=(1-.46*state.faceShade/100)**2;
      for(const color of browTints)color.setScalar(tint);
    }
    const brow=[state.browLift,state.browTilt,state.browCurve,state.browOffset].join(':');
    if(brow!==browKey){
      portrait.brows(state.browLift/100,state.browTilt/100,state.browCurve/100,state.browOffset/100);
      browKey=brow;
    }
    // The bind-pose springs use an arch. Don't make them pull a heart
    // back onto that arch. Re-seed the chain when releasing the pose.
    const lock=state.curl!=='rest'||!!state.flick;
    if(lock!==!!rig.curlLocked){
      rig.curlLocked=lock;
      for(const {joint} of curl.joints){
        joint.bone.quaternion.identity();
        joint.bone.updateMatrix();
      }
      rig.actor.updateMatrixWorld(true);
      for(const {joint} of curl.joints)joint.reset();
    }
    change();
  }
  const reset=(name='neutral')=>apply({...defaults,autoBlink:false,flick:false,flap:false,...presets[name]},name);
  for(const b of eyeButtons)b.onclick=()=>apply({eyeStyle:b.dataset.eye===state.eyeStyle?'normal':b.dataset.eye});
  for(const input of ranges){
    input.oninput=()=>apply(input.id==='eyeOpen'?{eyeOpen:+input.value,smile:0}:{[input.id]:+input.value});
    input.ondblclick=()=>apply({[input.id]:+input.defaultValue});
  }
  for(const b of buttons)b.onclick=()=>{
    const {curl,preset,speech}=b.dataset;
    if(speech)apply({speech});
    else if(preset){
      apply({...defaults,speech:state.speech,glint:state.glint,flick:false,flap:false,...presets[preset]},preset);
      if(preset==='smug'||preset==='disdain')document.querySelector('[data-section=special]').click();
    }
    else apply({curl});
  };
  for(const id of switches)$(id).onclick=()=>apply({[id]:!state[id]});
  for(const tab of document.querySelectorAll('[data-section]'))tab.onclick=()=>{
    for(const btn of document.querySelectorAll('[data-section]')){
      pressed(btn,tab===btn);
      $(btn.dataset.section).classList.toggle('selected',btn===tab);
    }
  };
  $('faceReset').onclick=()=>reset();
  for(const b of checks)b.onchange=()=>apply({[b.id]:b.checked});
  $('mouthReset').onclick=()=>apply({speech:'closed',catMouth:false,pressedLip:false,mouthHeight:0,mouthCurve:40,mouthLength:100});
  $('browReset').onclick=()=>apply({browLift:0,browTilt:0,browCurve:0});
  $('lookCenter').onclick=()=>apply({gazeX:0,gazeY:0});
  $('blink').onclick=()=>{blinkStart=performance.now();change()};
  sync('neutral');
  const flickBone=rig.bones[curl.first];
  function update(now){
    const {eyeOpen,gazeX,gazeY,pupil,flap,flick,finLift,wink}=state;
    if(now>=nextBlink&&blinkStart===null)blinkStart=now;
    let openness=eyeOpen;
    if(blinkStart!==null){
      const t=now-blinkStart;
      openness*=1-smooth(t/105)+smooth((t-152)/146);
      if(t>=298){
        blinkStart=null;
        nextBlink=state.autoBlink?now+2300+Math.random()*1900:Infinity;
      }
    }
    const aperture=Math.round(openness);
    const {smile,glint,mouthCurve,mouthLength,mouthHeight,eyeStyle,eyeBlend,catMouth,pressedLip,flush,faceShade}=state;
    const talking=state.speech==='talk';
    const mouthOpen=typeof state.speech==='number'?state.speech:talking?speechPose(now-speechStart):mouthPoses[state.speech];
    const key=[aperture,gazeX,gazeY,pupil,smile,wink,glint,mouthCurve,mouthLength,mouthHeight,mouthOpen,eyeStyle,eyeBlend,catMouth,pressedLip,flush,faceShade].join(':');
    const repaint=key!==paintKey;
    if(repaint){
      for(const m of jaws)m.morphTargetInfluences[m.morphTargetDictionary.JawOpen]=mouthOpen;
      portrait.paint({open:aperture/100,gazeX:gazeX/100,gazeY:-gazeY/100,size:pupil/100,smile,wink,glint,
        curve:mouthCurve/100,length:mouthLength/100,height:mouthHeight/100,mouthOpen,eyeStyle,eyeBlend,catMouth,pressedLip,
        flush:flush/100,faceShade:faceShade/100});
      paintKey=key;
    }
    if(rig.curlLocked){
      const phase=(now-flickStart)*.007;
      const upright=state.curl!=='rest';
      const amp=flick?smooth(phase/1.3):0;
      flickBone.rotation.set(.08*amp*Math.sin(phase*2),
        (upright?.21:.58)*amp*Math.sin(phase), (upright?.37:.23)*amp*Math.sin(phase-.48),'YXZ');
      // VRM spring joints have matrixAutoUpdate disabled.
      flickBone.updateMatrix();
    }
    const a=(now-flapStart)*.0065;
    // Each bend inherits the upstream rotation. A delayed wave lets the
    // tapered ends follow after the section underneath the bows.
    rig.fins.forEach((chain,i)=>chain.forEach(({bone,lift,wave},j)=>{
      const phase=a-j*.31;
      const flutter=flap?(.25+Math.sin(phase)+.15*Math.sin(2*phase))*smooth(a/1.5):0;
      const pitch=lift*finLift/100+wave*flutter*(1-.45*finLift/100);
      bone.quaternion.setFromAxisAngle(axes[i],pitch);
    }));
    return {dirty:repaint||flap||flick,animate:talking||blinkStart!==null||(state.autoBlink&&eyeStyle==='normal')||flap||flick};
  }
  return {update,reset,apply,get raised(){return state.curl!=='rest'}};
}
