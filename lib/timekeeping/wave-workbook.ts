import type {Cell} from "exceljs";
import {readNamedWorksheet} from "../excel-workbook";
import {WAVE_COLUMNS,waveValueIssue} from "./waves";

function waveCellValue(cell:Cell,column:string){
  const source=cell.master;
  if(source.row===cell.row&&source.col!==cell.col)return null;
  const raw=source.value;
  if(raw==null)return null;
  let value:unknown=raw;
  if(typeof raw==="object"){
    if("formula" in raw||"sharedFormula" in raw){
      // ExcelJS omits a cached zero from .value, but keeps it in .result.
      value=source.result;
      if(value==null)throw Error("公式缺少计算结果，请在 Excel 中重新计算并保存");
    }else if("richText" in raw||"text" in raw){
      value=source.text;
    }
  }
  if(value&&typeof value==="object"&&"error" in value)throw Error(String(value.error));
  const issue=waveValueIssue(value);
  if(issue)throw Error(issue);
  if(column==="渠道类型"&&typeof value==="number"&&Number.isSafeInteger(value)&&value>=0&&/^0{2,80}$/.test(source.numFmt)){
    return String(value).padStart(source.numFmt.length,"0");
  }
  return value;
}

export async function readWaveWorksheet(source:ArrayBuffer){
  const errors:string[]=[];
  const sheet=await readNamedWorksheet(source,"波次表",(cell,column)=>{
    if(!WAVE_COLUMNS.includes(column))return null;
    try{
      return waveCellValue(cell,column);
    }catch(cause){
      const reason=cause instanceof Error?cause.message:"单元格无效";
      errors.push(`第 ${cell.row} 行，${column}：${reason}`);
      if(errors.length===10)throw Error(errors.join("\n"));
      return null;
    }
  });
  if(errors.length)throw Error(errors.join("\n"));
  return sheet;
}
