// Aggregate the complete response or return nothing. Never forward projects or raw billing records.
export async function totals(response:Response){
  if(!response.ok || !response.body || response.status===206 || response.headers.has("x-next-page")) return;
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let text="",bytes=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done) break;
      bytes+=value.length;
      if(bytes>2097152) return;
      text+=decoder.decode(value,{stream:true});
    }
    text+=decoder.decode();
    if(!text.trim()) return;
    const usage=new Map<string,number>();
    let total=0,currency="";
    const number=(n:unknown)=>{
      if(!["number","string"].includes(typeof n) || !/^-?\d+(\.\d+)?$/.test(String(n)) || !Number.isFinite(Number(n))) throw Error();
      return Number(n);
    };
    for(const line of text.trim().split("\n")){
      const row=JSON.parse(line);
      if(!/^[A-Z]{3}$/.test(row.BillingCurrency) || currency && currency!==row.BillingCurrency) return;
      currency=row.BillingCurrency;
      total+=number(row.BilledCost);
      const unit=row.ConsumedUnit;
      if(row.ChargeCategory==="Usage" && typeof unit==="string" && /^(requests?|gb|gb-hours?|gb-seconds?|hours?|seconds?|invocations?|bytes|minutes?|units?)$/i.test(unit)){
        usage.set(unit,(usage.get(unit)??0)+number(row.ConsumedQuantity));
      }
    }
    if(!Number.isFinite(total) || [...usage.values()].some(v=>!Number.isFinite(v))) return;
    return {currency,total,usage:Object.fromEntries(usage)};
  }catch{return;}finally{await reader.cancel().catch(()=>{});}
}
