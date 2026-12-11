import {inArray,sql} from "drizzle-orm";
import {getDb} from "@/db";
import {locations} from "@/db/schema";
import type {NormalizedLocationImportRow} from "./location-import";
import {lockWarehouseInventory} from "./warehouse-data";
import {recordWarehouseRevision} from "./warehouse-revision";

export async function importLocations(normalized:NormalizedLocationImportRow[]){
  const payload=normalized.map(row=>({
    code:row.code,type:row.type,capacity:row.capacity,zone:row.code.split("-")[0]||"A",
  }));
  const requestedByKey=new Map(payload.map(row=>[`${row.type}:${row.code}`,row]));
  const db=getDb();
  return db.transaction(async tx=>{
    await lockWarehouseInventory(tx);
    const existingRows=await tx.select({
      code:locations.code,type:locations.type,
      palletCount:sql<number>`(SELECT COUNT(*) FROM pallets p WHERE p.location_id = locations.id AND p.status != 'depleted')`,
    }).from(locations).where(inArray(locations.code,Array.from(new Set(payload.map(row=>row.code)))));
    const matchingExisting=existingRows.filter(row=>requestedByKey.has(`${row.type}:${row.code}`));
    const capacityConflict=matchingExisting.map(row=>({
      ...row,requestedCapacity:requestedByKey.get(`${row.type}:${row.code}`)!.capacity,
    })).find(row=>Number(row.palletCount)>row.requestedCapacity);
    if(capacityConflict) {
      return {error:`${capacityConflict.code}（${capacityConflict.type==="reserve"?"备货库位":"拣货库位"}）当前占用 ${capacityConflict.palletCount} 托，容量不能改为 ${capacityConflict.requestedCapacity}`};
    }
    for(let offset=0;offset<payload.length;offset+=500) {
      await tx.insert(locations).values(payload.slice(offset,offset+500).map(row=>({...row,status:"available" as const})))
        .onConflictDoUpdate({
          target:[locations.code,locations.type],
          set:{capacity:sql`excluded.capacity`,zone:sql`excluded.zone`},
        });
    }
    await recordWarehouseRevision(tx);
    return {data:{importedRows:normalized.length,createdRows:normalized.length-matchingExisting.length,updatedRows:matchingExisting.length}};
  });
}
