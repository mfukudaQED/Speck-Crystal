'use strict';

// All lattice vectors and directions use a right-handed Cartesian coordinate system.
var glm = require('../gl-matrix');

function dot(a,b) { return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; }
function cross(a,b) {
    return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
}
function addScaled(a,b,s) { return [a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s]; }
function norm(v) { return Math.sqrt(dot(v,v)); }
function unit(v) {
    var n=norm(v);
    if (!Number.isFinite(n) || n<1e-12) throw new Error('Zero or invalid camera direction');
    return v.map(function(x){return x/n;});
}
function readTriple(text,integer) {
    var parts=String(text).trim().split(/[\s,]+/);
    if(parts.length!==3)throw new Error('Exactly three Cartesian components or indices are required');
    var vec=parts.map(Number);
    if(vec.some(function(v){return !Number.isFinite(v) || (integer&&!Number.isSafeInteger(v));}))
        throw new Error('Non-finite lattice component or non-integer Miller index');
    return vec;
}
function parseCell(text) {
    var rows=String(text||'').trim().split(/[;\n]+/).filter(function(s){return s.trim().length>0;});
    if(rows.length!==3)throw new Error('Enter exactly three lattice vectors a, b, c');
    var cell=rows.map(function(row){return readTriple(row,false);});
    validateCell(cell);
    return cell;
}
function validateCell(cell) {
    if(!Array.isArray(cell)||cell.length!==3||cell.some(function(v){
        return !Array.isArray(v)||v.length!==3||v.some(function(x){return !Number.isFinite(x);});
    }))throw new Error('Three finite lattice vectors are required');
    var vol=dot(cell[0],cross(cell[1],cell[2]));
    var scale=norm(cell[0])*norm(cell[1])*norm(cell[2]);
    if(!Number.isFinite(scale)||scale<1e-20||Math.abs(vol)/scale<1e-8)
        throw new Error('Degenerate or nearly singular lattice cell');
    return vol;
}
function direction(cell,indices,kind) {
    var vol=validateCell(cell);
    if(!Array.isArray(indices)||indices.length!==3||indices.some(function(n){
        return !Number.isSafeInteger(n);
    })||indices.every(function(n){return n===0;}))
        throw new Error('A nonzero integer [uvw] or (hkl) triplet is required');
    var v=[0,0,0];
    if(kind==='uvw') {
        for(var i=0;i<3;i++) v=addScaled(v,cell[i],indices[i]);
    } else if(kind==='hkl') {
        for(var j=0;j<3;j++) {
            var reciprocal=cross(cell[(j+1)%3],cell[(j+2)%3]).map(function(x){return x/vol;});
            v=addScaled(v,reciprocal,indices[j]);
        }
    } else throw new Error('Camera mode must be uvw or hkl');
    return unit(v);
}
function orientation(cell,indices,kind) {
    // The camera looks towards the origin from the positive selected direction.
    var z=direction(cell,indices,kind);
    var up=[0,1,0];
    if(Math.abs(dot(z,up))>0.98)up=[0,0,1];
    if(Math.abs(dot(z,up))>0.98)up=[1,0,0];
    var x=unit(cross(up,z));
    var y=unit(cross(z,x));
    var m=glm.mat4.create();
    // gl-matrix stores columns; the camera world-to-view basis is in rows.
    m[0]=x[0];m[4]=x[1];m[8]=x[2];
    m[1]=y[0];m[5]=y[1];m[9]=y[2];
    m[2]=z[0];m[6]=z[1];m[10]=z[2];
    return m;
}
module.exports={parseCell:parseCell,readIndices:function(s){return readTriple(s,true);},
    validateCell:validateCell,direction:direction,orientation:orientation};
