import {strToU8,zipSync} from "fflate";
import {sampleFiles} from "../../../lib/demo";

export function GET(){
  const files=Object.entries(sampleFiles()).map(([path,text])=>[path,strToU8(text)]);
  return new Response(new Uint8Array(zipSync(Object.fromEntries(files))),{headers:{
    "Content-Type":"application/zip","Cache-Control":"no-store",
    "Content-Disposition":'attachment; filename="campus-cafe.zip"'
  }});
}
