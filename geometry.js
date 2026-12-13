import * as T from 'three';
import {rig,forward} from './hair-rig.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TAU = 2*Math.PI, PI = Math.PI, {sin,cos,sqrt,abs,max,min,pow} = Math;
export const mix = (a,b,t)=>a+(b-a)*t;
export const clamp = (v,l=0,h=1)=>max(l,min(h,v));
export const sp = (a,k)=>Math.sign(a)*pow(abs(a),k);
export const smooth = x=>clamp(x)**2*(3-2*clamp(x));
export const V = (x,y,z)=>new T.Vector3(x,-y,z);
export const ink=0x25213f, thin=0x807288, skin=0xffdac4, white=0xfaeff4, shade=0xe2d5e2, gold=0xfac787,
  navy=0x414061, dark=0x302d4f, blue=0x6669a0, hair=0x6c69a3, hairDark=0x555684, hairDeep=0x42426a,
  pearl=0xfbddce, ribbon=0x204fb1;
const C = new Map();
export function rgb(c) {
  if(c?.isColor) return c;
  if(!C.has(c)) C.set(c,new T.Color(c));
  return C.get(c);
}
export const tint=(c,k)=>rgb(c).clone().multiplyScalar(k);
export const blend=(a,b,t)=>rgb(a).clone().lerp(rgb(b),clamp(t));
export const model=new T.Group(), lines=new T.Group();
const parts=new Map();
let section, binding, skinned;
export function group(name) {
  section=name;binding=null;
  skinned=/^0[1-4] /.test(name);
}
export function skinTo(part=null){binding=part;skinned=true}
function save(g,opts,tex=null) {
  const key=section+(tex?' / '+(opts.mapName||'face'):'');
  if(!parts.has(key)) parts.set(key,{all:[],edge:[],tex,skinned});
  const b=opts.capture||parts.get(key);
  if(skinned&&!opts.capture)rig.paint(g,binding);
  b.all.push(g);
  opts.base?.all.push(g);
  const width=opts.w??.82;
  // Thin, open cloth can turn either way. Offset both sides at folds, but
  // cull each shell toward its own surface so the fabric stays visible.
  if(width>0)for(const side of opts.sheet?[1,-1]:[1]){
    const hull=new T.BufferGeometry();
    const pos=g.attributes.position.clone(), n=g.attributes.normal;
    const hidden=opts.outlineScale&&new Uint8Array(pos.count);
    const tip=opts.pointed?new T.Vector3().fromBufferAttribute(pos,pos.count-1):null;
    for(let i=0;i<pos.count;i++) {
      const x=n.getX(i), y=n.getY(i), z=n.getZ(i);
      // Converge the inverted hull on the very same point as the hair.
      // A constant extrusion leaves two little prongs in profile.
      const t=tip?min(1,Math.hypot(pos.getX(i)-tip.x,pos.getY(i)-tip.y,pos.getZ(i)-tip.z)/(opts.tipLength??11*width)):1;
      const offset=side*width*t*(2-t)*(opts.outlineScale?.(i,-pos.getY(i))??1);
      if(hidden)hidden[i]=offset===0;
      pos.setXYZ(i,pos.getX(i)+x*offset,pos.getY(i)+y*offset,pos.getZ(i)+z*offset);
    }
    hull.setAttribute('position',pos);
    const indices=g.index.clone(), a=indices.array;
    // Invert winding explicitly: glTF has no BackSide material mode.
    if(side>0)for(let i=0;i<a.length;i+=3){
      const t=a[i];a[i]=a[i+2];a[i+2]=t;
    }
    // A zero-width shell is coplanar with the fill. Omit those triangles
    // instead of leaving a broken line at grazing angles.
    if(hidden){
      let count=0;
      for(let i=0;i<a.length;i+=3){
        if(hidden[a[i]]&&hidden[a[i+1]]&&hidden[a[i+2]])continue;
        a[count++]=a[i];a[count++]=a[i+1];a[count++]=a[i+2];
      }
      indices.array=a.slice(0,count);
      indices.count=count;
    }
    hull.setIndex(indices);
    if(skinned&&!opts.capture)for(const attr of ['skinIndex','skinWeight'])hull.setAttribute(attr,g.attributes[attr]);
    b.edge.push(hull);
    opts.base?.edge.push(hull);
  }
}
// Generate matching fill and inverted-hull shapes from the same sweep.
// Recomputing the shell for each pose keeps the ink on the silhouette.
export function shapes(names,draw){
  const base={all:[],edge:[]};
  draw(null,{base});
  for(const name of names){
    const posed={all:[],edge:[]};
    draw(name,{capture:posed});
    for(const key of ['all','edge'])base[key].forEach((g,i)=>{
      const p=g.attributes.position,d=posed[key][i].attributes.position;
      if(d.count!==p.count)throw Error('Mismatched shape '+name);
      for(let k=0;k<d.array.length;k++)d.array[k]-=p.array[k];
      d.name=name;
      g.morphTargetsRelative=true;
      (g.morphAttributes.position??=[]).push(d);
    });
  }
}
// Apply the posture after the procedural locks have finished computing
// their relative profile and mid-turn morphs in drawing coordinates.
function alignHead(geometry,name){
  if(!/^0[1-4] /.test(name))return geometry;
  const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++){
    const y=-p.getY(i),shift=forward(y);
    p.setZ(i,p.getZ(i)+shift);
    for(const m of geometry.morphAttributes.position||[]){
      m.setZ(i,m.getZ(i)+forward(y-m.getY(i))-shift);
    }
  }
  return geometry;
}
export function finish(){
  const lineMat=new T.MeshBasicMaterial({color:ink});
  lineMat.name='Contour';
  for(const [name,b] of parts) {
    const geom=alignHead(mergeGeometries(b.all),name);
    const label=(g,src)=>{
      g.morphTargetsRelative=src.morphTargetsRelative;
      g.morphAttributes.position?.forEach((a,i)=>a.name=src.morphAttributes.position[i].name);
    };
    label(geom,b.all[0]);
    const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,map:b.tex});
    mat.name=name;
    const Mesh=b.skinned?T.SkinnedMesh:T.Mesh;
    const mesh=new Mesh(geom,mat);
    mesh.name=name;model.add(mesh);
    if(b.edge.length){
      const edge=alignHead(mergeGeometries(b.edge),name);
      label(edge,b.edge[0]);
      const shell=new Mesh(edge,lineMat);
      shell.name=name+' / contour'; lines.add(shell);
    }
    b.all.length=0;b.edge.length=0;
  }
  parts.clear();
}
// The drawing's units are shared across elevations. Surface samples are (right, down, forward).
export function grid(n,m,fn,color,opts={}) {
  // End a pointed sweep with one shared apex and a triangle fan. Opposite
  // samples give the center even for tilted, flattened hair sections.
  const tip=opts.pointed?fn(.25,1):null;
  if(tip){
    const opposite=fn(.75,1);
    for(let k=0;k<3;k++)tip[k]=(tip[k]+opposite[k])*.5;
  }
  const N=(n+1)*m+(tip?1:n+1), p=new Float32Array(N*3), colors=new Float32Array(N*3), index=[],uv=new Float32Array(N*2);
  for(let j=0;j<=m;j++)for(let i=0;i<=(tip&&j===m?0:n);i++) {
    const u=i/n,v=j/m,k=j*(n+1)+i;
    const a=tip&&j===m?tip:fn(u,v), x=a[0], y=a[1], z=a[2];
    p[k*3]=x;p[k*3+1]=-y;p[k*3+2]=z;
    const c=rgb(typeof color==='function'?color(u,v,a):color);
    c.toArray(colors,3*k);
    if(opts.uv){const t=opts.uv(u,v,a);uv[2*k]=t[0];uv[2*k+1]=t[1]}
    if(j<m && i<n) {
      const a=k+1,b=k+n+1;
      if(tip&&j===m-1){
        if(opts.flip)index.push(k,a,N-1);
        else index.push(k,N-1,a);
      }else if(opts.flip)index.push(k,a,b,a,b+1,b);
      else index.push(k,b,a,a,b,b+1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(p,3));
  g.setAttribute('color',new T.BufferAttribute(colors,3));
  if(opts.uv)g.setAttribute('uv',new T.BufferAttribute(uv,2));
  g.setIndex(index);g.computeVertexNormals();
  const norm=g.attributes.normal, vec=new T.Vector3(), vec2=new T.Vector3();
  if(opts.loop)for(let j=0;j<=(tip?m-1:m);j++) {
    const k=j*(n+1);
    vec.fromBufferAttribute(norm,k).add(vec2.fromBufferAttribute(norm,k+n)).normalize();
    norm.setXYZ(k,...vec);norm.setXYZ(k+n,...vec);
  }
  // Bake broad cel bands so the exported mesh and browser use identical lighting.
  if(opts.lit!==false)for(let k=0;k<N;k++){
    const nx=norm.getX(k), ny=norm.getY(k),nz=norm.getZ(k);
    const key=.84*ny-.29*nx+.31*abs(nz);
    const level=.71+.245*smooth((key+.13)/.095)+.055*smooth((key-.06)/.6);
    const amt=opts.lit??1;
    colors[3*k]*=mix(1,level,amt);
    colors[3*k+1]*=mix(1,level,amt);
    colors[3*k+2]*=mix(1,.16+.84*level,amt);
  }
  save(g,opts,opts.tex);return g;
}
// Cubic sections permit asymmetrical silhouettes, bends and independent width / depth.
export function interp(rows,t) {
  const x=clamp(t)*(rows.length-1),i=min(rows.length-2,Math.floor(x)), f=x-i;
  const a=rows[max(0,i-1)], b=rows[i], c=rows[i+1], d=rows[min(rows.length-1,i+2)];
  return b.map((p,k)=>p+.5*f*((c[k]-a[k])+f*((2*a[k]-5*p+4*c[k]-d[k])+f*(3*(p-c[k])+d[k]-a[k]))));
}
export function table(rows,x) {
  let i=0;
  while(i<rows.length-2 && x>rows[i+1][0])i++;
  const a=rows[i], b=rows[i+1];
  const f=clamp((x-a[0])/(b[0]-a[0]));
  return a.map((p,k)=>mix(p,b[k],f));
}
// Row: y, half-width, half-depth, center depth, optional x.
export function loft(rows,color,opts={}) {
  const func=(u,v)=>{
    const [y,r,s,z,x=0]=interp(rows,v);
    const a=u*TAU;const k=opts.power??1;
    const p=[x+max(.005,r)*sp(sin(a),k),y,z+max(.005,s)*sp(cos(a),k)];
    return opts.form?opts.form(p,a,v):p;
  };
  grid(opts.n??44,opts.m??(rows.length-1)*4,func,color,{loop:true,...opts});
  return func;
}
export function ell(x,y,z,w,h,d,c,opts={}){
  return grid(opts.n??28,opts.m??16,(u,v)=>{
    let a=TAU*u,b=PI*(.0001+.9998*v);
    const p=[w*sin(a)*sin(b),-h*cos(b),d*cos(a)*sin(b)];
    if(opts.rot) {
      const [X,Y]=p;
      p[0]=X*cos(opts.rot)-Y*sin(opts.rot);p[1]=X*sin(opts.rot)+Y*cos(opts.rot);
    }
    const P=[x+p[0],y+p[1],z+p[2]];
    return opts.form?opts.form(P,a,v):P;
  },c,{loop:true,...opts});
}
export const sample=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n));
export function tube(points,r,color,opts={}) {
  const path=new T.CatmullRomCurve3(points.map(p=>V(...p)),opts.closed??false,'catmullrom',.46);
  const m=opts.m??max(10,points.length*3), n=opts.n??8;
  if(opts.aligned)path.getUtoTmapping=t=>t;
  const frames=path.computeFrenetFrames(m,!!opts.closed);
  const centers=sample(m,t=>path.getPointAt(t));
  const point=new T.Vector3();
  grid(n,m,(u,v)=>{
    const i=Math.round(m*v),radius=max(.006,typeof r==='function'?r(v):r);
    point.copy(centers[i]).addScaledVector(frames.normals[i],radius*cos(TAU*u)).addScaledVector(frames.binormals[i],radius*sin(TAU*u));
    return [point.x,-point.y,point.z];
  },color,{loop:true,w:0,lit:false,flip:true,...opts});
}
// Follow the exact boundary vertices, including the last span of a closed
// ruffle. Arc-length resampling can skip the tips of a narrow fold.
export function rim(count,at,r=.62,c=ink,closed=false) {
  const pts=sample(count,at);
  if(closed)pts.pop();
  tube(pts,r,c,{m:count,aligned:true,closed});
}
// Fit two columns to the sides of each tapered shadow. The hard cel break
// then bends with the ruffle instead of blurring across a whole grid cell.
export function frilled(at,folds,edge,shadow,loop=true) {
  const n=folds*16;
  const fabric=(u,v)=>{
    const i=Math.round(u*n), d=i%16-8;
    const half=.012+.18*(1-smooth(v*1.13));
    const x=abs(d)<=2?abs(d)*half/2:mix(half+.007,.5,(abs(d)-3)/5);
    return at((i-d+Math.sign(d)*x*16)/n,v);
  };
  grid(n,12,fabric,(u,v)=>{
    const valley=abs(Math.round(u*n)%16-8)<=2;
    return valley?blend(shadow,white,smooth((v-.69)/.23)):white;
  },{w:edge*.9,loop,sheet:true,lit:.22});
  rim(n,t=>fabric(t,1),edge,ink,loop);
}
export function stroke(points,r=.5,c=ink,opts={}){tube(points,t=>r*(.06+.94*pow(sin(PI*t),.52)),c,opts)}
// Swept flattened strand with a controllable broad axis. A row is [x,y,z,width,depth].
export function lock(rows,color,opts={}){
  const axis=opts.axis??[1,0,0], M=opts.m??(rows.length-1)*6;
  const cache=sample(M,t=>{
    const q=interp(rows,t), p=V(...q), tangent=V(...interp(rows,t+.0005)).sub(V(...interp(rows,t-.0005))).normalize();
    const side=V(...(typeof axis==='function'?axis(t):axis));
    const front=tangent.clone().cross(side).normalize();
    side.crossVectors(front,tangent).normalize();
    return {p,side,front,w:max(.01,q[3]),d:max(.01,q[4]??q[3])};
  });
  const surf=(u,v)=>{
    const {p,side,front,w,d}=cache[Math.round(clamp(v)*M)];
    const ang=TAU*u;
    const a=p.clone().addScaledVector(side,sin(ang)*w).addScaledVector(front,cos(ang)*d);
    const pt=[a.x,-a.y,a.z];
    return opts.form?opts.form(pt,ang,v):pt;
  };
  grid(opts.n??28,M,surf,color,{loop:true,...opts});
  return surf;
}
export function mirror(rows,s){return rows.map(([x,...rest])=>[s*x,...rest])}
export const both = f=>[-1,1].forEach(f);
