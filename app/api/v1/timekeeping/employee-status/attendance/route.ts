import { NextResponse } from "next/server";
import { authorizePageAccess } from "@/lib/internal-auth";
import { canAccessAnyPage } from "@/lib/page-permissions";
import { isValidEmployeeId } from "@/lib/timekeeping/employee-id";
import { performScan } from "@/lib/timekeeping/scan";

export async function POST(request:Request){
  const access=await authorizePageAccess("time-employees");
  if(!access.authorized)return NextResponse.json({error:access.message},{status:access.status});
  if(!canAccessAnyPage(access.user,["time-card-scan"]))return NextResponse.json({error:"没有工卡扫描权限"},{status:403});
  const body=await request.json().catch(()=>null);
  const badge=typeof body?.badge==="string"?body.badge.normalize("NFKC").trim().toUpperCase():"";
  if(!isValidEmployeeId(badge)||typeof body?.requestId!=="string"||!/^[a-f0-9-]{36}$/i.test(body.requestId)){
    return NextResponse.json({error:"扫描内容无效"},{status:400});
  }
  const {status,response}=await performScan(access.user,{code:badge,terminalId:"status-board",requestId:"board-"+body.requestId},"attendance-toggle");
  return NextResponse.json({event:response.event,name:response.snapshot?.employee.name,error:response.ok?undefined:response.message},{status});
}
