import {eq,inArray,sql} from "drizzle-orm";
import {getDb} from "@/db";
import {ensureTimekeepingSchema} from "@/db/timekeeping-runtime";
import {timeWorkItems} from "@/db/timekeeping-schema";
import {lockTimekeeping,recordTimeRevision} from "./data";
import {MAX_WAVES,normalizeWave,waveValueIssue,WAVE_NUMBER_PATTERN,type ParsedWave,type WorkItemInput} from "./waves";

function error(message:string,status:number){
  return Response.json({ok:false,error:message},{status});
}

export async function importWaves(rawItems:WorkItemInput[]){
  if(!rawItems.length||rawItems.length>MAX_WAVES)return error(`每次可导入 1–${MAX_WAVES} 条波次`,400);
  if(rawItems.some(item=>!item||typeof item!=="object"))return error("波次数据无效",400);
  const requestDuplicates=new Set<string>();
  const seen=new Set<string>();
  const items:ParsedWave[]=[];
  for(const [index,raw] of rawItems.entries()){
    const fields={
      渠道类型:raw.channelName??raw.client,类型:raw.channelType,波次号:raw.waveNo,条码:raw.barcode,编码:raw.code,
      SKU数量:raw.skuCount,应拣单数:raw.orderCount,应拣件数:raw.pieceCount,
    };
    for(const [field,value] of Object.entries(fields)){
      const issue=waveValueIssue(value);
      if(issue)return error(`第 ${index+1} 条波次，${field}：${issue}`,400);
    }
    const item=normalizeWave(raw);
    if(!WAVE_NUMBER_PATTERN.test(item.waveNo))return error("波次缺少有效的波次号",400);
    if(waveValueIssue(item.channelName)||waveValueIssue(item.channelType))return error(`第 ${index+1} 条波次的渠道或类型无效`,400);
    if(seen.has(item.waveNo))requestDuplicates.add(item.waveNo);
    else{seen.add(item.waveNo);items.push(item)}
  }
  await ensureTimekeepingSchema();
  try{
    const result=await getDb().transaction(async tx=>{
      await lockTimekeeping(tx);
      const existing=await tx.select({waveNo:timeWorkItems.waveNo,status:timeWorkItems.status}).from(timeWorkItems).where(inArray(timeWorkItems.waveNo,items.map(item=>item.waveNo)));
      const completed=existing.find(item=>item.status==="completed");
      if(completed)return {error:`波次 ${completed.waveNo} 已完结，不能重新导入`,status:409 as const};
      const existingNumbers=new Set(existing.map(item=>item.waveNo));
      const importable=items.filter(item=>!existingNumbers.has(item.waveNo));
      const skipped=Array.from(new Set([...requestDuplicates,...existingNumbers].filter((item):item is string=>Boolean(item))));
      if(!importable.length)return {imported:0,skipped};
      const max=(await tx.select({value:sql<number>`COALESCE(MAX(${timeWorkItems.sortOrder}),0)`}).from(timeWorkItems).where(eq(timeWorkItems.workType,"wave")))[0];
      const createdAt=new Date().toISOString();
      await tx.insert(timeWorkItems).values(importable.map((item,index)=>({...item,sortOrder:Number(max?.value??0)+index+1,status:"active" as const,createdAt})));
      await recordTimeRevision(tx);
      return {imported:importable.length,skipped};
    });
    if(typeof result.error==="string")return error(result.error,result.status??400);
    const suffix=result.skipped.length?`，跳过重复波次 ${result.skipped.join("、")}`:"";
    return Response.json({ok:true,...result,message:result.imported?`已保存 ${result.imported} 个当前波次${suffix}`:`没有新增波次${suffix}`},{status:result.imported?201:200});
  }catch(cause){
    if((cause as {code?:string}).code==="23505")return error("波次号与现有记录重复",409);
    throw cause;
  }
}
