import {readFile} from "node:fs/promises";
import path from "node:path";
import {authorizePageAccess} from "@/lib/internal-auth";
export async function GET(){
  const access=await authorizePageAccess("warehouse-scene");
  const headers={"Cache-Control":"private, no-store","Content-Type":"text/html; charset=utf-8"};
  if(!access.authorized&&access.status===401)return new Response(null,{status:307,headers:{...headers,Location:"/warehouse-sandbox/login"}});
  if(!access.authorized)return new Response(access.message,{status:access.status,headers});
  return new Response(await readFile(path.join(process.cwd(),"lib/warehouse-scene/view.html"),"utf8"),{headers});
}
