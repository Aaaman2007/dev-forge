// Hermetic fixture with no uploaded code, provider requests, user accounts or credentials.
import {createServer} from "node:http";
import {once} from "node:events";
import {strict as assert} from "node:assert";
import {chromium} from "playwright-core";
import {plan,inspect} from "../lib/browser-check.ts";

let writes=0;
const server=createServer((req,res)=>{
  if(req.method!=="GET")writes++;
  res.setHeader("Content-Type","text/html");
  if(req.url==="/broken")return res.end('<div style="width:1200px">Wide</div><img src="/missing.png">');
  if(req.url==="/missing.png"){res.statusCode=404;return res.end("missing");}
  if(req.url==="/status")return res.end("database:ready");
  if(req.url==="/next")return res.end("<h1>Next page</h1>");
  res.end(`<form onsubmit="event.preventDefault();document.querySelector('output').textContent='Hello '+this.elements.person.value">
    <label>Name<input name="person"></label><button>Preview</button><output></output></form>
    <a href="/next">Continue</a>`);
});
server.listen(0,"127.0.0.1");
await once(server,"listening");
let browser;
try{
  const origin="http://127.0.0.1:"+server.address().port;
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium"});
  const context=await browser.newContext({serviceWorkers:"block"});
  const steps=plan(JSON.stringify([
    {action:"fill",label:"Name",text:"Demo"},
    {action:"click",label:"Preview"},
    {action:"visible",text:"Hello Demo"},
    {action:"click",label:"Continue"},
    {action:"visible",text:"Next page"},
    {action:"api",path:"/status",text:"database:ready"},
    {action:"api",path:"/status",text:"database:offline"}
  ]));
  const results=await inspect(context,origin,steps,AbortSignal.timeout(20000));
  assert.deepEqual(results.map(r=>r.ok),[true,true,true,true,true,true,true,false]);
  for(const [path,ok] of [["/next",true],["/broken",false]]){
    const fresh=await browser.newContext({serviceWorkers:"block"});
    const checks=await inspect(fresh,origin,plan(JSON.stringify([{action:"open",path}])),AbortSignal.timeout(12000));
    assert.deepEqual(checks.slice(-2),[{action:"assets",ok},{action:"mobile",ok}]);
    await fresh.close();
  }
  assert.equal(writes,0);
  console.log("Browser fixture passed, including negative API assertion.");
}finally{server.close();await browser?.close();}
