// Integration mappings preserve every S01 ID. No guessed world coordinates.
export function economyAnchors(anchors, streetModule) {
 const vendorId=streetModule?.VENDOR_ID, p=anchors.vendorRoute?.[0];
 if(!vendorId||!p||!Number.isFinite(p.x)||!Number.isFinite(p.z))throw Error('Vendor route/API unavailable');
 const kinds={water:'drinks',cookware:'kitchen',fuel:'kitchen'};
 return {...anchors,shops:[...anchors.shops.map(s=>({...s,kind:kinds[s.kind]??s.kind})),{id:vendorId,kind:'vendor',x:p.x,z:p.z}]};
}
// C1 is injected data, not another engine. Validate the complete producer bundle
// before handing its exact catalog/recipe aliases to S07/S08.
export function selectCatalogTrial(provider){
 if(!provider)return{};
 if(typeof provider.assertValidCatalogBundle!=='function')throw Error('Catalog validation unavailable');
 const checked=provider.assertValidCatalogBundle(provider.CATALOG_BUNDLE);
 if(checked?.ok!==true)throw Error('Invalid catalog trial');
 return{catalog:provider.CATALOG_BUNDLE.catalog,recipe:provider.CATALOG_BUNDLE.recipe,summary:checked.summary};
}
