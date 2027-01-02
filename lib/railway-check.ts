import {instance, railway, railwayAddresses} from "./hosting";

// Only fixed checks leave the server. Never return variable names supplied by the caller or values.
export async function checkRailway(settings:string[],signal:AbortSignal){
  const {serviceId,environmentId}=instance();
  try{
    const data=await railway(`query($serviceId:String!,$environmentId:String!){
      service(id:$serviceId){projectId}
      environment(id:$environmentId){volumeInstances{edges{node{serviceId mountPath}}}}
    }`,{serviceId,environmentId},signal);
    const projectId=data.service?.projectId;
    const edges=data.environment?.volumeInstances?.edges;
    if(typeof projectId!=="string"||!projectId||!Array.isArray(edges))throw Error();
    const mounts=edges.filter(e=>e?.node?.serviceId===serviceId).map(e=>e.node.mountPath);
    const {variables:v}=await railway(`query($projectId:String!,$environmentId:String!,$serviceId:String){
      variables(projectId:$projectId,environmentId:$environmentId,serviceId:$serviceId,unrendered:true)
    }`,{projectId,environmentId,serviceId},signal);
    if(!v||typeof v!=="object"||Array.isArray(v))throw Error();
    const address=await railwayAddresses(projectId,signal);
    const checks={
      volume:mounts.length>0,
      database:typeof v.DATABASE==="string"&&mounts.some(m=>typeof m==="string"&&
        /^\/[\w-]+(?:\/[\w-]+)*$/.test(m)&&v.DATABASE.startsWith(m+"/")&&
        /^[\w-]+\.(?:db|sqlite3?)$/i.test(v.DATABASE.slice(m.length+1))),
      ...(settings.includes("SECRET_KEY")&&{secret:typeof v.SECRET_KEY==="string"&&!!v.SECRET_KEY.trim()&&!v.SECRET_KEY.includes("${{")}),
      ...(settings.includes("COOKIE_SECURE")&&{cookie:v.COOKIE_SECURE==="1"}),
      ...(settings.includes("FLASK_DEBUG")&&{debug:v.FLASK_DEBUG===undefined||v.FLASK_DEBUG==="0"}),
      address:address.domains.length>0
    };
    return {state:Object.values(checks).every(Boolean)?"ready":"review",checks};
  }catch{return {state:"unknown"};}
}
