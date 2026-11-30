"use strict";

// Structure-only model. Positions and base radii are in angstrom.
const System = require("./system");
const Elements = require("./elements");
const Lattice = require("./lattice");
const CrystalCamera = require("./publication/crystal-camera");
const SCHEMA = "speck-crystal-model-v1";
const LIMITS = Object.freeze({atoms: 20000, bonds: 160000, bytes: 24000000});
const finite3 = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
const isId = v => typeof v === "string" && v.length > 0 && v.length <= 512;
const ownElement = s => typeof s === "string" && Object.prototype.hasOwnProperty.call(Elements,s) && Number.isFinite(Elements[s].radius);
const rgb = s => [1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255);
const hex = c => "#" + c.map(v=>Math.round(v*255).toString(16).padStart(2,"0")).join("");
const shiftPoint = (p,s) => p.map((x,i)=>x-s[i]);
function styleOf(a) {
    const s = a.style === undefined ? {} : a.style;
    if(!s || typeof s !== "object" || Array.isArray(s)) throw Error("Invalid atom style");
    if(s.color !== undefined && !/^#[0-9a-f]{6}$/i.test(s.color)) throw Error("Invalid atom color");
    if(s.radius !== undefined && (!Number.isFinite(s.radius)||s.radius<=0||s.radius>100)) throw Error("Invalid base radius in angstrom");
    if(s.radiusScale !== undefined && (!Number.isFinite(s.radiusScale)||s.radiusScale<=0||s.radiusScale>20)) throw Error("Invalid relative radius");
    if(s.radius!==undefined && s.radiusScale!==undefined) throw Error("Specify either radius or radiusScale");
    return Object.assign({},s.color===undefined?{}:{color:s.color},{radius:s.radius !== undefined ? s.radius : Elements[a.symbol].radius*(s.radiusScale===undefined?1:s.radiusScale)});
}
function cellOf(cell) {
    if(cell===null || cell===undefined) return null;
    if(!cell || !finite3(cell.origin)||!Array.isArray(cell.vectors)||cell.vectors.length!==3||!cell.vectors.every(finite3))
        throw Error("Invalid crystal lattice");
    CrystalCamera.orientation(cell.vectors,[0,0,1],"uvw");
    const reps=cell.reps===undefined?[1,1,1]:cell.reps;
    if(!finite3(reps)||!reps.every(n=>Number.isSafeInteger(n)&&n>=1&&n<=200)||reps.reduce((a,b)=>a*b,1)>20000)
        throw Error("Invalid crystal replication");
    return {origin:cell.origin.slice(),vectors:cell.vectors.map(v=>v.slice()),repX:reps[0],repY:reps[1],repZ:reps[2],showCell:cell.showCell!==false,showSubcellLines:cell.showSubcellLines===true};
}
function boundsPoints(system) {
    if(!system.cell) return [];
    const c=system.cell;
    const lines=Lattice.buildLineArrays(Object.assign({},c,{showSubcellLines:false}),{showSubcellLines:false});
    const pts=[];
    for(let i=0;i<lines.positions.length;i+=3) pts.push(lines.positions.slice(i,i+3));
    return pts;
}
function explicitBond(a,b) {
    return {atomAId:a.id,atomBId:b.id,posA:{x:a.x,y:a.y,z:a.z},posB:{x:b.x,y:b.y,z:b.z},
        radA:a.style.radius,radB:b.style.radius,
        colA:{r:0,g:0,b:0},colB:{r:0,g:0,b:0},cutoff:0};
}
function validateSource(source) {
    if(!source || !isId(source.id) || !Number.isSafeInteger(source.revision) || source.revision<0)
        throw Error("Invalid committed source revision");
}
function fromPayload(m) {
    if(!m||m.schema!==SCHEMA||m.units!=="angstrom"||m.coordinates!=="cartesian-right-handed")
        throw Error("Unsupported structure schema or coordinates");
    validateSource(m.source);
    if(!Array.isArray(m.atoms)||m.atoms.length<1||m.atoms.length>LIMITS.atoms)
        throw Error("Unsupported atom count");
    if(m.bonds!==undefined && (!Array.isArray(m.bonds)||m.bonds.length>LIMITS.bonds))
        throw Error("Unsupported bond count");
    const system=System.new(), ids=new Map(), cell=cellOf(m.cell);
    for(const a of m.atoms) {
        if(!a||!isId(a.id)||ids.has(a.id)||!ownElement(a.symbol)||!finite3(a.position))
            throw Error("Invalid or duplicate atom");
        const atom={id:a.id,symbol:a.symbol,x:a.position[0],y:a.position[1],z:a.position[2],style:styleOf(a)};
        ids.set(a.id,atom);system.atoms.push(atom);
    }
    system.cell=cell;
    const points=system.atoms.map(a=>[a.x,a.y,a.z]).concat(boundsPoints(system));
    const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
    for(const p of points) for(let i=0;i<3;i++){min[i]=Math.min(min[i],p[i]);max[i]=Math.max(max[i],p[i]);}
    const center=min.map((v,i)=>v/2+max[i]/2);
    for(const a of system.atoms){[a.x,a.y,a.z]=shiftPoint([a.x,a.y,a.z],center);if(!finite3([a.x,a.y,a.z]))throw Error("Invalid centered atom");}
    if(cell) cell.origin=shiftPoint(cell.origin,center);
    system.originShift=center;
    system.source={id:m.source.id,revision:m.source.revision};
    if(m.bonds===undefined) {
        System.calculateBonds(system,LIMITS.bonds);
        if(system.bonds.length>LIMITS.bonds)throw Error("Too many automatic bonds");
        system.autoBonds=true;
    } else {
        const seen=new Set();
        system.bonds=m.bonds.map(b=>{
            if(!b||b.a===b.b||!ids.has(b.a)||!ids.has(b.b))throw Error("Invalid bond endpoints");
            const key=JSON.stringify([b.a,b.b].sort());
            if(seen.has(key))throw Error("Duplicate bond");
            seen.add(key);return explicitBond(ids.get(b.a),ids.get(b.b));
        });
        system.autoBonds=false;
    }
    return system;
}
function fromXYZ(text) {
    if(typeof text!=="string"||text.length>LIMITS.bytes)throw Error("XYZ file too large");
    const lines=text.replace(/\r/g,"").trimStart().split("\n");
    if(!/^\d+$/.test(lines[0].trim()))throw Error("Expected XYZ atom count");
    const n=Number(lines[0]);
    if(n<1||n>LIMITS.atoms||lines.length<n+2)throw Error("Invalid XYZ atom count");
    const atoms=[];
    for(let i=0;i<n;i++){
        const parts=lines[i+2].trim().split(/\s+/);
        if(parts.length<4||!parts.slice(1,4).every(v=>v!==""&&Number.isFinite(Number(v))))throw Error("Invalid XYZ line "+(i+3));
        atoms.push({id:"atom-"+(i+1),symbol:parts[0],position:parts.slice(1,4).map(Number)});
    }
    const lattice=lines[1].match(/(?:^|\s)Lattice="([^"]+)"/i);
    let cell=null;
    if(lattice){
        const a=lattice[1].trim().split(/\s+/).map(Number);
        if(a.length!==9||!a.every(Number.isFinite))throw Error("Invalid extended XYZ lattice");
        cell={origin:[0,0,0],vectors:[a.slice(0,3),a.slice(3,6),a.slice(6,9)]};
    }
    return {schema:SCHEMA,units:"angstrom",coordinates:"cartesian-right-handed",source:{id:"local-xyz",revision:0},atoms,cell};
}
function toPayload(system) {
    const shift=system.originShift||[0,0,0];
    const unshift=p=>p.map((x,i)=>x+shift[i]);
    return Object.assign({schema:SCHEMA,units:"angstrom",coordinates:"cartesian-right-handed",
        source:system.source||{id:"local",revision:0},
        atoms:system.atoms.map(a=>({id:a.id,symbol:a.symbol,position:unshift([a.x,a.y,a.z]),style:Object.assign({},a.style)})),
        cell:system.cell?{origin:unshift(system.cell.origin),vectors:system.cell.vectors,reps:[system.cell.repX,system.cell.repY,system.cell.repZ],showCell:system.cell.showCell,showSubcellLines:system.cell.showSubcellLines}:null},
        system.autoBonds?{}:{bonds:system.bonds.map(b=>({a:b.atomAId,b:b.atomBId}))});
}
function atomStyle(atom) {return {radius:atom.style && atom.style.radius!==undefined ? atom.style.radius : Elements[atom.symbol].radius,color:atom.style && atom.style.color?rgb(atom.style.color):Elements[atom.symbol].color};}
module.exports={SCHEMA,LIMITS,fromPayload,fromXYZ,toPayload,boundsPoints,atomStyle,styleOf,hex,validateSource};
