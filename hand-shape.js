import * as T from 'three';

// Positions are traced in the sheet's two orthogonal projections. Rows are
// [height, front x, side z, half breadth, half thickness].
const {smoothstep}=T.MathUtils;
export const webY=537;
export const knuckleX=z=>120.62+.098*(z-6.75);
const edges=[20.15,12.13,4.71,-1.94,-6.65];
export const fingers=[
  ['Index',[
    [543,121.31,15.73,3.7,4.24],[551.6,120.8,15.28,3.47,3.86],
    [562.6,116.77,14.58,2.77,3.19],[572.7,113.93,13.46,1.91,1.96]]],
  ['Middle',[
    [544,118.56,8.22,3.44,4.26],[552.3,117.18,8.27,3.2,4.05],
    [564.2,114.93,8.63,2.8,3.31],[574.12,112.37,8.84,2.04,1.94]]],
  ['Ring',[
    [544,119.86,1.56,3.01,3.73],[551.4,119.15,1.71,2.8,3.54],
    [562.5,113.65,3.12,2.45,2.92],[570.85,110.46,4.65,1.89,1.82]]],
  ['Little',[
    [542,119.92,-4.31,2.33,3.28],[548.4,119.91,-3.99,2.34,3.19],
    [557.2,116.92,-2.93,1.99,2.43],[563.1,113.31,-1.13,1.63,1.62]]]
].map(([name,rows],i)=>{
  const b=(edges[i]+edges[i+1])/2,r=(edges[i]-edges[i+1])/2;
  const depth=[4.82,4.51,4.14,3.56][i];
  return {name,i,b,r,depth,pip:rows[1][0],dip:rows[2][0],tip:rows[3][0],
    rows:[[webY,knuckleX(b),b,r,depth],...rows]};
});

// A small fillet at each joint preserves the broken line of the drawing.
export function section(f,y){
  const rows=f.rows;
  let i=0;
  while(i<rows.length-2&&y>rows[i+1][0])i++;
  const a=rows[i],b=rows[i+1],dy=b[0]-a[0],t=(y-a[0])/dy;
  return a.map((x,k)=>{
    const d=b[k]-x;
    const before=i?(b[k]-rows[i-1][k])*dy/(b[0]-rows[i-1][0]):d;
    const after=i+2<rows.length?(rows[i+2][k]-x)*dy/(rows[i+2][0]-a[0]):d;
    return x+d*t+t*(1-t)*(.57*((1-t)*(before-d)-t*(after-d)));
  });
}
export const thumbRows=[
  [109.6,500,11.7,6,6.2],[108.35,506.8,14.54,7.36,6.62],
  [107.64,515.4,16.65,7.05,7.02],[108.01,521.4,18.97,6.12,6.82],
  [109.36,529.6,21.82,4.41,4.51],[109.83,535.4,23.58,3.69,3.14],
  [110.1,541.8,23.59,3.4,3.06],[110.3,547.65,23.14,3.02,2.83],
  [110.32,551.36,23.45,2.26,2.33],[110.34,552.77,23.97,1.22,1.45],
  [110.35,553.4,24.65,.01,.01]
];

export function handBones(s,wrist,add){
  const chain=(name,rows)=>{
    let parent=wrist;
    return rows.map(([x,y,z],i)=>parent=add(name+(i+1),parent,x,y,z));
  };
  const digits=fingers.map(f=>chain(f.name,[webY,f.pip,f.dip].map(y=>{
    const [,x,z]=section(f,y);return [x,y,z];
  })));
  const thumb=chain('Thumb',[thumbRows[1],thumbRows[4],thumbRows[6]]);
  return {digits,thumb};
}

const axis=new T.Vector3(),rot=new T.Quaternion();
export function poseHand(side,limb){
  const {s,digits,thumb}=side,{grip,fan}=limb;
  // Rotation about the palm's transverse axis folds the fingers. Fan them
  // only at the base joint so the distal joints follow the same plane.
  const spread=smoothstep(fan,.105,.96);
  const flex=grip*.82+.035*spread;
  for(const [i,digit] of digits.entries()){
    const curl=flex*(.94+i*.058);
    for(const [j,node] of digit.entries()){
      node.bone.quaternion.setFromAxisAngle(axis.set(-.132,0,-s*.99125),curl*[.54,.98,.48][j]);
    }
    rot.setFromAxisAngle(axis.set(-1,0,0),spread*[.092,.019,-.048,-.164][i]);
    digit[0].bone.quaternion.premultiply(rot);
  }
  thumb[0].bone.rotation.set(-.129*flex-.092*spread,0,-s*(.23*flex+.047*spread));
  thumb[1].bone.rotation.set(.056*flex-.105*spread,s*.14*flex,-s*.235*flex);
  thumb[2].bone.rotation.set(.19*flex,0,s*.055*flex);
}
