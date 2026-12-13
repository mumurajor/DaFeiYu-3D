import * as T from 'three';

const {PI,cos,sin,tanh,abs,sqrt}=Math;
const {clamp,smoothstep:ramp,lerp,damp}=T.MathUtils;
const up=new T.Vector3(0,1,0);
const fore=new T.Vector3(0,0,1);
const delta=new T.Vector3(),q=new T.Quaternion(),inv=new T.Quaternion();
const at=(a,b,t)=>lerp(a,b,clamp(t,0,1));
const space=(x,y,z)=>new T.Vector3(x,-y,z);

// Angular displacement relative to a rotating support. Carry world velocity
// between steps, so starting and stopping the turn produce opposite impulses.
class Swing {
  constructor(frequency,drag,limit){
    this.freq=frequency;this.drag=drag;this.limit=limit;
    this.reset();
  }
  reset(){this.speed=0;this.offset=0}
  solve(dt,omega,load,params){
    const f=this.freq*sqrt(params.stiffness);
    const loss=2*f*this.drag*params.damping;
    this.speed+=dt*((load-this.offset*params.stiffness)*this.freq**2-loss*(this.speed-omega));
    this.offset+=dt*(this.speed-omega);
    if(abs(this.offset)>2*this.limit){
      this.offset=clamp(this.offset,-2*this.limit,2*this.limit);
      this.speed=omega;
    }
    return this.limit*tanh(this.offset/this.limit);
  }
}

function column(rig,name,path,parent=rig.root,base=new T.Vector3()){
  const index=rig.bones.length;
  const list=path.map((p,i)=>{
    const b=new T.Bone();
    b.name=name+'_'+i;
    b.position.subVectors(p,i?path[i-1]:base);
    parent.add(b);parent=b;rig.bones.push(b);
    return {b,p,rest:b.position.clone(),pos:p.clone(),rotation:new T.Quaternion()};
  });
  return {index,list};
}

// A quad of neighboring bones drives every vertex, including the ink hulls,
// pleat strokes and embroidery. The first and last skirt panels wrap around.
function panelSkin(cols,levels,coordinate){
  return (x,y,z,ids,w,k)=>{
    const u=coordinate(x,y,z), i=Math.floor(u), du=u-i;
    let j=0;
    while(j<levels.length-2&&y>levels[j+1])j++;
    const v=clamp((y-levels[j])/(levels[j+1]-levels[j]),0,1);
    const a=cols[i%cols.length].index+j,b=cols[(i+1)%cols.length].index+j;
    ids[k]=a;ids[k+1]=a+1;ids[k+2]=b;ids[k+3]=b+1;
    w[k]=(1-du)*(1-v);w[k+1]=(1-du)*v;w[k+2]=du*(1-v);w[k+3]=du*v;
  };
}
function place(node,parent){
  const {b,pos,rotation}=node;
  if(parent){
    inv.copy(parent.rotation).invert();
    b.position.subVectors(pos,parent.pos).applyQuaternion(inv);
    b.quaternion.multiplyQuaternions(inv,rotation);
  }else{
    b.position.copy(pos);b.quaternion.copy(rotation);
  }
}
export class Outfit {
  constructor(rig,profile,tailGuide){
    this.params=rig.params;
    this.profile=profile;
    this.dressY=[374,447,511,579,649,719,774,801];
    this.bibY=[386,435,488,544,593,632];
    const count=16;
    this.dress=Array.from({length:count},(_,i)=>{
      const a=2*PI*i/count;
      return column(rig,'Skirt_'+i,this.dressY.map(y=>{
        const [,w,d,z]=profile(y);
        return space(w*sin(a),y,z+d*cos(a));
      }));
    });
    this.apron=Array.from({length:7},(_,i)=>column(rig,'Apron_'+i,this.bibY.map(y=>{
      const [,w,d,z]=profile(y),x=(i-3)*Math.min(29,(w-2)/3);
      return space(x,y,z+(d+10)*sqrt(1-(x/(w+4))**2));
    })));
    this.tail=column(rig,'Tail',tailGuide.map(p=>space(...p)));
    const last=this.tail.list.at(-1);
    this.fins=[-1,1].map(s=>column(rig,'Fluke_'+(s<0?'R':'L'),
      [space(18*s,531,-177+10*s),space(44*s,500,-175+27*s),space(65*s,473-5*s,-174+40*s)],last.b,last.p));
    this.columns=[...this.dress,...this.apron,this.tail,...this.fins];
    this.dressSkin=panelSkin(this.dress,this.dressY,(x,y,z)=>{
      const [,w,d,cz]=profile(y);
      return (Math.atan2(x/w,(z-cz)/d)/(2*PI)+1)*count;
    });
    this.apronSkin=panelSkin(this.apron,this.bibY,(x,y)=>{
      const [,w]=profile(y);
      return 3+clamp(x/Math.min(29,(w-2)/3),-3,3);
    });
    this.tailSkin=(x,t,ids,w,k)=>{
      const end=this.tail.list.length-1;
      const j=Math.min(Math.floor(t),end-1),v=Math.min(t-j,1);
      const wing=abs(x),split=ramp(t,end,end+3)*ramp(wing,1,30);
      const bend=ramp(wing,20,61),side=this.fins[x<0?0:1].index;
      ids[k]=this.tail.index+j;ids[k+1]=ids[k]+1;ids[k+2]=side;ids[k+3]=side+1;
      w[k]=(1-split)*(1-v);w[k+1]=(1-split)*v;w[k+2]=split*(1-bend);w[k+3]=split*bend;
    };
    this.modes=[new Swing(8.7,.43,.38),new Swing(11.8,.41,.27),
      new Swing(7.5,.34,.47),new Swing(10.6,.32,.37),new Swing(6.7,.44,.32),
      new Swing(13,.41,.24)];
    this.clearance=this.dressY.map(()=>({front:0,back:0,wide:0}));
    this.reset();
  }
  reset(turn=0){
    this.lastTurn=turn;this.lift=this.flutter=0;
    for(const r of this.clearance)r.front=r.back=r.wide=0;
    for(const mode of this.modes)mode.reset();
    for(const col of this.columns)for(const n of col.list){
      n.b.position.copy(n.rest);n.b.quaternion.identity();
      n.pos.copy(n.p);n.rotation.identity();
    }
  }
  moving(){
    return this.modes.some(m=>abs(m.offset)>.0001||abs(m.speed)>.001);
  }
  // Leg capsules in the pelvis frame. Push the shared cloth envelope out
  // immediately on contact, but let it drape back over several frames.
  fitLegs(body,dt){
    for(const [i,y] of this.dressY.entries()){
      const r=this.clearance[i],[,w,d,z]=this.profile(y);
      let front=0,back=0,wide=0;
      if(i&&body?.current)for(const {thigh,knee,anklePosition} of body.sides){
        const sample=(height,support)=>{
          const [u,v]=height<-knee.y?[thigh.rest,knee]:[knee,anklePosition];
          const t=clamp((height+u.y)/(u.y-v.y),0,1);
          const x=abs(lerp(u.x,v.x,t)),depth=lerp(u.z,v.z,t)-z;
          wide=Math.max(wide,x+43-w);
          const c=sqrt(1-Math.min(.81,(x+6)/(w+wide))**2);
          const radius=30+6*ramp(height,502,648)+7*abs(u.z-v.z)/(u.y-v.y);
          front=Math.max(front,(depth+radius-d*c)*support/sqrt(c));
          back=Math.max(back,(-depth+radius-d*c)*support/sqrt(c));
        };
        sample(y,1);
        sample(-knee.y,1-ramp(abs(y+knee.y),12,103));
      }
      r.front=Math.max(front,damp(r.front,front,16,dt));
      r.back=Math.max(back,damp(r.back,back,16,dt));
      r.wide=Math.max(wide,damp(r.wide,wide,16,dt));
    }
    // Carry tension through the hem, avoiding a sharp crease at the knee.
    for(let i=1;i<this.clearance.length;i++){
      const r=this.clearance[i],a=this.clearance[i-1],b=this.clearance[i+1]||a;
      r.front=Math.max(r.front,.47*(a.front+b.front),a.front*.81);
      r.back=Math.max(r.back,.45*(a.back+b.back));
    }
  }
  advance(dt,time,turn,tilt,body,enabled=true){
    const omega=enabled?clamp((turn-this.lastTurn)/dt,-6,6):0;
    this.lastTurn=turn;
    const params=this.params,gravity=enabled?params.gravity:1,wind=enabled?params.wind:0;
    const p=enabled&&body?.current,swish=p?.swish||0,beat=p?.beat||0;
    this.fitLegs(body,dt);
    const gust=wind*(.73+.22*sin(3.2*time)+.11*sin(6.3*time));
    const [cloth,bib,spine,fluke,sway,bounce]=this.modes;
    const twist=cloth.solve(dt,omega,-.53*swish,params);
    const lag=bib.solve(dt,omega,.19*twist-.23*swish,params);
    const swing=spine.solve(dt,omega*.84,-.26*gust+swish,params);
    const tip=fluke.solve(dt,omega*.45,.7*swing+.27*swish,params);
    const lean=sway.solve(dt,0,.21*gust+.36*swish,params);
    const spring=bounce.solve(dt,0,beat,params);
    this.lift=damp(this.lift,Math.min(1,omega**2*.043+.65*abs(gust)+1.5*abs(beat)),7,dt);
    this.flutter=damp(this.flutter,enabled?tilt:0,10,dt);
    const lift=this.lift,flap=this.flutter,g=1-gravity;
    // The skirt twists on ellipses. Hem motion is delayed, while the waist
    // and the clearance around the cuffs stay nearly fixed.
    for(let i=0;i<this.dress.length;i++){
      const a=i*2*PI/this.dress.length;
      let prev=null;
      for(const [j,node] of this.dress[i].list.entries()){
        const {front,back,wide}=this.clearance[j];
        const y=-node.p.y,[,w,d,z]=this.profile(y);
        const lower=ramp(y,525,805), flex=ramp(y,408,802);
        const phase=twist*flex*(.42+.58*lower);
        const wave=sin(3*a+2.7*time-4*flex)*lift;
        const flare=(13*lift+4*wave+4*g+6*abs(flap))*lower;
        const dx=lean*99*lower,c=cos(a+phase);
        node.pos.set((w+wide+flare)*sin(a+phase)+dx,
          -y+lower*(.45*flare+wave*5+flap*cos(a)*11+lean*26*sin(a)+spring*23*c),
          z+(d+flare*.73)*c+(c>0?front:-back)*sqrt(abs(c))+flap*13*lower);
        node.rotation.setFromAxisAngle(up,phase);
        place(node,prev);prev=node;
      }
    }
    // Keep the apron on the exterior of the same skirt profile. Side ruffles
    // have less lateral travel near the hands than the lower scalloped edge.
    for(let i=0;i<this.apron.length;i++){
      let prev=null;
      const side=(i-3)/3;
      for(const node of this.apron[i].list){
        const y=-node.p.y, f=ramp(y,390,632), low=ramp(y,535,632);
        const phase=twist*ramp(y,408,802)*(.42+.58*ramp(y,525,805));
        const slide=(lag*.72+lean*.38)*f*(.45+.55*low);
        const angle=phase+slide;
        const [,w,d,z]=this.profile(y);
        const a=Math.asin(node.p.x/(w+4));
        const j=this.dressY.findIndex(h=>h>y),h=this.dressY[j-1];
        const f0=this.clearance[j-1],f1=this.clearance[j],t=(y-h)/(this.dressY[j]-h);
        const extension=lerp(f0.front,f1.front,t),width=lerp(f0.wide,f1.wide,t);
        const billow=f*(lift*10+abs(slide)*31+abs(flap)*13+Math.max(0,g)*4+abs(spring)*22);
        node.pos.set((w+4+width)*sin(a+angle),-y+billow*(.23+.12*side*side)+flap*4*side*low,
          z+(d+10)*cos(a+angle)+extension*(sqrt(Math.max(0,cos(a+angle)))+.13)+billow+low*lift*3);
        node.rotation.setFromAxisAngle(up,angle);
        place(node,prev);prev=node;
      }
    }
    // A length-preserving spine. The first links pass under the back bow.
    let prev=null;
    const retreat=Math.max(this.clearance[4].back,this.clearance[5].back);
    for(const [i,node] of this.tail.list.entries()){
      const f=ramp(i,1,this.tail.list.length-1);
      const roll=ramp(i,1,7)*(1-ramp(i,8,13));
      node.rotation.setFromEuler(new T.Euler(
        roll*(.18*lift+.036*flap+.025*g+.32*spring+.15*abs(swing)+retreat/105),
        -.33*f*swing,-f*(swing+tip*f*.32),'ZXY'));
      if(!prev)node.pos.copy(node.p);
      else node.pos.copy(prev.pos).add(delta.copy(node.rest).applyQuaternion(prev.rotation));
      place(node,prev);prev=node;
    }
    const base=prev;
    for(const col of this.fins){
      prev=base;
      for(const [i,node] of col.list.entries()){
        node.pos.copy(prev.pos).add(delta.copy(node.rest).applyQuaternion(prev.rotation));
        q.setFromAxisAngle(up,-tip*(.25+.24*i));
        node.rotation.copy(base.rotation).multiply(q);
        q.setFromAxisAngle(fore,(-.16*tip+Math.sign(node.p.x)*spring*.6)*(i+1));
        node.rotation.multiply(q);
        place(node,prev);prev=node;
      }
    }
  }
}
