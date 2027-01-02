import type {BrowserContext} from "playwright-core";

type Step={action:"open"|"click"|"fill"|"visible"|"api";path?:string;label?:string;text?:string};
export type CheckResult={action:Step["action"]|"assets"|"mobile";ok:boolean};
export function plan(raw:string|undefined):Step[]{
  const list=JSON.parse(raw||"[]");
  if(!Array.isArray(list)||list.length>12) throw Error();
  for(const step of list){
    if(!step || !["open","click","fill","visible","api"].includes(step.action))throw Error();
    const plain=(s:unknown)=>typeof s==="string" && s.trim().length>0 && s.length<=120;
    if(["open","api"].includes(step.action) && (!plain(step.path)||!/^\/(?:[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*)?$/.test(step.path)))throw Error();
    if(["click","fill"].includes(step.action) && !plain(step.label))throw Error();
    if(["visible","fill","api"].includes(step.action) && !plain(step.text))throw Error();
  }
  return [{action:"open",path:"/"},...list];
}

// Only same-origin GET requests. No stored sessions, outgoing cookies, redirects or submitted forms.
export async function inspect(context:BrowserContext, origin:string,steps:Step[],signal:AbortSignal){
  const results:CheckResult[]=[];
  let requests=0,errors=0;
  await context.routeWebSocket("**/*",socket=>socket.close());
  await context.route("**/*",async route=>{
    const request=route.request();
    const url=new URL(request.url());
    if(signal.aborted || ++requests>100 || url.origin!==origin || url.username || url.password ||
       request.method()!=="GET" || request.redirectedFrom()) return route.abort();
    return route.continue({headers:{accept:request.headers().accept??"*/*"}});
  });
  const page=await context.newPage();
  let broken=false;
  page.on("response",res=>{
    if(res.url().startsWith(origin+"/")&&res.status()>=400&&["script","stylesheet","image","font"].includes(res.request().resourceType()))broken=true;
  });
  page.setDefaultTimeout(5000);
  page.on("pageerror",()=>errors++);
  for(const step of steps){
    try{
      signal.throwIfAborted();
      if(step.action==="open"){
        const r=await page.goto(origin+step.path,{waitUntil:"domcontentloaded",timeout:8000});
        if(!r?.ok() || new URL(page.url()).origin!==origin)throw Error();
        await page.locator("body").waitFor({state:"visible"});
        if(!((await page.locator("body").innerText()).trim() || await page.locator("img,canvas,svg").count()))throw Error();
      }else if(step.action==="click"){
        await page.getByRole("button",{name:step.label,exact:true}).or(page.getByRole("link",{name:step.label,exact:true})).click();
      }else if(step.action==="fill"){
        await page.getByRole("textbox",{name:step.label,exact:true}).fill(step.text!);
      }else if(step.action==="visible"){
        await page.getByText(step.text!,{exact:true}).first().waitFor({state:"visible"});
      }else{
        const response=await fetch(origin+step.path,{signal,credentials:"omit",cache:"no-store",redirect:"error"});
        const reader=response.body?.getReader();
        if(!reader || !response.ok)throw Error();
        const decoder=new TextDecoder();
        let text="";
        try{
          while(text.length<65536){
            const part=await reader.read();
            if(part.done)break;
            text+=decoder.decode(part.value,{stream:true});
          }
        }finally{await reader.cancel();}
        if(text.trim()!==step.text!) throw Error();
      }
      if(errors)throw Error();
      results.push({action:step.action,ok:true});
    }catch{
      results.push({action:step.action,ok:false});
      break;
    }
  }
  if(results.every(item=>item.ok)){
    try{
      await page.waitForLoadState("load");
      results.push({action:"assets",ok:!broken});
      await page.setViewportSize({width:375,height:812});
      await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      const fits=await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1&&document.body.getBoundingClientRect().height>0);
      results.push({action:"mobile",ok:fits&&!errors});
    }catch{results.push({action:"mobile",ok:false});}
  }
  return results;
}
