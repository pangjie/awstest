import {getPool} from "@/db";
import type {NormalizedSkuCatalogRow} from "./sku-catalog";

export async function finishSkuImport(importKey:string,importedAt:string,rows?:NormalizedSkuCatalogRow[]){
  const client=await getPool().connect();
  try {
    await client.query("BEGIN");
    // Serialize merges with page imports and manual creations, including previously unseen codes.
    await client.query("LOCK TABLE sku_catalog IN SHARE ROW EXCLUSIVE MODE");
    if(rows){
      await client.query(`
        INSERT INTO sku_catalog(code,barcode,client,product_name,declared_chinese_name,source_row,details,import_key,imported_at,active)
        SELECT code,barcode,client,"productName","declaredChineseName","sourceRow",details,$2,$3,false
        FROM jsonb_to_recordset($1::jsonb) AS r(code text,barcode text,client text,"productName" text,
          "declaredChineseName" text,"sourceRow" integer,details jsonb)
        ORDER BY "sourceRow"
      `,[JSON.stringify(rows),importKey,importedAt]);
    }
    const summaryResult=await client.query<{importedrows:string;uniquecodes:string}>(`
      SELECT COUNT(*) AS importedRows,COUNT(DISTINCT UPPER(code)) AS uniqueCodes
      FROM sku_catalog WHERE import_key=$1
    `,[importKey]);
    const summary=summaryResult.rows[0];
    const importedRows=Number(summary?.importedrows??0),uniqueCodes=Number(summary?.uniquecodes??0);
    if(!importedRows)throw new Error("没有收到可导入的 SKU 数据");
    const candidates=await client.query<{id:number}>(`
      WITH winner_ids AS (
        SELECT MAX(id) AS id FROM sku_catalog WHERE import_key=$1 GROUP BY UPPER(code)
      )
      SELECT staged.id FROM sku_catalog staged JOIN winner_ids ON winner_ids.id=staged.id
      WHERE NOT EXISTS (
        SELECT 1 FROM sku_catalog existing
        WHERE existing.active=TRUE AND UPPER(existing.code)=UPPER(staged.code)
      )
    `,[importKey]);
    const candidateIds=candidates.rows.map(row=>Number(row.id));
    await client.query(`
      WITH winner_ids AS (
        SELECT MAX(id) AS id FROM sku_catalog WHERE import_key=$1 GROUP BY UPPER(code)
      ),winners AS (
        SELECT staged.* FROM sku_catalog staged JOIN winner_ids ON winner_ids.id=staged.id
      )
      UPDATE sku_catalog AS existing SET
        code=winner.code,barcode=winner.barcode,client=winner.client,
        product_name=winner.product_name,declared_chinese_name=winner.declared_chinese_name,
        details=existing.details || winner.details,
        source_row=winner.source_row,import_key=winner.import_key,imported_at=winner.imported_at
      FROM winners winner
      WHERE existing.active=TRUE AND UPPER(existing.code)=UPPER(winner.code)
    `,[importKey]);
    if(candidateIds.length)await client.query("UPDATE sku_catalog SET active=TRUE WHERE id=ANY($1::int[])",[candidateIds]);
    await client.query("DELETE FROM sku_catalog WHERE import_key=$1 AND active=FALSE",[importKey]);
    await client.query("INSERT INTO warehouse_revisions (changed_at) VALUES (CURRENT_TIMESTAMP)");
    await client.query("COMMIT");
    return {
      importedRows,uniqueCodes,addedCodes:candidateIds.length,updatedCodes:uniqueCodes-candidateIds.length,
      duplicateCodes:importedRows-uniqueCodes,importedAt:importedAt,
    };
  } catch(error) {
    await client.query("ROLLBACK").catch(()=>undefined);
    throw error;
  } finally {
    client.release();
  }
}
