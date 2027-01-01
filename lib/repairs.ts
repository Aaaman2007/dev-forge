import {satisfies} from "semver";
import {sensitiveLabel} from "./privacy";
import { parse } from "acorn";
import { applyEdits, modify, parseTree, type Node } from "jsonc-parser";
import type { Issue } from "./issues";
import type { Sources } from "./sources";
import type { Fix, FixId } from "./fix-types";

export type Approval = { selected: Set<FixId>; edits: Map<string, Buffer> };
type Context = {
  lock?:Buffer;undeclared?:Set<string>;
  prefix: string; files: Set<string>; sources: Sources; manifest: Buffer;
  fields: Record<string, unknown>; issues: Issue[]; pin?: string;
};

function decode(data: Buffer) {
  return new TextDecoder("utf-8", {fatal:true, ignoreBOM:true}).decode(data);
}

// Refuse ambiguous JSON. Modify only a single property, without reserializing
// unrelated configuration or exposing the rest of the file in a preview.
function simpleManifest(text: string) {
  const tree = parseTree(text);
  if (!tree) return false;
  const stack: Node[] = [tree];
  while (stack.length) {
    const item = stack.pop()!;
    const children = item.children ?? [];
    if (item.type === "object") {
      const keys = children.map(prop => prop.children?.[0].value);
      if (new Set(keys).size !== keys.length) return false;
    }
    stack.push(...children);
  }
  return true;
}

function listener(text: string) {
  const ast = parse(text, {ecmaVersion: "latest", sourceType:"module"});
  const calls = ast.body.flatMap(statement => {
    if (statement.type !== "ExpressionStatement") return [];
    const call = statement.expression;
    if (call.type !== "CallExpression" || call.optional || call.callee.type !== "MemberExpression") return [];
    const member = call.callee;
    if (member.computed || member.optional || member.property.type !== "Identifier" ||
        member.property.name !== "listen" || member.object.type !== "Identifier" ||
        !["server","app"].includes(member.object.name)) return [];
    return [call];
  });
  return calls.length === 1 ? calls[0] : undefined;
}

// Only restore direct production dependencies already declared by the root lock entry.
// Reject aliases, transitive-only packages, custom registries and incomplete evidence.
function lockedDependencies(ctx:Context){
  if(!ctx.lock || !ctx.undeclared?.size || ctx.undeclared.size>20 || ctx.manifest.length>128*1024)return [];
  const deps=ctx.fields.dependencies;
  if(deps!==undefined && (!deps || typeof deps!=="object" || Array.isArray(deps)))return [];
  try{
    const lock=JSON.parse(decode(ctx.lock));
    if(![2,3].includes(lock.lockfileVersion) || !lock.packages?.[""]?.dependencies)return [];
    const root=lock.packages[""];
    if(root.name && ctx.fields.name && root.name!==ctx.fields.name)return [];
    const result:[string,string][]=[];
    for(const name of ctx.undeclared){
      if(!/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(name) ||
        sensitiveLabel(name) || Object.hasOwn(Object.prototype,name) || name==="prototype")continue;
      const range=root.dependencies[name],record=lock.packages["node_modules/"+name];
      if(typeof range!=="string" || !/^[~^]?\d+\.\d+\.\d+$/.test(range) ||
        !record || record.link || record.dev || record.hasInstallScript ||
        typeof record.version!=="string" || !satisfies(record.version,range) ||
        record.resolved!=="https://registry.npmjs.org/"+name+"/-/"+name.split("/").at(-1)+"-"+record.version+".tgz" ||
        typeof record.integrity!=="string" || !/^sha512-[A-Za-z0-9+/]{86}==$/.test(record.integrity))continue;
      result.push([name,range]);
    }
    return result;
  }catch{return [];}
}

function plan(ctx: Context, approval?: Approval): Fix[] {
  const {issues, fields, manifest, prefix, files, sources} = ctx;
  const has = (code: Issue["code"]) => issues.some(issue => issue.code === code);
  const fixes: Fix[] = [];
  function offer(fix: Fix) {
    fixes.push(fix);
    return !!approval?.selected.has(fix.id);
  }
  function replace(file: string, text: string) {
    approval?.edits.set(prefix + file, Buffer.from(text));
  }
  const scripts = fields.scripts as Record<string, unknown> | undefined;
  const entry = [...files].filter(p => /^(?:app|index|server)\.[cm]?js$/.test(p));
  const start = typeof scripts?.start === "string" ? scripts.start.trim() : "";
  const wrongEntry=has("entryMissing") && /^node (?:app|index|server)\.[cm]?js$/.test(start) &&
    !scripts?.prestart && !scripts?.build;
  const canStart=entry.length===1 && (wrongEntry || (has("startMissing") && !start &&
    (!scripts || !Object.hasOwn(scripts,"start"))));
  const canBuild = has("buildMissing") && /^next start$/.test(start) &&
    scripts && !Object.hasOwn(scripts,"build");
  if ((canStart || canBuild) && manifest.length <= 128 * 1024 &&
      (scripts === undefined || (scripts && typeof scripts === "object" && !Array.isArray(scripts)))) {
    const text = decode(manifest);
    const id = canStart ? "start" : "build";
    const command = canStart ? "node " + entry[0] : "next build";
    if (simpleManifest(text) && offer({id, file:"package.json", before:wrongEntry ? "scripts.start = "+JSON.stringify(start) : "",
      after: "scripts." + id + " = " + JSON.stringify(command)})) {
      const updated = applyEdits(text, modify(text, ["scripts", id], command, {}));
      if (JSON.parse(updated).scripts[id] !== command) throw new Error();
      replace("package.json", updated);
    }
  }
  const dependencies=lockedDependencies(ctx);
  if(dependencies.length && simpleManifest(decode(manifest)) &&
    offer({id:"dependencies",file:"package.json",before:"",after:dependencies.map(([name,range])=>"dependencies."+name+" = "+range).join("\n")})){
    const previous=approval?.edits.get(prefix+"package.json");
    let text=decode(previous??manifest);
    for(const [name,range] of dependencies) text=applyEdits(text,modify(text,["dependencies",name],range,{}));
    const checked=JSON.parse(text);
    if(dependencies.some(([name,range])=>checked.dependencies[name]!==range))throw Error();
    previous?.fill(0);
    replace("package.json",text);
  }
  const engine = (fields.engines as {node?:unknown} | undefined)?.node;
  if (has("nodeConflict") && typeof engine === "string" && /^\d{1,3}$/.test(engine) &&
      ctx.pin && /^\d{1,3}$/.test(ctx.pin) && !files.has(".node-version") && !fields.volta &&
      offer({id:"version", file:".nvmrc", before:ctx.pin, after:engine})) {
    replace(".nvmrc", engine + "\n");
  }

  const target = canStart ? entry[0] : /^node\s+(?:\.\/)?((?:app|index|server)\.[cm]?js)$/.exec(start)?.[1]
    ?? (!start && files.has("server.js") ? "server.js" : undefined);
  const data = target && sources.files.get(prefix + target);
  if (target && data && (has("fixedPort") || has("localOnly") || has("invalidPort"))) {
    const text = decode(data);
    const call = listener(text);
    const [port, host] = call?.arguments ?? [];
    const changes: {offset:number; length:number; content:string}[] = [];
    if (port?.type === "Literal" && typeof port.value === "number" && /^\d{1,5}$/.test(port.raw ?? "")) {
      const fallback = port.value > 0 && port.value < 65536 ? port.value : 3000;
      const after = "Number(process.env.PORT || " + fallback + ")";
      if (offer({id:"port", file:target, before:port.raw!, after}))
        changes.push({offset:port.start, length:port.end-port.start, content:after});
    }
    if (host?.type === "Literal" && /^["'](?:localhost|127\.0\.0\.1|::1)["']$/.test(host.raw ?? "")) {
      const after = 'process.env.BIND_HOST || ' + host.raw;
      if (offer({id:"host", file:target, before:host.raw!, after}))
        changes.push({offset:host.start, length:host.end-host.start, content:after});
    }
    if (changes.length) {
      const updated = applyEdits(text, changes);
      if (!listener(updated)) throw new Error();
      replace(target, updated);
    }
  }

  const keys = issues.flatMap(i => i.code === "settingMissing" && i.name &&
    /^[A-Za-z_]\w{0,63}$/.test(i.name) ? [i.name + "="] : []);
  if (keys.length && ![...files].some(p => p.toLowerCase() === ".env.example") &&
      offer({id:"example", file:".env.example", before:"", after:keys.join("\n")})) {
    replace(".env.example", keys.join("\n") + "\n");
  }
  return fixes;
}

export function prepareFixes(ctx: Context, approval?: Approval) {
  try {
    if (!ctx.issues.length) return [];
    return plan(ctx, approval);
  } catch {
    // A malformed or unsupported source file must never prevent basic analysis.
    if (approval) {
      for (const edit of approval.edits.values()) edit.fill(0);
      approval.edits.clear();
    }
    return [];
  }
}
