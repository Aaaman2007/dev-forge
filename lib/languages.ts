import * as catalog from "linguist-languages";

// Only catalog labels and fixed checks leave this module. Never return paths,
// source snippets, interpreter arguments, connection strings or setting values.
type Index = Map<string,Set<string>>;
const extensions:Index=new Map(), filenames:Index=new Map(), interpreters:Index=new Map();
function add(index:Index,key:string,name:string){
  if(!index.has(key)) index.set(key,new Set());
  index.get(key)!.add(name);
}
for(const lang of Object.values(catalog) as catalog.Language[]){
  if(lang.type!=="programming" && !["HTML","CSS","SQL","Jupyter Notebook","Markdown","Dockerfile"].includes(lang.name)) continue;
  for(const ext of lang.extensions??[]) add(extensions,ext,lang.name);
  for(const file of lang.filenames??[]) add(filenames,file,lang.name);
  for(const command of lang.interpreters??[]) add(interpreters,command,lang.name);
}
function lookup(name:string){
  const exact=filenames.get(name);
  if(exact)return exact;
  const suffixes=name.split(".").slice(-4);
  for(let i=1;i<suffixes.length;i++){
    const suffix="."+suffixes.slice(i).join(".");
    const found=extensions.get(suffix)??extensions.get(suffix.toLowerCase());
    if(found)return found;
  }
}

const manifests: [RegExp,string,string][]=[
  [/^package\.json$/,"Node.js","package.json"],
  [/^requirements(?:[-.][\w-]+)?\.txt$/i,"Python","requirements.txt"],
  [/^pyproject\.toml$/,"Python","pyproject.toml"],[/^Pipfile$/,"Python","Pipfile"],
  [/^setup\.py$/,"Python","setup.py"],[/^pom\.xml$/,"JVM","pom.xml"],
  [/^build\.gradle(?:\.kts)?$/,"JVM","Gradle"],[/^composer\.json$/,"PHP","composer.json"],
  [/^go\.mod$/,"Go","go.mod"],[/^Cargo\.toml$/,"Rust","Cargo.toml"],
  [/^Gemfile$/,"Ruby","Gemfile"],[/\.csproj$/i,"C#",".csproj"],
  [/\.fsproj$/i,"F#",".fsproj"],[/\.vbproj$/i,"Visual Basic .NET",".vbproj"],
  [/^pubspec\.yaml$/,"Dart","pubspec.yaml"],[/^Package\.swift$/,"Swift","Package.swift"],
  [/^mix\.exs$/,"Elixir","mix.exs"],[/^CMakeLists\.txt$/,"CMake","CMakeLists.txt"],
];
const python=["Flask","Django","FastAPI","Streamlit","Gradio"] as const;
const frameworks:[RegExp,string][]=[
  [/\b(?:spring-boot|org\.springframework\.boot)\b/i,"Spring Boot"],[/laravel\/framework/i,"Laravel"],
  [/\bgem\s*[( ]?\s*['"]rails['"]/i,"Rails"],[/Microsoft\.NET\.Sdk\.Web/i,"ASP.NET Core"],
  [/\bflutter\s*:/,"Flutter"],[/github\.com\/gin-gonic\/gin/,"Gin"],[/\bactix-web\b/,"Actix Web"]
];
const databases:[RegExp,string][]=[
  [/\b(?:supabase|supabase_js)\b/i,"Supabase"],[/\b(?:firebase|firebase_admin|firestore)\b/i,"Firebase"],
  [/\b(?:neon\.tech|neondatabase|neon_postgres)\b/i,"Neon"],
  [/\b(?:sqlite3?|pysqlite|better-sqlite3)\b/i,"SQLite"],
  [/\b(?:postgres(?:ql)?|psycopg[23]?|pgx|npgsql)\b/i,"PostgreSQL"],
  [/\b(?:mysql\w*|pymysql|mariadb)\b/i,"MySQL / MariaDB"],
  [/\b(?:mongodb|pymongo|mongoose)\b/i,"MongoDB"],[/\bredis\b/i,"Redis"]
];
export type Profile={
  languages:string[]; frameworks:string[]; manifests:string[]; databases:string[];
  missing:string[]; docker:boolean; mixed:boolean; partial:boolean; settings:boolean;
  kind:"static"|"python"|"container"|"mixed"|"other"|"node";
};
export class LanguageScan {
  private names=new Map<string,number>();
  private ambiguous=new Set<Set<string>>();
  private stacks=new Set<string>();
  private files=new Set<string>();
  private libs=new Set<string>();
  private imports=new Set<string>();
  private declared=new Set<string>();
  private db=new Set<string>();
  private docker=false;
  private index=false;
  private partial=false;
  private settings=false;
  private nodePackages=0;
  readonly inspected=new Map<string,Buffer>();
  private remaining=2*1024*1024;
  private buffers:{data:Buffer;python:boolean;manifest:boolean;pyManifest:boolean;script:boolean}[]=[];

  private record(name:string){this.names.set(name,(this.names.get(name)??0)+1);}
  private match(group?:Set<string>){
    if(!group)return;
    if(group.size===1)this.record([...group][0]);
    else this.ambiguous.add(group);
  }
  begin(path:string,size:number){
    if(/(?:^|\/)(?:vendor|venv|\.venv|__pycache__|target|\.gradle|\.idea|obj|__tests__|tests?|fixtures|examples?)\//i.test(path))return;
    const name=path.split("/").pop()!;
    if(/^\.env(?:\.|$)/i.test(name)){
      if(/\.(?:example|template|sample)$/i.test(name))this.settings=true;
      return;
    }
    if(/^(?:Dockerfile|Containerfile)(?:\.|$)/i.test(name))this.docker=true;
    if(/^index\.html?$/i.test(name) && !/(?:^|\/)(?:templates|docs)\//i.test(path))this.index=true;
    const manifest=manifests.find(([pattern])=>pattern.test(name));
    if(manifest){
      this.stacks.add(manifest[1]);
      this.files.add(manifest[2]);
    }
    // Common documentation names share .md with GCC machine descriptions.
    if(/\.(?:db|sqlite3?)$/i.test(name))this.db.add("SQLite");
    if(/^(readme|changelog|contributing|license|security|code_of_conduct)(?:[.-][a-z-]+)?\.md$/i.test(name))return;
    const languages=lookup(name);
    this.match(languages);
    if(name==="package.json"){
      this.nodePackages++;
      return;
    }

    const script=!name.includes(".");
    const source=/\.(pyw?|php|rb|go|java|kt|cs|rs|swift|exs?|dart|fs|scala|pl|jl|r)$/i.test(name);
    if(!manifest && !source && !script)return;
    const inspect=/\.py$|(?:^|\/)(?:Dockerfile|Procfile|Gemfile|index.php|main\.go|main\.rs|requirements\.txt)$/.test(path);
    const length=Math.min(size,script&&!manifest&&!inspect?160:128*1024,this.remaining);
    if(length<size && (manifest||source||inspect))this.partial=true;
    if(!length && size)return;
    this.remaining-=length;
    const data=Buffer.alloc(length);
    if(inspect)this.inspected.set(path,data);
    this.buffers.push({data,python:/\.pyw?$/i.test(name),manifest:!!manifest,pyManifest:manifest?.[1]==="Python",script});
    let offset=0;
    return (chunk:Buffer)=>{if(offset<length)offset+=chunk.copy(data,offset);};
  }
  result(nodeCount:number,nodeManifest?:Buffer):Profile{
    if(nodeManifest && this.nodePackages===1){
      try {
        const fields=JSON.parse(nodeManifest.toString("utf8"));
        for(const group of [fields?.dependencies,fields?.devDependencies]){
          if(!group||typeof group!=="object")continue;
          for(const [pattern,label] of databases)if(Object.keys(group).some(key=>pattern.test(key)))this.db.add(label);
          for(const [pkg,label] of Object.entries({"@nestjs/core":"NestJS",next:"Next.js",react:"React",vite:"Vite",vue:"Vue",express:"Express","@angular/core":"Angular",svelte:"Svelte",nuxt:"Nuxt"})){
            if(Object.hasOwn(group,pkg))this.libs.add(label);
          }
        }
      }catch{this.partial=true;}
    }
    for(const {data,python:py,manifest,pyManifest,script} of this.buffers){
      const text=data.toString("utf8");
      if(script){
        const cmd=/^#![ \t]*(?:\/[\w.-]+\/)*(?:[\w.-]+\/)*(?:env[ \t]+(?:-S[ \t]+)?)?([\w.+-]+)/.exec(text)?.[1];
        if(cmd)this.match(interpreters.get(cmd));
      }
      if(!manifest&&!py&&script)continue;
      if(py || manifest){
        for(const lib of python){
          if(py && new RegExp("^[ \\t]*(?:from|import)\\s+"+lib+"\\b","im").test(text))this.imports.add(lib);
          if(manifest && pyManifest && new RegExp("(?:^[ \\t]*|[\"'])"+lib+"\\b","im").test(text))this.declared.add(lib);
        }
      }
      if(manifest)for(const [pattern,name] of frameworks)if(pattern.test(text))this.libs.add(name);
      for(const [pattern,name] of databases)if(pattern.test(text))this.db.add(name);
      if(/\b(?:os\.(?:getenv|environ)|ENV\[|System\.getenv|os\.Getenv|env::var|GetEnvironmentVariable|getenv\s*\()/.test(text))this.settings=true;
    }
    if(this.names.has("Python")||this.stacks.has("Python")){
      for(const lib of [...this.imports,...this.declared])this.libs.add(lib);
    }

    const languages=Array.from(this.names).sort((a,b)=>b[1]-a[1]).map(([name])=>name);
    for(const stack of this.stacks)if(!languages.includes(stack))languages.push(stack);
    for(const group of this.ambiguous){
      if(![...group].some(name=>languages.includes(name)))languages.push([...group].join(" / ")+" ?");
    }
    const mixed=nodeCount>1 || this.stacks.size>1 || (nodeCount>0 && (this.imports.size>0 || this.names.has("Go") || this.names.has("Java")));
    const kind=mixed?"mixed":nodeCount?"node":languages.includes("Python")?"python":
      this.docker?"container":this.index&&!this.stacks.size&&languages.every(x=>["HTML","CSS","JavaScript","Markdown"].includes(x))?"static":"other";
    return {languages:languages.filter(n=>n!=="Markdown").slice(0,24),frameworks:[...this.libs],
      databases:[...this.db],manifests:[...this.files],docker:this.docker,mixed,kind,
      settings:this.settings,partial:this.partial||languages.length>24,
      missing:[...this.imports].filter(lib=>!this.declared.has(lib))};
  }
  clear(){for(const {data} of this.buffers)data.fill(0);this.buffers=[];this.inspected.clear();}
}
