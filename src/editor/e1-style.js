'use strict';

// Isolated E1: change only the existing aColor/aRadius vertex inputs.
const Model=require('../model');
const Elements=require('../elements');
// Reuse E1's stable ID, coordinate, and vertex attribute contract without the PoC document or 60-atom limit.
function compile(system) {
    const atoms=system.atoms.map(atom=>Object.assign({
        id:atom.id,symbol:atom.symbol,position:[atom.x,atom.y,atom.z]}, Model.atomStyle(atom)));
    return {atoms,byId:new Map(atoms.map((a,i)=>[a.id,i]))};
}
function assertMatches(plan,system){
    if(!plan||!Array.isArray(plan.atoms)||!system||!Array.isArray(system.atoms)||
        system.atoms.length!==plan.atoms.length)
        throw new Error('E1: system/plan atom count mismatch');
    for(let i=0;i<plan.atoms.length;i++){
        const a=system.atoms[i],b=plan.atoms[i];
        if(a.symbol!==b.symbol||a.id!==b.id||
            [a.x,a.y,a.z].some((v,j)=>!Number.isFinite(v)||Math.abs(v-b.position[j])>1e-9))
            throw new Error('E1: atom ID/order/coordinates mismatch at index '+i);
    }
}
function resolve(plan,atom,index){
    if(!plan)return {radius:Elements[atom.symbol].radius,color:Elements[atom.symbol].color};
    const style=plan.atoms[index];
    if(!style||style.symbol!==atom.symbol||atom.id!==style.id)
        throw new Error('E1: inconsistent per-atom style plan');
    return style;
}
function resolveBond(plan,system,bond) {
    if(!plan || !system || !bond || !Array.isArray(system.atoms))
        throw Error('E1: invalid styled bond');
    const ids=plan.byId;
    if(ids.size!==system.atoms.length)
        throw Error('E1: duplicate or unresolved system atom IDs');
    function endpoint(id,position,side) {
        if(typeof id!=='string' || !ids.has(id))
            throw Error('E1: unresolved bond endpoint ID '+side);
        const index=ids.get(id), atom=system.atoms[index];
        if(!position || ['x','y','z'].some(k=>!Number.isFinite(position[k]) ||
            Math.abs(position[k]-atom[k])>1e-9))
            throw Error('E1: bond endpoint order/position mismatch '+side);
        return resolve(plan,atom,index);
    }
    if(bond.atomAId===bond.atomBId)
        throw Error('E1: duplicate bond endpoints');
    return {a:endpoint(bond.atomAId,bond.posA,'A'),
        b:endpoint(bond.atomBId,bond.posB,'B')};
}
function assertBondMatches(plan,system) {
    assertMatches(plan,system);
    if(!Array.isArray(system.bonds))throw Error('E1: missing bonds');
    let cutoff=-Infinity;
    for(const b of system.bonds){
        if(!Number.isFinite(b.cutoff) || b.cutoff<cutoff)
            throw Error('E1: bond cutoff order mismatch');
        cutoff=b.cutoff;
        resolveBond(plan,system,b);
    }
}
module.exports={compile,assertMatches,resolve,resolveBond,assertBondMatches};
