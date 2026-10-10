// Game-time adaptation requested by the owner: three fire jets, then three
// water jets. Absolute phase calculation avoids timer drift and skipped pulses.
export const DRAGON_SHOW = Object.freeze({ firstDelay:45, interval:180, duration:39 });
const jets = [
  ['fire',0,3],['fire',5,3],['fire',10,3],
  ['water',18,5],['water',26,5],['water',34,5],
];
export function dragonShowAt(age) {
  if(age<0)return {mode:'idle',pulse:0,cycle:-1,key:'idle'};
  const cycle=Math.floor(age/DRAGON_SHOW.interval),phase=age%DRAGON_SHOW.interval;
  for(let i=0;i<jets.length;i++){
    const [mode,start,duration]=jets[i];
    if(phase>=start&&phase<start+duration)return {mode,pulse:i%3+1,cycle,key:`${cycle}:${mode}:${i%3+1}`};
  }
  return {mode:'idle',pulse:0,cycle,key:`${cycle}:idle`};
}
