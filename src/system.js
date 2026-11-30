"use strict";

var glm = require("./gl-matrix")

var elements = require("./elements");
var consts = require("./const");

var newSystem = module.exports.new = function() {
    return {
        atoms: [],
        farAtom: undefined,
        bonds: []
    }
};


var calculateBonds = module.exports.calculateBonds = function(s, maxBonds) {
    var bonds = [];
    var sorted = s.atoms.slice();
    sorted.sort(function(a, b) {
        return a.z - b.z;
    });
    for (var i = 0; i < sorted.length; i++) {
        var a = sorted[i];
        var j = i + 1;
        while(j < sorted.length && sorted[j].z < sorted[i].z + 2.5 * 2 * consts.MAX_ATOM_RADIUS) {
            var b = sorted[j];
            var l = glm.vec3.fromValues(a.x, a.y, a.z);
            var m = glm.vec3.fromValues(b.x, b.y, b.z);
            var d = glm.vec3.distance(l, m);
            var ea = elements[a.symbol];
            var eb = elements[b.symbol];
            if (d < 2.5*(ea.radius+eb.radius)) {
                if (maxBonds !== undefined && bonds.length >= maxBonds) throw Error("Too many automatic bonds");
                bonds.push({
                    atomAId: a.id,
                    atomBId: b.id,
                    posA: {
                        x: a.x,
                        y: a.y,
                        z: a.z
                    },
                    posB: {
                        x: b.x,
                        y: b.y,
                        z: b.z
                    },
                    radA: ea.radius,
                    radB: eb.radius,
                    colA: {
                        r: ea.color[0],
                        g: ea.color[1],
                        b: ea.color[2]
                    },
                    colB: {
                        r: eb.color[0],
                        g: eb.color[1],
                        b: eb.color[2]
                    },
                    cutoff: d/(ea.radius+eb.radius)
                });
            }
            j++;
        }
    }
    bonds.sort(function(a, b) {
        return a.cutoff - b.cutoff;
    });
    s.bonds = bonds;
}


var addAtom = module.exports.addAtom = function(s, symbol, x, y, z) {
    s.atoms.push({
        symbol: symbol,
        x: x,
        y: y,
        z: z,
    });
};

var getCentroid = module.exports.getCentroid = function(s) {
    var xsum = 0;
    var ysum = 0;
    var zsum = 0;
    for (var i = 0; i < s.atoms.length; i++) {
        xsum += s.atoms[i].x;
        ysum += s.atoms[i].y;
        zsum += s.atoms[i].z;
    }
    return {
        x: xsum/s.atoms.length,
        y: ysum/s.atoms.length,
        z: zsum/s.atoms.length
    };
};

var center = module.exports.center = function(s) {
    var shift = getCentroid(s);
    for (var i = 0; i < s.atoms.length; i++) {
        var atom = s.atoms[i];
        atom.x -= shift.x;
        atom.y -= shift.y;
        atom.z -= shift.z;
    }
}

var getFarAtom = module.exports.getFarAtom = function(s) {
    if (s.farAtom !== undefined) {
        return s.farAtom;
    }
    s.farAtom = s.atoms[0];
    var maxd = 0.0;
    for (var i = 0; i < s.atoms.length; i++) {
        var atom = s.atoms[i];
        var r = atom.style && atom.style.radius!==undefined ? atom.style.radius : elements[atom.symbol].radius;
        var rd = Math.sqrt(r*r + r*r + r*r) * 2.5;
        var d = Math.sqrt(atom.x*atom.x + atom.y*atom.y + atom.z*atom.z) + rd;
        if (d > maxd) {
            maxd = d;
            s.farAtom = atom;
        }
    }
    return s.farAtom;
}

var getRadius = module.exports.getRadius = function(s) {
    var atom = getFarAtom(s);
    var r = consts.MAX_ATOM_RADIUS;
    var rd = Math.sqrt(r*r + r*r + r*r) * 2.5;
    var radius = Math.sqrt(atom.x*atom.x + atom.y*atom.y + atom.z*atom.z) + rd;
    for (var a of s.atoms) radius = Math.max(radius, Math.hypot(a.x,a.y,a.z)+Math.sqrt(3)*2.5*(a.style && a.style.radius!==undefined ? a.style.radius : consts.MAX_ATOM_RADIUS));
    if (s.cell) {
        var c=s.cell, p=c.origin, v=c.vectors;
        for (var i of [0,c.repX]) for (var j of [0,c.repY]) for (var k of [0,c.repZ]) {
            var q=p.map((x,l)=>x+i*v[0][l]+j*v[1][l]+k*v[2][l]);
            radius=Math.max(radius,Math.hypot(...q)+0.01);
        }
    }
    return radius;
}
