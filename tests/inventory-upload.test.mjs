import {test} from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import ExcelJS from "exceljs";
import pg from "pg";
import {drizzle} from "drizzle-orm/node-postgres";
import {exportLoader} from "./helpers/load-export-typescript.mjs";

const endpoint="http://localhost/api/v1/imports/current-inventory";
const token=randomBytes(32).toString("hex");
const headers={Authorization:"Bearer "+token};
const {inventoryColumns}=exportLoader()("lib/inventory-snapshot.ts");

async function workbook(quantity=10,warehouse="NJ"){
  const book=new ExcelJS.Workbook(),sheet=book.addWorksheet("库存");
  sheet.addRow([...inventoryColumns]);
  sheet.addRow([]);
  sheet.addRow(["00001","00002","Product",warehouse,"C01","A-1","A","良品",quantity,8,2]);
  return new Blob([await book.xlsx.writeBuffer()]);
}

function upload(file,revision){
  const body=new FormData();
  body.set("file",file,"库存表.xlsx");
  body.set("revision",revision);
  return new Request(endpoint,{method:"POST",headers,body});
}

test("machine inventory upload checks authorization, actual request size and Excel rows before writing",async()=>{
  const previous=process.env.INVENTORY_UPLOAD_TOKEN;
  process.env.INVENTORY_UPLOAD_TOKEN=token;
  try{
    const route=exportLoader({"@/db":{},"@/db/runtime":{}})("app/api/v1/imports/current-inventory/route.ts");
    assert.equal((await route.GET(new Request(endpoint))).status,401);
    assert.equal((await route.POST(new Request(endpoint,{method:"POST",headers:{Authorization:"Bearer invalid"}}))).status,401);
    const invalid=await route.POST(upload(await workbook(5),"0"));
    assert.equal(invalid.status,400);
    assert.match((await invalid.json()).error,/第 3 行/);
    assert.equal((await route.POST(upload(new Blob(["invalid zip"]),"0"))).status,400);
    assert.equal((await route.POST(upload(await workbook(),"-1"))).status,400);
    const oversized=upload(new Blob([new Uint8Array(17*1024*1024)]),"0");
    assert.equal((await route.POST(oversized)).status,413);
    const book=new ExcelJS.Workbook();book.addWorksheet("库存").addRow(["sku"]);
    assert.match((await (await route.POST(upload(new Blob([await book.xlsx.writeBuffer()]),"0"))).json()).error,/缺少列/);
    process.env.INVENTORY_UPLOAD_TOKEN="";
    assert.equal((await route.GET(new Request(endpoint,{headers}))).status,503);
  }finally{
    if(previous===undefined)delete process.env.INVENTORY_UPLOAD_TOKEN;
    else process.env.INVENTORY_UPLOAD_TOKEN=previous;
  }
});

test("shared API imports stock, SKU catalog and pick-only locations atomically in PostgreSQL",{
  skip:process.env.RUN_INVENTORY_PG_TESTS!=="1",
},async()=>{
  const url=new URL(process.env.DATABASE_URL);
  assert.ok(["localhost","127.0.0.1","[::1]"].includes(url.hostname));
  const schema="test_inventory_upload_"+randomBytes(8).toString("hex");
  const admin=new pg.Pool({connectionString:url.href});
  const pool=new pg.Pool({connectionString:url.href,options:"-c search_path="+schema});
  const previous=process.env.INVENTORY_UPLOAD_TOKEN;
  process.env.INVENTORY_UPLOAD_TOKEN=token;
  try{
    await admin.query("CREATE SCHEMA "+schema);
    const database={getPool:()=>pool,getDb:()=>drizzle(pool)};
    const load=exportLoader({"@/db":database,"../db":database,"./index":database,
      "@/lib/internal-auth":{authorizePageAccess:async()=>({authorized:true,user:{username:"operator"}})}});
    const api=load("app/api/v1/imports/current-inventory/route.ts");
    const web=load("app/api/v1/inventory-snapshot/route.ts");
    const summary=async()=> (await api.GET(new Request(endpoint,{headers}))).json();
    assert.equal((await summary()).revision,0);
    const file=await workbook();
    const first=await api.POST(upload(file,"0"));
    assert.equal(first.status,200);
    const receipt=await first.json();
    assert.equal(receipt.totalStock,10);assert.equal(receipt.rows,1);assert.equal(receipt.revision,1);
    assert.equal((await summary()).importedBy,"inventory-api");
    assert.equal((await api.POST(upload(await workbook(10,"ALT"),"1"))).status,409);
    assert.equal((await api.POST(upload(await workbook(9),"1"))).status,400);
    assert.equal((await api.POST(upload(file,"0"))).status,409);
    const current=(await (await web.GET(new Request(endpoint))).json()).current;
    assert.equal(current.entries[0].sku,"00001");
    const [a,b]=await Promise.all([api.POST(upload(file,"1")),web.POST(new Request(endpoint,{
      method:"POST",body:JSON.stringify({entries:current.entries,revision:1}),
    }))]);
    assert.deepEqual([a.status,b.status].sort(),[200,409]);
    assert.equal((await summary()).revision,2);

    const sku=load("app/api/v1/imports/sku-catalog/route.ts");
    const picks=load("app/api/v1/imports/pick-locations/route.ts");
    async function postSheet(route,columns,lines){
      const book=new ExcelJS.Workbook(),sheet=book.addWorksheet("Sheet1");
      sheet.addRow(columns);sheet.addRows(lines);
      const form=new FormData();form.set("file",new Blob([await book.xlsx.writeBuffer()]),"test.xlsx");
      return route.POST(new Request(endpoint,{method:"POST",headers,body:form}));
    }
    for(const route of [sku,picks]){
      assert.equal((await route.POST(new Request(endpoint,{method:"POST"}))).status,401);
    }
    const columns=load("lib/sku-catalog.ts").SKU_CATALOG_HEADERS;
    const batch=await postSheet(sku,[...columns,"OMS Weight/OMS重量"],[
      ["001","0001","C","first","首",1],["abc","0002","C","other","其他",2],["ABC","0003","C","last","末",3],
    ]);
    const skuResult=await batch.json();
    assert.equal(batch.status,200);
    assert.deepEqual([skuResult.importedRows,skuResult.uniqueCodes,skuResult.addedCodes,skuResult.duplicateCodes],[3,2,2,1]);
    const update=await postSheet(sku,columns,[["aBc","0004","C","new","新"]]);
    assert.equal((await update.json()).updatedCodes,1);
    assert.deepEqual((await pool.query("SELECT code,barcode,details->>'omsWeight' AS weight FROM sku_catalog WHERE active ORDER BY code")).rows,[
      {code:"001",barcode:"0001",weight:"1"},{code:"ABC",barcode:"0004",weight:"3"},
    ]);
    assert.equal((await postSheet(sku,[...columns,"OMS Weight/OMS重量"],[["INVALID","","","","",-1]])).status,400);
    const locHeaders=["库位","类型","容量"];
    await pool.query("INSERT INTO locations(code,type,capacity,zone) VALUES ('A-01','reserve',7,'R')");
    const initial=await postSheet(picks,locHeaders,[["a-01","拣货库位",3]]);
    assert.deepEqual(await initial.json(),{ok:true,importedRows:1,createdRows:1,updatedRows:0});
    assert.equal((await (await postSheet(picks,locHeaders,[["A-01","pick",2]])).json()).updatedRows,1);
    const mixed=await postSheet(picks,locHeaders,[["B","pick",2],[],["C","备货库位",5]]);
    assert.equal(mixed.status,400);assert.match((await mixed.json()).error,/第 4 行/);
    assert.equal((await postSheet(picks,locHeaders,[["NEW","reserve",1]])).status,400);
    assert.equal((await postSheet(picks,locHeaders,[["NEW","pick",1],["new","拣货",3]])).status,400);
    await pool.query("INSERT INTO skus(code) VALUES ('T')");
    await pool.query(`INSERT INTO pallets(id,sku_id,location_id,inbound_at)
      SELECT p,(SELECT id FROM skus WHERE code='T'),id,now() FROM locations CROSS JOIN unnest(ARRAY['P1','P2']) p WHERE code='A-01' AND type='pick'`);
    assert.equal((await postSheet(picks,locHeaders,[["NEW","pick",3],["A-01","pick",1]])).status,409);
    assert.deepEqual((await pool.query("SELECT code,type,capacity FROM locations ORDER BY type")).rows,[
      {code:"A-01",type:"pick",capacity:2},{code:"A-01",type:"reserve",capacity:7},
    ]);
    assert.equal((await pool.query("SELECT count(*) FROM warehouse_location_catalog")).rows[0].count,"0");

  }finally{
    if(previous===undefined)delete process.env.INVENTORY_UPLOAD_TOKEN;
    else process.env.INVENTORY_UPLOAD_TOKEN=previous;
    await pool.end();await admin.query("DROP SCHEMA IF EXISTS "+schema+" CASCADE");await admin.end();
  }
});

test("shared API token takes precedence over the legacy inventory token",async()=>{
  const {integrationApiAccess}=exportLoader()("lib/integration-auth.ts");
    const previous=process.env.NEIKU_API_TOKEN, legacy=process.env.INVENTORY_UPLOAD_TOKEN;
    try{
      process.env.NEIKU_API_TOKEN=token;
      process.env.INVENTORY_UPLOAD_TOKEN="old";
      assert.equal(await integrationApiAccess(new Request(endpoint,{headers})),200);
      assert.equal(await integrationApiAccess(new Request(endpoint,{headers:{authorization:"Bearer old"}})),401);
      process.env.NEIKU_API_TOKEN="";
      assert.equal(await integrationApiAccess(new Request(endpoint,{headers})),503);
    }finally{
      if(previous===undefined)delete process.env.NEIKU_API_TOKEN;else process.env.NEIKU_API_TOKEN=previous;
      if(legacy===undefined)delete process.env.INVENTORY_UPLOAD_TOKEN;else process.env.INVENTORY_UPLOAD_TOKEN=legacy;
    }
});
