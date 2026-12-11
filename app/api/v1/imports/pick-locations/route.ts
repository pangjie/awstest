import {importWorkbook,reply} from "@/lib/workbook-import";
import {parseLocationsWorksheet} from "@/lib/location-import";
import {importLocations} from "@/lib/location-import-store";

export function POST(request:Request){
  return importWorkbook(request,sheet=>{
    const rows=parseLocationsWorksheet(sheet);
    const other=rows.find(row=>row.type!=="pick");
    if(other)throw Error(`第 ${other.sourceRow} 行为备货库位，本接口只接受拣货库位`);
    return rows;
  },async rows=>{
    const result=await importLocations(rows);
    if("error" in result)return reply({error:result.error},409);
    return reply({ok:true,...result.data});
  });
}
