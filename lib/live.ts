// Public sample goes through the same unauthenticated homepage check as a user's release.
export const demoHost="launchpad-campus-demo.vercel.app";
export function vercelHost(input:string){
  const match=/^(?:https:\/\/)?([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app)\/?$/i.exec(input.trim());
  return match?.[1].toLowerCase();
}
export type Release={
  id:string; name:string|null; phase:string; production:boolean; created:number|null;
};
