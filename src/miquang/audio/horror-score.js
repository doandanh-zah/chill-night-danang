// Original restrained bowed-string score. These are generated harmonics, not a
// claimed orchestral recording. Wind roughens the bow; CC0 wood/metal/scream
// recordings provide foley and the capture transient. No oscillator nodes,
// beat clock, sample downloads, melody quotation or persistent wall timers.
const TAU=Math.PI*2;
function clipPeak(d,ceiling){let peak=0;for(const x of d)peak=Math.max(peak,Math.abs(x));if(peak>ceiling)for(let i=0;i<d.length;i++)d[i]*=ceiling/peak;}
function grain(out,sr,buffer,at,duration,rate,gain){if(!buffer)return;const data=buffer.getChannelData(0);let peak=0;for(const x of data)peak=Math.max(peak,Math.abs(x));if(peak<1e-6)return;const n=Math.min(Math.floor(duration*sr),Math.floor(data.length/buffer.sampleRate/rate*sr));for(let i=0;i<n;i++){const read=i*rate*buffer.sampleRate/sr,k=Math.floor(read),f=read-k,dst=Math.floor(at*sr)+i;if(dst>=out.length||k+1>=data.length)break;const t=i/n,edge=Math.min(1,t*50,(1-t)*8);out[dst]+=(data[k]*(1-f)+data[k+1]*f)*gain/peak*edge;}}
function bowed(out,sr,at,duration,hz,gain,rough){const n=Math.floor(duration*sr);let phase=0;for(let i=0;i<n;i++){const j=Math.floor(at*sr)+i;if(j>=out.length)break;const t=i/sr,u=i/n,envelope=Math.sin(Math.PI*u)**1.5;phase+=TAU*hz*(1+.0018*Math.sin(TAU*4.1*t))/sr;const body=Math.sin(phase)+.29*Math.sin(phase*2)+.12*Math.sin(phase*3);const bow=rough?rough[Math.floor(i*rough.length/n)%rough.length]:0;out[j]+=gain*envelope*(body*.7+bow*.1)*(1+.06*Math.sin(TAU*6.3*t));}}
export function composeHorror(c,{wind,wood,metal,breath,scream}={}){
 const sr=c.sampleRate,make=seconds=>c.createBuffer(1,Math.floor(seconds*sr),sr),night=make(48),chase=make(16),capture=make(1.8),failure=make(1.1),rough=wind?.getChannelData(0),n=night.getChannelData(0),h=chase.getChannelData(0);
 // Preserve field wind under sparse, unequally spaced low dyads. Fundamentals
 // stay above90Hz so the score does not rely entirely on sub-bass reproduction.
 if(wind){const d=wind.getChannelData(0);for(let i=0;i<n.length;i++)n[i]=d[Math.floor(i*wind.sampleRate/sr)%d.length];}
 for(const [at,hz,duration]of [[.6,97.999,8],[13.7,92.499,7],[29.2,103.826,9]]){bowed(n,sr,at,duration,hz,.26,rough);bowed(n,sr,at+.4,duration-.8,hz*1.05946,.075,rough);}
 grain(n,sr,wood,10.8,1.6,.5,.11);grain(n,sr,wood,25.4,1.8,.45,.09);grain(n,sr,metal,42.3,1,.7,.06);
 for(const [at,hz,duration]of [[0,110,4.4],[3.6,116.541,5],[8.1,103.826,4.2],[11.4,110,4.4]]){bowed(h,sr,at,duration,hz,.32,rough);bowed(h,sr,at+.13,duration-.25,hz*1.05946,.11,rough);}
 grain(h,sr,wood,.15,1.4,.6,.13);grain(h,sr,wood,6.9,1.7,.5,.18);grain(h,sr,breath,10.3,1.5,.88,.1);
 const hit=capture.getChannelData(0);grain(hit,sr,metal,0,.3,.75,.36);grain(hit,sr,breath,0,.24,1.1,.15);grain(hit,sr,scream,.035,1.25,.92,.7);
 grain(failure.getChannelData(0),sr,metal,0,.5,.7,.32);
 // Seam edges and hard finite headroom are deterministic at every sample rate.
 for(const b of [night,chase,capture,failure]){const d=b.getChannelData(0),edge=Math.min(Math.floor(sr*.015),d.length/2);for(let i=0;i<edge;i++){d[i]*=i/edge;d[d.length-1-i]*=i/edge;}clipPeak(d,b===capture?.8:b===chase?.55:.45);}
 return{night,chase,capture,failure,captureHasScream:!!scream};
}
