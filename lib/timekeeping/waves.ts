export type ParsedWave={barcode:string;code:string;waveNo:string;name:string;client:string;channelName:string;channelType:string;workType:"wave";skuCount:number;orderCount:number;pieceCount:number};
export const WAVE_TYPE_DEFINITIONS=[{name:"爆品",short:"爆",key:"hot"},{name:"单件",short:"单",key:"single"},{name:"多件",short:"多",key:"multiple"},{name:"混件",short:"混",key:"mixed"}] as const;
const WAVE_TYPES=WAVE_TYPE_DEFINITIONS.map(item=>item.name);
export const WAVE_NUMBER_PATTERN=/^W[A-Z0-9-]{8,}$/;
export const WAVE_COLUMNS=["渠道类型","波次号","类型","SKU数量","应拣单数","应拣件数"];
export const MAX_WAVES=250;

export function waveValueIssue(value:unknown):string|null{
  if(value==null)return null;
  if(typeof value==="number"&&Number.isFinite(value))return null;
  if(typeof value!=="string")return "无法识别的单元格内容";
  const text=value.normalize("NFKC").trim();
  if(/\[object\s*object\]/i.test(text))return "无法识别的单元格内容";
  const error=/^(#(?:N\/A|GETTING_DATA|NAME\?|[A-Z][A-Z0-9_./]*!))(?:\s*(?:单件|混件|多件|爆品))?$/i.exec(text);
  return error?.[1]??null;
}

export type WorkItemInput=Partial<Record<"barcode"|"code"|"waveNo"|"client"|"channelName"|"channelType"|"skuCount"|"orderCount"|"pieceCount",unknown>>;

export function normalizeWave(item:WorkItemInput):ParsedWave{
  const waveNo=normalizeWaveCode(item.waveNo)||normalizeWaveCode(item.barcode)||normalizeWaveCode(item.code);
  const channel=splitChannel(String(item.channelName??item.client??"").slice(0,80)||"其他",item.channelType);
  return {
    barcode:waveNo,code:waveNo,waveNo,name:`${channel.name} · ${channel.type}`,
    client:channel.name,channelName:channel.name,channelType:channel.type,workType:"wave",
    skuCount:normalizeCount(item.skuCount),orderCount:normalizeCount(item.orderCount),pieceCount:normalizeCount(item.pieceCount),
  };
}

export function parseWaveWorksheet(sheet:{headers:unknown[];rows:Record<string,unknown>[];rowNumbers:number[]}){
  const headers=sheet.headers.map(value=>String(value??"").trim());
  for(const key of WAVE_COLUMNS){
    if(!headers.includes(key))throw Error(`波次表缺少列：${key}`);
    if(headers.indexOf(key)!==headers.lastIndexOf(key))throw Error(`波次表列名重复：${key}`);
  }
  const items:ParsedWave[]=[];
  for(const [index,row] of sheet.rows.entries()){
    const value=(key:string)=>String(row[key]??"").trim();
    const fields=["波次号","类型","SKU数量","应拣单数","应拣件数"].map(value);
    if(fields.every(cell=>!cell)||fields.every(cell=>/^-+$/.test(cell)))continue;
    const line=sheet.rowNumbers[index];
    const waveNo=value("波次号").toUpperCase();
    if(!WAVE_NUMBER_PATTERN.test(waveNo)||waveNo.length>64)throw Error(`波次表第 ${line} 行的波次号无效`);
    if(!value("渠道类型")||value("渠道类型").length>80)throw Error(`波次表第 ${line} 行的渠道类型无效`);
    const count=(key:string)=>{
      const text=value(key);
      if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text)||Number(text.replace(/,/g,""))>10_000_000)
        throw Error(`波次表第 ${line} 行的${key}无效`);
      return normalizeCount(text);
    };
    items.push(normalizeWave({waveNo,channelName:value("渠道类型"),channelType:value("类型"),
      skuCount:count("SKU数量"),orderCount:count("应拣单数"),pieceCount:count("应拣件数")}));
    if(items.length>MAX_WAVES)throw Error(`每次可导入 1–${MAX_WAVES} 条波次`);
  }
  if(!items.length)throw Error("波次表中没有可导入的波次");
  return items;
}

export function parseWaveText(text:string):ParsedWave[]{
  const seen=new Set<string>();
  let columns:number[]|undefined;
  return text.split(/\r?\n/).flatMap((line,lineIndex)=>{
    if(!line.trim())return [];
    const cells=splitDelimited(line,line.includes("\t")?"\t":",");
    if(cells.includes("波次号")&&WAVE_COLUMNS.every(key=>cells.includes(key))){
      columns=WAVE_COLUMNS.map(key=>cells.indexOf(key));
      return [];
    }
    // A headerless planning row also contains a name and two timestamps.
    const planRow=cells.length>=8&&(WAVE_NUMBER_PATTERN.test(cells[2].toUpperCase())||waveValueIssue(cells[2]));
    const indices=columns??(planRow?[0,2,3,5,6,7]:undefined);
    const row=indices?indices.map(index=>cells[index]??""):cells;
    const issue=row.map(waveValueIssue).find(Boolean);
    if(issue)throw Error(`第 ${lineIndex+1} 行含有错误值：${issue}`);
    const index=row.findIndex(cell=>WAVE_NUMBER_PATTERN.test(cell.trim().toUpperCase()));
    if(index<0)return [];
    const waveNo=row[index].trim().toUpperCase();
    const channelRaw=row.slice(0,index).find(cell=>cell.trim())?.trim()??"其他";
    const trailing=row.slice(index+1).map(cell=>cell.trim());
    if(seen.has(waveNo))return [];
    seen.add(waveNo);
    const typeIndex=trailing.findIndex(cell=>cell&&!isNumericCell(cell));
    const counts=(typeIndex>=0?trailing.slice(typeIndex+1):trailing).filter(isNumericCell);
    return [normalizeWave({waveNo,channelName:channelRaw,channelType:typeIndex>=0?trailing[typeIndex]:"",
      skuCount:counts[0],orderCount:counts[1],pieceCount:counts[2]})];
  });
}

export function splitChannel(value:unknown,fallbackType:unknown=""){
  const text=String(value??"").normalize("NFKC").replace(/paper/gi,"").trim();
  const compact=text.replace(/\s+/g,"");
  const type=WAVE_TYPES.find(item=>compact.endsWith(item));
  const fallback=normalizeWorkType(fallbackType);
  return {name:type?text.replace(new RegExp(`${type}\\s*$`,"u"),"").trim()||"其他":text||"其他",type:type||fallback||"未标注"};
}
export function normalizeWorkType(value:unknown){const normalized=String(value??"").normalize("NFKC").replace(/paper/gi,"").replace(/\s+/g,"").trim();return WAVE_TYPES.find(type=>normalized.includes(type))||normalized}
export function normalizeWaveCode(value:unknown){return String(value??"").normalize("NFKC").trim().toUpperCase().replace(/\s+/g,"-").slice(0,64)}
export function normalizeCount(value:unknown){const number=Number(String(value??"").replace(/,/g,""));return Number.isFinite(number)?Math.max(0,Math.min(10_000_000,Math.round(number))):0}
function splitDelimited(line:string,delimiter:string){const cells:string[]=[];let value="",quoted=false;for(let i=0;i<line.length;i++){const char=line[i];if(char==='"'){if(quoted&&line[i+1]==='"'){value+='"';i++}else quoted=!quoted}else if(char===delimiter&&!quoted){cells.push(value.trim());value=""}else value+=char}cells.push(value.trim());return cells}
function isNumericCell(value:string){return /^\d[\d,]*$/.test(value.trim())}
