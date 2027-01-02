import type {Profile} from "./languages";
import type {ProjectResult} from "./project";
import type {Approval} from "./repairs";
import {sensitiveLabel} from "./privacy";

export type Portable={kind:"static"|"container";runtime:string;generated:boolean};
export function publicAsset(file:string){
  return !/(^|\/)(?:\.|node_modules\/|vendor\/|tests?\/|coverage\/|__MACOSX\/)/i.test(file)
    && /\.(?:html?|css|js|mjs|png|jpe?g|svg|gif|webp|avif|ico|woff2?|ttf|webmanifest|mp4|webm)$/i.test(file)
    && !/(^|\/)(?:server|config\.private)\.[cm]?js$/i.test(file);
}

const templates=[
  {runtime:"Gradio",files:["requirements.txt","app.py"],body:`FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
ENV HOME=/tmp GRADIO_SERVER_NAME=0.0.0.0
USER 10001
CMD ["sh","-c","export GRADIO_SERVER_PORT=$PORT && exec python app.py"]`},
  {runtime:"PHP",files:["index.php"],body:`FROM php:8.4-apache
WORKDIR /var/www/html
COPY index.php .
CMD ["sh","-c","sed -i s/80/$PORT/g /etc/apache2/ports.conf /etc/apache2/sites-enabled/000-default.conf && exec apache2-foreground"]`},
  {runtime:"Rack",files:["Gemfile","Gemfile.lock","config.ru"],body:`FROM ruby:3.3-slim
WORKDIR /app
COPY Gemfile Gemfile.lock ./
RUN bundle config set deployment true && bundle install
COPY . .
ENV HOME=/tmp
USER 10001
CMD ["sh","-c","exec bundle exec puma -b tcp://0.0.0.0:$PORT config.ru"]`},
  {runtime:"Go",files:["go.mod","main.go"],body:`FROM golang:1 AS builder
WORKDIR /src
COPY . .
RUN CGO_ENABLED=0 go build -o /server .
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=builder /server /server
ENTRYPOINT ["/server"]`},
  {runtime:"Spring Boot",files:["pom.xml"],body:`FROM maven:3-eclipse-temurin-21 AS builder
WORKDIR /src
COPY . .
RUN mvn -B -DskipTests package
FROM eclipse-temurin:21-jre
COPY --from=builder /src/target/*.jar /app.jar
USER 10001
CMD ["sh","-c","exec java -jar /app.jar --server.port=$PORT"]`},
  {runtime:"Rust",files:["Cargo.toml","Cargo.lock","src/main.rs"],body:`FROM rust:1-bookworm AS builder
WORKDIR /src
COPY . .
RUN cargo build --release --locked && mkdir /output && find target/release -maxdepth 1 -type f -executable -exec cp -t /output {} +
RUN find /output -maxdepth 1 -type f -executable > /bins && test "$(wc -l < /bins)" -eq 1 && cp "$(cat /bins)" /server
FROM debian:bookworm-slim
COPY --from=builder /server /server
USER 10001
ENTRYPOINT ["/server"]`},
  {runtime:"Streamlit",files:["requirements.txt","streamlit_app.py"],body:`FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
ENV HOME=/tmp
USER 10001
CMD ["sh","-c","exec streamlit run streamlit_app.py --server.address=0.0.0.0 --server.port=$PORT"]`},
  {runtime:"Django",files:["manage.py","requirements.txt","config/wsgi.py"],body:`FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
USER 10001
CMD ["sh","-c","exec gunicorn config.wsgi:application --bind 0.0.0.0:$PORT"]`},
];
const ignore=[".git","**/.git","**/.env*","**/*.pem","**/*.key","**/*.sqlite*","**/*.db","**/.venv","**/node_modules","**/.aws","**/.ssh","**/.npmrc","**/credentials*","**/target","**/__pycache__"].join("\n")+"\n";

export function portableProject(profile:Profile,files:Set<string>,source:Map<string,Buffer>,approval?:Approval):ProjectResult|undefined{
  if(profile.partial||profile.mixed||profile.kind==="node")return;
  const paths=[...files].filter(f=>!f.startsWith("__MACOSX/"));
  if(!paths.length)return;
  const first=paths[0].split("/")[0];
  const prefix=paths.every(f=>f.startsWith(first+"/"))?first+"/":"";
  const root=prefix?first:".";
  if(sensitiveLabel(root))return;
  const has=(s:string)=>files.has(prefix+s);
  const read=(s:string)=>source.get(prefix+s)?.toString("utf8")??"";
  const make=(portable:Portable):ProjectResult=>({root,profile,portable,status:"found",title:portable.runtime,next:"Review your deployment settings.",issues:[],fixes:[]});
  if(profile.kind==="static"&&has("index.html")&&!paths.some(f=>/\.(?:jsx|tsx|ts|vue|svelte|py|php|rb|go|java|rs|cs)$/i.test(f))){
    return {...make({kind:"static",runtime:"HTML",generated:false}),staticOutput:"."};
  }
  if(has("Dockerfile")){
    const docker=read("Dockerfile");
    if(!/^FROM[ \t]+\S+/im.test(docker)||! /^(?:CMD|ENTRYPOINT)[ \t]+\S+/im.test(docker))return;
    return make({kind:"container",runtime:"Docker",generated:false});
  }
  if(profile.docker||has(".dockerignore"))return;
  const match=templates.find(t=>t.files.every(has)&&(
    t.runtime==="PHP"?paths.length===1&&read("index.php").includes("<?php"):
    t.runtime==="Rack"?/gem\s+["']puma["']/.test(read("Gemfile"))&&!profile.frameworks.includes("Rails"):
    t.runtime==="Gradio"?profile.frameworks.includes("Gradio")&&/^gradio\b/im.test(read("requirements.txt"))&&/\.launch\(\s*\)/.test(read("app.py")):
    t.runtime==="Spring Boot"?profile.frameworks.includes(t.runtime)&&paths.some(f=>f.startsWith(prefix+"src/main/java/")&&f.endsWith(".java")):
    t.runtime==="Go"?/\bListenAndServe\b/.test(read("main.go"))&&/["']PORT["']/.test(read("main.go")):
    t.runtime==="Rust"?/["']PORT["']/.test(read("src/main.rs")):
    profile.frameworks.includes(t.runtime)&&(t.runtime!=="Django"||/^gunicorn\b/im.test(read("requirements.txt")))));
  if(!match)return;
  const p=make({kind:"container",runtime:match.runtime,generated:true});
  p.issues=[{code:"configMissing",priority:"fix"}];
  p.fixes=[{id:"container",file:"Dockerfile + .dockerignore",before:"",after:match.body+"\n\n# .dockerignore\n"+ignore}];
  if(approval?.selected.has("container")){
    approval.edits.set(prefix+"Dockerfile",Buffer.from(match.body+"\n"));
    approval.edits.set(prefix+".dockerignore",Buffer.from(ignore));
  }
  return p;
}
