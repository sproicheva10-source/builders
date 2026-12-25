import { daylight } from './daylight.js';

export function playScene(host,canvas,draw,duration) {
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let elapsed=0, frame, last;
  const lighting=host.querySelector('.lighting');
  const transition=daylight();
  let turn=0;
  function render(t){
    draw(t,transition,turn);
    if(lighting) {
      lighting.hidden=t<duration-3;
      const label=transition.night ? 'Ден' : 'Нощ';
      if(lighting.textContent!==label) lighting.textContent=label;
    }
  }
  lighting?.addEventListener('click',()=>{
    transition.toggle(motion.matches);
    sync();
  });
  function sync(){
    cancelAnimationFrame(frame);
    frame=null;
    const done=elapsed>=duration;
    if(motion.matches) render(duration);
    else if(!document.hidden && (transition.active || !done)) {
      last=performance.now();
      frame=requestAnimationFrame(tick);
    } else render(elapsed);
  }
  function tick(now){
    frame=null;
    const wasPlaying=elapsed<duration;
    if(wasPlaying) elapsed=Math.min(duration,elapsed+Math.max(0,Math.min(now-last,100))/1000);
    last=now;
    if(wasPlaying && elapsed>=duration) return sync();
    render(elapsed);
    if(wasPlaying || transition.active) frame=requestAnimationFrame(tick);
  }
  canvas.setAttribute('aria-hidden','true');
  canvas.addEventListener('webglcontextlost',()=>{
    cancelAnimationFrame(frame);
    motion.removeEventListener('change',sync);
    document.removeEventListener('visibilitychange',sync);
    host.classList.remove('rendered');
    if(lighting) lighting.hidden=true;
    canvas.remove();
  });
  motion.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  render(motion.matches?duration:0);
  host.prepend(canvas);
  host.classList.add('rendered');
  sync();
  host.addEventListener('pointermove',event=>{
    if(event.pointerType!=='mouse'||elapsed<duration||motion.matches||!canvas.isConnected) return;
    const bounds=host.getBoundingClientRect();
    turn=((event.clientX-bounds.left)/bounds.width-.5)*.62;
    if(!frame) frame=requestAnimationFrame(()=>{frame=null;render(elapsed)});
  });
  return (next,length)=>{
    duration=length;
    draw=next;
    elapsed=turn=0;
    transition.reset();
    render(motion.matches?duration:0);
    sync();
  };
}
