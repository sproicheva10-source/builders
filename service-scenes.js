import * as T from './three.module.min.js';
import { RoundedBoxGeometry } from './rounded-box.js';

// Repeatable material maps keep the grain in place between the two views.
function surface(kind) {
  const size=512, pixels=new Uint8Array(size*size*4);
  let seed=217;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const grid=Float32Array.from({length:65536},random);
  function noise(x,y) {
    const a=Math.floor(x), b=Math.floor(y);
    let u=x-a, v=y-b;
    u*=u*(3-2*u); v*=v*(3-2*v);
    const at=(i,j)=>grid[(i&255)+256*(j&255)];
    return (at(a,b)*(1-u)+at(a+1,b)*u)*(1-v)+(at(a,b+1)*(1-u)+at(a+1,b+1)*u)*v;
  }
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const u=x/size,v=y/size,fine=random();
    let value;
    if(kind==='wood'){
      const grain=u+.045*noise(4*u,2*v)+.012*noise(14*u,4*v);
      value=.53+.24*noise(grain*48,v*2)+.18*noise(grain*175,v*7)+.09*fine+.07*Math.sin(grain*506);
    } else if(kind==='stone'){
      const path=2.7*u+4*v+2*noise(3*u,4*v)+.45*noise(12*u,12*v)+.15*noise(42*u,42*v)+.05*fine;
      value=.83+.11*noise(5*u,6*v)+.055*fine-.32*Math.exp(-32*Math.abs(Math.sin(path*2.7)));
    } else if(kind==='linen'){
      value=.62+.29*fine+.11*Math.sin(x*2.4)*Math.cos(y*2.4);
    } else value=.77+.12*noise(u*8,v*8)+.11*fine;
    const i=4*(x+y*size);
    pixels[i]=pixels[i+1]=pixels[i+2]=Math.min(255,255*value);
    pixels[i+3]=255;
  }
  const map=new T.DataTexture(pixels,size,size);
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

// A continuous misty landscape across the two framed panels.
function landscape() {
  const panel=document.createElement('canvas');
  panel.width=960; panel.height=560;
  const ctx=panel.getContext('2d');
  const sky=ctx.createLinearGradient(0,0,0,560);
  sky.addColorStop(0,'#a9aaa0');
  sky.addColorStop(.47,'#f3d9b3');
  sky.addColorStop(1,'#d7c6a9');
  ctx.fillStyle=sky;
  ctx.fillRect(0,0,960,560);
  ctx.fillStyle='#ffedc5';
  ctx.beginPath(); ctx.arc(638,169,48,0,Math.PI*2); ctx.fill();
  const colors=['#aa9781','#918275','#666c62','#464e49','#283833','#172a25'];
  colors.forEach((color,i)=>{
    const y=243+i*52;
    const gradient=ctx.createLinearGradient(0,y-54,0,y+81);
    gradient.addColorStop(0,color);
    gradient.addColorStop(1,i>3?'#3e453c':'#d7c7ae');
    ctx.fillStyle=gradient;
    ctx.beginPath();ctx.moveTo(0,560);
    for(let x=0;x<=960;x++){
      const ridge=42*Math.sin(x*.008+i*3)+23*Math.cos(x*.019+i*7)+9*Math.sin(x*.055+i);
      ctx.lineTo(x,y+ridge+Math.cos(x*7.1)*3-(i>2?Math.abs(Math.sin(x*5.2))*15:0));
    }
    ctx.lineTo(960,560); ctx.fill();
  });
  const texture=new T.CanvasTexture(panel);
  texture.colorSpace=T.SRGBColorSpace;
  return texture;
}

function room(type, finished, maps) {
  const scene=new T.Scene(), cache=new Map(), shapes=new Map();
  const living=type==='lighting', bath=type==='bath';
  function finish(color,kind,roughness=.74,metalness=0) {
    const mat=new T.MeshStandardMaterial({color,roughness,metalness});
    if(kind) {
      mat.map=mat.bumpMap=maps[kind];
      mat.bumpScale=kind==='linen'?.009:.004;
    }
    return mat;
  }
  const walnut=finish(0x93603f,'wood'), oak=finish(0xc69669,'wood');
  const marble=finish(0xfff6e8,'stone',.32), plaster=finish(0xe5ded1,'plaster');
  const ceramic=finish(0xfffaf0,null,.21), ink=finish(0x171c22,null,.26,.18);
  const brass=finish(0xb68850,null,.25,.69), linen=finish(0xffebcd,'linen');
  const led=new T.MeshBasicMaterial({color:0xffe6ac});
  const green=finish(0x253735,'plaster',.42);
  function mesh(mat,x,y,z,geo) {
    if(!mat.isMaterial) {
      if(!cache.has(mat)) cache.set(mat,finish(mat));
      mat=cache.get(mat);
    }
    const m=new T.Mesh(geo,mat);
    m.position.set(x,y,z);
    m.castShadow=m.receiveShadow=!mat.transparent && mat!==led;
    scene.add(m);
    return m;
  }
  const cube=new T.BoxGeometry(), sphere=new T.SphereGeometry(.5,28,18);
  function box(mat,x,y,z,w,h,d,r=0) {
    if(!r) {
      const m=mesh(mat,x,y,z,cube);
      m.scale.set(w,h,d);
      return m;
    }
    const key=[w,h,d,r].join('/');
    if(!shapes.has(key)) shapes.set(key,new RoundedBoxGeometry(w,h,d,r>.07?4:2,r));
    return mesh(mat,x,y,z,shapes.get(key));
  }
  function oval(mat,x,y,z,w,h,d) {
    const m=mesh(mat,x,y,z,sphere);
    m.scale.set(w,h,d);
    return m;
  }
  function round(mat,x,y,z,r,h,base=r) {
    return mesh(mat,x,y,z,new T.CylinderGeometry(r,base,h,48));
  }
  function ring(mat,x,y,z,r,width) {
    return mesh(mat,x,y,z,new T.TorusGeometry(r,width,10,64));
  }
  function pipe(mat,points,r=.022) {
    const line=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    mesh(mat,0,0,0,new T.TubeGeometry(line,28,r,10,false));
  }
  function vase(x,y,z,s,mat,leaves=false) {
    const curve=[[0,0],[.15,0],[.18,.06],[.21,.23],[.19,.33],[.09,.43],[.075,.55],[.055,.55],[.055,.45]];
    mesh(mat,x,y,z,new T.LatheGeometry(curve.map(([r,h])=>new T.Vector2(r*s,h*s)),36));
    if(!leaves) return;
    for(let i=0;i<5;i++){
      const angle=i*2.4, dx=Math.cos(angle)*s*.36, dz=Math.sin(angle)*s*.36;
      const height=s*(.57+.12*(i%3));
      pipe(0x4c5534,[[x,y+s*.5,z],[x+dx*.38,y+s*.49+height*.58,z+dz*.38],[x+dx,y+s*.49+height,z+dz]],.008*s);
      for(let j=1;j<=6;j++){
        const f=j/6, a=angle+(j%2?1.12:-1.12);
        const leaf=oval(i%2?0x688256:0x465934,x+dx*f*f+.07*s*Math.sin(a),y+s*.52+height*f,z+dz*f*f+.07*s*Math.cos(a),.09*s,.21*s,.035*s);
        leaf.rotation.set(Math.cos(a),0,-Math.sin(a));
      }
    }
  }
  function light(x,y,z,power,color=0xffbd72) {
    const bulb=new T.PointLight(color,power,5);
    bulb.position.set(x,y,z);
    scene.add(bulb);
  }
  function tap(x,y,z) {
    round(brass,x,y+.015,z,.072,.03);
    pipe(brass,[[x,y,z],[x,y+.39,z],[x,y+.56,z+.055],[x,y+.59,z+.21],[x,y+.52,z+.315],[x,y+.43,z+.315]],.035);
    round(brass,x+.14,y+.07,z,.043,.14);
    box(brass,x+.14,y+.14,z+.048,.033,.026,.13,.01);
  }
  const key=new T.DirectionalLight(0xfff2db,living?.28:1.64);
  key.position.set(9,5,4);
  key.castShadow=true;
  key.shadow.mapSize.set(1536,1536);
  key.shadow.radius=5;
  Object.assign(key.shadow.camera,{left:-5,right:5,bottom:-5,top:5,near:.1,far:23});
  key.shadow.normalBias=.012;
  key.shadow.bias=-.00015;
  const fill=new T.DirectionalLight(0xc9dcff,living?.34:.53);
  fill.position.set(-5,3,7);
  scene.add(key,fill,new T.HemisphereLight(living?0xa9c8fb:0xfff9f1,0xc0ad98,living?.51:1.12));

  // Enclose the view on every side, with daylight admitted on the right.
  const ceiling=finish(0xf5efe4,'plaster');
  const wall=living?finish(0x444746,'plaster'):plaster;
  box(0x806753,0,-.045,2.4,6.6,.09,9.6);
  box(wall,0,1.77,-2.31,6.6,3.54,.18);
  box(wall,-3.21,1.77,2.5,.18,3.54,9.82);
  box(wall,0,1.77,7.36,6.6,3.54,.18);
  box(ceiling,0,3.61,2.5,6.6,.14,9.82).castShadow=false;
  box(wall,3.39,1.77,2.5,.18,3.54,9.82).castShadow=false;
  const daylight=new T.MeshBasicMaterial({color:living?0x748ba7:0xfff9ef});
  box(daylight,3.274,1.79,1.06,.035,3.23,4.24).castShadow=false;
  for(let i=0;i<5;i++) box(ink,3.228,1.79,-1.06+i*1.06,.09,3.31,.048);
  for(const y of [.185,3.39]) box(ink,3.23,y,1.06,.09,.07,4.28);
  if(!living) {
    light(2.93,2.26,.91,4.4,0xe2f3ff);
    light(-1.85,2.77,1.4,1.28,0xffe6c6);
  }
  for(const z of [-1.22,1.09,3.5]) for(const x of [-2.46,2.46]){
    round(ink,x,3.536,z,.109,.024);
    round(finished?led:plaster,x,3.52,z,.077,.012);
  }
  if(bath){
    for(let i=0;i<8;i++) for(let j=0;j<4;j++)
      box(finished?marble:plaster,-3.087,.442+j*.882,-1.64+i*1.15,.058,.873,1.141);
    for(let j=0;j<4;j++) box(plaster,0,.444+j*.883,7.22,6.46,.876,.068);
    box(walnut,-.4,1.45,7.128,1.55,2.9,.12,.02);
    box(ink,-.99,1.39,7.02,.27,.055,.09);
    // Opposite wall lights are visible in the vanity mirror.
    box(led,0,3.3,7.08,6.2,.055,.06);
  }
  if(living) {
    for(let i=0;i<24;i++) {
      const curtain=round(i%2?linen:plaster,3.114-.037*(i%2),1.81,-1.13+i*.184,.11,3.45,.125);
      curtain.scale.x=.8;
      curtain.castShadow=false;
    }
  }

  if(!bath) {
    const planks=[oak,finish(0xc6976c,'wood'),finish(0xd3a578,'wood')];
    for(let i=0;i<21;i++) {
      const x=-3.075+i*.313, joint=(i*1.73)%3-1.5;
      for(const [a,b] of [[-2.22,joint],[joint,2.4],[2.4,7.29]])
        box(planks[(i+(a===joint?1:0))%3],x,.012,(a+b)/2,.313,.033,b-a);
    }
    box(wall,0,.112,-2.18,6.57,.17,.08);
    box(wall,-3.07,.112,2.5,.08,.17,9.6);
  }
  if(bath) {
    const limestone=finish(0xdac7ac,'plaster');
    const old=finish(0xa6a098,'plaster');
    const tile=finished?marble:old;
    for(let i=0;i<6;i++) {
      const x=-2.585+i*1.07;
      for(let j=4;j<8;j++) box(tile,x,.019,-1.64+j*1.15,1.061,.035,1.142);
      for(let j=0;j<4;j++) {
        box(tile,x,.019,-1.64+j*1.15,1.061,.035,1.142);
        box(tile,x,.442+j*.882,-2.178,1.06,.87,.076);
      }
    }
    if(finished) {
      box(0x314b47,-1.57,1.79,-2.095,3.06,3.45,.06);
      for(let i=0;i<22;i++) box(i%3?green:0x435f55,-3.02+i*.138,1.79,-2.046,.129,3.45,.054,.009);
      box(walnut,-1.63,.851,-1.54,2.52,.766,.98,.045);
      for(let i=0;i<32;i++) box(oak,-2.823+i*.077,.85,-1.026,.055,.7,.082,.016);
      box(marble,-1.63,1.282,-1.54,2.62,.105,1.07,.025);
      const shell=[[0,0],[.31,0],[.43,.055],[.51,.155],[.525,.265],[.49,.265],[.465,.17],[.36,.1],[0,.055]];
      mesh(ceramic,-1.63,1.336,-1.44,new T.LatheGeometry(shell.map(([r,y])=>new T.Vector2(r,y)),64)).scale.z=.71;
      round(brass,-1.63,1.4,-1.44,.05,.01);
      tap(-1.63,1.34,-1.91);
      ring(led,-1.63,2.5,-1.98,.758,.051);
      round(brass,-1.63,2.5,-1.952,.754,.07).rotation.x=Math.PI/2;
      const mirror=mesh(new T.MeshBasicMaterial({color:0xe9ebed}),-1.63,2.5,-1.88,new T.CircleGeometry(.731,96));
      scene.userData.mirror=mirror;
      for(const x of [-2.32,-.94]) light(x,2.46,-1.93,.44);
      // A framed niche with stone reveals for the shower products.
      box(ink,.52,1.76,-2.102,.763,.848,.05,.019);
      box(walnut,.52,1.37,-2.027,.763,.044,.23,.012);
      box(led,.52,2.155,-2.045,.72,.022,.035);
      for(const x of [.344,.586]){
        round(x<.5?green:ceramic,x,1.591,-2.012,.094,.392);
        round(ink,x,1.831,-2.012,.043,.09);
        box(ink,x,1.881,-1.964,.025,.02,.13);
      }
      vase(-2.51,1.346,-1.55,.61,ceramic,true);
      round(green,-.76,1.512,-1.47,.083,.35);
      round(brass,-.76,1.735,-1.47,.037,.103);
      box(marble,1.61,.083,-.905,3.18,.108,2.4,.02);
      box(0x5d6260,1.66,.141,-1.81,1.73,.012,.088);
      pipe(brass,[[1.89,1.18,-2],[1.89,2.9,-2],[1.89,3.03,-1.85],[1.89,3.03,-1.21],[1.89,2.94,-1.13]],.032);
      round(brass,1.89,2.9,-1.13,.37,.075);
      round(ink,1.89,2.855,-1.13,.338,.018);
      box(brass,1.89,1.21,-1.99,.65,.105,.12,.038);
      pipe(brass,[[1.62,1.2,-1.96],[1.47,.57,-1.82],[1.07,.65,-1.87],[1,1.79,-2]],.012);
      box(brass,1,1.94,-2,.08,.51,.08,.036).rotation.z=.14;
      const glass=new T.MeshStandardMaterial({color:0xb8e6e5,transparent:true,opacity:.095,roughness:.08,depthWrite:false,side:T.DoubleSide});
      box(glass,2.09,1.59,.231,2.16,2.93,.035);
      for(const x of [1.01,3.17]) box(brass,x,1.59,.231,.04,2.93,.05);
      box(brass,2.09,3.06,.231,2.21,.04,.05);
      box(brass,1.19,1.49,.294,.031,.55,.067,.013);
      box(linen,-1.43,.059,.43,2.22,.04,1.06,.019);
      for(const x of [-2.42,-2.36,-.5,-.44]) box(0x836952,x,.081,.43,.022,.005,1.04);
      round(walnut,-2.45,.39,1.64,.35,.706,.233);
      for(let i=0;i<2;i++) box(linen,-2.45,.81+i*.128,1.64,.56,.14,.4,.066);
      box(brass,-2.94,1.94,.39,.066,.059,1.25);
      for(let i=0;i<6;i++) box(linen,-2.918+.026*(i%2),1.39,.08+i*.125,.122,1.16,.155,.05);
    } else {
      box(limestone,1.47,.232,-.87,3.2,.39,2.29,.032);
      box(0x766c61,1.47,.44,-.87,2.89,.032,2);
      for(const x of [-1.9,-1.36,1.48]) {
        round(0x966046,x,.61,-2.034,.044,1.19);
        round(ink,x,1.184,-1.934,.054,.23).rotation.x=Math.PI/2;
      }
      round(ink,1.5,.465,-1.41,.1,.036);
      for(let i=0;i<6;i++) box(marble,-1.86,.084+.08*i,1.11,1.26,.072,.85);
      for(const x of [-2.65,-2.42,-2.21]) box(old,x,.82,-1.62,.085,1.56,1.06).rotation.z=.15;
    }
  }

  if(living) {
    const velvet=finish(0xe2cbb2,'linen'), wool=finish(0xd3c5b3,'linen');
    const moss=finish(0x526859,'linen');
    for(let i=0;i<23;i++) box(walnut,-3.02+i*.065,1.8,-2.12,.048,3.44,.144,.012);
    for(let i=0;i<13;i++) {
      const x=2.19+i*.085;
      round(i%2?wool:linen,x,1.795,-1.99+.07*(i%2),.107,3.46,.125).scale.z=1.38;
    }
    box(wool,-.04,.061,.17,4.96,.07,3.58,.033);
    for(const z of [-1.47,-1.41,1.75,1.81]) box(0xa59176,-.04,.099,z,4.74,.005,.019);
    box(0x362b25,-.42,.218,-.88,3.88,.25,1.59,.098);
    box(0x362b25,-1.64,.209,-.26,1.12,.24,1.9,.082);
    for(let i=0;i<3;i++) {
      const x=-1.636+i*1.212;
      box(velvet,x,.493,i===0?-.395:-.86,1.21,.434,i===0?2.36:1.43,.146);
      const edge=i===0?.779:-.15;
      pipe(0xb39c87,[[x-.587,.586,edge-.092],[x-.557,.61,edge-.022],[x-.43,.619,edge],[x+.43,.619,edge],[x+.557,.61,edge-.022],[x+.587,.586,edge-.092]],.006);
      box(velvet,x,.985,-1.55,1.221,.957,.42,.174).rotation.x=-.14;
    }
    for(const x of [-2.37,1.53]) box(velvet,x,.68,-.87,.36,.91,1.65,.152);
    for(const [x,mat,tilt] of [[-1.94,linen,.19],[-1.45,moss,-.13],[1.04,linen,-.24]]) {
      const cushion=box(mat,x,1.027,-1.01,.724,.713,.289,.144);
      if (!cushion.geometry.userData.puffed) {
        const pos=cushion.geometry.attributes.position;
        for(let i=0;i<pos.count;i++){
          const a=pos.getX(i), b=pos.getY(i);
          pos.setZ(i,pos.getZ(i)*(1+.63*Math.cos(4*a)*Math.cos(4*b)));
        }
        cushion.geometry.computeVertexNormals();
        cushion.geometry.userData.puffed=true;
      }
      cushion.rotation.set(-.31,.1,tilt);
    }
    round(walnut,.36,.322,.837,.415,.46,.54);
    round(marble,.36,.596,.837,.884,.105);
    box(green,.19,.696,.79,.69,.083,.48,.015).rotation.y=-.16;
    box(wool,.19,.768,.79,.56,.062,.43,.012).rotation.y=.11;
    vase(.81,.65,.98,.68,0x44332a);
    round(walnut,2.29,.431,-.83,.44,.79,.32);
    vase(2.29,.833,-.83,1.15,linen,true);
    for(const x of [-.68,.64]) {
      box(ink,x,2.395,-2.146,1.21,1.43,.09);
      const canvas=new T.PlaneGeometry(1.156,1.38);
      const uv=canvas.attributes.uv;
      for(let i=0;i<uv.count;i++) uv.setX(i,.478*uv.getX(i)+(x<0?0:.522));
      mesh(new T.MeshStandardMaterial({map:maps.landscape,roughness:.92}),x,2.395,-2.092,canvas);
    }
    if(finished) {
      box(led,.15,3.35,-2.035,5.94,.043,.073);
      for(const x of [-2.43,.07,1.5]) light(x,3.05,-1.57,1.87);
      for(const y of [2.67,3.027]) {
        const r=y<3?.606:.925;
        ring(brass,.22,y,.41,r,.042).rotation.x=Math.PI/2;
        ring(led,.22,y-.037,.41,r,.024).rotation.x=Math.PI/2;
        for(let i=0;i<3;i++) round(ink,.22+r*Math.cos(i*2.094),(3.61+y)/2,.41+r*Math.sin(i*2.094),.006,3.61-y);
      }
      light(.22,2.37,.41,3.7);
      round(brass,-2.765,1.25,-.27,.032,2.41);
      round(ink,-2.765,.11,-.27,.31,.095);
      oval(led,-2.765,2.48,-.27,.48,.48,.48);
      light(-2.74,2.39,.035,1.9);
      round(brass,2.065,.87,-.532,.115,.071);
      round(led,2.065,.998,-.532,.095,.189);
      light(2.065,1.129,-.532,.36);
    } else {
      round(ink,.22,3.2,.41,.015,.69);
      oval(ceramic,.22,2.789,.41,.18,.229,.18);
    }
  }
  return scene;
}

// Convert the perspective depth buffer to distances for contact shadows.
function contactPass(width,height) {
  // Supersample narrow grout lines and brass trim before reducing to screen size.
  const target=new T.WebGLRenderTarget(width*2,height*2);
  target.depthTexture=new T.DepthTexture(width*2,height*2);
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const shader=new T.ShaderMaterial({
    uniforms:{image:{value:target.texture},depthMap:{value:target.depthTexture}},
    vertexShader:`
      varying vec2 coord;
      void main(){coord=uv; gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D image,depthMap;
      float depth(ivec2 p){
        float z=texelFetch(depthMap,clamp(p,ivec2(0),textureSize(depthMap,0)-1),0).x;
        return 2./(20.-z*19.9);
      }
      void main(){
        vec4 c=texture2D(image,coord);
        if(c.a==0.) discard;
        ivec2 pixel=ivec2(gl_FragCoord.xy)*2;
        float z=depth(pixel);
        vec2 gradient=clamp(vec2(depth(pixel+ivec2(1,0))-depth(pixel-ivec2(1,0)),
          depth(pixel+ivec2(0,1))-depth(pixel-ivec2(0,1)))*.5,-.025,.025);
        float occlusion=0.;
        float phase=fract(dot(gl_FragCoord.xy,vec2(.75488,.56984)))*6.283;
        vec2 direction=vec2(cos(phase),sin(phase));
        for(int i=0;i<32;i++){
          direction=mat2(-.7374,.6755,-.6755,-.7374)*direction;
          ivec2 offset=ivec2(round(direction*(3.5+float(i)*1.06)));
          float delta=z-depth(pixel+offset);
          float edge=delta+dot(gradient,vec2(offset));
          occlusion+=smoothstep(.009,.058,edge)*(1.-smoothstep(.12,.79,abs(delta)));
        }
        c.rgb*=exp(-occlusion*.065);
        vec2 uv=coord-.5;
        c.rgb*=1.08-.48*dot(uv,uv);
        gl_FragColor=c;
        #include <colorspace_fragment>
      }
    `
  });
  scene.add(new T.Mesh(new T.PlaneGeometry(2,2),shader));
  return {target,scene,camera};
}

export function createViewer() {
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true});
  renderer.setSize(900,700,false);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const camera=new T.PerspectiveCamera(40,9/7,.1,20);
  // Capture the actual surfaces around each room for metal, glass and ceramics.
  const pass=contactPass(900,700);
  let current,scenes=[],maps;
  const views=new Map();
  function release() {
    const resources=new Set();
    for(const scene of scenes) scene.traverse(item=>{
      if(item.isMesh) {resources.add(item.geometry); resources.add(item.material);}
      if(item.shadow) resources.add(item.shadow);
      if(item.userData.probe) resources.add(item.userData.probe);
      if(item.userData.reflection) resources.add(item.userData.reflection);
    });
    resources.forEach(item=>item.dispose());
    scenes=[];
    views.clear();
    current=null;
  }
  function render(type,angle) {
    if(current!==type) {
      release();
      maps ??= {landscape:landscape(),...Object.fromEntries(['wood','linen','stone','plaster'].map(k=>[k,surface(k)]))};
      scenes=[room(type,true,maps),room(type,false,maps)];
      current=type;
    }
    if(views.has(angle)) return views.get(angle);
    camera.position.set(5.45*Math.sin(angle),2.08,6.99-.7*Math.abs(angle));
    camera.lookAt(0,1.52,-.91);
    if(renderer.getContext().isContextLost()) throw new Error('WebGL context lost');
    const pair=scenes.map(scene=>{
      if (!scene.environment) {
        const probe=new T.WebGLCubeRenderTarget(256,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
        const capture=new T.CubeCamera(.05,22,probe);
        scene.userData.probe=probe;
        const mirror=scene.userData.mirror;
        if(mirror) mirror.visible=false;
        capture.position.set(mirror?-1.63:0,mirror?2.5:1.91,mirror?-1.84:.11);
        capture.update(renderer,scene);
        if(mirror) mirror.visible=true;
        scene.environment=probe.texture;
        scene.environmentIntensity=.58;
      }
      const mirror=scene.userData.mirror;
      if (mirror) {
        // Reflect the eye across the mirror plane. An off-axis frustum maps
        // the mirror's circular face to the same part of the reflected room.
        const target=scene.userData.reflection ??= new T.WebGLRenderTarget(384,384);
        const eye=camera.position;
        const plane=mirror.position.z, distance=eye.z-plane;
        const reflected=new T.PerspectiveCamera();
        reflected.position.set(eye.x,eye.y,plane-distance);
        reflected.lookAt(eye.x,eye.y,plane);
        const cx=eye.x-mirror.position.x, cy=mirror.position.y-eye.y, radius=.731;
        reflected.projectionMatrix.makePerspective(cx-radius,cx+radius,cy+radius,cy-radius,distance+.002,distance+13);
        reflected.projectionMatrixInverse.copy(reflected.projectionMatrix).invert();
        mirror.visible=false;
        renderer.setRenderTarget(target);
        renderer.render(scene,reflected);
        target.texture.repeat.set(-1,1);
        target.texture.offset.set(1,0);
        mirror.material.map=target.texture;
        mirror.visible=true;
      }
      renderer.setRenderTarget(pass.target);
      renderer.render(scene,camera);
      renderer.setRenderTarget(null);
      renderer.render(pass.scene,pass.camera);
      return renderer.domElement.toDataURL('image/webp',.94);
    });
    views.set(angle,pair);
    return pair;
  }
  return {render,release};
}
