'use strict';

// Keep the upstream GLSL file byte-identical; adapt only the rebuild's shader string.
const LEGACY_OFFSET = 'float r = 1.0/511.0;';
const LEGACY_ALPHA = 'sceneColor.a = max(step(0.003, d), sceneColor.a);';

function transform(shader, mode) {
    if (typeof shader !== 'string') throw new TypeError('GLSL source is required');
    if (mode === 'original') return shader;
    if (mode !== 'resolution-safe') throw new RangeError('Unknown outline mode');
    if (shader.split(LEGACY_OFFSET).length !== 2 ||
        shader.split(LEGACY_ALPHA).length !== 2 ||
        !shader.includes('uniform float uRes;')) {
        throw new Error('Unexpected upstream AO shader revision');
    }
    // Use a one-texel nearest-neighbour depth offset at any resolution.
    // Keep alpha from the original scene instead of expanding opaque edge pixels.
    return shader.replace(LEGACY_OFFSET, 'float r = 1.0/uRes;')
        .replace(LEGACY_ALPHA,
            '// Preserve the input alpha at silhouette edges.');
}

function pixelOffset(resolution, mode) {
    if (!Number.isSafeInteger(resolution) || resolution < 1) {
        throw new RangeError('Positive integer resolution required');
    }
    return resolution / (mode === 'original' ? 511 : resolution);
}

module.exports = {transform, pixelOffset};
