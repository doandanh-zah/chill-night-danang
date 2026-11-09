// Visual ownership stays in S08 and Claude C2. No legacy quest props are active.
export class QuestProps{
 constructor({scene,modules,assets,quality,onAssetGap}){this.view=modules.ritual?.createRitualView({scene,assets,quality,createItemVisual:modules.props?.createItemVisual,onAssetGap});}
 update(snapshot,dt){this.view?.update(snapshot.ritual,dt);}
 dispose(){this.view?.dispose();}
}
