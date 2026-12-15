import ExcelJS from "exceljs";

function cellValue(value:ExcelJS.CellValue):unknown {
  if(value===null||value===undefined)return null;
  if(value instanceof Date)return value.toISOString();
  if(typeof value!=="object")return value;
  if("result" in value)return cellValue(value.result as ExcelJS.CellValue);
  if("richText" in value)return value.richText.map(part=>part.text).join("");
  if("text" in value)return value.text;
  return String(value);
}

type CellReader=(cell:ExcelJS.Cell,header:string)=>unknown;

export function readReserveCell(cell:ExcelJS.Cell,header:string){
  const raw=cell.value;
  if(header!=="SKU"||raw==null||typeof raw!=="object")return cellValue(raw);
  if("richText" in raw||"text" in raw)return cellValue(raw);
  if("formula" in raw||"sharedFormula" in raw){
    const result=cell.result;
    if(result==null)throw Error(`第 ${cell.row} 行的 SKU 公式缺少计算结果，请在 Excel 中重新计算并保存`);
    return result;
  }
  return raw;
}

function worksheetData(worksheet:ExcelJS.Worksheet,readCell?:CellReader) {
  const width=Math.max(worksheet.columnCount,worksheet.getRow(1).cellCount);
  const headers=Array.from({length:width},(_,index)=>cellValue(worksheet.getCell(1,index+1).value));
  const rows:Array<Record<string,unknown>>=[];
  const rowNumbers:number[]=[];
  worksheet.eachRow({includeEmpty:false},(row,rowNumber)=>{
    if(rowNumber===1)return;
    const record:Record<string,unknown>={};
    let meaningful=false;
    headers.forEach((header,index)=>{
      const key=header===null?"":String(header).trim();
      if(!key)return;
      const cell=row.getCell(index+1);
      const value=readCell?readCell(cell,key):cellValue(cell.value);
      record[key]=value;
      if(value!==null&&String(value).trim()!=="")meaningful=true;
    });
    if(meaningful){rows.push(record);rowNumbers.push(rowNumber)}
  });
  return {headers,rows,rowNumbers};
}

export async function readFirstWorksheet(source:ArrayBuffer) {
  const workbook=new ExcelJS.Workbook();
  await workbook.xlsx.load(source);
  const worksheet=workbook.worksheets[0];
  if(!worksheet)throw new Error("Excel 中没有可读取的工作表");
  return worksheetData(worksheet);
}

export async function readNamedWorksheet(source:ArrayBuffer,sheetName:string,readCell?:CellReader) {
  const workbook=new ExcelJS.Workbook();
  try{await workbook.xlsx.load(source)}
  catch{throw Error("无法读取 Excel，请使用有效的 .xlsx 工作簿")}
  const worksheet=workbook.getWorksheet(sheetName);
  if(!worksheet)throw new Error(`Excel 中缺少“${sheetName}”工作表`);
  return worksheetData(worksheet,readCell);
}

export async function downloadWorksheet(input:{
  rows:Array<Array<string|number>>;
  sheetName:string;
  fileName:string;
  widths?:number[];
  autoFilter?:string;
}) {
  await downloadWorkbook({fileName:input.fileName,sheets:[input]});
}

export async function downloadWorkbook(input:{
  sheets:Array<{
    rows:Array<Array<string|number>>;
    sheetName:string;
    widths?:number[];
    autoFilter?:string;
    numberFormats?:Record<number,string>;
    cellFormats?:Record<string,string>;
  }>;
  fileName:string;
}) {
  const workbook=new ExcelJS.Workbook();
  for(const sheet of input.sheets) {
    const worksheet=workbook.addWorksheet(sheet.sheetName);
    worksheet.addRows(sheet.rows);
    sheet.widths?.forEach((width,index)=>{worksheet.getColumn(index+1).width=width});
    for(const [column,format] of Object.entries(sheet.numberFormats??{}))worksheet.getColumn(Number(column)).numFmt=format;
    for(const [address,format] of Object.entries(sheet.cellFormats??{}))worksheet.getCell(address).numFmt=format;
    if(sheet.autoFilter)worksheet.autoFilter=sheet.autoFilter;
    worksheet.views=[{state:"frozen",ySplit:1}];
  }
  const output=await workbook.xlsx.writeBuffer();
  const blob=new Blob([output],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
  const url=URL.createObjectURL(blob),anchor=document.createElement("a");
  anchor.href=url;anchor.download=input.fileName;anchor.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
