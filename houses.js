import * as T from './three.module.min.js';
import { playScene } from './scene-player.js?v=5';
import { RoundedBoxGeometry } from './rounded-box.js';
import { finish, glazing, treeCrown, groundShade } from './house-details.js?v=2';

import { furnish } from './living-area.js';
export const houseDuration=10;
const host=document.querySelector('[data-house]');
if(host){
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('webgl2',{alpha:true,antialias:true});
  if(context){
    const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});
    renderer.setSize(1000,900,false);
    const chalet=host.dataset.house==='chalet';
    playScene(host,canvas,house(renderer,chalet),houseDuration);
  }
}

export function house(renderer,chalet){
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(-8,8,7.2,-7.2,.1,65);
  const sun=new T.DirectionalLight(0xffe6c6,2.4);
  sun.position.set(-7,10,6);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-10,right:10,top:11,bottom:-9});
  sun.shadow.normalBias=.018;
  const sky=new T.HemisphereLight(0xe4f3ff,0xd3c2b8,1.8);
  scene.add(sun,sky);

  const metal=0x253343, wood=finish(0xb67545,'oak'), cedar=finish(0xd69b61,'oak');
  const white=finish(0xfff9ed),stone=finish(0xc0b9ab);
  const glass=glazing();
  const lantern=new T.MeshStandardMaterial({color:0xffe6aa});
  const wallLights=[];
  const cube=new T.BoxGeometry(), materials=new Map(), stages=[];
  function stage(time,y=0,duration=.72,inside=false){
    const g=new T.Group();
    g.position.y=y;
    scene.add(g);
    stages.push({g,time,duration,inside});
    return g;
  }
  // Coordinates use the bottom of each part relative to its supporting level.
  function part(g,color,x,y,z,w,h,d,geometry=cube){
    if(!materials.has(color)) materials.set(color,color.isMaterial?color:new T.MeshStandardMaterial({color}));
    const m=new T.Mesh(geometry,materials.get(color));
    m.position.set(x,y+h/2,z);
    m.scale.set(w,h,d);
    m.castShadow=m.receiveShadow=true;
    g.add(m);
    return m;
  }
  const clearPane=new T.MeshBasicMaterial({color:0x79a8bd,transparent:true,opacity:.23,depthWrite:false});
  function windowBay(g,x,y,z,w,h,n,side=false,clear=false){
    const frame=new T.Group();
    frame.position.set(x,y,z);
    if(side) frame.rotation.y=Math.PI/2;
    g.add(frame);
    if(clear){
      for(const sign of [-1,1]) part(frame,metal,sign*(w-.09)/2,0,0,.1,h,.19);
      part(frame,clearPane,0,0,.055,w-.1,h,.02).castShadow=false;
    }else{
      part(frame,metal,0,0,0,w,h,.12);
      part(frame,glass,0,.1,.07,w-.2,h-.2,.045);
    }
    for(let i=1;i<n;i++) part(frame,metal,w*(i/n-.5),0,.11,.07,h,.08);
    part(frame,metal,0,h*.76,.11,w,.045,.08);
    part(frame,metal,0,-.045,.06,w+.14,.06,.33);
    part(frame,metal,0,h,.06,w+.14,.055,.28);
  }
  const base=stage(-1,-.55);
  part(base,metal,0,0,0,12,.42,9.5);
  part(base,finish(0x739452,'grass',.04),0,.42,0,12,.13,9.5);
  groundShade(base,0,.56,0,16,12);
  const deck=stage(0);
  part(deck,stone,0,0,-.55,chalet?7.6:10,.42,6.6);
  for(let i=0;i<3;i++) part(deck,white,chalet?0:-.9,0,2.96+i*.4,2,.36-i*.12,.39);

  if(chalet){
    // Timber courses, glazed gable, pitched standing-seam roof and balcony.
    const pine=finish(0xc38652,'oak');
    const room=(time,duration=.55)=>stage(time,.42,duration,true);
    const floor=room(.59);
    for(let i=0;i<20;i++)
      part(floor,i%3?cedar:pine,0,0,-3.22+i*.244,6.12,.065,.24);
    // Raise all four timber walls together around the window openings.
    for(let i=0;i<16;i++){
      const rear=room(.57+i*.099,.32);
      rear.position.y+=i*.24;
      const timber=i%2?wood:pine;
      part(rear,timber,0,0,-3.4,6.4,.235,.18);
      part(rear,timber,-3.11,0,-.94,.18,.235,4.94);
      const shell=room(.57+i*.099,.32);
      shell.position.y+=i*.24;
      if(i<2 || i>=9){
        part(shell,timber,3.11,0,-.94,.18,.236,5.1);
        for(const sign of [-1,1]) part(shell,timber,sign*1.94,0,1.52,2.52,.236,.18);
      }else{
        part(shell,timber,3.11,0,-3.075,.18,.236,.83);
        part(shell,timber,3.11,0,1.215,.18,.236,.79);
        for(const sign of [-1,1]){
          part(shell,timber,sign*3.0375,0,1.52,.325,.236,.18);
          part(shell,timber,sign*.9525,0,1.52,.545,.236,.18);
        }
      }
      if(i>=10) part(shell,timber,0,0,1.52,1.36,.236,.18);
    }

    // Open oak staircase and a landing with a stairwell.
    for(let i=0;i<14;i++){
      const step=room(1.05+i*.112,.28);
      const z=1.02-i*.283,y=.064+i*.193;
      step.position.y+=y;
      part(step,wood,2.39,0,z,1.13,.14,.07);
      part(step,cedar,2.39,.14,z-.115,1.18,.053,.32);
      if(i%2===0) part(step,metal,1.86,.19,z-.07,.035,.79,.035);
    }
    const banister=room(2.56);
    part(banister,wood,1.86,2.20,-.86,.084,.085,4.55).rotation.x=.598;
    const ceiling=room(2.42,.44);
    ceiling.position.y+=2.76;
    part(ceiling,wood,-.66,0,-.94,4.93,.14,4.95);
    part(ceiling,wood,2.47,0,.62,1.33,.14,1.83);

    const fireplace=room(2.46,.75);
    const charcoal=0x323331;
    part(fireplace,stone,-.46,.06,-2.99,2.02,2.68,.64);
    part(fireplace,charcoal,-.46,.24,-2.64,1.48,1.03,.12);
    part(fireplace,stone,-.46,.06,-2.51,2.25,.18,.67);
    part(fireplace,wood,-.46,1.37,-2.6,2.23,.14,.45);
    for(let i=0;i<6;i++) part(fireplace,0x897364,-.46,1.53+i*.2,-2.66,2,.014,.036);
    const embers=new T.MeshBasicMaterial({color:0xff9a32});
    const flameShape=new T.ConeGeometry(.5,1,7);
    for(let i=0;i<9;i++){
      const flame=part(fireplace,i%2?embers:0xd6470a,-.98+.13*i,.34,-2.53,.22,.33+.24*Math.sin(i*2.7),.12,flameShape);
      flame.rotation.z=Math.sin(i)*.27;
    }
    part(fireplace,charcoal,-.46,.28,-2.45,1.35,.105,.23);
    for(let i=0;i<3;i++)
      part(fireplace,0x563225,-.85+i*.38,.37,-2.44,.43,.104,.14).rotation.z=.22*Math.cos(i*3);
    const fire=new T.PointLight(0xff7623,2.7,3.55);
    fire.position.set(-.46,.79,-2.12);
    fireplace.add(fire);

    const lounge=room(2.66,.68);
    const fabric=finish(0xf1dfbb), green=finish(0x285454);
    const padded=new RoundedBoxGeometry(1,1,1,3,.105);
    part(lounge,0x854632,-.96,.07,-.4,3.37,.026,2.81);
    part(lounge,0xc58a5b,-.96,.098,-.4,3.17,.012,2.61);
    part(lounge,0x994837,-.96,.112,-.4,3.03,.012,2.48);
    for(let i=0;i<5;i++)
      part(lounge,0xd79963,.38,.126,-1.34+i*.46,.17,.008,.17).rotation.y=.785;
    part(lounge,green,-2.39,.13,-.41,1.04,.33,2.83,padded);
    part(lounge,green,-2.83,.4,-.41,.25,.72,2.85,padded);
    for(let i=0;i<3;i++){
      part(lounge,green,-2.27,.45,-1.28+i*.87,.8,.178,.85,padded);
      part(lounge,green,-2.65,.58,-1.28+i*.87,.26,.56,.84,padded).rotation.z=.15;
    }
    for(const sign of [-1,1]){
      part(lounge,green,-2.37,.36,-.41+sign*1.32,1.08,.44,.2,padded);
      part(lounge,sign>0?fabric:0xe9a33f,-2.36,.62,-.41+sign*.94,.22,.51,.51,padded).rotation.z=.41;
    }
    const table=room(2.68);
    for(const x of [-1.17,-.55]) for(const z of [-.99,.11])
      part(table,metal,x,.12,z,.045,.41,.045);
    part(table,cedar,-.86,.52,-.44,.86,.102,1.47,padded);
    part(table,0x24414b,-.94,.63,-.17,.44,.051,.33).rotation.y=.2;
    part(table,fabric,-.94,.682,-.17,.41,.04,.32).rotation.y=-.12;
    part(table,white,-.69,.63,-.82,.16,.17,.16,new T.CylinderGeometry(.5,.4,1,16));

    const lamp=room(2.85);
    part(lamp,metal,-2.48,.06,-2.4,.41,.08,.41);
    part(lamp,metal,-2.48,.14,-2.4,.041,1.64,.041);
    part(lamp,new T.MeshBasicMaterial({color:0xffe6af}),-2.48,1.62,-2.4,.72,.48,.72,new T.CylinderGeometry(.34,.5,1,24));
    const bulb=new T.PointLight(0xffc77d,3,3.65);
    bulb.position.set(-2.39,1.57,-2.28);
    lamp.add(bulb);
    const front=room(1.88,.53);
    const ceilingLight=new T.PointLight(0xffc580,0,4.8);
    ceilingLight.position.set(-1.9,2.52,.48);
    front.add(ceilingLight);
    wallLights.push(ceilingLight);
    for(const x of [-2.74,-1.36,1.36,2.74])
      for(let j=-1;j<=1;j++)
        part(front,fabric,x+j*.065,.15,1.31+.035*(j%2),.074,2.31,.064);
    for(const x of [-2.05,2.05]) windowBay(front,x,.45,1.63,1.65,1.72,2,false,true);
    windowBay(front,3.21,.46,-.92,3.48,1.72,3,true,true);
    part(front,metal,0,0,1.66,1.38,2.49,.18);
    part(front,cedar,0,0,1.77,1.16,2.36,.1);
    part(front,glass,0,1,1.84,.77,1.12,.06);
    part(front,metal,.43,.84,1.86,.047,.36,.065);
    for(const x of [-3.15,3.15]) part(front,wood,x,0,1.6,.18,3.84,.2);
    const attic=stage(3.78,4.26);
    const triangle=new T.Shape();
    triangle.moveTo(-3.2,0);triangle.lineTo(3.2,0);triangle.lineTo(0,3.4);triangle.closePath();
    const gable=new T.ExtrudeGeometry(triangle,{depth:5.1,bevelEnabled:false});
    gable.translate(0,-.5,0);
    part(attic,cedar,0,0,-3.49,1,1,1,gable);
    const loft=stage(4.05,3.32);
    windowBay(loft,0,0,1.64,3.62,2.34,4);
    const slate=finish(0x46556a,'slate',.035);
    for(const sign of [-1,1]){
      const roof=stage(4.46+(sign+1)*.27,3.64);
      const slope=-sign*Math.atan(3.4/3.2);
      part(roof,slate,sign*1.9,1.9,-.63,5.55,.22,6.87).rotation.z=slope;
      part(roof,metal,sign*3.79,0,-.63,.18,.16,6.96);
      for(let j=0;j<10;j++)
        part(roof,wood,sign*3.43,.17,-3.74+j*.69,.69,.15,.13).rotation.z=slope;
      part(roof,wood,sign*1.9,1.82,2.81,5.63,.32,.14).rotation.z=slope;
    }
    const balcony=stage(5.32,.42);
    for(const x of [-2.84,2.84]) part(balcony,wood,x,0,2.38,.22,2.78,.22);
    part(balcony,wood,0,2.69,2.05,6.15,.22,1.4);
    const rail=stage(5.98,3.33);
    for(const sign of [-1,1]){
      for(let j=0;j<3;j++) part(rail,cedar,sign*2.97,0,1.87+j*.28,.13,.87,.11);
      part(rail,metal,sign*2.97,.87,2.12,.18,.1,1.2);
      for(let j=0;j<5;j++)
        part(rail,wood,sign*(1.9+j*.21),.05,2.8,.18,.3,.28);
    }
    for(let i=0;i<=18;i++) part(rail,cedar,-2.97+i*.33,0,2.64,.11,.87,.13);
    part(rail,metal,0,.87,2.64,6.15,.1,.18);
    const logs=stage(6.6,.42);
    const timber=new T.CylinderGeometry(.098,.099,.6,12);
    const end=new T.CylinderGeometry(.086,.086,.016,12);
    for(let i=0;i<4;i++) for(let j=0;j<7-i;j++){
      const z=-.55+i*.1+j*.2, y=.106+i*.178;
      part(logs,wood,3.52,y-.5,z,1,1,1,timber).rotation.z=Math.PI/2;
      part(logs,cedar,3.825,y-.5,z,1,1,1,end).rotation.z=Math.PI/2;
    }
    const chimney=stage(5.7,5.25);
    for(let i=0;i<8;i++) part(chimney,0x948e87,2.01,.22+i*.25,-2.32,.78,.024,.82);
    part(chimney,stone,2.01,0,-2.32,.76,2.22,.8);
    part(chimney,metal,2.01,2.2,-2.32,.93,.18,.99);
    for(const x of [1.73,2.29]) for(const z of [-2.57,-2.07])
      part(chimney,metal,x,2.36,z,.075,.28,.075);
    part(chimney,metal,2.01,2.64,-2.32,.91,.065,.98);
  }else{
    // Exposed structural frame, brick infill, offset upper storey and solar array.
    const columns=stage(.5,.42,1.1);
    for(const x of [-4.56,-1.85,0,4.56]) for(const z of [-3.34,1.68])
      part(columns,metal,x,0,z,.24,2.85,.24);
    part(columns,white,0,0,-3.35,9.2,2.85,.18);
    part(columns,white,-4.54,0,-.87,.18,2.85,5.08);
    furnish(stage(2.66,.42,.75,true),part,-2.23,-.88,true,0x964527);
    furnish(stage(2.66,.42,.75,true),part,2.23,-.88,false,0x394958);
    const downlight=new T.PointLight(0xffc689,0,4.8);
    downlight.position.set(2.26,2.41,-.43);
    scene.add(downlight);
    wallLights.push(downlight);
    const beam=stage(1.99,3.27);
    part(beam,white,0,0,-.62,10.05,.34,6.2);
    const lower=stage(1.85,.42,1.1);
    part(lower,white,-2.26,0,1.61,4.53,2.85,.13);
    part(lower,white,4.56,0,-.85,.16,.32,5);
    part(lower,white,4.56,2.44,-.85,.16,.41,5);
    for(const z of [-3.16,1.31]) part(lower,white,4.56,0,z,.16,2.85,z<0?.35:.65);
    windowBay(lower,2.32,0,1.72,4.32,2.71,4,false,true);
    windowBay(lower,4.61,.3,-1,3.98,2.14,3,true,true);
    part(lower,wood,-.91,0,1.71,1.52,2.64,.16);
    part(lower,metal,-.45,.78,1.84,.06,1.02,.08);
    const brick=[0xa75338,0xc67750,0x95442b,0xb65a39].map(c=>finish(c));
    for(let i=0;i<12;i++){
      const row=stage(1.84+i*.12,.42+i*.237,.24);
      part(row,stone,-3.25,0,1.86,2.58,.237,.45);
      for(let j=0;j<6+(i%2);j++){
        const left=Math.max(0,j-.5*(i%2)),right=Math.min(6,j+1-.5*(i%2));
        part(row,brick[(i*i+3*j+i)%4],-4.54+.215*(left+right),0,2.1,(right-left)*.43-.015,.22,.07);
      }
    }
    const upper=stage(3.38,3.61,1.15);
    part(upper,metal,-1.32,0,-.85,6.74,2.8,5.42);
    windowBay(upper,-.49,.14,1.91,4.74,2.56,4);
    windowBay(upper,2.08,.14,-.74,4.66,2.56,4,true);
    const fins=stage(4.04,3.61);
    for(let j=0;j<12;j++) part(fins,cedar,-4.55+j*.14,0,2,.075,2.8,.29);
    const roof=stage(4.56,6.41);
    part(roof,white,-1.32,0,-.71,7.36,.31,6.19);
    const pergola=stage(4.77,3.61);
    for(const z of [-2.85,1.8]) part(pergola,metal,4.56,0,z,.16,2.8,.16);
    part(pergola,metal,4.56,2.72,-.57,.18,.16,5.12);
    const slats=stage(5.42,6.48);
    for(let j=0;j<13;j++) part(slats,wood,3.49,0,-3+j*.42,2.53,.17,.19);
    const rail=stage(5.18,3.61);
    const terrace=stage(6.32,3.61);
    const linen=finish(0xe4d8c0);
    for(let j=0;j<13;j++) part(terrace,wood,2.16+j*.211,0,-.55,.202,.04,5.44);
    part(terrace,metal,3.25,.04,-1.98,1.96,.28,.84);
    part(terrace,linen,3.25,.32,-1.98,1.96,.18,.84);
    part(terrace,linen,3.25,.48,-2.33,1.96,.57,.17).rotation.x=-.14;
    for(const x of [2.55,3.95]) part(terrace,0x557973,x,.5,-2.12,.4,.4,.17).rotation.z=.22;
    part(terrace,metal,3.27,.04,-.46,.63,.4,.63);
    part(terrace,stone,3.27,.44,-.46,1.24,.07,.8);
    for(const z of [1.51,-2.7]){
      part(terrace,white,4.14,.04,z,.52,.54,.52);
      for(let j=0;j<17;j++){
        const a=j*2.4,r=.12+j*.009;
        const leaf=part(terrace,j%2?0x426646:0x688948,4.14+r*Math.cos(a),.48,z+r*Math.sin(a),.084,.72-.018*j,.064);
        leaf.rotation.set(Math.sin(a)*.64,0,-Math.cos(a)*.64);
      }
    }
    for(let i=0;i<12;i++) part(rail,metal,2.1+i*.25,0,2.23,.05,.97,.05);
    part(rail,metal,3.47,.96,2.23,2.86,.07,.07);
    part(rail,metal,4.85,.96,-.48,.07,.07,5.48);
    for(let i=0;i<20;i++) part(rail,metal,4.85,0,2.23-i*.28,.05,.97,.05);
    for(let i=0;i<4;i++){
      const panels=stage(5.8+i*.19,6.72);
      for(const z of [-1.89,.37]){
        part(panels,stone,-3.75+i*1.6,0,z,1.59,.12,2.23);
        part(panels,0x244168,-3.75+i*1.6,.12,z,1.52,.045,2.15);
        for(let j=-1;j<2;j++) part(panels,0x627899,-3.75+i*1.6,.165,z+j*.54,1.52,.012,.02);
      }
    }
  }

  // Combine structural outlines into one line mesh before scaling the stages.
  scene.updateMatrixWorld(true);
  const points=[];
  const vertex=new T.Vector3();
  const edges=new T.EdgesGeometry(cube).attributes.position;
  for(const {g,inside} of stages.slice(1)) if(!inside) g.traverse(m=>{
    if(!m.isMesh || m.geometry!==cube || Math.max(...m.scale.toArray())<1.2) return;
    for(let i=0;i<edges.count;i++){
      vertex.fromBufferAttribute(edges,i).applyMatrix4(m.matrixWorld);
      points.push(vertex.x,vertex.y,vertex.z);
    }
  });
  const plan=new T.BufferGeometry();
  plan.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const outline=new T.LineSegments(plan,new T.LineBasicMaterial({
    color:0x78dbff,transparent:true,opacity:.38,depthWrite:false
  }));
  scene.add(outline);
  const sphere=new T.IcosahedronGeometry(.5,1);
  const trees=chalet?[[-4.7,-2.5,5],[4.63,-2.7,4.6],[4.88,.5,3.54],[-4.75,2,2.7]]:
    [[-5.22,3.07,3.6],[5.16,3.04,2.9]];
  trees.forEach(([x,z,h],i)=>{
    const tree=stage(6.32+i*.24);
    part(tree,wood,x,0,z,.17,h*.52,.17);
    treeCrown(tree,x,z,h,chalet,i);
    groundShade(tree,x,.012,z,3.4,2.9);
  });
  const garden=stage(7.21);
  for(const sign of [-1,1]){
    const x=(chalet?0:-.9)+sign*1.19;
    part(garden,metal,x,0,3.06,.16,.56,.16);
    part(garden,lantern,x,.56,3.06,.16,.24,.16);
    part(garden,metal,x,.8,3.06,.21,.045,.21);
    const pathLight=new T.PointLight(0xffbe61,0,2.1);
    pathLight.position.set(x,.72,3.24);
    garden.add(pathLight);
  }
  for(const x of [-3.1,2.6]) {
    part(garden,stone,x,0,3.61,2.64,.32,.82);
    groundShade(garden,x,.014,3.61,4.6,2.3);
    for(let i=0;i<12;i++) part(garden,i%2?0x637e39:0x395c33,x-1.14+i*.207,.23,3.61,.45,.48+.24*Math.cos(i*4),.67,sphere);
    for(let i=0;i<26;i++) part(garden,i%3?0xffcf76:0xef6c65,x-1.19+i*.095,.56+.14*Math.sin(i*8),3.87,.095,.1,.095,sphere);
  }
  const warm=new T.PointLight(0xffaf54,0,5);
  warm.position.set(chalet?0:-.91,2.2,2.84);
  scene.add(warm);
  const porch=stage(6.72,.42);
  for(const x of chalet?[-.82,.82]:[-1.85,.012]){
    const z=chalet?1.77:1.9;
    part(porch,metal,x,1.54,z,.15,.48,.16);
    part(porch,lantern,x,1.6,z+.08,.098,.35,.035);
    const light=new T.PointLight(0xffbd70,0,2.5);
    light.position.set(x,1.83,z+.26);
    porch.add(light);
    wallLights.push(light);
  }
  function ease(t){
    const p=T.MathUtils.clamp(t,0,1);
    return p*p*(3-2*p);
  }
  return (t,transition,turn=0)=>{
    outline.visible=t<2.1;
    outline.material.opacity=.4*(1-ease((t-.8)/1.3));
    plan.setDrawRange(0,2*Math.floor(edges.count+points.length/6*ease(t/.94)));
    for(const {g,time,duration} of stages){
      g.visible=t>time;
      g.scale.y=ease((t-time)/duration);
    }
    const dusk=transition.sample(ease((t-7.75)/1.5));
    lantern.emissive.setRGB(2*dusk,1.2*dusk,.35*dusk);
    for(const light of wallLights) light.intensity=(light.distance>4?5:.92)*dusk;
    for(const child of garden.children) if(child.isPointLight) child.intensity=1.6*dusk;
    glass.uniforms.night.value=dusk;
    warm.intensity=4*dusk;
    sun.intensity=3.1-1.8*dusk;
    sky.intensity=1.95-.52*dusk;
    sky.color.setRGB(.8-.42*dusk,.9-.36*dusk,1);
    const orbit=ease(t/10);
    const angle=(chalet ? .85-.48*orbit : .19+.42*orbit)+turn;
    // Keep the side margins of the lot visible in the wide mobile banner.
    const canvas=renderer.domElement;
    const panoramic=canvas.clientWidth>canvas.clientHeight*1.45 && canvas.clientHeight>0;
    const width=panoramic?1280:1000, height=panoramic?640:900;
    if(canvas.width!==width || canvas.height!==height) renderer.setSize(width,height,false);
    camera.right=camera.top*width/height;
    camera.left=-camera.right;
    camera.updateProjectionMatrix();
    camera.position.set(20*Math.sin(angle),17-7*orbit,20*Math.cos(angle));
    camera.lookAt(0,2.98,0);
    renderer.render(scene,camera);
  };
}
