'use strict';

// This module never replaces Speck's color, normal, multi-view AO, FXAA or DOF passes.
var AO_COMPLETE = 1024;

function fingerprint(view) {
    if (!view || typeof view !== 'object') {
        throw new TypeError('View is required');
    }
    return JSON.stringify(view);
}

function progress(renderer) {
    if (!renderer || typeof renderer.getAOProgress !== 'function') {
        throw new TypeError('A native Speck renderer is required');
    }
    var value = renderer.getAOProgress();
    if (!Number.isFinite(value) || value < 0) {
        throw new Error('Invalid original Speck AO progress');
    }
    return value;
}

function prepare(options) {
    options = options || {};
    var renderer = options.renderer;
    var canvas = options.canvas;
    var view = options.view;
    var getSystem = options.getSystem;
    var schedule = options.requestFrame ||
        (typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame : null);
    var onProgress = typeof options.onProgress === 'function' ?
        options.onProgress : function() {};
    if (!canvas || typeof canvas.toBlob !== 'function' ||
        typeof getSystem !== 'function' || typeof schedule !== 'function') {
        return Promise.reject(new TypeError('Missing canvas, system provider, or frame scheduler'));
    }
    var initialView;
    try {
        initialView = fingerprint(view);
        progress(renderer);
    } catch (err) {
        return Promise.reject(err);
    }
    var initialSystem = getSystem();
    return new Promise(function(resolve, reject) {
        var settled = false;
        function fail(err) {
            if (!settled) {
                settled = true;
                reject(err);
            }
        }
        function unchanged() {
            return getSystem() === initialSystem &&
                fingerprint(view) === initialView &&
                !(options.signal && options.signal.aborted) &&
                !(options.isSceneDirty && options.isSceneDirty());
        }
        function step() {
            if (settled) return;
            try {
                if (!unchanged()) {
                    throw new Error('Scene or camera changed during AO capture; retry');
                }
                var p = progress(renderer);
                onProgress(Math.min(1, p));
                if (p < 1) {
                    schedule(step);
                    return;
                }
                // The native display pass is retained, including its AO, FXAA and DOF.
                renderer.render(view);
                // Optional output-only compositing cannot modify WebGL render targets.
                var encodingCanvas = options.createOutputCanvas ?
                    options.createOutputCanvas(canvas) : canvas;
                if (!encodingCanvas || encodingCanvas.width !== canvas.width ||
                    encodingCanvas.height !== canvas.height ||
                    typeof encodingCanvas.toBlob !== 'function') {
                    throw new Error('Invalid output compositor canvas');
                }
                encodingCanvas.toBlob(function(blob) {
                    if (settled) return;
                    try {
                        if (!unchanged()) {
                            throw new Error('Scene changed while encoding the PNG');
                        }
                        if (!blob || blob.size === 0 || blob.type !== 'image/png') {
                            throw new Error('Original Speck PNG encoding failed');
                        }
                        settled = true;
                        resolve({blob:blob, aoSamples:AO_COMPLETE,
                            width:canvas.width, height:canvas.height,
                            renderer:'original-speck-multiview-ao'});
                    } catch(err) {
                        fail(err);
                    }
                }, 'image/png');
            } catch (err) {
                fail(err);
            }
        }
        schedule(step);
    });
}

module.exports = {prepare:prepare, progress:progress,
    fingerprint:fingerprint, AO_COMPLETE:AO_COMPLETE};
