'use strict';

// Preserve the source shader byte-for-byte; only transform the independent rebuild.
const BRANCH_A = 'gl_FragColor = rgbA;';
const BRANCH_B = 'gl_FragColor = rgbB;';
const REPLACEMENT_A = 'gl_FragColor = vec4(rgbA.rgb, rgbM.a);';
const REPLACEMENT_B = 'gl_FragColor = vec4(rgbB.rgb, rgbM.a);';

function transform(shader, mode) {
    if (typeof shader !== 'string') throw new TypeError('FXAA GLSL source is required');
    if (mode === 'original') return shader;
    if (mode !== 'alpha-safe') throw new RangeError('Unknown FXAA alpha mode');
    for (const needle of [BRANCH_A, BRANCH_B, 'vec4 rgbM  = texture2D(uTexture, texCoords);']) {
        if (shader.split(needle).length !== 2) {
            throw new Error('Unexpected upstream FXAA shader revision');
        }
    }
    // RGB uses the original FXAA filter, while alpha comes from the input center texel.
    // This prevents color-dependent FXAA sample positions from changing coverage.
    return shader.replace(BRANCH_A, REPLACEMENT_A)
        .replace(BRANCH_B, REPLACEMENT_B);
}

module.exports = {transform};
