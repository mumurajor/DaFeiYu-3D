import * as T from 'three';
import {HairRig,step} from './hair-rig.js';
import {samplePose,durations} from './body-motion.js';
import {Outfit} from './outfit.js';

// Re-simulate on a bone-only copy. Exporting never advances or resets the
// live character, including during a crossfade or while paused on a pose.
function simulation(source){
  const sim=new HairRig();
  sim.body.supports=source.body.supports;
  const row=p=>[p.x,-p.y,p.z];
  // The baked guides already include the forward angle of the head.
  for(const c of source.chains)sim.bindChain(c.name,c.kind,c.points.map(p=>p.clone()));
  sim.outfit=new Outfit(sim,source.outfit.profile,source.outfit.tail.list.map(n=>row(n.p)));
  sim.init(new T.Group(),new T.Group());
  if(sim.bones.some((b,i)=>b.name!==source.bones[i].name))throw Error('Skeleton mismatch');
  return sim;
}
export async function motionClips(rig){
  const sim=simulation(rig),clips=[];
  for(const [name,duration] of Object.entries(durations)){
    sim.reset();
    const n=Math.round(duration*30),times=new Float32Array(n+1);
    const channels=[];
    for(const b of sim.bones)for(const key of ['position','quaternion']){
      const size=key==='position'?3:4;
      channels.push({b,key,size,bind:b[key].toArray(),values:new Float32Array(size*(n+1))});
    }
    // Warm up springs from the previous cycle. Sample one frame per three
    // simulation ticks; close the loop exactly, including the two flukes.
    for(let i=-180;i<n*3;i++){
      sim.time=i*step;
      sim.advance(0,0,0,0,samplePose(name,duration*i/(n*3)));
      if(i%3)continue;
      if(i>=0){
        const frame=i/3;
        times[frame]=frame*duration/n;
        for(const c of channels)c.b[c.key].toArray(c.values,frame*c.size);
      }
      if(i%180===0)await new Promise(resolve=>setTimeout(resolve,0));
    }
    times[n]=duration;
    const tracks=[];
    for(const {b,key,size,bind,values} of channels){
      values.copyWithin(size*n,0,size);
      if(!values.some((v,i)=>Math.abs(v-bind[i%size])>1e-5))continue;
      const Track=size===3?T.VectorKeyframeTrack:T.QuaternionKeyframeTrack;
      tracks.push(new Track(b.name+'.'+key,times,values).optimize());
    }
    clips.push(new T.AnimationClip(name,duration,tracks));
  }
  sim.skeleton.dispose();
  return clips;
}
