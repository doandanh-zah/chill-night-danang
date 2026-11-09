// Run after Float32 packing. Millimetre parcel slivers at kilometre coordinates
// can reverse an almost-collinear Earcut triangle when doubles become floats.
export function orientGeometryToNormals(g) {
  const p=g.attributes.position,n=g.attributes.normal,index=g.index,kept=[];
  let flipped=0,dropped=0;
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
    const bx=p.getX(b)-p.getX(a),by=p.getY(b)-p.getY(a),bz=p.getZ(b)-p.getZ(a);
    const cx=p.getX(c)-p.getX(a),cy=p.getY(c)-p.getY(a),cz=p.getZ(c)-p.getZ(a);
    const x=by*cz-bz*cy,y=bz*cx-bx*cz,z=bx*cy-by*cx;
    if(x*x+y*y+z*z<1e-12){dropped++;continue;}
    if(x*n.getX(a)+y*n.getY(a)+z*n.getZ(a)<0){kept.push(a,c,b);flipped++;}
    else kept.push(a,b,c);
  }
  g.setIndex(kept);g.userData.windingRepair={flipped,dropped};return g;
}
