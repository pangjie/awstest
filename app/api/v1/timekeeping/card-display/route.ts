import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getPool } from "@/db";
import { ensureTimekeepingSchema } from "@/db/timekeeping-runtime";
import { authorizePageAccess } from "@/lib/internal-auth";
import { statusClock } from "@/lib/employee-status";
import { workDate } from "@/lib/timekeeping/time";
import { isValidEmployeeId } from "@/lib/timekeeping/employee-id";

export async function POST(request:Request){
  const access=await authorizePageAccess("time-card-scan");
  if(!access.authorized)return NextResponse.json({error:access.message},{status:access.status});
  const body=await request.json().catch(()=>null);
  await ensureTimekeepingSchema();
  const pool=getPool();
  if(typeof body?.badge==="string" && isValidEmployeeId(body.badge)){
    const token=randomUUID();
    const {rows}=await pool.query(`WITH employee AS (
      SELECT id,name,EXISTS(SELECT 1 FROM time_shifts WHERE employee_id=e.id AND status='open') AS present,
        (SELECT min(work_date) FROM time_shifts WHERE employee_id=e.id) AS first_date
      FROM time_employees e WHERE active AND (employee_code=$1 OR badge_code=$1)
    ), claimed AS (
      INSERT INTO time_card_display(id,employee_id,token,operator_id)
      SELECT 1,id,$2,$3 FROM employee
      ON CONFLICT(id) DO UPDATE SET employee_id=excluded.employee_id,token=excluded.token,
        operator_id=excluded.operator_id,period=NULL,requested_at=NULL,display_id=NULL RETURNING id
    ), revision AS (INSERT INTO time_revisions(changed_at) SELECT now() FROM claimed)
    SELECT * FROM employee`,[body.badge,token,access.user.id]);
    if(!rows.length)return NextResponse.json({error:"未找到启用的员工"},{status:404});
    return NextResponse.json({...rows[0],token,today:workDate()});
  }
  if(!statusClock(Date.now()).active)return NextResponse.json({error:"员工状态屏自动同步已暂停"},{status:409});
  if(typeof body?.token!=="string" || typeof body.period!=="string" ||
    !/^\d{4}-(0[1-9]|1[0-2])-(01|16)$/.test(body.period)||body.period>workDate())
    return NextResponse.json({error:"无效的考勤时段"},{status:400});
  const result=await pool.query(`WITH changed AS (
    UPDATE time_card_display SET period=$1,requested_at=clock_timestamp(),display_id=$4
    WHERE id=1 AND token=$2 AND operator_id=$3 RETURNING id)
    INSERT INTO time_revisions(changed_at) SELECT now() FROM changed`,
    [body.period,body.token,access.user.id,randomUUID()]);
  return result.rowCount?NextResponse.json({ok:true}):NextResponse.json({error:"请重新扫描员工卡"},{status:409});
}
