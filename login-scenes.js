import { WebGLRenderer } from './three.module.min.js';
import { playScene } from './scene-player.js?v=5';
import { house, houseDuration } from './houses.js?v=8';

const host=document.querySelector('.gallery');
const choice=host.querySelector('.scene-choice');
const canvas=document.createElement('canvas');
const context=canvas.getContext('webgl2',{alpha:true,antialias:true});
if(context){
  const renderer=new WebGLRenderer({canvas,context,alpha:true,antialias:true});
  renderer.setSize(1000,900,false);
  const scenes=[house(renderer,true)];
  const select=playScene(host,canvas,scenes[0],houseDuration);
  const buttons=[...choice.querySelectorAll('button')];
  buttons.forEach((button,index)=>button.addEventListener('click',()=>{
    if(button.getAttribute('aria-pressed')==='true') return;
    scenes[index]??=house(renderer,index===0);
    select(scenes[index],houseDuration);
    buttons.forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
  }));
  choice.hidden=false;
  canvas.addEventListener('webglcontextlost',()=>{choice.hidden=true});
}
