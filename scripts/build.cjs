"use strict";
const fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"..");
// Installed local dependencies are the normal path. Reuse the existing development installation only when explicitly requested.
const dependencyRoot=process.argv[2]?path.resolve(root,process.argv[2]):root;
const resolve=name=>require.resolve(name,{paths:[dependencyRoot]});
const browserify=require(resolve("browserify"));
const b=browserify({entries:[path.join(root,"src/main.js")],basedir:root,paths:[path.join(dependencyRoot,"node_modules")]});
b.transform(resolve("brfs"));
b.bundle((err,buf)=>{
  if(err){console.error(err.message);process.exitCode=1;return;}
  fs.writeFileSync(path.join(root,"static/bundle.js"),buf);
  console.log("Built",buf.length,"bytes");
});
