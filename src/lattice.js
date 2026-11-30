"use strict";
function asNumber(value, fallback){ var x=Number(value); return Number.isFinite(x)?x:fallback; }
function cloneVec3(v, fallback){ fallback=fallback||[0,0,0]; return Array.isArray(v)?[asNumber(v[0],fallback[0]),asNumber(v[1],fallback[1]),asNumber(v[2],fallback[2])]:fallback.slice(); }
function cloneCellVectors(vectors){ if(!Array.isArray(vectors)||vectors.length<3)return [[1,0,0],[0,1,0],[0,0,1]]; return [cloneVec3(vectors[0],[1,0,0]),cloneVec3(vectors[1],[0,1,0]),cloneVec3(vectors[2],[0,0,1])]; }
function add(a,b){return[a[0]+b[0],a[1]+b[1],a[2]+b[2]];} function scale(a,s){return[a[0]*s,a[1]*s,a[2]*s];}
function fracToCart(frac,vectors,origin){frac=cloneVec3(frac,[0,0,0]);vectors=cloneCellVectors(vectors);origin=cloneVec3(origin,[0,0,0]);return add(origin,add(add(scale(vectors[0],frac[0]),scale(vectors[1],frac[1])),scale(vectors[2],frac[2])));}
function normalizeCell(cell){var origin,vectors;if(Array.isArray(cell)){origin=[0,0,0];vectors=cell;cell={};}else{cell=cell||{};origin=cloneVec3(cell.origin,[0,0,0]);vectors=cell.vectors||cell.cell||cell.matrix;}return{origin:origin,vectors:cloneCellVectors(vectors),showCell:cell.showCell!==false,showSubcellLines:!!cell.showSubcellLines,reps:{x:Math.max(1,Math.floor(asNumber(cell.repX,1))),y:Math.max(1,Math.floor(asNumber(cell.repY,1))),z:Math.max(1,Math.floor(asNumber(cell.repZ,1)))}};}
function cellCorner(origin,vectors,i,j,k){return add(origin,add(add(scale(vectors[0],i),scale(vectors[1],j)),scale(vectors[2],k)));}
function pushLine(lines,p,q){lines.push(p[0],p[1],p[2],q[0],q[1],q[2]);}
function pushUnit(lines,origin,vectors,i0,j0,k0,i1,j1,k1){var p000=cellCorner(origin,vectors,i0,j0,k0),p100=cellCorner(origin,vectors,i1,j0,k0),p010=cellCorner(origin,vectors,i0,j1,k0),p001=cellCorner(origin,vectors,i0,j0,k1),p110=cellCorner(origin,vectors,i1,j1,k0),p101=cellCorner(origin,vectors,i1,j0,k1),p011=cellCorner(origin,vectors,i0,j1,k1),p111=cellCorner(origin,vectors,i1,j1,k1);pushLine(lines,p000,p100);pushLine(lines,p000,p010);pushLine(lines,p000,p001);pushLine(lines,p100,p110);pushLine(lines,p100,p101);pushLine(lines,p010,p110);pushLine(lines,p010,p011);pushLine(lines,p001,p101);pushLine(lines,p001,p011);pushLine(lines,p110,p111);pushLine(lines,p101,p111);pushLine(lines,p011,p111);}
function buildLineArrays(cell,options){cell=normalizeCell(cell);options=options||{};var color=Array.isArray(options.color)?options.color:[0.15,0.15,0.15,1.0];color=[asNumber(color[0],0.15),asNumber(color[1],0.15),asNumber(color[2],0.15),color.length>3?asNumber(color[3],1.0):1.0];var lines=[],rx=cell.reps.x,ry=cell.reps.y,rz=cell.reps.z;if(options.showSubcellLines||cell.showSubcellLines)for(var i=0;i<rx;i++)for(var j=0;j<ry;j++)for(var k=0;k<rz;k++)pushUnit(lines,cell.origin,cell.vectors,i,j,k,i+1,j+1,k+1);else pushUnit(lines,cell.origin,cell.vectors,0,0,0,rx,ry,rz);var vertexCount=lines.length/3,colors=[];for(var n=0;n<vertexCount;n++)colors.push(color[0],color[1],color[2],color[3]);return{positions:lines,colors:colors,vertexCount:vertexCount};}
function normalizeAtom(atom){
  atom=atom||{};
  var symbol=atom.symbol||atom.element||"X";
  if(Array.isArray(atom.cart))return{symbol:symbol,cart:cloneVec3(atom.cart,[0,0,0]),id:atom.id,label:atom.label,sourceIndex:atom.sourceIndex};
  if(Array.isArray(atom.position))return{symbol:symbol,cart:cloneVec3(atom.position,[0,0,0]),id:atom.id,label:atom.label,sourceIndex:atom.sourceIndex};
  if(Array.isArray(atom.pos))return{symbol:symbol,cart:cloneVec3(atom.pos,[0,0,0]),id:atom.id,label:atom.label,sourceIndex:atom.sourceIndex};
  if(Number.isFinite(Number(atom.x))&&Number.isFinite(Number(atom.y))&&Number.isFinite(Number(atom.z)))return{symbol:symbol,cart:[Number(atom.x),Number(atom.y),Number(atom.z)],id:atom.id,label:atom.label,sourceIndex:atom.sourceIndex};
  if(Array.isArray(atom.frac))return{symbol:symbol,frac:cloneVec3(atom.frac,[0,0,0]),id:atom.id,label:atom.label,sourceIndex:atom.sourceIndex};
  return{symbol:symbol,cart:[0,0,0],id:atom.id,label:atom.label,sourceIndex:atom.sourceIndex};
}
function normalizeBond(bond){
  if(Array.isArray(bond))return{a:asNumber(bond[0],-1),b:asNumber(bond[1],-1),offsetA:bond[2]||null,offsetB:bond[3]||null,periodic:!!bond.periodic};
  bond=bond||{};
  return{a:asNumber(bond.a!=null?bond.a:bond.i,-1),b:asNumber(bond.b!=null?bond.b:bond.j,-1),offsetA:bond.offsetA||bond.imageA||null,offsetB:bond.offsetB||bond.imageB||null,periodic:!!bond.periodic,kind:bond.kind||"explicit"};
}
function cellWithOptions(cell, options){
  cell=normalizeCell(cell||{});
  options=options||{};
  if(options.repX!=null)cell.reps.x=Math.max(1,Math.floor(asNumber(options.repX,cell.reps.x)));
  if(options.repY!=null)cell.reps.y=Math.max(1,Math.floor(asNumber(options.repY,cell.reps.y)));
  if(options.repZ!=null)cell.reps.z=Math.max(1,Math.floor(asNumber(options.repZ,cell.reps.z)));
  if(options.showCell!=null)cell.showCell=options.showCell!==false;
  if(options.showSubcellLines!=null)cell.showSubcellLines=!!options.showSubcellLines;
  return cell;
}
function normalizePQCAPayload(message){
  if(!message)return null;
  var raw=message.payload||message;
  if(raw.type!=="PQCA_SPECK_CRYSTAL"&&raw.type!=="pqca.crystal")return null;
  var options=raw.options||{};
  if(raw.type==="pqca.crystal"){
    return{type:"pqca.crystal",transferId:raw.transferId,cell:cellWithOptions(raw.cell||{},options),atoms:(raw.atoms||[]).map(normalizeAtom),bonds:(raw.bonds||[]).map(normalizeBond),options:options,camera:raw.camera||raw.view||null,originalPayload:raw};
  }
  var crystal=raw.crystal||{};
  var normalizedCell=cellWithOptions({origin:crystal.origin||raw.origin||[0,0,0],vectors:crystal.cell||raw.cell||[[1,0,0],[0,1,0],[0,0,1]],showCell:options.showCell!==false,showSubcellLines:!!options.showSubcellLines},options);
  return{type:"pqca.crystal",sourceType:raw.type,bridgeVersion:raw.bridgeVersion,transferId:raw.transferId,cell:normalizedCell,atoms:(crystal.atoms||raw.atoms||[]).map(normalizeAtom),bonds:(crystal.bonds||raw.bonds||[]).map(normalizeBond),options:options,camera:raw.camera||raw.view||raw.scene&&raw.scene.camera||null,originalPayload:raw};
}
module.exports=module.exports={fracToCart:fracToCart,normalizeCell:normalizeCell,buildLineArrays:buildLineArrays,normalizePQCAPayload:normalizePQCAPayload,normalizeBond:normalizeBond,cellWithOptions:cellWithOptions};
