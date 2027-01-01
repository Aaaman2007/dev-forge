// A fixed first-party sample. Never use uploaded code or markup for the preview.
export const samplePage=`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Campus café</title>
<style>
body{margin:0;background:#f6f4ed;color:#15392e;font:16px system-ui;padding:24px}
small{font-weight:700;letter-spacing:2px}h1{font: bold 32px Georgia;margin:12px 0}
p{display:flex;justify-content:space-between;border-bottom:1px solid #cbd7cf;padding:10px 0;margin:0}
</style><small>CAMPUS CAFÉ</small><h1>Today’s menu</h1>
<p>Masala chai <b>₹20</b></p><p>Veg sandwich <b>₹60</b></p><p>Cold coffee <b>₹50</b></p></html>`;

export function sampleFiles(){
  return {
    "package.json":JSON.stringify({name:"campus-cafe",private:true,engines:{node:"24"},scripts:{dev:"node app.js"}}),
    ".nvmrc":"20\n",
    "app.js":[
      'const http = require("node:http");',
      'const server = http.createServer((req,res)=>{',
      '  res.setHeader("Content-Type","text/html; charset=utf-8");',
      '  res.end('+JSON.stringify(samplePage)+');',
      '});',
      'server.listen(3000);'
    ].join("\n")
  };
}
