'use strict';

// A challenge code fixes the three rails. Their paths depend only on the
// seed, lane and game clock, never on frame rate, gunfire or room traffic.
globalThis.kotatoTargets=(()=>{
  // Ramp up over half a second at Sprint and Blitz without a speed jump.
  const ramp=s=>s<=0?0:s<.5?s*s:s-.25;
  function distanceAt(t){
    return 134*t+80*ramp(t-10)+80*ramp(t-20);
  }

  function rail(seed,lane){
    // Keep lane streams independent and separate from the combat generator.
    let state=Math.imul(seed+lane*0x100000,0x9e3779b1);
    const random=()=>((state=Math.imul(state,1664525)+1013904223|0)>>>0)/4294967296;
    const legs=[];
    let side=lane===0?1:lane===2?-1:random()<.5?1:-1;
    let from=lane===1?random()*76-38:-side*(162+random()*58);
    let start=0,canFeint=false;
    // Allow up to 1.5 seconds for the last shots to land after the buzzer.
    while(start<distanceAt(32)){
      // A feint turns back early. Require a full crossing between feints.
      const early=canFeint&&random()<.33;
      const to=early?-side*(20+random()*34):side*(160+random()*60);
      const length=Math.abs(to-from)/(.9+random()*.2);
      legs.push({from,to,start,length,bias:random()*3-1.5});
      canFeint=!early&&Math.abs(from)>100;
      start+=length;
      from=to;
      side=-side;
    }
    return legs;
  }

  // Cache just the active pattern, outside the networked run and its saves.
  let pattern,rails;
  function x(seed,lane,elapsed){
    if(!rails||pattern!==seed){
      pattern=seed;
      rails=[0,1,2].map(i=>rail(seed,i));
    }
    const distance=distanceAt(Math.max(0,Math.min(32,elapsed)));
    const legs=rails[lane];
    let i=0;
    while(i+1<legs.length&&legs[i+1].start<=distance)i++;
    const {start,length,from,to,bias}=legs[i];
    const u=(distance-start)/length;
    // Skew the acceleration on each pass. Both terms have zero slope at
    // either end, so even the surprise reversals slow down before turning.
    const ease=u*u*(3-2*u+bias*(1-u)*(1-u));
    return from+(to-from)*ease;
  }
  return {x};
})();
