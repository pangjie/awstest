import {getPool} from "@/db";
import type {InventoryEntry} from "./inventory-snapshot";

export async function replaceInventorySnapshot(entries:InventoryEntry[], revision:number, importedBy:string) {
  const args=[entries[0].warehouse, JSON.stringify(entries), importedBy];
  const result=revision===0
    ? await getPool().query(`INSERT INTO inventory_snapshots(warehouse,entries,imported_by) VALUES ($1,$2,$3)
        ON CONFLICT DO NOTHING RETURNING warehouse, revision, imported_at AS "importedAt"`,args)
    : await getPool().query(`UPDATE inventory_snapshots SET entries=$2, imported_by=$3, imported_at=now(), revision=revision+1
        WHERE warehouse=$1 AND revision=$4 RETURNING warehouse, revision, imported_at AS "importedAt"`,[...args,revision]);
  return result.rows[0] ?? null;
}
