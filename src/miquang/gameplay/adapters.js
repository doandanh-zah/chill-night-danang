// Integration mappings preserve every S01 ID. No guessed world coordinates.
export function economyAnchors(anchors, streetModule) {
 const vendorId=streetModule?.VENDOR_ID, p=anchors.vendorRoute?.[0];
 if(!vendorId||!p||!Number.isFinite(p.x)||!Number.isFinite(p.z))throw Error('Vendor route/API unavailable');
 const kinds={water:'drinks',cookware:'kitchen',fuel:'kitchen'};
 return {...anchors,shops:[...anchors.shops.map(s=>({...s,kind:kinds[s.kind]??s.kind})),{id:vendorId,kind:'vendor',x:p.x,z:p.z}]};
}
