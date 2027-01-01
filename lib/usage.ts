export type Usage=Record<string,number>;
function amount(value:unknown){
  if(typeof value==="string" && /^\d+(\.\d+)?$/.test(value))value=Number(value);
  if(typeof value!=="number" || !Number.isFinite(value) || value<0)throw Error();
  return value;
}
export function bandwidth(data:{used?:unknown;included?:unknown}):Usage{
  const values:Usage={"Bandwidth used (bytes)":amount(data.used)};
  if(data.included!=null)values["Included (bytes)"]=amount(data.included);
  return values;
}
export function railwayUsage(rows:{measurement:string;value:number}[]):Usage{
  const values:Usage={};
  if(!Array.isArray(rows))throw Error();
  for(const row of rows){
    if(!["CPU_USAGE","MEMORY_USAGE_GB"].includes(row.measurement))continue;
    if(Object.hasOwn(values,row.measurement))throw Error();
    values[row.measurement]=amount(row.value);
  }
  if(!Object.keys(values).length)throw Error();
  return values;
}
export function renderUsage(rows:{unit:string;values:{timestamp:string;value:number}[]}[]):Usage{
  if(!Array.isArray(rows)||rows.length!==1 || !Array.isArray(rows[0].values) || !/^(bytes?|GB|MB|KB|B|bytes\/s|B\/s)$/i.test(rows[0].unit))throw Error();
  const last=rows[0].values.filter(v=>Number.isFinite(Date.parse(v.timestamp))).sort((a,b)=>Date.parse(b.timestamp)-Date.parse(a.timestamp))[0];
  return {["Latest bandwidth sample ("+rows[0].unit+")"]:amount(last.value)};
}
