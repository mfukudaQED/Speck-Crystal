'use strict';

// Encode a shareable view with a plain 16-element matrix for stable JSON.
var View = require('../view');

function rotationArray(rotation) {
    if (!rotation || typeof rotation !== 'object') {
        throw new Error('Share view requires a 4x4 rotation matrix');
    }
    var values = [];
    for (var i = 0; i < 16; i++) {
        var value = rotation[i];
        if (typeof value !== 'number' || !Number.isFinite(value)) {
            throw new Error('Share view rotation requires 16 finite numbers');
        }
        values.push(value);
    }
    if (Array.isArray(rotation) && rotation.length !== 16) {
        throw new Error('Share view rotation must have 16 elements');
    }
    return values;
}

function snapshot(view) {
    if (!view || typeof view !== 'object' || Array.isArray(view)) {
        throw new Error('Share view data must be an object');
    }
    var result = Object.assign({}, view);
    result.rotation = rotationArray(view.rotation);
    return result;
}

function restore(jsonView) {
    if (!jsonView || typeof jsonView !== 'object' || Array.isArray(jsonView)) {
        throw new Error('Shared view must be an object');
    }
    var input = Object.assign({}, jsonView);
    // Accept current numeric-key legacy URLs as well as canonical arrays.
    input.rotation = rotationArray(jsonView.rotation);
    // Reuse the existing View constructor for a WebGL-compatible typed matrix.
    var restored = View.deserialize(JSON.stringify(input));
    if (!ArrayBuffer.isView(restored.rotation) ||
        restored.rotation.length !== 16) {
        throw new Error('Shared view rotation could not be restored');
    }
    for (var i = 0; i < 16; i++) {
        if (!Number.isFinite(restored.rotation[i])) {
            throw new Error('Shared view rotation is not finite');
        }
    }
    return restored;
}

module.exports = {snapshot: snapshot, restore: restore, rotationArray: rotationArray};
