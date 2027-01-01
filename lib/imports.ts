import {isBuiltin} from "node:module";
import {posix} from "node:path";
import {tokens,type Sources} from "./sources";
import type {Issue} from "./issues";

// Inspect literal imports only. Never resolve modules on the server.
export function importIssues(fields:Record<string,unknown>,files:Set<string>,sources:Sources,prefix:string,undeclared=new Set<string>()):Issue[] {
  const known=new Set<string>();
  for (const key of ["dependencies","devDependencies","optionalDependencies","peerDependencies"]) {
    const section=fields[key];
    if (section && typeof section==="object") for(const name of Object.keys(section)) known.add(name);
  }
  const missing=new Set<Issue["code"]>();
  for(const [path,data] of sources.files) {
    if(!data || !/\.[cm]?[jt]sx?$/.test(path)) continue;
    let prev="",before="",count=0;
    for (const part of tokens(data.toString("utf8"))) {
      if (++count>40000) break;
      if ((prev==="from" || prev==="import" || (prev==="(" && (before==="require" || before==="import"))) &&
          /^["'][a-zA-Z0-9@_./-]{1,180}["']$/.test(part)) {
        const ref=part.slice(1,-1);
        if (/^\.\.?\//.test(ref)) {
          const target=posix.join(posix.dirname(path.slice(prefix.length)),ref);
          if(!["",".js",".mjs",".cjs",".ts",".tsx",".jsx",".json","/index.js","/index.ts","/index.tsx","/index.jsx"].some(ext=>files.has(target+ext)))
            missing.add("importMissing");
        } else if (/^(?:@[\w.-]+\/)?[a-z\d][\w.-]*(?:\/|$)/i.test(ref) && !isBuiltin(ref)) {
          const pkg=ref.split("/").slice(0,ref.startsWith("@")?2:1).join("/");
          if(!known.has(pkg)){missing.add("dependencyMissing");undeclared.add(pkg);}
        }
      }
      before=prev;
      prev=part;
    }
  }
  return Array.from(missing,code=>({code,priority:"fix"}));
}
