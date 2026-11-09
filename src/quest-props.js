// Visual ownership stays in S08 and Claude C2. No legacy quest props are active.
export class QuestProps{
 constructor({scene,modules,assets,quality,onAssetGap,heightAt=()=>0}){this.heightAt=heightAt;this.view=modules.ritual?.createRitualView({scene,assets,quality,createItemVisual:modules.props?.createItemVisual,onAssetGap});}
 update(snapshot,dt){const r=snapshot.ritual;if(!r)return;const lift=p=>({...p,y:this.heightAt(p.x,p.z)});this.view?.update({...r,anchors:{...r.anchors,kitchenSites:r.anchors.kitchenSites.map(lift),altar:lift(r.anchors.altar)}},dt);}
 dispose(){this.view?.dispose();}
}
