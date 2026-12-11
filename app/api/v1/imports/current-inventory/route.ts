import {deny,reply,importWorkbook} from "@/lib/workbook-import";
import {getPool} from "@/db";
import {ensureRuntimeSchema} from "@/db/runtime";
import {inventoryTotals, inventoryWorksheetEntries} from "@/lib/inventory-snapshot";
import {replaceInventorySnapshot} from "@/lib/inventory-store";

export const runtime="nodejs";
export const dynamic="force-dynamic";

export async function GET(request:Request){
  const denied=await deny(request);
  if(denied)return denied;
  await ensureRuntimeSchema();
  const {rows}=await getPool().query(`SELECT warehouse,revision,jsonb_array_length(entries) AS rows,
    imported_at AS "importedAt",imported_by AS "importedBy" FROM inventory_snapshots LIMIT 1`);
  return reply(rows[0]??{warehouse:null,revision:0,rows:0,importedAt:null,importedBy:null});
}

export function POST(request:Request){
  return importWorkbook(request,(sheet,form)=>{
    const version=form.get("revision");
    const revision=Number(version);
    if(form.getAll("revision").length!==1||typeof version!=="string"||!/^\d+$/.test(version)||!Number.isSafeInteger(revision))
      throw Error("库存版本无效，请先查询 revision");
    return {entries:inventoryWorksheetEntries(sheet),revision};
  },async({entries,revision})=>{
    const saved=await replaceInventorySnapshot(entries,revision,"inventory-api");
    if(!saved)return reply({error:"仓库不符或库存版本已变化，请核对当前库存后再提交"},409);
    return reply({ok:true,...saved,rows:entries.length,skuCount:new Set(entries.map(r=>r.sku)).size,
      locationCount:new Set(entries.map(r=>r.location)).size,totalStock:inventoryTotals(entries).total});
  });
}
