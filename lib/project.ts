import {portableProject,type Portable} from "./portable";
import {pythonProject,type PythonPlan} from "./python";
import { LanguageScan, type Profile } from "./languages";
import { importIssues } from "./imports";
import { prepareFixes, type Approval } from "./repairs";
import type { Fix } from "./fix-types";
import { detectIssues, type Issue } from "./issues";
import { sensitiveLabel } from "./privacy";
import { SourceCollector } from "./sources";
import { environmentReport, type EnvironmentReport } from "./environment";
import { databaseFindings } from "./database";
import { RuntimeDetector, type Runtime, type Finding } from "./runtime";
import { MiB } from "./limits";

const ignored = new Set(["node_modules", ".git", "dist", "build", ".next", "__macosx", "coverage"]);

export type ProjectResult = {
  folders?:string[];
  staticOutput?:string;
  hasBuild?:boolean;
  profile?:Profile;
  python?:PythonPlan;
  portable?:Portable;
  sensitive?:boolean;
  status: "analysis" | "found" | "missing" | "invalid" | "multiple" | "oversized" | "uncertain";
  title: string;
  next: string;
  root?: string;
  runtime?: Runtime;
  databases?: Finding[];
  issues?: Issue[];
  fixes?: Fix[];
  environment?: EnvironmentReport;
};

// Keep at most one candidate. A second manifest makes the root ambiguous.
export class ProjectDetector {
  private scan=new LanguageScan();
  private sources = new SourceCollector();
  private runtime = new RuntimeDetector();
  private files = new Set<string>();
  private count = 0;
  private root = "";
  private manifest?: Buffer;
  private offset = 0;
  private lock?:{path:string;data:Buffer};
  private locks=0;

  begin(path: string, size: number) {
    this.files.add(path);
    const parts = path.split("/");
    const name = parts.pop()!;
    if (parts.some(p => ignored.has(p.toLowerCase()))) return;
    const collect=this.scan.begin(path,size);
    if(collect)return collect;
    if(name==="package-lock.json"){
      if(++this.locks!==1 || size>2*MiB)return;
      const data=Buffer.alloc(size);
      this.lock={path,data};
      let offset=0;
      return (chunk:Buffer)=>{data.set(chunk,offset);offset+=chunk.length;};
    }
    if (name !== "package.json") {
      const runtime = this.runtime.begin(path, name, size);
      return runtime ?? this.sources.begin(path, size);
    }
    if (++this.count > 1 || size > MiB) return;
    this.root = parts.join("/") || ".";
    const data = this.manifest = Buffer.alloc(size);
    return (chunk: Buffer) => {
      data.set(chunk, this.offset);
      this.offset += chunk.length;
    };
  }

  result(approval?: Approval): ProjectResult {
    const profile=this.scan.result(this.count,this.manifest);
    const analysis:ProjectResult={status:"analysis",profile,title:"Project type detected",
      next:"Check the suggested hosting requirements before publishing."};
    if(!this.count){
      const portable=portableProject(profile,this.files,this.scan.inspected,approval);
      const staticSources=portable&&profile.kind==="static"?this.sources.select("."):undefined;
      if(portable && (profile.kind!=="static" || ![...this.files].some(p=>/(^|\/)(app|index|server)\.[cm]?js$/.test(p)&&/\.listen\s*\(/.test(staticSources?.files.get(p)?.toString()??""))))return portable;
      if(profile.kind==="python")return pythonProject(profile,this.files,this.scan.inspected,approval)??analysis;
    }
    if(this.count===1 && profile.mixed)return analysis;
    if (!this.count && (profile.manifests.length || profile.kind==="python"))return analysis;
    if (!this.count) {
      const entries=Array.from(this.files).filter(p=>/(^|\/)(app|server|index)\.[cm]?js$/.test(p));
      if (entries.length===1) {
        const path=entries[0];
        const name=path.split("/").pop()!;
        const prefix=path.slice(0,-name.length);
        const root=prefix.slice(0,-1)||".";
        const data=this.sources.select(root).files.get(path);
        if(data && /\.listen\s*\(/.test(data.toString("utf8"))) {
          const files=new Set(Array.from(this.files).filter(p=>p.startsWith(prefix)).map(p=>p.slice(prefix.length)));
          const sources=this.sources.select(root);
          const fields={private:true,scripts:{start:"node "+name}};
          const after=JSON.stringify(fields,null,2)+"\n";
          if (approval?.selected.has("manifest")) approval.edits.set(prefix+"package.json",Buffer.from(after));
          return {status:"found",profile:{...profile,kind:"node"},title:"Missing package.json",next:"Review the proposed manifest.",
            root:sensitiveLabel(root)?undefined:root,runtime:this.runtime.result(root,{}),
            environment:environmentReport(sources),databases:databaseFindings(sources,{}),
            issues:[{code:"manifestMissing",priority:"fix"},...importIssues({},files,sources,prefix)],
            fixes:[{id:"manifest",file:"package.json",before:"",after}]};
        }
      }
    }
    if(!this.count && (profile.languages.length || profile.docker || profile.kind==="static"))return analysis;
    if (!this.count) return {
      status: "missing", title: "We couldn’t identify the project type",
      next: "Include the app source and build settings in the ZIP.",
    };
    if (this.count > 1) return {
      status: "multiple", profile:{...profile,kind:"mixed",mixed:true}, title: "We found several possible app folders",
      next: "Zip just the app you want to put online, including its own package.json.",
    };
    if (!this.manifest) return {
      status: "oversized", title: "The package.json file is too large to check",
      next: "Check that you chose the right project. We can read package.json files up to 1 MB.",
    };
    let data: unknown;
    try {
      data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(this.manifest));
    } catch {
      data = null;
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) return {
      status: "invalid", title: "We couldn’t read package.json",
      next: "Restore the original package.json from your working app and make a fresh ZIP.",
    };
    if (Object.hasOwn(data, "workspaces")) return {
      status: "multiple", profile:{...profile,kind:"mixed",mixed:true}, title: "This folder may contain several apps",
      next: "Choose one app folder with its own package.json and zip it separately.",
    };
    const fields = data as Record<string, unknown>;
    const hasProjectField = ["scripts", "dependencies", "devDependencies", "engines"].some(key => {
      const value = fields[key];
      return value !== null && typeof value === "object" && !Array.isArray(value);
    }) || ["name", "main", "type"].some(key => {
      const value = fields[key];
      return typeof value === "string" && value.trim().length > 0;
    });
    if (!hasProjectField) return {
      status: "uncertain", title: "We found package.json but can’t identify the app",
      next: "Check that the ZIP includes the original package.json from your working app.",
    };
    const sources = this.sources.select(this.root);
    const runtime = this.runtime.result(this.root, fields);
    const environment = environmentReport(sources);
    const prefix = this.root === "." ? "" : this.root + "/";
    const files = new Set(Array.from(this.files).filter(p => p.startsWith(prefix)).map(p => p.slice(prefix.length)));
    const staticDirs=["dist","build","out"].filter(path=>files.has(path+"/index.html"));
    const issues = detectIssues(fields, files, sources, runtime, environment, this.root);
    const undeclared=new Set<string>();
    issues.push(...importIssues(fields,files,sources,prefix,undeclared));
    const lock=this.locks===1 && this.lock?.path===prefix+"package-lock.json"?this.lock.data:undefined;
    const fixes = prepareFixes({lock,undeclared,prefix, fields, files, issues, sources, manifest: this.manifest,
      pin: this.runtime.pin(prefix)}, approval);
    return {
      status: "found", profile, title: "We found a likely Node.js project",
      ...(staticDirs.length===1?{staticOutput:staticDirs[0]}:{}),
      root: sensitiveLabel(this.root) ? undefined : this.root,
      databases: databaseFindings(sources, fields),
      environment, runtime,
      hasBuild: typeof (fields.scripts as Record<string,unknown>)?.build==="string", issues, fixes,
      next: "Check that this is the folder you use to run your app on your laptop.",
    };
  }

  clear() {
    this.scan.clear();
    this.files.clear();
    this.sources.clear();
    this.runtime.clear();
    this.manifest?.fill(0);
    this.lock?.data.fill(0);
  }
}
