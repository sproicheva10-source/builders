import * as T from './three.module.min.js';
import { RoundedBoxGeometry } from './rounded-box.js';
import { finish } from './house-details.js?v=2';

// Two open-plan bays, each 4.4 metres wide. The host supplies its own construction stages.
export function furnish(group,box,x,z,dining,accent){
  const room=new T.Group();
  room.position.set(x,0,z);
  group.add(room);
  const oak=finish(0xc28852,'oak'), dark=0x202c34, cloth=finish(0xece1cb);
  const soft=new RoundedBoxGeometry(1,1,1,3,.12);
  const disc=new T.CylinderGeometry(.5,.5,1,32);
  const light=new T.MeshBasicMaterial({color:0xffe6af});
  const put=(...args)=>box(room,...args);
  for(let i=0;i<16;i++)
    put(i%2?oak:0xc39163,0,0,-2.16+i*.288,4.36,.052,.283);
  function plant(px,py,pz,size){
    put(cloth,px,py,pz,.46*size,.44*size,.46*size,disc);
    for(let i=0;i<14;i++){
      const a=i*2.4,r=(.09+i*.017)*size;
      const leaf=put(i%2?0x517545:0x264f38,px+Math.cos(a)*r,py+.35*size,pz+Math.sin(a)*r,.12*size,(1.02-i*.048)*size,.14*size,soft);
      leaf.rotation.set(Math.sin(a)*.75,0,-Math.cos(a)*.75);
    }
  }
  if(dining){
    // Bookshelves and a walnut dining table.
    put(dark,0,.06,-2.05,3.54,2.24,.15);
    for(const y of [.12,.66,1.18,1.7,2.22]) put(oak,0,y,-1.92,3.62,.06,.41);
    for(const px of [-1.77,-.32,1.77]) put(oak,px,.12,-1.93,.06,2.12,.4);
    for(let i=0;i<3;i++){
      for(let j=0;j<7;j++){
        const px=i===1?.59:-1.55;
        put([0x813a23,0xe3cc97,0x36656d,0xb58142][(i+j)%4],px+j*.132,.2+i*.52,-1.82,.12,.32+.1*Math.sin(j),.24);
      }
    }
    plant(.63,1.76,-1.88,.37);
    put(cloth,0,.06,.34,3.33,.034,2.5);
    put(oak,0,.85,.34,2.58,.12,1.01,soft);
    for(const px of [-1,1]) for(const pz of [.01,.68]) put(dark,px,.1,pz,.09,.75,.09);
    for(const px of [-.79,.79]) for(const sign of [-1,1]){
      const pz=.34+sign*.91;
      put(dark,px,.09,pz,.114,.4,.114,disc);
      put(dark,px,.086,pz,.44,.05,.44,disc);
      put(accent,px,.48,pz,.68,.13,.61,soft);
      put(accent,px,.54,pz+sign*.26,.68,.55,.13,soft);
      put(cloth,px,.975,.34+sign*.27,.33,.027,.33,disc);
    }
    plant(0,.98,.34,.44);
  }else{
    put(accent,0,.06,.17,3.84,.045,2.92);
    put(cloth,0,.11,.17,3.64,.025,2.72);
    put(dark,-.12,.07,-.98,3.28,.27,1.03,soft);
    for(let i=-1;i<=1;i++){
      put(cloth,i*1.04-.12,.33,-.94,1.04,.23,1.04,soft);
      put(cloth,i*1.04-.12,.51,-1.36,1.04,.6,.28,soft);
    }
    for(const sign of [-1,1]){
      put(accent,sign*1.2-.12,.56,-1.07,.5,.5,.19,soft).rotation.z=sign*.25;
      put(cloth,sign*1.58-.12,.28,-1,.21,.53,1.1,soft);
    }
    put(dark,0,.14,.6,.58,.32,.58,disc);
    put(oak,0,.45,.6,1.42,.09,1.42,disc);
    put(0x244051,-.23,.54,.67,.46,.06,.34).rotation.y=.24;
    plant(.31,.54,.56,.37);
    plant(1.82,.06,-1.74,1.15);
    put(dark,-1.88,.06,-1.83,.07,1.77,.07);
    put(light,-1.88,1.64,-1.83,.55,.42,.55,new T.CylinderGeometry(.31,.5,1,24));
    for(let i=-1;i<=1;i++){
      const px=i*.86;
      put(dark,px,1.18,-2.28,.76,1.13,.05);
      put(0xf9eed6,px,1.23,-2.24,.66,1.03,.04);
      put([accent,0xc1643e,0xdea655][i+1],px,1.51+i*.12,-2.21,.47,.03,.47,disc).rotation.x=Math.PI/2;
    }
  }
}
