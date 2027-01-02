import type {Cause} from "./diagnosis";
import type {FixId} from "./fix-types";
const supported:Partial<Record<Cause,FixId[]>>={
  module:["dependencies","pythonDeps"],folder:["manifest"],start:["manifest","start","pythonStart"],version:["version"],build:["build"],
  port:["port","host","pythonStart"],settings:["example"]
};
export function recovery(cause:Cause,available:FixId[]){
  return (supported[cause]??[]).filter(id=>available.includes(id));
}
