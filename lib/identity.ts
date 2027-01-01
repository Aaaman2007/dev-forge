import {createHash} from "node:crypto";

const providers={
  github:["https://github.com/login/oauth/authorize","https://github.com/login/oauth/access_token","https://api.github.com/user"],
  google:["https://accounts.google.com/o/oauth2/v2/auth","https://oauth2.googleapis.com/token","https://openidconnect.googleapis.com/v1/userinfo"],
};
export function identity(provider:string,host:string){
  if(provider!=="github"&&provider!=="google")return;
  const prefix="LAUNCHPAD_"+provider.toUpperCase();
  const client_id=process.env[prefix+"_ID"],secret=process.env[prefix+"_SECRET"];
  const redirect_uri="http://"+host+"/api/workspace/social";
  if(!client_id||!secret||process.env.LAUNCHPAD_LOGIN_ORIGIN!=="http://"+host)return;
  const [auth,token,profile]=providers[provider];
  return {
    authorize(state:string,verifier:string){
      const code_challenge=createHash("sha256").update(verifier).digest("base64url");
      return auth+"?"+new URLSearchParams({client_id,redirect_uri,state,response_type:"code",scope:provider==="google"?"openid":"","code_challenge_method":"S256",code_challenge});
    },
    async subject(code:string,code_verifier:string){
      const options={signal:AbortSignal.timeout(10000),redirect:"error",cache:"no-store"} as const;
      const response=await fetch(token,{...options,method:"POST",headers:{Accept:"application/json"},
        body:new URLSearchParams({client_id,client_secret:secret,redirect_uri,code,code_verifier,grant_type:"authorization_code"})});
      if(!response.ok)return;
      const {access_token}=await response.json();
      if(typeof access_token!=="string"||!access_token)return;
      const account=await fetch(profile,{...options,headers:{Authorization:"Bearer "+access_token,Accept:"application/json"}});
      if(!account.ok)return;
      const info=await account.json();
      const id=provider==="github"?Number.isSafeInteger(info.id)&&info.id>0?String(info.id):"":info.sub;
      if(typeof id==="string"&&/^[a-zA-Z0-9_-]{1,255}$/.test(id))return createHash("sha256").update(provider+"/"+id).digest("hex");
    }
  };
}
