import {getPool} from "@/db";
import {authorizePageAccess} from "@/lib/internal-auth";
import initialLayout from "@/lib/warehouse-scene/initial-layout.json";
import type {InventoryEntry} from "@/lib/inventory-snapshot";
const headers={"Cache-Control":"private, no-store"};
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers});

export async function GET(request:Request){
  const access=await authorizePageAccess("warehouse-scene");
  if(!access.authorized)return reply({error:access.message},access.status);
  const params=new URL(request.url).searchParams;
  if(params.has("locations")){
    if(access.user.role!=="admin")return reply({error:"仅管理员可编辑"},403);
    const result=await getPool().query("SELECT code FROM warehouse_location_catalog WHERE strpos(lower(code),lower($1))>0 ORDER BY code LIMIT 100",[params.get("locations")?.trim()??""]);
    return reply(result.rows.map(row=>row.code));
  }
  const db=await getPool().connect();
  try {
    await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const saved=(await db.query("SELECT revision,layout FROM warehouse_scene_layout WHERE id=1")).rows[0];
    const snapshot=(await db.query("SELECT warehouse,imported_at,entries FROM inventory_snapshots LIMIT 1")).rows[0];
    const entries:InventoryEntry[]=snapshot?.entries??[];
    const inventory=entries.filter(r=>r.total>0);
    const stock=(await db.query(`SELECT l.code AS location,s.code AS sku,p.id AS "trayNo",
      CASE WHEN p.status='in_task' THEN '作业中' ELSE '在库' END AS status
      FROM pallets p JOIN locations l ON l.id=p.location_id JOIN skus s ON s.id=p.sku_id
      WHERE l.type='reserve' AND p.status IN ('in_stock','in_task') ORDER BY l.code,p.id`)).rows;
    // The inspector supports stock labels containing several SKU codes.
    const skus = new Set<string>();
    for (const row of [...inventory, ...stock]) {
      const code = row.sku.trim().toUpperCase();
      skus.add(code);
      for (const part of code.split(/[\/|,，;；]+/)) {
        if (part.trim()) skus.add(part.trim());
      }
    }
    const master=(await db.query(`SELECT code AS sku,client,product_name AS product,
      details->>'omsLength' AS length,details->>'omsWidth' AS width,details->>'omsHeight' AS height,
      details->>'omsSizeUnit' AS unit,details->>'omsWeight' AS weight,details->>'omsWeightUnit' AS "weightUnit"
      FROM sku_catalog WHERE active AND upper(code)=ANY($1::text[])`,[[...skus]])).rows;
    const relevant=[...new Set([...inventory,...stock].map(r=>r.location))];
    const locations=(await db.query("SELECT code,kind,zone,area,display_priority,pick_priority FROM warehouse_location_catalog WHERE code=ANY($1::text[])",[relevant])).rows;
    await db.query("COMMIT");
    return reply({admin:access.user.role==="admin",revision:saved?.revision??0,layout:saved?.layout??initialLayout,warehouse:snapshot?.warehouse??"",importedAt:snapshot?.imported_at??null,
      inventory:inventory.map(({sku,customer,location,total,available,locked,property})=>({sku,customer,location,total,available,locked,property})),stock,master,locations});
  }catch(e){await db.query("ROLLBACK");throw e}finally{db.release()}
}

export async function PUT(request:Request){
  const access=await authorizePageAccess("warehouse-scene");
  if(!access.authorized)return reply({error:access.message},access.status);
  if(access.user.role!=="admin")return reply({error:"仅管理员可编辑"},403);
  const body=await request.json().catch(()=>null);
  const m=body?.layout,rev=body?.revision;
  if(!m||m.version!==8||!Number.isInteger(m.cols)||!Number.isInteger(m.rows)||m.cols<8||m.cols>100||m.rows<6||m.rows>100||
    !Array.isArray(m.floors)||m.floors.length!==m.cols*m.rows||!m.floors.every((v:unknown)=>typeof v==="string")||
    !Array.isArray(m.objects)||!m.objects.every((obj:{kind?:string})=>obj&&typeof obj.kind==="string"&&obj.kind!=="cargo")||
    !m.floorBins||typeof m.floorBins!=="object"||Array.isArray(m.floorBins)||!Number.isSafeInteger(rev)||rev<0)return reply({error:"模型格式无效"},400);
  for(const [cell,codes] of Object.entries(m.floorBins)){
    const [x,y]=cell.split(":").map(Number);
    if(!/^\d+:\d+$/.test(cell)||x>=m.cols||y>=m.rows||!Array.isArray(codes)||codes.length>16||!codes.every(c=>typeof c==="string"&&c.length>0&&c.length<=16))return reply({error:"地坪绑定无效"},400);
  }
  for(const name of [m.titleZh,m.titleEn]){
    if(name!==undefined && (typeof name!=="string" || !name.trim() || name.length>48))return reply({error:"仓库名称须为 1 至 48 个字符"},400);
  }
  const layout=JSON.stringify({version:8,titleZh:m.titleZh?.trim(),titleEn:m.titleEn?.trim(),cols:m.cols,rows:m.rows,floors:m.floors,objects:m.objects,floorBins:m.floorBins,nextObjectNo:m.nextObjectNo});
  if(layout.length>8000000||/[<>]/.test(layout))return reply({error:"模型过大或包含无效标记"},400);
  const result=rev===0?await getPool().query("INSERT INTO warehouse_scene_layout VALUES (1,1,$1) ON CONFLICT DO NOTHING RETURNING revision",[layout]):
    await getPool().query("UPDATE warehouse_scene_layout SET revision=revision+1,layout=$1 WHERE id=1 AND revision=$2 RETURNING revision",[layout,rev]);
  return result.rowCount?reply(result.rows[0]):reply({error:"布局已被其他人保存，请重新载入"},409);
}
