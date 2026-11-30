'use strict';

// Color compositing occurs after the original Speck WebGL passes.
function normalize(value) {
    if(value===undefined||value===null||value==='transparent')return 'transparent';
    if(typeof value!=='string'||!/^#[0-9a-fA-F]{6}$/.test(value))
        throw new Error('Background must be transparent or #RRGGBB');
    return value.toLowerCase();
}
function compositeCanvas(source,background,doc) {
    var color=normalize(background);
    if(color==='transparent')return source;
    if(!source||!Number.isSafeInteger(source.width)||!Number.isSafeInteger(source.height)||
       source.width<=0||source.height<=0||!doc||typeof doc.createElement!=='function')
        throw new Error('Canvas and document are required for opaque PNG');
    var target=doc.createElement('canvas');
    target.width=source.width;target.height=source.height;
    var ctx=target.getContext('2d');
    if(!ctx)throw new Error('Canvas2D background compositing unavailable');

    // Reading the default WebGL framebuffer avoids implementation-dependent
    // drawImage alpha handling for RGB values in zero-alpha source pixels.
    // The renderer and its WebGL resources remain completely untouched.
    var gl=typeof source.getContext==='function'&&source.getContext('webgl');
    if(gl) {
        if(gl.isContextLost&&gl.isContextLost())
            throw new Error('WebGL context lost during PNG export');
        if(gl.getParameter(gl.FRAMEBUFFER_BINDING)!==null)
            throw new Error('Opaque PNG export requires the default WebGL framebuffer');
        var width=source.width,height=source.height;
        var raw=new Uint8Array(width*height*4);
        gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,raw);
        var rgba=ctx.createImageData(width,height);
        var rgb=[1,3,5].map(function(i){return parseInt(color.slice(i,i+2),16);});
        // WebGL readPixels is bottom-up; Canvas ImageData is top-down.
        for(var y=0;y<height;y++)for(var x=0;x<width;x++) {
            var from=4*((height-1-y)*width+x);
            var to=4*(y*width+x),alpha=raw[from+3];
            for(var c=0;c<3;c++)
                rgba.data[to+c]=Math.round(
                    (raw[from+c]*alpha+rgb[c]*(255-alpha))/255);
            rgba.data[to+3]=255;
        }
        ctx.putImageData(rgba,0,0);
        return target;
    }

    // Retain the existing path for non-WebGL input canvases.
    ctx.fillStyle=color;
    ctx.fillRect(0,0,target.width,target.height);
    ctx.drawImage(source,0,0);
    return target;
}
module.exports={normalize:normalize,compositeCanvas:compositeCanvas};
