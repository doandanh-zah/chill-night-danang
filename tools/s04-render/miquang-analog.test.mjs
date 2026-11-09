import test from 'node:test';
import assert from 'node:assert/strict';
import {createAnalogSignal,ANALOG_PRESETS} from '../../src/miquang/render/analog.js';

test('burst duration and cooldown use seconds independently of frame rate',()=>{
  for(const fps of [20,30,60,144]){
    const signal=createAnalogSignal({intensity:1});
    signal.sample(10);assert(signal.trigger('capture'));assert(!signal.trigger('capture'));
    let peak=0,last=10;
    for(let i=1;i<=fps;i++){const now=10+i/fps;const sample=signal.sample(now);peak=Math.max(peak,sample.burst);if(sample.burst>0)last=now;}
    assert(peak>.95);assert(last<=10.36);assert.equal(signal.sample(11).burst,0);
    signal.sample(15.999);assert(!signal.trigger('threat'));
    signal.sample(16);assert(signal.trigger('threat'));
  }
});

test('persistent stress cannot spam bursts; new rising edge must clear cooldown',()=>{
  const signal=createAnalogSignal({intensity:1});
  signal.sample(0,1);assert(signal.sample(.18,1).burst>0);
  for(let i=1;i<30;i++)assert.equal(signal.sample(i,1).burst,0);
  signal.sample(30,.2);signal.sample(31,.8);assert(signal.sample(31.18,.8).burst>0);
  signal.sample(32,.2);signal.sample(33,.8);assert.equal(signal.sample(33.18,.8).burst,0);
});

test('off, low and reduced motion paths preserve static mild texture without tracking or color jitter',()=>{
  for(const options of [{quality:'low'},{reducedMotion:true}]){
    const signal=createAnalogSignal({...options,intensity:1});signal.sample(1);signal.trigger('capture');
    const sample=signal.sample(1.18);
    assert(sample.grain<=.008&&sample.scan<=.008);
    assert.equal(sample.chroma,0);assert.equal(sample.tracking,0);assert.equal(sample.burst,0);assert.equal(sample.grainTime,0);
  }
  const signal=createAnalogSignal();signal.configure({enabled:false});assert(!signal.trigger('threat'));
  const sample=signal.sample(10,1);for(const key of ['grain','scan','chroma','tracking','burst'])assert.equal(sample[key],0);
  signal.configure({enabled:true,intensity:ANALOG_PRESETS.retro});assert(signal.trigger('capture'));assert(signal.sample(10.18).burst>0);
});

test('bad parameters, backward clocks, first-frame events and reset stay finite and bounded',()=>{
  const signal=createAnalogSignal({intensity:Infinity});assert(!signal.trigger('unknown'));
  assert(signal.trigger('capture'));const sample=signal.sample(100.18);
  assert.equal(sample.burst,0,'first queued event starts at first supplied clock');
  assert(signal.sample(100.36).burst>0);
  signal.configure({intensity:NaN});signal.sample(-100);
  assert(!signal.trigger('capture'),'clock reversal does not bypass cooldown');
  for(const time of [NaN,Infinity,-Infinity,undefined])for(const value of Object.values(signal.sample(time,NaN)))assert(Number.isFinite(value));
  signal.configure({intensity:99});const max=signal.sample(101);assert(max.grain<=.016&&max.chroma<=.98&&max.tracking<=1.5);
  signal.reset();assert(signal.trigger('threat'));signal.sample(0);assert(signal.sample(.18).burst>0);
  signal.reset();signal.sample(500,1);assert.equal(signal.sample(500.18,1).burst,0,'resume does not replay a stale high stress edge');
  const absurd=createAnalogSignal();
  for(const time of [Number.MAX_VALUE,-Number.MAX_VALUE,1e30]){
    for(const value of Object.values(absurd.sample(time,1)))assert(Number.isFinite(value));
  }
  const recovered=absurd.sample(1,0);
  assert.equal(recovered.grainTime,12,'normal frame recovers after absurd finite clock');
  assert(absurd.trigger('threat'));
  for(const value of Object.values(absurd.sample(1e9)))assert(Number.isFinite(value));
  assert(absurd.sample(1e9).grainTime<12288);
});
