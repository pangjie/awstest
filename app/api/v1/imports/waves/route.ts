import {importWorkbook} from "@/lib/workbook-import";
import {importWaves} from "@/lib/timekeeping/import-waves";
import {parseWaveWorksheet} from "@/lib/timekeeping/waves";
import {readWaveWorksheet} from "@/lib/timekeeping/wave-workbook";

export function POST(request:Request){
  return importWorkbook(request,parseWaveWorksheet,importWaves,readWaveWorksheet);
}
