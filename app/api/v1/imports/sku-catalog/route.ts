import {importWorkbook,reply} from "@/lib/workbook-import";
import {parseSkuCatalogWorksheet} from "@/lib/sku-catalog";
import {finishSkuImport} from "@/lib/sku-import-store";

export function POST(request:Request){
  return importWorkbook(request,parseSkuCatalogWorksheet,async rows=>{
    const result=await finishSkuImport(crypto.randomUUID(),new Date().toISOString(),rows);
    return reply({ok:true,...result});
  });
}
