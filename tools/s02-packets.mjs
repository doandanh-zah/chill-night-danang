// Commit-only schema checks; depends only on S02 packets.js and config.js.
import assert from 'node:assert/strict';
import {validPose,validNoise,validRequest} from '../src/web-demo/gameplay/packets.js';
const level={size:{x:1600,z:1200},drops:[{}],hides:[{}]},quest={clues:[{}],patrols:[{}],options:[0,1,2],sites:{machines:[{}],stations:[{}]},bikes:[{}]};
const good={x:450,z:548,yaw:0,pitch:.1,ts:100,f:2,v:0};
assert(validPose(good,level,null));assert(!validPose({x:1,z:2},level,null));
for(const key of ['x','z','yaw','pitch','ts','f','v']){const p={...good};delete p[key];assert(!validPose(p,level,null));}
for(const p of [{...good,x:Infinity},{...good,z:-1},{...good,pitch:2},{...good,ts:NaN},{...good,ts:Number.MAX_SAFE_INTEGER},{...good,f:2**32+2},{...good,v:'true'},{...good,b:0,by:1}])assert(!validPose(p,level,null));
assert(validPose({...good,b:0,by:1,f:34},level,{id:0}));assert(!validPose({...good,b:0,by:Infinity},level,{id:0}));
assert(validNoise({...good,r:7},level));for(const p of [{x:1,z:2},{...good,r:Infinity},{...good,r:7,spot:{}},{...good,r:7,spot:1}])assert(!validNoise(p,level));
for(const req of [{k:'clue',id:{}},{k:'clue'},{k:'name',pick:'1'},{k:'mount',bike:[]},{k:'take',item:'constructor'},{k:'hide',spot:{}},{k:'drop',id:Infinity},{k:'park',x:1,z:2,yaw:NaN}])assert(!validRequest(req,level,quest));
for(const req of [{k:'clue',id:0},{k:'name',pick:2},{k:'mount',bike:0},{k:'take',item:'lantern'},{k:'hide',spot:0},{k:'drop',id:0},{k:'park',x:1,z:2,yaw:1},{k:'machine'},{k:'rent'}])assert(validRequest(req,level,quest));
console.log('S02 packet schemas passed: complete legacy/genuine poses, assigned bikes, bounded noise and typed quest indices.');
