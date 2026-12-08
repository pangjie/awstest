import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/db";
import { authorizePageAccess } from "@/lib/internal-auth";
import { normalizeCatalogRows } from "@/lib/warehouse-location-catalog";

export async function GET(request: NextRequest) {
  const access = await authorizePageAccess("location-management");
  if (!access.authorized) return NextResponse.json({error:{message:access.message}}, {status:access.status});
  const page = Number(request.nextUrl.searchParams.get("page") ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000)
    return NextResponse.json({error:{message:"页码无效"}}, {status:400});
  const pool=getPool();
  const {rows:[{count:catalogCount}]}=await pool.query("SELECT count(*)::integer FROM warehouse_location_catalog");
  if(request.nextUrl.searchParams.get("countOnly")==="1")return NextResponse.json({catalogCount});
  const search=request.nextUrl.searchParams.get("q")?.trim()??"";
  const result = await pool.query(
    `SELECT *, count(*) OVER ()::integer AS total FROM warehouse_location_catalog
     WHERE $2 = '' OR strpos(lower(code),lower($2)) > 0 OR strpos(lower(zone),lower($2)) > 0
     ORDER BY code LIMIT 100 OFFSET $1`,
    [(page - 1) * 100,search],
  );
  return NextResponse.json({data:result.rows, total:result.rows[0]?.total ?? 0,catalogCount}, {headers:{"cache-control":"no-store"}});

}

export async function POST(request: NextRequest) {
  const access = await authorizePageAccess("location-management");
  if (!access.authorized) return NextResponse.json({error:{message:access.message}}, {status:access.status});
  let rows;
  try {
    rows = normalizeCatalogRows(await request.json());
  } catch (error) {
    return NextResponse.json({error:{message:error instanceof Error ? error.message : "全仓库位导入失败"}}, {status:400});
  }
  await getPool().query(`
    INSERT INTO warehouse_location_catalog (code, kind, zone, area, display_priority, pick_priority)
    SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(code text, kind text, zone text, area text, display_priority bigint, pick_priority bigint)
    ORDER BY code
    ON CONFLICT (code) DO UPDATE SET kind = excluded.kind, zone = excluded.zone, area = excluded.area,
      display_priority = excluded.display_priority, pick_priority = excluded.pick_priority
  `, [JSON.stringify(rows)]);
  return NextResponse.json({imported:rows.length});
}
