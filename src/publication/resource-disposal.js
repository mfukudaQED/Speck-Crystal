'use strict';

// Only releases objects owned by this renderer; shared shader programs are untouched.
function releaseFramebuffers(gl, items) {
    var count=0;
    var seen=new Set();
    (items||[]).forEach(function(item){
        if(!item || !item.fb || seen.has(item.fb)) return;
        seen.add(item.fb);
        gl.deleteFramebuffer(item.fb);
        count++;
    });
    return count;
}
function releaseTextures(gl, items) {
    var count=0;
    var seen=new Set();
    (items||[]).forEach(function(item){
        if(!item || !item.texture || seen.has(item.texture)) return;
        seen.add(item.texture);
        gl.deleteTexture(item.texture);
        count++;
    });
    return count;
}
function releaseAttribs(gl, attribs) {
    var count=0;
    var seen=new Set();
    if(!attribs)return 0;
    Object.keys(attribs).forEach(function(name){
        var buffer=attribs[name] && attribs[name].buffer &&
            attribs[name].buffer.buffer;
        if(!buffer || seen.has(buffer)) return;
        seen.add(buffer);
        gl.deleteBuffer(buffer);
        count++;
    });
    return count;
}
module.exports={releaseFramebuffers:releaseFramebuffers,
    releaseTextures:releaseTextures,releaseAttribs:releaseAttribs};
