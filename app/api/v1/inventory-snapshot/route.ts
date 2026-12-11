import {getPool} from "@/db";
import {replaceInventorySnapshot} from "@/lib/inventory-store";
import {authorizePageAccess} from "@/lib/internal-auth";
import {validateInventory} from "@/lib/inventory-snapshot";

const headers={"Cache-Control":"private, no-store"};
export async function GET(request:Request){
  const access=await authorizePageAccess("inventory-snapshot");
  if(!access.authorized)return Response.json({error:access.message},{status:access.status,headers});
  const summary=new URL(request.url).searchParams.has("summary");
  const fields=summary?"warehouse,revision,jsonb_array_length(entries) AS count":"warehouse,revision,entries,imported_at,imported_by";
  const record=await getPool().query("SELECT "+fields+" FROM inventory_snapshots LIMIT 1");
  return Response.json({current:record.rows[0]??null},{headers});
}
export async function POST(request:Request){
  const access=await authorizePageAccess("inventory-snapshot");
  if(!access.authorized)return Response.json({error:access.message},{status:access.status,headers});
  let entries,revision;
  try{
    const body=await request.json();entries=validateInventory(body.entries);revision=body.revision;
    if(!Number.isSafeInteger(revision)||revision<0)throw Error("库存版本无效");
  }catch(e){return Response.json({error:e instanceof Error?e.message:"文件无效"},{status:400,headers})}
  const saved=await replaceInventorySnapshot(entries,revision,access.user.username);
  return saved?Response.json({ok:true},{headers}):Response.json({error:"仓库与当前模型不符，或快照已被更新，请刷新后核对仓库"},{status:409,headers});
}
