import assert from "node:assert/strict";
import {test} from "node:test";
import {randomBytes} from "node:crypto";
import ExcelJS from "exceljs";
import pg from "pg";
import {drizzle} from "drizzle-orm/node-postgres";
import {exportLoader} from "./helpers/load-export-typescript.mjs";

const load=exportLoader();
const {readNamedWorksheet,readReserveCell}=load("lib/excel-workbook.ts");
const {normalizeReserveInventoryRow,validateReserveInventoryHeaders,RESERVE_INVENTORY_HEADERS,RESERVE_INVENTORY_SHEET}=load("lib/reserve-inventory-excel.ts");
const {normalizeWarehouseLedgerRow}=load("lib/warehouse-ledger-excel.ts");
const {formatWarehouseExcelTime}=load("lib/warehouse-time.ts");
const example=["A1","1/2","SKU-1","P1","","2026-08-24 12:30:00",1,"在库"];

async function readReserve(sku,duplicate=false){
  const book=new ExcelJS.Workbook();
  const sheet=book.addWorksheet(RESERVE_INVENTORY_SHEET);
  sheet.addRows([RESERVE_INVENTORY_HEADERS,example,[],["A1","2/2",sku,"P2",...example.slice(4)]]);
  if(duplicate){sheet.getCell("I1").value=" SKU ";sheet.getCell("I4").value="OTHER"}
  const {headers,rows,rowNumbers}=await readNamedWorksheet(await book.xlsx.writeBuffer(),sheet.name,readReserveCell);
  validateReserveInventoryHeaders(headers);
  return rows.map((row,i)=>normalizeReserveInventoryRow(row,rowNumbers[i]));
}

test("reserve SKU errors report the physical Excel row and reject the batch",async()=>{
  await assert.rejects(readReserve({error:"#N/A"},true),/列名重复：SKU/);
  for(const sku of [{error:"#N/A"},{formula:"NA()",result:{error:"#N/A"}},{formula:"A1"},"[object Object]","#REF!"]){
    await assert.rejects(readReserve(sku),/第 4 行的 SKU/);
  }
  for(const [sku,expected] of [[{formula:"1-1",result:0},"0"],[{formula:"A1",result:"0012"},"0012"],[{richText:[{text:"abc"}]},"ABC"]]){
    assert.equal((await readReserve(sku))[1].sku,expected);
  }
});

function ledgerRow(time,id=1){
  return normalizeWarehouseLedgerRow({"记录ID":id,"发生时间（美东）":time,"动作":"存备货",SKU:"SKU-1","托盘号":"P1",
    "目标库位":"A1","目标库位类型":"备货库位"},2);
}
function reserveRow(time){
  return normalizeReserveInventoryRow(Object.fromEntries(RESERVE_INVENTORY_HEADERS.map((key,i)=>[key,i===5?time:example[i]])),2);
}
test("warehouse exports preserve milliseconds and both New York autumn offsets",()=>{
  for(const instant of ["2026-08-24T16:30:00.123Z","2026-11-01T05:01:00.000Z","2026-11-01T06:01:00.000Z"]){
    const time=formatWarehouseExcelTime(instant);
    assert.equal(ledgerRow(time).occurredAt,instant);
    assert.equal(reserveRow(time).inboundAt,instant);
    assert.ok(!reserveRow(time).secondPrecision);
  }
});

test("reserve and ledger imports preserve existing stock in isolated PostgreSQL",{skip:process.env.RUN_INVENTORY_PG_TESTS!=="1"},async()=>{
  const url=new URL(process.env.DATABASE_URL);
  assert.ok(["localhost","127.0.0.1","[::1]"].includes(url.hostname));
  const schema="test_roundtrip_"+randomBytes(8).toString("hex");
  const admin=new pg.Pool({connectionString:url.href});
  const pool=new pg.Pool({connectionString:url.href,options:"-c search_path="+schema});
  const db={getPool:()=>pool,getDb:()=>drizzle(pool)};
  const auth={authorizePageAccess:async()=>({authorized:true,user:{id:1}})};
  const modules=exportLoader({"./index":db,"../db":db,"../../../../../db":db,"../../../../db":db,
    "../../../../../lib/internal-auth":auth,"../../../../lib/internal-auth":auth});
  try{
    await admin.query("CREATE SCHEMA "+schema);
    await modules("db/runtime.ts").ensureRuntimeSchema();
    await pool.query(`
      INSERT INTO users(email,username,name,password_hash,password_salt) VALUES('a@local','admin','Admin','','');
      INSERT INTO locations(code,type,zone,capacity) VALUES('A1','reserve','A',2);
      INSERT INTO skus(code) VALUES('SKU-1');
      INSERT INTO pallets(id,sku_id,location_id,inbound_at) VALUES('P1',1,1,'2026-08-24T16:30:00.123Z');
    `);
    const reserve=modules("app/api/v1/pallets/import/route.ts");
    const [pallet,other]=await readReserve("SKU-2");
    for(const sku of [{error:"#N/A"},["sku"],"#VALUE!","[OBJECT OBJECT]"]){
      const response=await reserve.POST({json:async()=>({rows:[other,{...pallet,sku}]})});
      assert.equal(response.status,400);
      assert.match((await response.json()).error.message,/SKU/);
    }
    assert.deepEqual((await pool.query("SELECT id,sku_id FROM pallets")).rows,[{id:"P1",sku_id:1}]);
    assert.deepEqual((await pool.query("SELECT code FROM skus")).rows,[{code:"SKU-1"}]);
    await pool.query(`INSERT INTO movements(pallet_id,sku_id,action,to_location_id,quantity,occurred_at)
      VALUES('P1',1,'inbound',1,0,'2026-08-24T16:30:00.123Z')`);
    const ledger=modules("app/api/v1/movements/route.ts");
    async function submit(route,row){
      const response=await route.POST({json:async()=>({action:"import",rows:[row]})});
      const body=await response.json();
      assert.equal(response.status,200,JSON.stringify(body));
      return body.data;
    }
    const exact=formatWarehouseExcelTime("2026-08-24T16:30:00.123Z");
    for(const time of [exact,example[5]]){
      assert.equal((await submit(reserve,reserveRow(time))).skippedRows,1);
      assert.equal((await submit(ledger,ledgerRow(time))).skippedRows,1);
      assert.equal((await submit(ledger,ledgerRow(time,null))).skippedRows,1);
    }
    assert.equal((await pool.query("SELECT id FROM movements")).rowCount,1);
    assert.equal((await pool.query("SELECT id FROM warehouse_revisions")).rowCount,0);
    assert.equal((await submit(ledger,ledgerRow(exact,42))).createdRows,1,"different source IDs remain distinct");
    assert.equal((await submit(ledger,ledgerRow(formatWarehouseExcelTime("2026-08-24T16:30:00.000Z"),null))).createdRows,1);
    assert.equal((await submit(reserve,{...pallet,remarks:"new"})).updatedRows,1);
    assert.equal((await pool.query("SELECT inbound_at FROM pallets")).rows[0].inbound_at.toISOString(),"2026-08-24T16:30:00.123Z");
    await pool.query("UPDATE pallets SET status='in_task'");
    assert.equal((await submit(reserve,{...pallet,remarks:"new",status:"in_task"})).skippedRows,1);
  }finally{
    await pool.end();
    await admin.query("DROP SCHEMA "+schema+" CASCADE");
    await admin.end();
  }
});
