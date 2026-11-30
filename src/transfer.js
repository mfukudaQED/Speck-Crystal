"use strict";

// Same-origin Pages transfer. The nonce binds a single opener session.
const Model=require("./model");
const VERSION=1;
const PREFIX="speck-crystal.";
function receive(load, status) {
    const match=location.hash.match(/^#speck-transfer=([a-f0-9-]{36})$/i);
    if(!match)return false;
    const nonce=match[1], peer=window.opener, origin=location.origin;
    if(!peer||origin==="null"){status("No authorized opener.");return true;}
    let accepted=false;
    const send=(type,body={})=>peer.postMessage(Object.assign({type:PREFIX+type,version:VERSION,nonce},body),origin);
    function handler(e) {
        const m=e.data;
        if(accepted||e.source!==peer||e.origin!==origin||!m||m.version!==VERSION||m.nonce!==nonce||m.type!==PREFIX+"SEND_MODEL")return;
        try{
            if(typeof m.transferId!=="string"||!m.transferId||m.transferId.length>128)throw Error("Invalid transfer ID");
            if(!m.model||JSON.stringify(m.model).length>Model.LIMITS.bytes)throw Error("Model exceeds transfer limit");
            load(m.model);
            accepted=true;
            window.removeEventListener("message",handler);
            clearTimeout(timer);
            send("ACK",{transferId:m.transferId,source:m.model.source,acceptedCounts:{atoms:m.model.atoms.length,bonds:m.model.bonds ? m.model.bonds.length : null}});
            history.replaceState(null,"",location.pathname+location.search);
            status("Model received from PQViewer.");
        }catch(err){send("ERROR",{transferId:m.transferId,error:String(err.message).slice(0,250)});status("Transfer rejected: "+err.message);}
    }
    window.addEventListener("message",handler);
    const timer=setTimeout(()=>{if(!accepted){window.removeEventListener("message",handler);status("Transfer timed out. Reopen from PQViewer.");}},30000);
    send("READY",{schemas:[Model.SCHEMA],limits:Model.LIMITS,capabilities:["atoms","bonds","cell","color","radius"]});
    status("Waiting for PQViewer structure…");
    return true;
}
module.exports={receive};
