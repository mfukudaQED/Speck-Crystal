precision highp float;
attribute vec3 aPosition;
attribute vec4 aColor;
uniform mat4 uProjection;
uniform mat4 uModel;
varying vec4 vColor;
void main() {
    gl_Position=uProjection*uModel*vec4(aPosition,1.0);
    vColor=aColor;
}
// __split__
precision highp float;
varying vec4 vColor;
uniform sampler2D uSceneDepth;
uniform float uRes;
void main() {
    float sceneDepth=texture2D(uSceneDepth,gl_FragCoord.xy/uRes).r;
    if(gl_FragCoord.z>sceneDepth+0.00003)discard;
    gl_FragColor=vColor;
}
