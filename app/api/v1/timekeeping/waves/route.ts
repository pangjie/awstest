import { and, eq, isNull } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "../../../../../db";
import { ensureTimekeepingSchema } from "../../../../../db/timekeeping-runtime";
import { timeWorkItems,timeWorkSessions } from "../../../../../db/timekeeping-schema";
import { authorizePageAccess } from "../../../../../lib/internal-auth";
import { lockTimekeeping, recordTimeRevision } from "../../../../../lib/timekeeping/data";
import { readWorkItems } from "../../../../../lib/timekeeping/read-model";
import { importWaves } from "@/lib/timekeeping/import-waves";
import type { WorkItemInput } from "@/lib/timekeeping/waves";

export const dynamic="force-dynamic";

export async function GET(){
  const access=await authorizePageAccess("time-scan","time-dashboard");
  if(!access.authorized)return denied(access);
  return NextResponse.json(await readWorkItems(),{headers:{"cache-control":"no-store"}});
}

export async function POST(request:NextRequest){
  const access=await authorizePageAccess("time-dashboard");
  if(!access.authorized)return denied(access);
  const payload=await request.json().catch(()=>({})) as WorkItemInput&{items?:WorkItemInput[]};
  return importWaves(Array.isArray(payload?.items)?payload.items:[payload]);
}

export async function PATCH(request:NextRequest){
  const access=await authorizePageAccess("time-dashboard");
  if(!access.authorized)return denied(access);
  await ensureTimekeepingSchema();
  const body=await request.json().catch(()=>({})) as {id?:unknown;action?:unknown};
  const id=Number(body.id);
  const action=body.action==="complete"||body.action==="interrupt"?body.action:null;
  if(!Number.isInteger(id)||id<1||!action)return error("波次操作无效",400);
  const result=await getDb().transaction(async tx=>{
    await lockTimekeeping(tx);
    const wave=(await tx.select().from(timeWorkItems).where(and(eq(timeWorkItems.id,id),eq(timeWorkItems.workType,"wave"))).limit(1))[0];
    if(!wave)return {error:"找不到这个波次",status:404 as const};
    if(wave.status==="completed")return action==="complete"?{message:"这个波次已经完结"}:{error:"已完结波次不能中断",status:409 as const};
    if(action==="interrupt"&&wave.interruptedAt)return {message:"这个波次已经中断"};
    const activeSessions=await tx.select({id:timeWorkSessions.id}).from(timeWorkSessions).where(and(eq(timeWorkSessions.workItemId,id),isNull(timeWorkSessions.endedAt))).limit(1);
    if(action==="interrupt"&&!activeSessions.length)return {error:"只有正在进行的波次可以中断",status:409 as const};
    const now=new Date().toISOString();
    await tx.update(timeWorkSessions).set({endedAt:now}).where(and(eq(timeWorkSessions.workItemId,id),isNull(timeWorkSessions.endedAt)));
    await tx.update(timeWorkItems).set(action==="complete"?{status:"completed",completedAt:now,interruptedAt:null}:{interruptedAt:now}).where(eq(timeWorkItems.id,id));
    await recordTimeRevision(tx);
    return {message:action==="complete"?`波次 ${wave.waveNo} 已完结并移入历史记录`:`波次 ${wave.waveNo} 已中断，参与人员已转为在岗待命`};
  });
  if(typeof result.error==="string")return error(result.error,result.status??400);
  return NextResponse.json({ok:true,message:result.message});
}

export async function DELETE(request:NextRequest){
  const access=await authorizePageAccess("time-dashboard");
  if(!access.authorized)return denied(access);
  await ensureTimekeepingSchema();
  const id=Number(request.nextUrl.searchParams.get("id"));
  if(!Number.isInteger(id)||id<1)return error("波次记录无效",400);
  const result=await getDb().transaction(async tx=>{
    await lockTimekeeping(tx);
    const wave=(await tx.select().from(timeWorkItems).where(and(eq(timeWorkItems.id,id),eq(timeWorkItems.workType,"wave"))).limit(1))[0];
    if(!wave||wave.status!=="active")return {error:"只能移除当前波次",status:409 as const};
    const used=await tx.select({id:timeWorkSessions.id}).from(timeWorkSessions).where(eq(timeWorkSessions.workItemId,id)).limit(1);
    if(used.length)return {error:"这个波次已有工时记录，请使用“完结”保留历史",status:409 as const};
    await tx.delete(timeWorkItems).where(eq(timeWorkItems.id,id));
    await recordTimeRevision(tx);
    return {message:`未操作波次 ${wave.waveNo} 已移除`};
  });
  if(typeof result.error==="string")return error(result.error,result.status??400);
  return NextResponse.json({ok:true,message:result.message});
}

function error(message:string,status:number){return NextResponse.json({ok:false,error:message},{status})}
function denied(access:{status:401|403;message:string}){return error(access.message,access.status)}
