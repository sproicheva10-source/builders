import * as T from './three.module.min.js';
import { RoundedBoxGeometry } from './rounded-box.js';

export function kitchen(renderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-5,5,4.5,-4.5,.1,60);
  scene.add(new T.HemisphereLight(0xfffaff,0xffdcca,1.65));
  const sun = new T.DirectionalLight(0xfff1dc,2.25);
  sun.position.set(6,10,5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024,1024);
  sun.shadow.normalBias = .018;
  Object.assign(sun.shadow.camera,{left:-6,right:6,top:7,bottom:-5});
  scene.add(sun);

  const oak=0xb87847, honey=0xe6ac69, green=0x235b56, ink=0x17232b,
        ivory=0xfff6df, brass=0xe9a64c, clay=0xc25a33;
  const stages=[], materials=new Map();
  function stage(start,x,y,z,drop=.65,slide=0) {
    const group=new T.Group();
    scene.add(group);
    stages.push({group,start,x,y,z,drop,slide});
    return group;
  }
  function mesh(parent,geometry,color,x,y,z) {
    if (!materials.has(color)) materials.set(color,new T.MeshStandardMaterial({color}));
    const m=new T.Mesh(geometry,materials.get(color));
    m.position.set(x,y,z);
    m.castShadow=m.receiveShadow=true;
    parent.add(m);
    return m;
  }
  function box(p,c,x,y,z,w,h,d,r=0) {
    return mesh(p,r ? new RoundedBoxGeometry(w,h,d,2,r) : new T.BoxGeometry(w,h,d),c,x,y,z);
  }
  function round(p,c,x,y,z,r,h,base=r) {
    return mesh(p,new T.CylinderGeometry(r,base,h,32),c,x,y,z);
  }
  function ball(p,c,x,y,z,r) {
    return mesh(p,new T.SphereGeometry(r,20,14),c,x,y,z);
  }
  function plant(p,x,y,z,s) {
    round(p,clay,x,y+.17*s,z,.22*s,.34*s,.16*s);
    round(p,0x563928,x,y+.34*s,z,.19*s,.01);
    for(let i=0;i<13;i++) {
      const a=i*2.4, radius=(.1+i*.019)*s;
      const leaf=ball(p,[0x34754a,0x76993d,0x225838][i%3],
        x+Math.sin(a)*radius,y+(.97-i*.036)*s,z+Math.cos(a)*radius,.1*s);
      leaf.scale.set(1,3.8,.52);
      leaf.rotation.order='YXZ';
      leaf.rotation.set(.24+i*.085,a,0);
    }
  }

  // Open corner with a recessed window and individual oak floorboards.
  box(scene,ink,0,-.21,0,7.15,.35,5.75,.09);
  box(scene,oak,0,-.065,0,7.08,.12,5.68,.04);
  box(scene,ivory,0,2.25,-2.72,7,4.5,.16);
  for(const [y,z,h,d] of [[.65,0,1.3,5.6],[4.2,0,.6,5.6],[2.6,-2,2.6,1.6],[2.6,2.4,2.6,.8]])
    box(scene,0xebe3d0,-3.42,y,z,.16,h,d);
  box(scene,0xa7dded,-3.47,2.6,.4,.04,2.6,3.2).material.emissive.setHex(0x447080);
  for(const z of [-1.2,.4,2]) box(scene,ink,-3.37,2.6,z,.16,2.65,.07);
  for(const y of [1.32,3.18,3.9]) box(scene,ink,-3.37,y,.4,.16,.07,3.25);
  box(scene,honey,-3.3,1.29,.4,.51,.09,3.52,.025);
  for(let i=0;i<16;i++) {
    const row=stage(.06*i,0,.035,-2.625+i*.35,.25,.5);
    for(let x=-3.5;x<3.49;) {
      const w=Math.min(3.5-x,x===-3.5 ? 1+i%3*.65 : 2.45);
      box(row,[0xd6a16c,0xe2af7b,0xca905b,0xe7bd8e][(i+Math.round(x+4))%4],x+w/2,0,0,w-.009,.07,.344);
      x+=w;
    }
  }

  // Tall pantry, oven, drawers, tiled backsplash and open shelving.
  const tall=stage(1.3,-2.61,0,-2.03);
  box(tall,oak,0,2.07,0,1.4,4,1.21,.035);
  for(const y of [.72,3.42]) box(tall,honey,0,y,.62,1.36,1.26,.08,.02);
  box(tall,ink,0,2.07,.63,1.36,1.39,.11,.04);
  box(tall,0x354455,0,1.97,.7,1.12,.84,.025,.02);
  box(tall,brass,0,2.43,.77,1.1,.055,.09);
  for(const x of [-.42,.42]) round(tall,brass,x,2.61,.71,.07,.08).rotation.x=Math.PI/2;
  for(let i=0;i<5;i++){
    const unit=stage(1.55+i*.19,-1.34+i*1.065,0,-2.04,.45);
    box(unit,ink,0,.2,0,1.065,.26,1);
    for(let j=0;j<3;j++){
      box(unit,green,0,.52+j*.43,0,1.05,.414,1.16,.018);
      box(unit,brass,0,.63+j*.43,.61,.41,.035,.055);
    }
    for(let j=0;j<4;j++) for(const dx of [-.266,.266])
      box(unit,0xc0d4c9,dx,1.89+j*.27,-.55,.521,.26,.055);
    if(i<3){
      const upper=stage(3+i*.2,-1.34+i*1.065,3.43,-2.2);
      box(upper,green,0,0,0,1.05,1.28,.86,.025);
      box(upper,brass,.39,-.44,.45,.04,.22,.06);
    }
  }
  const counter=stage(2.62,.8,1.66,-2.02);
  box(counter,ivory,0,0,0,5.34,.14,1.26,.03);
  box(counter,ink,-1.05,.08,0,1.58,.04,.86,.02);
  for(const x of [-1.42,-.68]) for(const z of [-.2,.2])
    round(counter,0x49535a,x,.105,z,.168,.012);
  for(let i=0;i<2;i++){
    const shelf=stage(3.6+i*.24,2.36,2.65+i*.78,-2.33);
    box(shelf,oak,0,0,0,2.12,.09,.6,.025);
    for(let j=0;j<3;j++){
      const x=-.74+j*.37,h=.31+.08*((j+i)%3);
      round(shelf,i?ivory:clay,x,h/2+.05,0,.145,h);
      round(shelf,honey,x,h+.065,0,.155,.05);
    }
    if(i) plant(shelf,.62,.05,0,.68);
  }

  const island=stage(4.16,.25,0,.59,.65,1.45);
  box(island,green,0,.88,0,3.82,1.62,1.32,.04);
  for(let i=0;i<32;i++) box(island,oak,-1.84+i*.119,.9,.67,.085,1.55,.08,.018);
  const slab=stage(4.84,.25,1.76,.75);
  box(slab,ivory,0,0,0,4.22,.19,1.86,.045);
  box(slab,ink,.86,.1,-.22,1.23,.026,.81,.012);
  round(slab,brass,.86,.46,-.72,.045,.72);
  box(slab,brass,.86,.8,-.52,.09,.09,.48,.04);
  round(slab,brass,.86,.74,-.32,.045,.18);
  for(let i=0;i<3;i++){
    const stool=stage(5.45+i*.22,-1.1+i*1.36,0,2.03,.12,.92);
    for(const x of [-.25,.25]) for(const z of [-.25,.25])
      round(stool,ink,x,.61,z,.039,1.08).rotation.set(-z*.42,0,x*.42);
    round(stool,honey,0,1.17,0,.45,.14);
    round(stool,0xe29a37,0,1.26,0,.42,.09,.44);
    mesh(stool, new T.TorusGeometry(.37,.023,8,32),brass,0,.46,0).rotation.x=Math.PI/2;
  }
  plant(stage(6.05,-2.52,.07,1.9),0,0,0,1.45);
  plant(stage(6.25,2.65,1.73,-2),0,0,0,.95);
  const fruit=stage(6.46,-.85,1.85,.78);
  round(fruit,clay,0,.12,0,.42,.22,.22);
  for(let i=0;i<6;i++) ball(fruit,i%2?0xffbd19:0xe75a18,.23*Math.sin(i*1.26),i===5?.42:.26,.19*Math.cos(i*1.26),.145);
  const lights=[];
  for(const x of [-.93,.25,1.43]){
    const lamp=stage(6.98+x*.16,x,3.55,.68,1.1);
    round(lamp,ink,0,.73,0,.017,1.15);
    round(lamp,brass,0,.26,0,.083,.24);
    round(lamp,ink,0,0,0,.115,.39,.45);
    round(lamp,brass,0,-.19,0,.45,.045);
    const bulb=ball(lamp,0xffe6a3,0,-.19,0,.14);
    const light=new T.PointLight(0xffae51,0,3.5);
    light.position.y=-.4;
    lamp.add(light);
    lights.push({bulb,light});
  }

  const duration=10;
  function ease(t) {
    const p=T.MathUtils.clamp(t,0,1);
    return p*p*(3-2*p);
  }
  function draw(t) {
    for(const {group,start,x,y,z,drop,slide} of stages) {
      const remaining=1-ease((t-start)/.65);
      group.visible=remaining<1;
      group.position.set(x,y+drop*remaining,z+slide*remaining);
    }
    const glow=ease((t-8)/1.2);
    for(const {light,bulb} of lights){
      light.intensity=4*glow;
      bulb.material.emissive.setRGB(glow,glow*.78,glow*.42);
    }
    sun.intensity=2.25-1.1*glow;
    const angle=.8-.31*ease(t/duration);
    camera.position.set(16*Math.sin(angle),13-3*ease(t/duration),16*Math.cos(angle));
    camera.lookAt(0,1.92,0);
    renderer.render(scene,camera);
  }
  return draw;
}
