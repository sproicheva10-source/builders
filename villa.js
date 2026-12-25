import * as T from './three.module.min.js';
import { finish as surface, gardenTree, groundShade } from './house-details.js?v=3';
import { furnish } from './living-area.js';
import { daylight } from './daylight.js';

const duration=12;

const host = document.querySelector('.villa');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const lighting = host.querySelector('.lighting');
const transition=daylight();
let turn = 0, targetTurn = 0;
let visible = false;
let draw, frame, last, elapsed = 0;
let unavailable = false;

function build(renderer) {
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-9, 9, 7, -7, .1, 80);
  const sun = new T.DirectionalLight(0xffefd7, 2.45);
  sun.position.set(-7, 14, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {left:-10, right:10, top:10, bottom:-10, far:40});
  sun.shadow.normalBias = .025;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const sky = new T.HemisphereLight(0xe4efff, 0xc2b5ae, 1.94);
  const rim = new T.DirectionalLight(0x71bcff, 0);
  rim.position.set(6, 3, -9);
  scene.add(sun, sky, rim);
  const dusk = {value:0}, clock = {value:0};

  const cube = new T.BoxGeometry();
  const materials = new Map();
  const stages = [];
  // Each assembly rises from its own bearing level.
  function stage(start, level, duration = .8) {
    const group = new T.Group();
    group.position.y = level;
    scene.add(group);
    stages.push({group, start, duration});
    return group;
  }
  function box(group, color, x, y, z, w, h, d, geometry = cube) {
    if (!materials.has(color)) materials.set(color,
      color.isMaterial ? color : new T.MeshStandardMaterial({color}));
    const mesh = new T.Mesh(geometry, materials.get(color));
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y + h/2, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  const ivory = surface(0xfffcf6), stone = surface(0xc1bcb3), metal = 0x233141;
  const oak = surface(0xb87544,'oak'), cedar = surface(0xdd995d,'oak');
  const rail = new T.MeshBasicMaterial({color:0x9beaff, transparent:true, opacity:.28, depthWrite:false});
  const light = new T.MeshBasicMaterial({color:0xffdc94});
  const site = stage(-1, -.65);
  box(site, metal, 0, 0, 0, 14, .48, 11);
  const lawn = box(site, surface(0x779c58,'grass',.04), 0, .48, 0, 14, .17, 11);
  groundShade(site,0,.66,0,18,14);
  const deck = stage(-.3, 0);
  box(deck, stone, 0, 0, -.95, 11.6, .32, 7);
  box(deck, ivory, 0, .32, -.95, 11.7, .08, 7.1);
  for (let i=0; i<3; i++)
    box(deck, ivory, 2.74, 0, 2.75+i*.38, 1.94, .3-i*.1, .37);
  const pool = stage(.1, 0);
  box(pool, ivory, -2.05, 0, 3.89, 7.45, .16, 2.55);
  const water = new T.ShaderMaterial({
    uniforms:{clock, dusk},
    vertexShader:`
      varying vec2 vUv;
      void main(){
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader:`
      varying vec2 vUv;
      uniform float clock, dusk;
      void main(){
        vec2 p = vUv * vec2(36.,11.);
        for(int i=1;i<=3;i++){
          float n = float(i);
          p += .65/n * sin(n*p.yx + clock*.85 + p*.72);
        }
        float ripple = abs(sin(p.x) + cos(p.y));
        float glint = pow(1.-min(ripple,1.), 5.);
        vec2 edge = min(vUv,1.-vUv)*vec2(3.2,1.);
        float glow = exp(-12.*min(edge.x,edge.y));
        vec2 tiles=fract(vUv*vec2(48.,16.)+.08*sin(p));
        float grout=smoothstep(.01,.08,min(tiles.x,tiles.y));
        vec3 blue=mix(vec3(.012,.39,.45),vec3(.003,.12,.24),dusk);
        float lamps=pow(max(0.,cos(vUv.x*25.13)),5.)*exp(-5.*vUv.y);
        float reflection=smoothstep(.5,.93,vUv.y+.035*sin(p.x*3.));
        vec3 surface=blue*(.88+.12*grout)+vec3(.09,.47,.58)*(.36*glow+.32*glint+lamps*dusk);
        surface=mix(surface,vec3(.12,.22,.28)+dusk*vec3(.41,.19,.04)*glint,.52*reflection);
        gl_FragColor=vec4(surface,1.);
        #include <colorspace_fragment>
      }`
  });
  box(pool, water, -2.05, .16, 3.96, 7.21, .055, 2.47);
  box(pool, water, -2.05, 0, 5.19, 7.21, .2, .03);

  // Transparent façades reveal furnished rooms when the interior lights turn on.
  // Keep the furnished rooms visible behind a view-dependent sky reflection.
  const glass = new T.ShaderMaterial({
    transparent:true, depthWrite:false, uniforms:{dusk},
    vertexShader:`
      varying vec3 reflected,world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        reflected=reflect(vec3(0.,0.,-1.),normalize(normalMatrix*normal))*mat3(viewMatrix);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 reflected,world;
      uniform float dusk;
      void main(){
        float s=world.x+world.z+reflected.x*2.;
        float h=world.y*.13+reflected.y*.36+.052*sin(3.*s)+.027*sin(13.*s);
        vec3 sky=mix(vec3(.024,.073,.081),vec3(.27,.5,.68),smoothstep(.11,.29,h));
        float strength=.48+.22*abs(reflected.x);
        gl_FragColor=vec4(sky*(.53+.22*h)*(1.-.6*dusk),strength-.32*dusk);
        #include <colorspace_fragment>
      }`
  });
  const plaster = new T.MeshStandardMaterial({color:0xead8bb, emissive:0xffae56});
  const linen = new T.MeshStandardMaterial({color:0xffead1, emissive:0xffcb87});
  const lamp = new T.SphereGeometry(.14, 16, 12);
  function interior(group, upstairs) {
    box(group, plaster, -.6, 0, -3.68, 8.5, 2.64, .1);
    box(group, plaster, .6, 0, -1.2, .14, 2.64, 4.9);
    if(!upstairs){
      furnish(group,box,-2.36,-1.15,false,0x296260);
      furnish(group,box,2.88,-1.15,true,0x366978);
      return;
    }
    box(group, oak, -2.2, 0, -.99, 5.3, .04, 5.05);
    box(group, metal, -2.3, .07, -.76, 3.4, .26, 1.45);
    box(group, linen, -2.3, .33, -.76, 3.4, .26, 1.46);
    box(group, linen, -2.3, .56, -1.39, 3.4, .48, .3);
    for (const x of [-3.6,-1.1])
      box(group, upstairs ? oak : 0x304450, x, .59, -1.08, .55, .4, .2);
    for (let i=0; i<3; i++) {
      const x = -2.9+i*.54, y = 1.77 + (i%2)*.28;
      box(group, metal, x, y, .43, .02, 2.64-y, .02);
      box(group, light, x, y-.14, .43, 1, 1, 1, lamp);
    }
    for (const x of [-4.7, .14])
      for (let i=0; i<5; i++)
        box(group, linen, x+i*.095, 0, 1.14+i%2*.08, .098, 2.64, .1);
  }

  function glazing(group, x, z, count, side = false) {
    const wall = new T.Group();
    wall.position.set(x, 0, z);
    if (side) wall.rotation.y = Math.PI/2;
    group.add(wall);
    box(wall, glass, count*.55, 0, 0, count*1.1, 2.64, .03).castShadow = false;
    for (const y of [0,2.55]) box(wall, metal, count*.55, y, 0, count*1.1, .09, .12);
    for (let i=0; i<count; i++) {
      const pane = i*1.1+.55;
      box(wall, metal, i*1.1, 0, 0, .055, 2.64, .11);
      if(!side) box(wall, light, pane, 2.46, .11, .65, .025, .02);
    }
  }
  function slats(group, x, z, n) {
    box(group, 0x57392c, x+n*.09, 0, z, n*.18, 2.64, .26);
    for (let i=0; i<n; i++)
      box(group, i%3 ? oak : cedar, x+.09+i*.18, 0, z+.18, .106, 2.64, .15);
  }
  function slab(start, level, x, z, w, d) {
    const g = stage(start, level, .55);
    box(g, metal, x, 0, z, w-.18, .12, d-.18);
    box(g, ivory, x, .12, z, w, .4, d);
    box(g, light, x, .07, z+d/2-.08, w-.3, .035, .02);
  }
  for (let floor=0; floor<2; floor++) {
    const t = floor*2.8, y = .4+floor*3.16;
    const frame = stage(t, y);
    const right = floor ? 3.7 : 5;
    for (const x of [-5, -.8, right])
      for (const z of [-3.88, 1.38]) box(frame, ivory, x, 0, z, .29, 2.64, .29);
    box(frame, stone, (right-5)/2, 0, -3.9, right+5, 2.64, .22);
    box(frame, ivory, -5, 0, -.95, .28, 2.64, 5.85);
    const walls = stage(t+.52, y,.65);
    interior(stage(t+1.55, y), floor);
    glazing(walls, -4.85, 1.48, floor ? 6 : 5);
    glazing(walls, right+.1, 1.53, 5, true);
    if (!floor) {
      slats(walls, .65, 1.42, 9);
      box(walls, metal, 3, 0, 1.43, 1.46, 2.64, .24);
      box(walls, light, 3.47, .62, 1.58, .04, 1.26, .06);
      box(walls, metal, 4.93, 0, 1.58, 2.42, 2.64, .18);
      for (let j=0;j<10;j++) box(walls, 0x49515b,4.93,.23*j,1.7,2.27,.21,.08);
      box(walls, ivory, 5.58, 0, -.99, 1.02, 2.64, 5.13);
      for(let j=0;j<13;j++)
        box(walls,j%3?oak:cedar,6.105,0,1.42-j*.16,.08,2.64,.095);
      box(walls,metal,6.11,.86,-1.81,.06,1.22,1.86);
      box(walls,glass,6.16,.93,-1.81,.04,1.08,1.72).castShadow=false;
      box(walls,metal,6.2,.92,-1.81,.07,1.12,.055);
      box(walls, ivory, 5.86, 2.64, -.6, .69, .52, 6.7);
    } else {
      slats(walls, 1.75, 1.44, 12);
      box(walls, ivory, -5, 0, 2.26, .28, 2.64, .86);
    }
    slab(t+1.52, y+2.64, floor ? -.52 : 0, -.8, floor ? 10.36 : 11.5, 7.1);
  }
  const terrace = stage(5, 3.56);
  for (let i=0; i<8; i++)
    box(terrace, rail, -4.16+i*1.13, 0, 2.59, 1.11, .88, .04).castShadow = false;
  box(terrace, metal, -.2, .88, 2.59, 9.02, .04, .05);
  for(let i=0;i<4;i++)
    box(terrace,rail,5.55,0,1.99-i*1.12,.04,.88,1.1).castShadow=false;
  box(terrace,metal,5.55,.88,.31,.05,.04,4.48);
  box(terrace,rail,4.93,0,2.59,1.22,.88,.04).castShadow=false;
  box(terrace,metal,4.93,.88,2.59,1.25,.04,.05);
  for(let i=0;i<13;i++)
    box(terrace,i%3?oak:cedar,4.69,.005,2.46-i*.355,1.68,.04,.345);
  box(terrace, ivory, 4.95, 0, -2.95, .22, 2.64, 2.1);
  const canopy = stage(5.35, 6.2);
  for (let i=0; i<12; i++)
    box(canopy, oak, 4.97, 0, -3.82+i*.55, 1.45, .15, .12);
  box(canopy, metal, 5.65, 0, -.8, .12, .18, 6.3);

  const roof = stage(5.1, 6.72);
  box(roof, 0xd1d2ce, -.52, 0, -.8, 9.94, .025, 6.68);
  for (const z of [-4.18, 2.58]) box(roof, ivory, -.52, 0, z, 10, .15, .12);
  for (const x of [-5.55, 4.51]) box(roof, ivory, x, 0, -.8, .12, .15, 6.88);
  for (let i=0; i<5; i++) {
    for (let j=0; j<2; j++) {
      const x = -4.25 + i*1.14, z = -2.54 + j*1.92;
      box(roof, metal, x, .03, z, 1.09, .12, 1.84);
      for (let k=0; k<6; k++)
        box(roof, 0x29496c, x, .15, z-.75+k*.3, 1.03, .012, .277);
    }
  }
  box(roof, ivory, 2.92, .025, -2.34, 1.46, .54, 1.18);
  box(roof, metal, 2.92, .565, -2.34, 1.55, .1, 1.26);

  const foliage = new T.IcosahedronGeometry(.5, 1);
  const garden = stage(5.65, 0, 1.1);
  // Rounded crowns overhang the garden edge, clear of the roof and walls.
  gardenTree(garden,-6.59,-5.12,5.65,1.15,21);
  gardenTree(garden,-6.68,.56,3.42,.88,39);
  gardenTree(garden,6.65,-5.18,4.55,1.19,47);
  gardenTree(garden,6.67,-1.55,2.14,.47,54);
  for (let i=0; i<12; i++){
    box(garden, i%2 ? 0x45723d : 0x759645, 6.36, 0, -.2+i*.23, .79, .63+.24*Math.cos(i*2), .58, foliage);
    box(garden,i%2?0xffbc53:0xffe6c1,6.6,.48+.14*Math.cos(i*2),-.2+i*.23,.11,.13,.12,foliage);
  }
  for (let i=0; i<4; i++)
    box(garden, stone, 2.74, 0, 3.85+i*.44, 1.64, .06, .36);

  // Terrace furniture and a pleated parasol.
  const patio = stage(5.88,3.56);
  box(patio,oak,-3.6,.1,2.04,1.8,.12,.63);
  box(patio,linen,-3.6,.22,2.04,1.75,.12,.61);
  box(patio,linen,-4.29,.33,2.04,.55,.13,.61).rotation.z = -.55;
  for (const x of [-4.3,-2.9]) box(patio,metal,x,0,2.04,.06,.12,.52);
  box(patio,metal,-2.58,0,2.34,.04,1.87,.04);
  box(patio,0xe5ab56,-2.58,1.76,2.34,1,.42,1,new T.ConeGeometry(.93,1,10));
  for (const x of [2.4,3.2,4]) {
    box(patio,metal,x,0,2.15,.72,.36,.53);
    for (let i=-2;i<=2;i++)
      box(patio,0x68a552,x+i*.105,.31,2.15,.18,.54-Math.abs(i)*.08,.22,foliage).rotation.z = -i*.31;
  }

  const car = stage(6.32,.08);
  car.position.set(4.98,.08,3.8);
  car.rotation.y = -.13;
  groundShade(car,0,.012,0,3.2,5.1);
  box(deck,stone,4.99,0,4.04,2.41,.08,2.91);
  const paint = new T.MeshStandardMaterial({color:0xd9edff,roughness:.24,metalness:.15,emissive:0x111921});
  const tint = new T.MeshStandardMaterial({color:0x10233d,roughness:.14});
  const led = new T.MeshBasicMaterial({color:0xc2faff});
  const trim = 0x101825;
  // Join transverse sections from the rear bumper to the nose.
  function shell(material, base, sections) {
    const points = [], indices = [];
    for (const [z,w,h,top] of sections) {
      const start = points.length/3;
      const shoulder = base + (h-base)*.72;
      for (const [x,y] of [[-.94*w,base],[.94*w,base],[w,shoulder],
        [top,h-.025],[0,h],[-top,h-.025],[-w,shoulder]]) points.push(x,y,z);
      if (!start) continue;
      for (let i=0;i<7;i++) {
        const a = start+i, b = start+(i+1)%7;
        indices.push(a-7,b-7,a,a,b-7,b);
      }
    }
    const end = points.length/3-7;
    for (let i=1;i<6;i++) indices.push(0,i+1,i,end,end+i,end+i+1);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new T.Mesh(geometry,material);
    mesh.castShadow = mesh.receiveShadow = true;
    car.add(mesh);
  }
  shell(paint,.14,[[-1.71,.69,.66,.63],[-1.48,.78,.76,.69],[-1,.81,.8,.69],
    [0,.78,.71,.67],[1.04,.82,.72,.69],[1.55,.76,.56,.68],[1.73,.67,.47,.59]]);
  shell(tint,.65,[[-1.38,.64,.76,.53],[-.65,.69,1.12,.51],[-.17,.69,1.16,.52],
    [.22,.68,1.11,.49],[.91,.65,.71,.59]]);
  const tire = new T.CylinderGeometry(.5,.5,1,24).rotateZ(Math.PI/2);
  const alloy = new T.MeshBasicMaterial({color:0xb6c9dc});
  box(car,trim,0,.26,1.735,1.29,.19,.025);
  box(car,led,0,.411,1.751,1.22,.024,.016);
  box(car,trim,0,.115,1.65,1.38,.065,.22);
  box(car,paint,0,1.145,-.31,1.05,.034,.65);
  for(const z of [-.65,.025]) box(car,trim,0,1.127,z,1.06,.04,.035);
  for (const side of [-1,1]) {
    box(car,led,side*.5,.34,1.75,.25,.044,.02);
    box(car,trim,side*.77,.77,.53,.23,.09,.16);
    box(car,trim,side*.76,.14,0,.065,.085,1.64);
    box(car,paint,side*.69,.69,-.27,.048,.045,1.75);
    box(car,trim,side*.608,.76,-.28,.054,.4,.06).rotation.z=side*.38;
    for (const z of [-1.06,1.08]) {
      box(car,0x090d14,side*.76,0,z,.22,.59,.59,tire);
      box(car,alloy,side*.87,.083,z,.025,.424,.424,tire);
      box(car,trim,side*.89,.11,z,.02,.37,.37,tire);
      for (let i=0;i<3;i++)
        box(car,alloy,side*.91,.276,z,.02,.038,.37).rotation.x=i*Math.PI/3;
    }
  }

  // Batch the future structural edges into one drawing in world coordinates.
  scene.updateMatrixWorld();
  const edges = new T.EdgesGeometry(cube);
  const positions = [], vertex = new T.Vector3();
  for (const {group} of stages) group.traverse(mesh => {
    if (mesh.geometry !== cube || mesh.material === light) return;
    const {x,y,z} = mesh.scale;
    if (Math.max(x,y,z)<2 || (Math.min(x,z)<.14 && y<2)) return;
    for (let i=0; i<edges.attributes.position.count; i++) {
      vertex.fromBufferAttribute(edges.attributes.position,i).applyMatrix4(mesh.matrixWorld);
      positions.push(vertex.x,vertex.y,vertex.z);
    }
  });
  edges.dispose();
  const lines = new T.BufferGeometry();
  lines.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const scan = {value:0};
  const plan = new T.LineSegments(lines, new T.ShaderMaterial({
    uniforms:{scan}, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      varying float height;
      void main(){
        height = position.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying float height;
      uniform float scan;
      void main(){
        float distanceAbove = height-scan;
        float beam = exp(-3.*abs(distanceAbove));
        gl_FragColor = vec4(mix(vec3(.16,.76,1.),vec3(1.,.8,.29),beam),
          smoothstep(-.4,.05,distanceAbove)*(.45+.55*beam));
      }`
  }));
  scene.add(plan);
  const fixtures=[];
  for(const [x,y,z] of [[-2.4,2.4,.4],[-2.4,5.56,.4],[2.94,2.55,2.12],[1.35,5.49,2.1]]){
    const bulb=new T.PointLight(0xffc382,0,4.4);
    bulb.position.set(x,y,z);
    scene.add(bulb);
    fixtures.push(bulb);
  }

  // Soft, additive light around the recessed strips, without a postprocessing pass.
  const texture = document.createElement('canvas');
  texture.width = texture.height = 128;
  const ctx = texture.getContext('2d');
  const halo = ctx.createRadialGradient(64,64,0,64,64,64);
  halo.addColorStop(0,'#fff');
  halo.addColorStop(.24,'#ffffff70');
  halo.addColorStop(1,'#ffffff00');
  ctx.fillStyle = halo;
  ctx.fillRect(0,0,128,128);
  const glow = new T.MeshBasicMaterial({map:new T.CanvasTexture(texture),color:0xffab49,
    transparent:true, depthWrite:false, blending:T.AdditiveBlending});
  const plane = new T.PlaneGeometry();
  function wash(x,y,z,w,h,angle=0) {
    const spot = new T.Mesh(plane,glow);
    spot.position.set(x,y,z);
    spot.scale.set(w,h,1);
    spot.rotation.x = angle;
    scene.add(spot);
  }
  for (const y of [3.1,6.26]) {
    const count = y<4 ? 21 : 19;
    for (let i=0; i<count; i++) wash(-5+i*.5,y,2.77,1.58,.74);
  }
  for (const x of [1.83,3.64]) {
    box(garden,metal,x,0,4.4,.15,.55,.15);
    box(garden,light,x,.55,4.4,.15,.16,.15);
    wash(x,.64,4.5,1.08,1.08);
    wash(x,.08,4.4,2,2,-Math.PI/2);
  }
  for (let i=0; i<3; i++)
    box(deck, light, 2.74, .24-i*.1, 2.94+i*.38, 1.86, .025, .02);
  const ease = T.MathUtils.smoothstep;
  const daySky = sky.color.clone(), nightSky = new T.Color(0x7794e8);
  const daySun = sun.color.clone(), nightSun = new T.Color(0xffac69);
  const blueprint = new T.Color(0x09365e), grass = lawn.material.color.clone();
  return (time, reference = false) => {
    const construction = time-.72;
    const orbit = reference ? 1 : ease(time,0,7.6), finish = reference ? 1 : ease(time,6.4,12);
    const angle = .81 - .69*orbit + .31*finish + turn;
    camera.zoom = .91+.055*orbit-.037*finish;
    camera.updateProjectionMatrix();
    camera.position.set(22*Math.sin(angle), 15-8*orbit+1.6*finish, 22*Math.cos(angle));
    camera.lookAt(0, 2.65, 0);
    clock.value = time;
    lawn.material.color.lerpColors(blueprint,grass,ease(time,.65,2.1));
    scan.value = construction*1.2;
    plan.visible = scan.value < 7.7;
    const night = dusk.value = transition.sample(ease(time,7,10.8));
    const lit = transition.sample(ease(time,8.2,9.65),1)*ease(time,6.2,7);
    sky.color.lerpColors(daySky,nightSky,night);
    sky.intensity = 1.94-.85*night;
    sun.color.lerpColors(daySun,nightSun,night);
    sun.intensity = 2.45-1.6*night;
    rim.intensity = 1.8*night;
    for(const bulb of fixtures) bulb.intensity=3.1*lit;
    plaster.emissiveIntensity = .07+.72*lit;
    linen.emissiveIntensity = .03+.34*lit;
    glow.opacity = .31*lit;
    light.color.setRGB(.52+.48*lit,.41+.34*lit,.28+.1*lit);
    for (const {group,start,duration} of stages) {
      const p = group === site ? 1 : T.MathUtils.clamp((construction-start)/duration, 0, 1);
      group.visible = p>0;
      const progress = p*p*(3-2*p);
      if (group === car) group.scale.setScalar(progress);
      else group.scale.y = progress;
    }
    renderer.shadowMap.autoUpdate = construction < 7.3 || !sun.shadow.map;
    renderer.render(scene, camera);
  };
}

function tick(now) {
  frame = null;
  if (last) elapsed = Math.min(duration,elapsed+Math.min(now-last,100)/1000);
  last = now;
  turn += (targetTurn-turn)*.14;
  draw(elapsed);
  if (transition.active || elapsed < duration || Math.abs(targetTurn-turn)>.001) frame = requestAnimationFrame(tick);
  lighting.hidden = elapsed < 7;
  const label=transition.night ? '☀ Ден' : '☾ Нощ';
  if(lighting.textContent!==label) lighting.textContent=label;
}

function sync() {
  if (unavailable) return;
  cancelAnimationFrame(frame);
  frame=null;
  last = 0;
  const active = visible && !document.hidden && !motion.matches;
  if (active && !draw) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2', {alpha:true, antialias:true});
    if (!context) {
      unavailable = true;
      return;
    }
    const renderer = new T.WebGLRenderer({canvas, context, alpha:true, antialias:true});
    renderer.setSize(1080, 840, false);
    draw = build(renderer);
    canvas.setAttribute('aria-hidden','true');
    canvas.addEventListener('webglcontextlost', () => {
      unavailable = true;
      cancelAnimationFrame(frame);
      canvas.remove();
      lighting.hidden = true;
      host.classList.remove('rendered');
    });
    host.prepend(canvas);
  }
  host.classList.toggle('rendered', !!draw && !motion.matches);
  lighting.hidden = !draw || motion.matches || elapsed < 7;
  if (active && (transition.active || elapsed < duration)) frame = requestAnimationFrame(tick);
}

host.addEventListener('pointermove', event => {
  if (!visible || !draw || unavailable || motion.matches || elapsed < 7 || event.pointerType !== 'mouse') return;
  const rect = host.getBoundingClientRect();
  targetTurn = ((event.clientX-rect.left)/rect.width-.5)*.49;
  if (!frame) frame = requestAnimationFrame(tick);
});
host.addEventListener('pointerleave', () => {
  targetTurn = 0;
  if (draw && !frame && !motion.matches && !unavailable && visible && !document.hidden) frame = requestAnimationFrame(tick);
});
lighting.addEventListener('click', () => {
  transition.toggle(motion.matches);
  if (!frame) frame = requestAnimationFrame(tick);
});
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  sync();
}).observe(host);
motion.addEventListener('change', sync);
document.addEventListener('visibilitychange', sync);
