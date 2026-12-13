import * as T from 'three';
import {blend,skin,smooth} from './geometry.js';

const peach=0xf77e81;

export function blush(c,x,y,rx,ry,opacity,highlight=0,angle=-.09){
  c.save();
  c.translate(x,y);
  c.rotate(angle);
  c.scale(rx,ry);
  const wash=c.createRadialGradient(0,0,0,0,0,1);
  const hex='#'+peach.toString(16);
  wash.addColorStop(0,hex);
  wash.addColorStop(.35,hex+'c0');
  wash.addColorStop(.74,hex+'34');
  wash.addColorStop(1,hex+'00');
  c.globalAlpha=opacity;
  c.fillStyle=wash;
  c.fillRect(-1,-1,2,2);
  if(highlight){
    c.globalAlpha=highlight;
    c.fillStyle='#fff7ed';
    c.beginPath();
    c.ellipse(.025,-.095,.085,.073,0,0,Math.PI*2);
    c.fill();
  }
  c.restore();
}

// Unwrap by angle and height so the highlight follows the rounded shoulder.
export function shoulderPaint(){
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=768;
  const c=canvas.getContext('2d');
  c.scale(8,8);
  c.fillStyle='#'+skin.toString(16);
  c.fillRect(0,0,128,96);
  blush(c,21.6,252-224,20.5,13,.235,.83);
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=8;
  tex.name='Shoulder blush';
  return tex;
}

export function fingertip(distance){
  return blend(skin,peach,.34*smooth(1-distance/12));
}
