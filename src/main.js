"use strict";

var fs = require("fs");
var kb = require("keyboardjs");
var lz = require("lz-string");
var $ = require("jquery");

var Renderer = require("./renderer");
var View = require("./view");
var System = require("./system");
var Model = require("./model");
var Transfer = require("./transfer");
var samples = require("./samples");
var elements = require("./elements");
var presets = require("./presets");
var mimetypes = require("./mimetypes");
var NativeCapture = require("./publication/native-capture");
var CrystalCamera = require("./publication/crystal-camera");
var Background = require("./publication/background");
var ShareView = require("./publication/share-view");

window.onerror = function(e, url, line) {
    var error = document.getElementById("error");
    error.style.display = "block";
    var error = document.getElementById("error-text");
    error.textContent = "Error at line " + line + ": " + e;
}

kb.active = function(key) {
    var keys = kb.activeKeys();
    for (var i = 0; i < keys.length; i++) {
        if (key === keys[i]) {
            return true;
        }
    }
    return false;
}

var system = System.new();
var view = View.new();
var renderer = null;
var needReset = false;

var renderContainer;

var loadGeneration=0, onModelLoaded=function(){};
function status(message) {
    document.getElementById("structure-status").textContent=message;
}
function loadModel(payload, restoredView) {
    var next=Model.fromPayload(payload);
    var nextView=restoredView||View.clone(view);
    nextView.crystalCell=next.cell?next.cell.vectors:null;
    nextView.crystalOrientation=null;
    if(payload.bonds!==undefined)nextView.bonds=next.bonds.length>0;
    if(!restoredView)View.center(nextView,next);
    try { renderer.setSystem(next,nextView); }
    catch(err) {
        if(system.atoms.length)renderer.setSystem(system,view);
        throw err;
    }
    system=next;view=nextView;loadGeneration++;
    needReset=true;onModelLoaded();
    status("Loaded "+system.atoms.length+" atoms; "+system.bonds.length+" candidate/explicit bonds.");
}
function loadXYZ(data) {loadModel(Model.fromXYZ(data));}
function loadSample() {
    var selector=document.getElementById("controls-sample"), generation=++loadGeneration;
    $.ajax({url:"static/samples/"+selector.value,success:function(data){
        if(generation!==loadGeneration)return;
        try{loadXYZ(data);}catch(err){status(err.message);}
    },error:function(){if(generation===loadGeneration)status("Cannot load sample.");}});
}
function restoreSharedView(data) {
    var next=View.new();
    if(!data||typeof data!=="object")throw Error("Invalid shared view");
    var rotation=ShareView.rotationArray(data.rotation);
    next.rotation=new Float32Array(rotation);
    for(var k of ["zoom","atomScale","relativeAtomScale","bondScale","ao","brightness","outline","bondThreshold","bondShade","atomShade","dofStrength","dofPosition"]){
        if(Number.isFinite(data[k]))next[k]=data[k];
    }
    if(data.translation&&Number.isFinite(data.translation.x)&&Number.isFinite(data.translation.y))next.translation={x:data.translation.x,y:data.translation.y};
    next.bonds=data.bonds===true;
    if([256,512,768,1024,1536,2048].includes(data.resolution))next.resolution=data.resolution;
    if([16,32,64,128,256,512,1024,2048].includes(data.aoRes))next.aoRes=data.aoRes;
    if(Number.isInteger(data.fxaa)&&data.fxaa>=0&&data.fxaa<=32)next.fxaa=data.fxaa;
    if([0,1,2,4,8,16,32,64,128,256].includes(data.spf))next.spf=data.spf;
    next.publicationBackground=Background.normalize(data.publicationBackground);
    View.resolve(next);
    return next;
}

window.onload = function() {

    renderContainer = document.getElementById("render-container");

    var imposterCanvas = document.getElementById("renderer-canvas");

    renderer = new Renderer(imposterCanvas, view.resolution, view.aoRes, {
        outlineMode: 'original',
        fxaaMode: 'original'
    });

    var selector = document.getElementById("controls-sample");
    for (var i = 0; i < samples.length; i++) {
        var sample = samples[i];
        var option = document.createElement("option");
        option.value = sample.file;
        option.innerHTML = sample.name;
        if (i === 0) {
            option.selected = "selected";
        }
        selector.appendChild(option);
    }

    selector.addEventListener("change", loadSample);

    var lastX = 0.0;
    var lastY = 0.0;
    var buttonDown = false;

    renderContainer.addEventListener("mousedown", function(e) {
        document.body.style.cursor = "none";
        if (e.button == 0) {
            buttonDown = true;
        }
        lastX = e.clientX;
        lastY = e.clientY;
    });

    window.addEventListener("mouseup", function(e) {
        document.body.style.cursor = "";
        if (e.button == 0) {
            buttonDown = false;
        }
    });

    setInterval(function() {
        if (!buttonDown) {
            document.body.style.cursor = "";
        }
    }, 10);

    window.addEventListener("mousemove", function(e) {
        if (!buttonDown) {
            return;
        }
        var dx = e.clientX - lastX;
        var dy = e.clientY - lastY;
        if (dx == 0 && dy == 0) {
            return;
        }
        lastX = e.clientX;
        lastY = e.clientY;
        if (e.shiftKey) {
            View.translate(view, dx, dy);
        } else {
            View.rotate(view, dx, dy);
            view.crystalOrientation = null;
            document.getElementById("crystal-camera-status").textContent =
                "Free rotation (previous crystallographic preset no longer exact).";
        }
        needReset = true;

    });

    renderContainer.addEventListener("wheel", function(e) {
        var wd = 0;
        if (e.deltaY < 0) {
            wd = 1;
        }
        else {
            wd = -1;
        }
        if (kb.active("a")) {
            view.atomScale += wd/100;
            View.resolve(view);
            document.getElementById("atom-radius").value = Math.round(view.atomScale * 100);
            needReset = true;
        } else if (kb.active("z")) {
            var scale = view.relativeAtomScale;
            scale += wd/100;
            view.relativeAtomScale += wd/100;
            View.resolve(view);
            document.getElementById("relative-atom-radius").value = Math.round(view.relativeAtomScale * 100);
            needReset = true;
        } else if (kb.active("d")) {
            view.dofStrength += wd/100;
            View.resolve(view);
            document.getElementById("dof-strength").value = Math.round(view.dofStrength * 100);
        } else if (kb.active("p")) {
            view.dofPosition += wd/100;
            View.resolve(view);
            document.getElementById("dof-position").value = Math.round(view.dofPosition * 100);
        } else if (kb.active("b")) {
            view.bondScale += wd/100;
            View.resolve(view);
            document.getElementById("bond-radius").value = Math.round(view.bondScale * 100);
            needReset = true;
        } else if (kb.active("s")) {
            view.bondShade += wd/100;
            View.resolve(view);
            document.getElementById("bond-shade").value = Math.round(view.bondShade * 100);
            needReset = true;
        } else if (kb.active("w")) {
            view.atomShade += wd/100;
            View.resolve(view);
            document.getElementById("atom-shade").value = Math.round(view.atomShade * 100);
            needReset = true;
        } else if (kb.active("o")) {
            view.ao += wd/100;
            View.resolve(view);
            document.getElementById("ambient-occlusion").value = Math.round(view.ao * 100);
        } else if (kb.active("l")) {
            view.brightness += wd/100;
            View.resolve(view);
            document.getElementById("brightness").value = Math.round(view.brightness * 100);
        } else if (kb.active("q")) {
            view.outline += wd/100;
            View.resolve(view);
            document.getElementById("outline-strength").value = Math.round(view.outline * 100);
        } else {
            view.zoom = view.zoom * (wd === 1 ? 1/0.9 : 0.9);
            View.resolve(view);
            needReset = true;
        }
        e.preventDefault();
    });

    // Touch gestures are confined to the render canvas; controls keep native scrolling.
    var previousTouch=null;
    function touchState(e) {
        if(e.touches.length===1)return {n:1,x:e.touches[0].clientX,y:e.touches[0].clientY,d:0};
        if(e.touches.length>=2){var a=e.touches[0],b=e.touches[1];return {n:2,x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)};}
        return null;
    }
    renderContainer.addEventListener("touchstart",function(e){previousTouch=touchState(e);e.preventDefault();},{passive:false});
    renderContainer.addEventListener("touchmove",function(e){
        var t=touchState(e), p=previousTouch;previousTouch=t;
        if(!p||!t||p.n!==t.n){e.preventDefault();return;}
        var dx=t.x-p.x,dy=t.y-p.y;
        if(t.n===1){View.rotate(view,dx,dy);view.crystalOrientation=null;}
        else{
            View.translate(view,dx*view.resolution/renderContainer.clientWidth,dy*view.resolution/renderContainer.clientHeight);
            if(p.d>0&&t.d>0)view.zoom*=t.d/p.d;
            View.resolve(view);
        }
        needReset=true;e.preventDefault();
    },{passive:false});
    for(var eventName of ["touchend","touchcancel"])renderContainer.addEventListener(eventName,function(e){previousTouch=touchState(e);e.preventDefault();},{passive:false});

    var buttonUpColor = "#bbb";
    var buttonDownColor = "#3bf";

    function hideAllControls() {
        document.getElementById("controls-structure").style.display = "none";
        document.getElementById("controls-render").style.display = "none";
        document.getElementById("controls-share").style.display = "none";
        document.getElementById("controls-help").style.display = "none";
        document.getElementById("controls-about").style.display = "none";
        document.getElementById("menu-button-structure").style.background = buttonUpColor;
        document.getElementById("menu-button-render").style.background = buttonUpColor;
        document.getElementById("menu-button-share").style.background = buttonUpColor;
        document.getElementById("menu-button-help").style.background = buttonUpColor;
        document.getElementById("menu-button-about").style.background = buttonUpColor;
    }

    function showControl(id) {
        hideAllControls();
        document.getElementById("controls-" + id).style.display = "block";
        document.getElementById("menu-button-" + id).style.background = buttonDownColor;
    }

    document.getElementById("menu-button-structure").addEventListener("click", function() {
        showControl("structure");
    });
    document.getElementById("menu-button-render").addEventListener("click", function() {
        showControl("render");
    });
    document.getElementById("menu-button-share").addEventListener("click", function() {
        showControl("share");
    });
    document.getElementById("menu-button-help").addEventListener("click", function() {
        showControl("help");
    });
    document.getElementById("menu-button-about").addEventListener("click", function() {
        showControl("about");
    });

    showControl("render");

    function refreshPublicationControls() {
        var background = Background.normalize(view.publicationBackground);
        document.getElementById("publication-bg-mode").value =
            background === "transparent" ? "transparent" : "solid";
        if (background !== "transparent")
            document.getElementById("publication-bg-color").value = background;
        renderContainer.style.background = background === "transparent" ?
            "radial-gradient(#fff, #aaa)" : background;
        document.getElementById("publication-bg-status").textContent =
            background === "transparent" ? "Transparent PNG; preview uses original Speck background." :
            "Opaque PNG: " + background;
        if (Array.isArray(view.crystalCell) && view.crystalCell.length === 3)
            document.getElementById("crystal-cell").value =
                view.crystalCell.map(function(v){ return v.join(" "); }).join("\n");
        if (view.crystalOrientation) {
            document.getElementById("crystal-direction-type").value = view.crystalOrientation.kind;
            document.getElementById("crystal-indices").value =
                view.crystalOrientation.indices.join(" ");
            document.getElementById("crystal-camera-status").textContent =
                "Restored " + view.crystalOrientation.kind + " orientation from shared view.";
        }
    }

    function updateBackground() {
        var mode = document.getElementById("publication-bg-mode").value;
        var next = mode === "solid" ?
            document.getElementById("publication-bg-color").value : "transparent";
        view.publicationBackground = Background.normalize(next);
        refreshPublicationControls();
        // Invalidate an already prepared PNG when the background is changed.
        if (nativeCaptureURL) {
            URL.revokeObjectURL(nativeCaptureURL);
            nativeCaptureURL = null;

            downloadNative.removeAttribute("href");
            downloadNative.style.display = "none";
            nativeStatus.textContent = "Background changed; prepare a new PNG.";
        }
    }
    document.getElementById("publication-bg-mode").addEventListener("change", updateBackground);
    document.getElementById("publication-bg-color").addEventListener("input", updateBackground);

    document.getElementById("apply-crystal-camera").addEventListener("click", function() {
        var status = document.getElementById("crystal-camera-status");
        try {
            var cell = CrystalCamera.parseCell(document.getElementById("crystal-cell").value);
            var kind = document.getElementById("crystal-direction-type").value;
            var indices = CrystalCamera.readIndices(
                document.getElementById("crystal-indices").value);
            var rotation = CrystalCamera.orientation(cell, indices, kind);
            view.rotation = rotation;
            view.crystalCell = cell;
            view.crystalOrientation = {kind:kind, indices:indices};
            View.center(view, system);
            needReset = true;
            status.textContent = "Applied " + (kind === "uvw" ? "[uvw] " : "(hkl) ") +
                indices.join(" ") + " using the entered lattice.";
        } catch (error) {
            status.textContent = "Cannot set crystal view: " + error.message;
        }
    });

    function reflow() {
        var menu = document.getElementById("controls-menu");
        var ccon = document.getElementById("controls-container");

        var ww = window.innerWidth;
        var wh = window.innerHeight;

        if(ww<wh+550) {
            var size=Math.max(160,Math.min(ww-24,Math.floor(wh*0.52)));
            renderContainer.style.width=size+"px";
            renderContainer.style.height=size+"px";
            renderContainer.style.left=Math.round((ww-size)/2)+"px";
            renderContainer.style.top="12px";
            menu.style.left="12px";menu.style.top=(size+24)+"px";
            ccon.style.left="12px";ccon.style.top=(size+36+$(menu).innerHeight())+"px";
            ccon.style.bottom="12px";ccon.style.width=(ww-24)+"px";
            return;
        }
        ccon.style.width="550px";
        var rcw = Math.round(wh * 1);
        var rcm = Math.round((wh - rcw) / 2);

        renderContainer.style.height = rcw - 64 + "px";
        renderContainer.style.width = rcw - 64+ "px";
        renderContainer.style.left = rcm + 32 + "px";
        renderContainer.style.top = rcm + 32 + "px";

        menu.style.left = rcw + "px";
        menu.style.top = 32 + "px";

        ccon.style.top = 32 + $(menu).innerHeight() + 32 + "px";
        ccon.style.left = menu.style.left;
        ccon.style.bottom = "32px";
    }

    reflow();

    window.addEventListener("resize", reflow);

    document.getElementById("close-error").addEventListener("click", function() {
        document.getElementById("error").style.display = "none";
    });

    document.getElementById("xyz-button").addEventListener("click", function() {
        try {loadXYZ(document.getElementById("xyz-data").value);}catch(err){status(err.message);}
    });

    var fileInput=document.getElementById("structure-file");
    fileInput.addEventListener("change",async function(){
        var file=this.files[0];if(!file)return;
        var generation=++loadGeneration;
        try{
            if(file.size>Model.LIMITS.bytes)throw Error("Structure file too large");
            var data=await file.text();if(generation!==loadGeneration)return;
            if(/\.json$/i.test(file.name))loadModel(JSON.parse(data));
            else if(/\.xyz$/i.test(file.name))loadXYZ(data);
            else throw Error("Choose an XYZ or Speck Crystal structure JSON file");
        }catch(err){status(err.message);}
        finally{fileInput.value="";}
    });
    var atomIndex=document.getElementById("atom-style-index"), atomColor=document.getElementById("atom-style-color"),atomRadius=document.getElementById("atom-style-radius");
    function selectedAtom(){return system.atoms[Number(atomIndex.value)-1];}
    function refreshAtom(){
        var a=selectedAtom();
        atomIndex.max=system.atoms.length||1;
        document.getElementById("atom-style-id").textContent=a?a.symbol+" · "+a.id:"No atom";
        if(a){atomColor.value=Model.hex(Model.atomStyle(a).color);atomRadius.value=Model.atomStyle(a).radius;}
        document.getElementById("show-cell").checked=!!(system.cell && system.cell.showCell);
        document.getElementById("show-cell").disabled=!system.cell;
    }
    atomIndex.addEventListener("input",refreshAtom);
    function changeStyle(style){
        var a=selectedAtom();if(!a)return;
        try{
            var next=Object.assign({},system,{atoms:system.atoms.slice(),farAtom:undefined});
            next.atoms[Number(atomIndex.value)-1]=Object.assign({},a,{style:Model.styleOf({symbol:a.symbol,style})});
            renderer.setSystem(next,view);system=next;needReset=true;refreshAtom();
        }catch(err){status(err.message);}
    }
    document.getElementById("atom-style-apply").addEventListener("click",function(){changeStyle({color:atomColor.value,radius:Number(atomRadius.value)});});
    document.getElementById("atom-style-reset").addEventListener("click",function(){changeStyle({});});
    document.getElementById("show-cell").addEventListener("change",function(){
        if(!system.cell)return;
        var next=Object.assign({},system,{cell:Object.assign({},system.cell,{showCell:this.checked})});
        renderer.setSystem(next,view);system=next;needReset=true;
    });
    onModelLoaded=function(){
        atomIndex.value=1;refreshAtom();updateControls();
        document.getElementById("crystal-cell").value="";
        refreshPublicationControls();
    };

    document.getElementById("atom-radius").addEventListener("input", function(e) {
        var scale = parseInt(document.getElementById("atom-radius").value);
        view.atomScale = scale/100;
        View.resolve(view);
        needReset = true;
    });

    document.getElementById("relative-atom-radius").addEventListener("input", function(e) {
        var scale = parseInt(document.getElementById("relative-atom-radius").value);
        view.relativeAtomScale = scale/100;
        View.resolve(view);
        needReset = true;
    });

    document.getElementById("dof-strength").addEventListener("input", function(e) {
        var scale = parseInt(document.getElementById("dof-strength").value);
        view.dofStrength = scale/100;
        View.resolve(view);
    });

    document.getElementById("dof-position").addEventListener("input", function(e) {
        var scale = parseInt(document.getElementById("dof-position").value);
        view.dofPosition = scale/100;
        View.resolve(view);
    });

    document.getElementById("bond-radius").addEventListener("input", function(e) {
        var scale = parseInt(document.getElementById("bond-radius").value);
        view.bondScale = scale/100;
        View.resolve(view);
        needReset = true;
    });

    document.getElementById("bond-shade").addEventListener("input", function(e) {
        var scale = parseInt(document.getElementById("bond-shade").value);
        view.bondShade = scale/100;
        View.resolve(view);
        needReset = true;
    });


    document.getElementById("atom-shade").addEventListener("input", function(e) {
        var scale = parseInt(document.getElementById("atom-shade").value);
        view.atomShade = scale/100;
        View.resolve(view);
        needReset = true;
    });

    document.getElementById("ambient-occlusion").addEventListener("input", function(e) {
        var scale = parseInt(document.getElementById("ambient-occlusion").value);
        view.ao = scale/100;
        View.resolve(view);
    });

    document.getElementById("brightness").addEventListener("input", function(e) {
        var scale = parseInt(document.getElementById("brightness").value);
        view.brightness = scale/100;
        View.resolve(view);
    });

    document.getElementById("ao-resolution").addEventListener("change", function(e) {
        var resolution = parseInt(document.getElementById("ao-resolution").value);
        view.aoRes = resolution;
        View.resolve(view);
        renderer.setResolution(view.resolution, view.aoRes);
        needReset = true;
    });

    document.getElementById("outline-strength").addEventListener("input", function(e) {
        var scale = parseInt(document.getElementById("outline-strength").value);
        view.outline = scale/100;
        View.resolve(view);
    });

    document.getElementById("samples-per-frame").addEventListener("change", function(e) {
        var spf = parseInt(document.getElementById("samples-per-frame").value);
        view.spf = spf;
    });

    document.getElementById("resolution").addEventListener("change", function(e) {
        var resolution = parseInt(document.getElementById("resolution").value);
        view.resolution = resolution;
        View.resolve(view);
        renderer.setResolution(resolution, view.aoRes);
        needReset = true;
    });

    document.getElementById("view-preset").addEventListener("change", function(e) {
        var preset = document.getElementById("view-preset").value;
        View.override(view, presets[preset]);
        updateControls();
        renderer.setSystem(system, view);
        needReset = true;
    });

    document.getElementById("bonds").addEventListener("click", function(e) {
        view.bonds = document.getElementById("bonds").checked;
        View.resolve(view);
        renderer.setSystem(system, view);
        needReset = true;
    });

    document.getElementById("bond-threshold").addEventListener("change", function(e) {
        view.bondThreshold = parseFloat(document.getElementById("bond-threshold").value);
        View.resolve(view);
        renderer.setSystem(system, view);
        needReset = true;
    });

    document.getElementById("fxaa").addEventListener("change", function(e) {
        view.fxaa = parseInt(document.getElementById("fxaa").value);
        View.resolve(view);
    });

    document.getElementById("share-url-button").addEventListener("click", function(e) {
        var data = {
            view: ShareView.snapshot(view),
            model: Model.toPayload(system)
        }
        if(!system.atoms.length){status("Load a structure first.");return;}
        data = lz.compressToEncodedURIComponent(JSON.stringify(data));
        document.getElementById("share-url").value = location.href.split("#")[0] + "#" + data;
    });

    document.getElementById("center-button").addEventListener("click", function(e) {
        View.center(view, system);
        needReset = true;
    });

    document.getElementById("share-url").addEventListener("click", function(e) {
        this.select();
    });

    var selector = document.getElementById("download-image-format-selector");
    for (var i = 0; i < mimetypes.length; i++) {
        var m = mimetypes[i];
        var opt = document.createElement("option");
        opt.value = m;
        opt.innerHTML = m.toUpperCase();
        selector.appendChild(opt);
    }

    document.getElementById("download-image-button").addEventListener("click", function(e) {
        var imageFormatBox = document.getElementById("download-image-format-selector");
        var mimetype = "image/" + imageFormatBox.value;
        var filename = "render." + imageFormatBox.value;
        if(!system.atoms.length){e.preventDefault();status("Load a structure first.");return;}
        if(needReset){renderer.reset();needReset=false;renderer.render(view);}
        renderer.render(view);
        var outputCanvas = Background.compositeCanvas(
            document.getElementById("renderer-canvas"),
            view.publicationBackground, document);
        var imgURL = outputCanvas.toDataURL(mimetype);
        document.getElementById("download-image-button").download = filename;
        document.getElementById("download-image-button").href = imgURL;
    });


    // Experimental quality-preserving export of the fully accumulated original Speck image.
    // It does not use any Publication P2/P3 renderer or simplified screen-space AO.
    var nativeCaptureBusy = false;
    var nativeCaptureURL = null;
    var prepareNative = document.getElementById("prepare-native-speck-png");
    var downloadNative = document.getElementById("download-native-speck-png");
    var nativeStatus = document.getElementById("native-speck-status");
    prepareNative.addEventListener("click", function() {
        if (nativeCaptureBusy) return;
        if (!system.atoms.length || view.spf===0) { nativeStatus.textContent="Load a structure and use a nonzero AO samples/frame setting."; return; }
        nativeCaptureBusy = true;
        prepareNative.disabled = true;
        downloadNative.style.display = "none";
        if (nativeCaptureURL) {
            URL.revokeObjectURL(nativeCaptureURL);
            nativeCaptureURL = null;
        }
        downloadNative.removeAttribute("href");
        nativeStatus.textContent = "Accumulating the original Speck multi-view AO...";
        NativeCapture.prepare({
            renderer:renderer,
            canvas:document.getElementById("renderer-canvas"),
            view:view,
            getSystem:function() { return system; },
            isSceneDirty:function() { return needReset; },
            createOutputCanvas:function(source) {
                return Background.compositeCanvas(
                    source, view.publicationBackground, document);
            },
            onProgress:function(p) {
                nativeStatus.textContent = "Native AO: " + Math.round(p*100) + "%";
            }
        }).then(function(result) {
            if (nativeCaptureURL) URL.revokeObjectURL(nativeCaptureURL);
            nativeCaptureURL = URL.createObjectURL(result.blob);
            downloadNative.href = nativeCaptureURL;
            downloadNative.download = "speck-native-ao.png";
            downloadNative.style.display = "inline-block";
            nativeStatus.textContent = "Original multi-view AO complete: " +
                result.width + " x " + result.height + " PNG (square canvas).";
        }).catch(function(err) {
            nativeStatus.textContent = "Capture stopped: " + err.message;
        }).then(function() {

            nativeCaptureBusy = false;
            prepareNative.disabled = false;
        });
    });

    function updateControls() {
        document.getElementById("atom-radius").value = Math.round(view.atomScale * 100);
        document.getElementById("relative-atom-radius").value = Math.round(view.relativeAtomScale * 100);
        document.getElementById("bond-radius").value = Math.round(view.bondScale * 100);
        document.getElementById("bond-shade").value = Math.round(view.bondShade * 100);
        document.getElementById("atom-shade").value = Math.round(view.atomShade * 100);
        document.getElementById("bond-threshold").value = view.bondThreshold;
        document.getElementById("ambient-occlusion").value = Math.round(view.ao * 100);
        document.getElementById("brightness").value = Math.round(view.brightness * 100);
        document.getElementById("ao-resolution").value = view.aoRes;
        document.getElementById("samples-per-frame").value = view.spf;
        document.getElementById("outline-strength").value = Math.round(view.outline * 100);
        document.getElementById("bonds").checked = view.bonds;
        document.getElementById("fxaa").value = view.fxaa;
        document.getElementById("resolution").value = view.resolution;
        document.getElementById("dof-strength").value = Math.round(view.dofStrength * 100);
        document.getElementById("dof-position").value = Math.round(view.dofPosition * 100);
    }

    updateControls();
    refreshPublicationControls();
    refreshAtom();
    if(!Transfer.receive(loadModel,status)){
        if(location.hash){
            try{
                if(location.hash.length>Model.LIMITS.bytes)throw Error("Share URL too large");
                var decoded=lz.decompressFromEncodedURIComponent(location.hash.slice(1));
                if(!decoded||decoded.length>Model.LIMITS.bytes)throw Error("Invalid share URL");
                var shared=JSON.parse(decoded), sharedView=restoreSharedView(shared.view);
                loadModel(shared.model,sharedView);
                renderer.setResolution(view.resolution,view.aoRes);
            }catch(err){status("Cannot restore share: "+err.message);}
        }else loadSample();
    }

    function loop() {

        document.getElementById("atom-radius-text").innerHTML = Math.round(view.atomScale * 100) + "%";
        document.getElementById("relative-atom-radius-text").innerHTML = Math.round(view.relativeAtomScale * 100) + "%";
        document.getElementById("bond-radius-text").innerHTML = Math.round(view.bondScale * 100) + "%";
        document.getElementById("bond-shade-text").innerHTML = Math.round(view.bondShade * 100) + "%";
        document.getElementById("atom-shade-text").innerHTML = Math.round(view.atomShade * 100) + "%";
        document.getElementById("ambient-occlusion-text").innerHTML = Math.round(view.ao * 100) + "%";
        document.getElementById("brightness-text").innerHTML = Math.round(view.brightness * 100) + "%";
        document.getElementById("outline-strength-text").innerHTML = Math.round(view.outline * 100) + "%";
        document.getElementById("dof-strength-text").innerHTML = Math.round(view.dofStrength * 100) + "%";
        document.getElementById("dof-position-text").innerHTML = Math.round(view.dofPosition * 100) + "%";

        document.getElementById("ao-indicator").style.width = Math.min(100, (renderer.getAOProgress() * 100)) + "%";

        if (needReset) {
            renderer.reset();
            needReset = false;
        }
        renderer.render(view);
        requestAnimationFrame(loop);
    }

    loop();

}
