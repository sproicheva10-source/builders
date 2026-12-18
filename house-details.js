import * as T from './three.module.min.js';

function generator(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}

// Shared tileable grain and aggregate maps. Keep the texture budget independent of the number of boards.
const maps=new Map();
function surface(type){
  if(maps.has(type)) return maps.get(type);
  const c=document.createElement('canvas');
  c.width=c.height=512;
  const ctx=c.getContext('2d'), random=generator(329);
  const pixels=ctx.createImageData(512,512);
  for(let y=0;y<512;y++) for(let x=0;x<512;x++){
    const u=x*Math.PI/256,v=y*Math.PI/256;
    const grain=v*23+1.6*Math.sin(u)+.5*Math.sin(3*u+v*5);
    let value=208+70*(random()-.5);
    if(type==='oak') value+=19*Math.sin(grain)+9*Math.sin(3*grain)+12*Math.cos(v*5);
    if(type==='grass') value+=17*Math.sin(3*u+2*v)+15*Math.sin(11*v+7*u)+58*(random()-.5);
    const i=4*(y*512+x);
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=value;
    pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  if(type==='slate'){
    for(let i=0;i<24;i++) for(let j=-1;j<16;j++){
      const x=512*i/24,y=32*j+16*(i%2);
      ctx.fillStyle='rgba(0,0,0,'+random()*.27+')';
      ctx.fillRect(x,y,22,32);
      ctx.fillStyle='#0009';
      ctx.fillRect(x,y,1.8,32);
      ctx.fillRect(x,y,22,1);
      ctx.fillStyle='#fff5';
      ctx.fillRect(x+2,y,1,32);
    }
  }
  const map=new T.CanvasTexture(c);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=4;
  maps.set(type,map);
  return map;
}

export function finish(color,type='stone',relief=.012){
  const map=surface(type);
  return new T.MeshStandardMaterial({color,map,bumpMap:map,bumpScale:relief,roughness:.8});
}

// View-dependent sky reflection over pleated linen, with light falling off towards the jambs.
export function glazing(){
  return new T.ShaderMaterial({
    uniforms:{night:{value:0}},
    vertexShader:`
      varying vec2 pane;
      varying vec3 reflected;
      varying vec3 worldPos;
      void main(){
        pane=uv;
        worldPos=(modelMatrix*vec4(position,1.)).xyz;
        vec3 n=normalize(normalMatrix*normal);
        reflected=reflect(vec3(0.,0.,-1.),n)*mat3(viewMatrix);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 pane;
      varying vec3 reflected;
      varying vec3 worldPos;
      uniform float night;
      void main(){
        vec2 uv=pane;
        float x=uv.x+.045*reflected.x;
        float edge=smoothstep(.0,.11,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
        float fold=.76+.13*sin(120.*x)+.065*sin(242.*x+1.)+.04*sin(44.*x);
        float curtains=smoothstep(.18,.24,abs(x-.49)+.03*cos(uv.y*4.));
        float offset=sin(dot(worldPos,vec3(.86,.43,1.4)));
        float illumination=exp(-3.7*length((uv-vec2(.51+.22*offset,.8))*vec2(1.6,1.)));
        vec3 room=vec3(1.,.52,.21)*(.22+illumination*2.1+.2*uv.y)*(.9+.28*offset);
        room*=mix(.72,fold*1.35,curtains)*(.48+.52*edge);
        float horizon=worldPos.y*.12+.34*reflected.y;
        float s=worldPos.x+worldPos.z+reflected.x*2.;
        float treeline=.16+.045*sin(3.*s)+.022*sin(9.*s)+.008*sin(41.*s);
        vec3 sky=mix(vec3(.04,.087,.1),vec3(.29,.48,.62),smoothstep(treeline-.07,treeline+.09,horizon));
        sky*=.43+.4*uv.y+.14*reflected.x;
        vec3 day=sky+room*.11;
        gl_FragColor=vec4(mix(day,room+sky*.12,night),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

// Randomised branch whorls and sprays are batched into a single draw per tree.
export function treeCrown(group,x,z,h,pine,seed){
  const random=generator(seed*587+7);
  const geo=new T.IcosahedronGeometry(1,0);
  const count=pine?1540:1500;
  const mesh=new T.InstancedMesh(geo,new T.MeshStandardMaterial({roughness:1}),count);
  const leaf=new T.Object3D(), tint=new T.Color();
  for(let i=0;i<count;i++){
    if(pine){
      const branch=Math.floor(i/14), layer=Math.floor(branch/10);
      const a=branch*2.4, t=layer/11, f=(i%14)/14;
      const r=(.285-.238*t)*f*(.93+.12*Math.sin(branch));
      leaf.position.set(r*Math.cos(a),.31+.066*layer-r*.48+random()*.018,r*Math.sin(a));
      leaf.rotation.set(0,-a,random()*1.25-.82,'YXZ');
      leaf.scale.set(.052-.027*t,.008+random()*.014,.015+random()*.017);
      tint.setHSL(.37+random()*.055,.38+random()*.29,.065+.06*f+random()*.079);
    }else{
      const a=random()*Math.PI*2,b=random()*2-1;
      const r=Math.sqrt(1-b*b)*(.16+random()*.146+.04*Math.sin(5*a+3*b));
      leaf.position.set(r*Math.cos(a),.69+b*.29+.033*Math.sin(a*3.),r*Math.sin(a));
      leaf.rotation.set(random(),a,random());
      leaf.scale.set(.023+random()*.027,.021,.036);
      tint.setHSL(.21+random()*.062,.53,.128+.068*b+random()*.14);
    }
    leaf.updateMatrix();
    mesh.setMatrixAt(i,leaf.matrix);
    mesh.setColorAt(i,tint);
  }
  mesh.position.set(x,0,z);
  mesh.scale.setScalar(h);
  mesh.receiveShadow=mesh.castShadow=true;
  group.add(mesh);
  return mesh;
}

// A forked trunk carries overlapping leaf clusters. Limit their horizontal
// reach together so a narrow planting bed never distorts the silhouette.
export function gardenTree(group,x,z,height,radius,seed){
  const random=generator(seed);
  const tree=new T.Group();
  tree.position.set(x,0,z);
  group.add(tree);
  const bark=new T.MeshStandardMaterial({color:0x684431,roughness:1});
  function limb(from,to,r1,r2){
    const axis=to.clone().sub(from);
    const branch=new T.Mesh(new T.CylinderGeometry(r2,r1,axis.length(),7),bark);
    branch.position.lerpVectors(from,to,.5);
    branch.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize());
    branch.castShadow=true;
    tree.add(branch);
  }
  const fork=new T.Vector3(radius*.06,height*.33,0);
  limb(new T.Vector3(),fork,height*.038,height*.022);
  const count=1800;
  const leaves=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshStandardMaterial({roughness:1}),count);
  const leaf=new T.Object3D(),color=new T.Color();
  const hue=.262+random()*.068;
  for(let k=0;k<12;k++){
    const a=2.4*k+seed,level=k/11;
    const reach=radius*(.61-.37*level+.14*Math.sin(level*Math.PI))*(.78+.36*random());
    const end=new T.Vector3(reach*Math.cos(a),height*(.53+.285*level),reach*Math.sin(a));
    const mid=end.clone().multiplyScalar(.52).addScaledVector(fork,.48);
    mid.y-=height*.036;
    limb(fork,mid,height*.016,height*.011);
    limb(mid,end,height*.011,height*.004);
    const size=.36+random()*.19;
    for(let i=0;i<150;i++){
      const az=random()*Math.PI*2,v=random()*2-1;
      const spread=size*Math.cbrt(random());
      const r=spread*Math.sqrt(1-v*v)*radius;
      leaf.position.set(end.x+r*Math.cos(az),end.y+v*spread*height*.255,end.z+r*Math.sin(az));
      leaf.rotation.set(random()*2,az,random()-.5);
      leaf.scale.setScalar(radius*(.058+random()*.086));
      leaf.scale.y*=.56;
      leaf.updateMatrix();
      const index=k*150+i;
      leaves.setMatrixAt(index,leaf.matrix);
      color.setHSL(hue+.038*random()-.042*level,.43+.25*random(),.16+.14*level+.06*v+.09*random());
      leaves.setColorAt(index,color);
    }
  }
  leaves.computeBoundingBox();
  const {min,max}=leaves.boundingBox;
  const scale=radius/Math.max(-min.x,max.x,-min.z,max.z);
  tree.scale.set(scale,1,scale);
  leaves.castShadow=leaves.receiveShadow=true;
  tree.add(leaves);
  groundShade(group,x,.01,z,2.7*radius,2.7*radius);
}

export function groundShade(group,x,y,z,w,d){
  const shadow=new T.Mesh(new T.PlaneGeometry(w,d),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 p;
      void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
      void main(){gl_FragColor=vec4(.012,.019,.027,.69*pow(max(0.,1.-dot(p,p)),2.));}`
  }));
  shadow.rotation.x=-Math.PI/2;
  shadow.position.set(x,y,z);
  group.add(shadow);
}
