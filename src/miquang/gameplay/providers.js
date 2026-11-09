// Root assembles owner branches. Glob discovery permits standalone S02 builds
// while absent owners remain explicit integration gaps, not fake live modules.
const loaders=import.meta.glob([
 '../economy/index.js','../ritual/index.js','../street/index.js','../network/index.js',
 '../actors/index.js','../city/anchors.js','../city/queries.js','../city/fuel.js','../city/economy-view.js','./world-fuel.js','../render/index.js','../audio/index.js','../claude/props/index.js','../claude/catalog/index.js'
]);
export async function loadGameplayProviders(injected={}){
 const names={economy:'../economy/index.js',ritual:'../ritual/index.js',street:'../street/index.js',network:'../network/index.js',actors:'../actors/index.js',city:'../city/anchors.js',cityQueries:'../city/queries.js',cityFuel:'../city/fuel.js',cityEconomy:'../city/economy-view.js',worldFuel:'./world-fuel.js',render:'../render/index.js',audio:'../audio/index.js',props:'../claude/props/index.js',catalog:'../claude/catalog/index.js'};
 const result={...injected};
 for(const [name,path] of Object.entries(names))if(!result[name]&&loaders[path])result[name]=await loaders[path]();
 return result;
}
export function providerGaps(p){const gaps=['economy','ritual','street','network','actors','city','cityQueries','render'].filter(k=>!p[k]);if(p.render&&typeof p.render.createCapturePresentation!=='function')gaps.push('render.createCapturePresentation');if(p.network&&typeof p.network.createLifeEventReader!=='function')gaps.push('network.createLifeEventReader');return gaps;}
