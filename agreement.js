const panel=document.querySelector('.agreement');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const animations=[];

function play(){
  for(const animation of animations) animation.cancel();
  animations.length=0;
  if(motion.matches) return;

  function move(selector,frames,duration,delay=0,origin='0 0'){
    const element=panel.querySelector(selector);
    element.style.transformOrigin=origin;
    const animation=element.animate(frames,{duration,delay,fill:'backwards',easing:'ease-in-out'});
    animations.push(animation);
  }
  if(panel.dataset.role==='professional'){
    const strokes=[19,0,16,0];
    const rotate=(angles)=>angles.map(a=>({transform:'rotate('+a+'deg)',easing:'ease-in-out'}));
    move('.working-arm',rotate(strokes),3100,0,'165px 510px');
    move('.roller',rotate(strokes.map(a=>-a)),3100,0,'383px 458px');
    move('.builder-head',rotate([6,-4,4,0]),3100,0,'188px 306px');
    move('.paint',[{transform:'scaleY(.77)'},{transform:'scaleY(1)'}],1200,0,'450px 530px');
    return;
  }
  if(panel.dataset.role==='client'){
    move('.phone-arm',[{transform:'rotate(-19deg)'},{transform:'rotate(0deg)'}],850,0,'650px 526px');
    move('.client-head',[0,-10,-10,0].map(a=>({transform:'rotate('+a+'deg)',easing:'ease-in-out'})),2940,0,'593px 301px');
    move('.thumb',[{transform:'none'},{transform:'translate(-19px,5px)'},{transform:'none'}],470,890);
    move('.request',[{opacity:0,transform:'translateY(60px) scale(.6)'},{opacity:1,transform:'none'}],650,1140,'304px 336px');
    move('.sent',[{opacity:0,transform:'scale(.3)'},{opacity:1,transform:'scale(1.09)'},{opacity:1,transform:'scale(1)'}],520,2040,'356px 301px');
    return;
  }
  move('.quote',[{opacity:0,transform:'translateY(25px)'},{opacity:1,transform:'none'}],580);
  move('.terms',[{strokeDasharray:'90',strokeDashoffset:90},{strokeDasharray:'90',strokeDashoffset:0}],750,390);
  for(const [head,origin,sign,delay] of [
    ['.builder-head','188px 306px',1,220],
    ['.client-head','593px 301px',-1,450]
  ]){
    move(head,[0,7,7,0,4,0].map(angle=>({
      transform:'rotate('+angle*sign+'deg)',easing:'ease-in-out'
    })),2420,delay,origin);
  }
  // Both forearms pivot at their elbows and follow the same grip.
  const shake=[0,-19,15,-11,7,0];
  move('.grip',shake.map(y=>({transform:'translateY('+y+'px)',easing:'ease-in-out'})),1690,1360);
  for(const [arm,origin,sign] of [
    ['.left-arm','175px 518px',1],['.right-arm','650px 520px',-1]
  ]){
    move(arm,shake.map(y=>({
      transform:'rotate('+sign*Math.atan(y/188)+'rad)',easing:'ease-in-out'
    })),1690,1360,origin);
  }
  move('.approval',[
    {opacity:0,transform:'scale(.4)'},{opacity:1,transform:'scale(1.09)'},{opacity:1,transform:'scale(1)'}
  ],460,2830,'448px 365px');
}

if (panel.dataset.role === 'professional' && new URLSearchParams(location.search).get('role') === 'company') {
  const { showCompany } = await import('./company-scene.js');
  showCompany(panel, motion);
} else {
  motion.addEventListener('change',play);
  play();
}
