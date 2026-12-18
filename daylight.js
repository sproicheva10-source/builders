// Sample the last rendered brightness, including an automatic sunset in progress.
export function daylight() {
  let target=null, start=0, duration=0;
  const values=[0,0], from=[0,0];
  return {
    get night(){ return (target ?? values[0])>=.5; },
    get active(){ return duration>0; },
    toggle(reduced=false){
      target=this.night?0:1;
      from[0]=values[0];
      from[1]=values[1];
      start=performance.now();
      duration=reduced?0:1200;
    },
    sample(automatic,channel=0){
      if(target===null) return values[channel]=automatic;
      const p=duration ? Math.min(1,(performance.now()-start)/duration) : 1;
      if(p===1) duration=0;
      return values[channel]=from[channel]+(target-from[channel])*p*p*(3-2*p);
    },
    reset(){
      target=null;
      duration=0;
    }
  };
}
