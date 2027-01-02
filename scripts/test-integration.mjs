import {spawn} from "node:child_process";
import {once} from "node:events";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {chromium} from "playwright-core";
import {zipSync,strToU8,unzipSync} from "fflate";
import assert from "node:assert/strict";

async function fixture(accounts,test){
  const dir=await mkdtemp(join(tmpdir(),"launchpad-browser-"));
  const server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","0"],{
    env:{...process.env,LAUNCHPAD_ACCOUNTS:String(Number(accounts)),LAUNCHPAD_DATA_DIR:dir},stdio:["ignore","pipe","inherit"]
  });
  const exit=once(server,"exit");
  try{
    const url=await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error("Next startup timed out")),15000);
      exit.then(()=>{clearTimeout(timeout);reject(Error("Next exited"));});
      server.stdout.on("data",chunk=>{
        const match=chunk.toString().match(/http:\/\/127\.0\.0\.1:[1-9]\d*/);
        if(match){clearTimeout(timeout);resolve(match[0]);}
      });
    });
    await test(url);
  }finally{
    server.kill();await exit;
    await rm(dir,{recursive:true,force:true});
  }
}
if(process.env.OFFLINE_FIXTURES!=="1")await fixture(false,async url=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--disable-gpu"]});
const page=await browser.newPage({viewport:{width:375,height:812}});
try {
 page.setDefaultTimeout(35000);
 const errors=[]; page.on('pageerror',e=>errors.push(e.name));
 const btn=name=>page.getByRole("button",{name,exact:true}).click();
 await page.goto(url,{waitUntil:'networkidle'});
 await btn("GitHub");
 await page.locator("input[inputmode=url]").fill('https://github.com/Aaaman2007/todo-app');
 await page.route("**/api/upload",async route=>{
   const response=await route.fetch();
   await route.fulfill({response,headers:{...response.headers(),"x-launchpad-railway":"svc.env"}});
 },{times:1});
 const wait=page.waitForResponse(r=>r.url().endsWith('/api/upload'),{timeout:35000});
 await btn("Check GitHub project");
 const reply=await (await wait).json();

 assert.equal(reply.project?.python?.framework,"Flask");
 await page.getByText("Python · Flask",{exact:true}).waitFor();
 for(const lang of ["हिन्दी","Hinglish","English"]){
   await btn(lang);
   const s=await page.locator("body").innerText();
   assert(s.includes("SQLite") && !s.includes("package.json") && !s.includes("Node.js"));
   assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
 }
 const simulate=async()=>{
   await btn("Deploy My App");
   await btn("Run simulation");
   await page.getByText(/Simulation complete. No code ran/).first().waitFor();
   assert.equal(await page.getByText('Open Website').count(),0);
   const report=await page.locator('body').innerText();
   assert(!report.includes("Skipped") && !report.includes("Building application") && report.includes("Files packaged"));
 };
 await page.route("**/api/railway/check",route=>route.fulfill({json:{state:"review",checks:{volume:true,database:false}}}));
 await btn("Deploy My App");
 const real=page.getByRole("checkbox",{name:"Real hosting on Railway"});
 await real.check();
 await btn("Check Railway setup");
 await page.getByText(/Set DATABASE to a file/).waitFor();
 await real.uncheck();
 await btn("Run simulation");
 await page.getByText(/Simulation complete. No code ran/).first().waitFor();
 assert.equal(await page.getByText('Open Website').count(),0);
 assert((await page.locator('body').innerText()).includes("Files packaged"));
 await btn('Check another project');
 const buffer=Buffer.from(zipSync({"app.py":strToU8("from flask import Flask\napp = Flask(__name__)")}));
 await page.locator("input[type=file]").setInputFiles({name:"broken.zip",mimeType:"application/zip",buffer});
 await btn("Upload and check ZIP");
 await page.getByRole("button",{name:/Fix Errors/}).click();
 await page.getByRole("button",{name:/Fix all supported/}).click();
 await page.getByRole("button",{name:/Approve & Recheck/}).click();
 const link=page.getByRole("link",{name:"Download corrected ZIP"});
 await link.waitFor();
 const [download]=await Promise.all([page.waitForEvent('download'),link.click()]);
 const bytes=await (await import('node:fs/promises')).readFile(await download.path());
 await download.delete();
 assert.deepEqual(Object.keys(unzipSync(Uint8Array.from(bytes))).sort(),["Procfile","app.py","requirements.txt"]);
 await simulate();
 await btn("Undo all edits");await page.getByRole("button",{name:/Fix Errors/}).waitFor();
 console.log("Passed GitHub, repair, download and simulation");
 assert.deepEqual(errors,[]);
} finally {await browser.close()}
});
await fixture(true,async url=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--disable-gpu"]});
const page=await browser.newPage({viewport:{width:390,height:840}});
try{
page.setDefaultTimeout(7000);
const errors=[]; page.on('pageerror',e=>errors.push(e.name));
const btn=name=>page.getByRole('button',{name,exact:true}).click();
await page.goto(url,{waitUntil:'networkidle'});
const login=async(name,action)=>{
await page.locator('[name=name]').fill(name);
await page.locator('[name=password]').fill("example-local-only-fixture");
await btn(action);
await page.getByText(name+" · Activity").waitFor();
}
await login("alpha","Create account");
await btn('Dark mode');
const buffer=Buffer.from(zipSync({"index.html":strToU8('<h1>sample</h1>'),"README.md":strToU8("no")}));
await page.locator("input[type=file]").setInputFiles({name:"site.zip",mimeType:"application/zip",buffer});
await btn("Upload and check ZIP");
await btn("Project chat");
await page.getByText(/Review hosting options/).click();
await btn("Run simulation");
await page.getByText("Files packaged for this check · 1").waitFor();
await btn('alpha · Activity');await page.getByText('simulate',{exact:true}).waitFor();
await page.keyboard.press('Escape');await btn('Sign out');
await login("beta","Create account");
await btn('beta · Activity');await page.getByText("register",{exact:true}).waitFor();
assert.equal(await page.getByText("simulate",{exact:true}).count(),0);
console.log("workspace and static simulation passed");
assert.deepEqual(errors,[]);
} finally {await browser.close()}
});
await fixture(false,async url=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--disable-gpu"]});
  try{
    const page=await browser.newPage({viewport:{width:375,height:812}});
    page.setDefaultTimeout(6500);
    const btn=name=>page.getByRole("button",{name,exact:true}).click();
    const serviceLink="https://railway.com/project/00000000-0000-4000-8000-000000000001/service/00000000-0000-4000-8000-000000000002?environmentId=00000000-0000-4000-8000-000000000003";
    let session="",submittedLink="";
    await page.route("**/api/hosting",route=>route.fulfill({json:["railway","render","vercel","netlify"].map(host=>({host,state:session===host?"connected":"off"})),headers:{"x-launchpad-sessions":session}}));
    await page.route("**/api/hosting/destinations",route=>{
      const headers=route.request().headers();
      const action=headers["x-launchpad-action"];
      const provider=headers["x-launchpad-provider"];
      if(action==="list"&&provider==="railway")submittedLink=route.request().postDataJSON().project;
      if(action==="list")return route.fulfill({json:{ticket:"fixture",choices:["Example / Service / Test"]}});
      session=action==="disconnect"?"":provider;
      return route.fulfill({json:{ok:true}});
    });
    await page.goto(url,{waitUntil:"networkidle"});
    await btn("Connect Hosting Account");
    const dialog=page.getByRole("dialog");
    for(const host of ["Railway","Render","Netlify"]){
      await dialog.getByText("Connect "+host,{exact:true}).click();
      await dialog.locator("input[type=password]:visible").fill("fake-for-local-test");
      if(host==="Railway")await dialog.getByLabel("Project or service link (optional)").fill(serviceLink);
      await btn("Find destinations");
      await dialog.locator("select").selectOption("0");
      if(host==="Railway")assert.equal(submittedLink,serviceLink);
      await btn("Use this destination");
      await btn("Disconnect "+host);
      await dialog.getByText("Connect "+host,{exact:true}).waitFor();
    }
    await btn("Close");
    const buffer=Buffer.from(zipSync({"project/api/app.py":strToU8("from flask import Flask\napp = Flask(__name__)"),
      "project/ui/package.json":strToU8('{"scripts":{"start":"node server.js"}}'),"project/ui/server.js":strToU8("console.log(1)")}));
    await page.locator("input[type=file]").setInputFiles({name:"multi.zip",mimeType:"application/zip",buffer});
    await btn("Upload and check ZIP");
    await btn("project/api →");
    await page.getByText("Python · Flask",{exact:true}).waitFor();
    await btn("Choose another app");
    await btn("project/ui →");
    await btn("Deploy My App");
    await btn("Refresh destinations");
    await btn("Deploy My App");
    await page.getByText(/Practice only ·/).click();
    await page.getByRole("checkbox",{name:"Simulate a port error"}).check();
    await btn("Simulate a port error");
    await page.getByText(/You selected a practice port error/).waitFor();
    await btn("Back to preview");
    await btn("Run simulation");
    await page.getByText(/Simulation complete. No code ran/).first().waitFor();
    console.log("Passed all three hosting pickers with mocked APIs, multi-folder selection, refresh and practice reset.");
  }finally{await browser.close();}
});
