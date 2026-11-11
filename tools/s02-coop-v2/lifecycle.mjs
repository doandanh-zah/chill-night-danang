// Read-only harness lifecycle/evidence. A retained Game is historical once main
// disposes/replaces it; never report it as an active joined session.
export function controllerSessionState(game,activeGame){
 const activeGameMatches=activeGame===game,gameDestroyed=game?.destroyed===true;
 return {activeGameMatches,gameDestroyed,closed:gameDestroyed||!activeGameMatches,reason:gameDestroyed?'game-disposed':!activeGameMatches?'game-replaced':null};
}
export async function collectGameEvidence(game,activeGame){
 const lifecycle=controllerSessionState(game,activeGame);
 let diagnostics=null,diagnosticsError=null;
 try{diagnostics=await game?.net?.diagnostics();}catch(error){diagnosticsError=String(error?.message||'diagnostics unavailable').slice(0,180);}
 return {final:game?.projection(),finalSource:lifecycle.closed?'retained-disposed-game':'active-game',lifecycle,diagnostics,diagnosticsError,ai:{elapsed:game?.elapsed,state:game?.mon?.s}};
}
