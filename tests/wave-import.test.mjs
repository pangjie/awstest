import assert from "node:assert/strict";
import {test} from "node:test";
import ExcelJS from "exceljs";
import {exportLoader} from "./helpers/load-export-typescript.mjs";

const headers=["渠道类型","姓名","波次号","类型","分发时间","SKU数量","应拣单数","应拣件数","结束时间"];
const first=["USPS-H混件","","W202612110001","混件paper","",12,40,65,""];
const second=["Gofo爆品","","W202612110002","单件","",1,560,560,""];
const {parseWaveWorksheet,parseWaveText}=exportLoader()("lib/timekeeping/waves.ts");
const {readWaveWorksheet}=exportLoader()("lib/timekeeping/wave-workbook.ts");

test("wave reader preserves formula zero, text and formatted channel numbers",async()=>{
  const book=new ExcelJS.Workbook();
  const sheet=book.addWorksheet("波次表");
  sheet.addRows([headers,["单件 + 混件（扫描优先）"],first,second]);
  sheet.mergeCells("A2:I2");
  sheet.getCell("A3").value=24;
  sheet.getCell("A3").numFmt="0000";
  sheet.getCell("F3").value={formula:"1-1",result:0};
  sheet.getCell("B3").value={error:"#N/A"};
  sheet.getCell("E3").value={formula:"NOW()"};
  sheet.getCell("A4").value={formula:'"Gofo爆品"',result:"Gofo爆品"};
  const read=async()=>parseWaveWorksheet(await readWaveWorksheet(await book.xlsx.writeBuffer()));
  const rows=await read();
  assert.equal(rows[0].channelName,"0024");
  assert.equal(rows[0].skuCount,0);
  assert.equal(rows[1].channelName,"Gofo");
  assert.equal(rows[1].channelType,"爆品");
  sheet.getCell("A3").value={formula:"12+12",result:24};
  assert.equal((await read())[0].channelName,"0024");
  sheet.getCell("A3").numFmt="General";
  assert.equal((await read())[0].channelName,"24");
});

test("bad pasted values and JSON inputs cannot reach wave persistence",async()=>{
  const {importWaves}=exportLoader({"@/db":{},"../../db":{},"@/db/timekeeping-runtime":{},"./data":{}})("lib/timekeeping/import-waves.ts");
  const valid={waveNo:"W202612110012",channelName:"Gofo",channelType:"单件"};
  for(const value of ["[object Object]","#REF!","#DIV/0!","#N/A","#VALUE!","#BUSY!","#FIELD!","#BLOCKED!","#CONNECT!","#UNKNOWN!"]){
    assert.throws(()=>parseWaveText(first.join("\t")+"\n"+[value,...second.slice(1)].join("\t")),/第 2 行/);
    assert.throws(()=>parseWaveText([headers,first,second.with(2,value)].map(row=>row.join("\t")).join("\n")),/第 3 行/);
    assert.throws(()=>parseWaveText("Gofo\tW202612110002\t单件\t1\t2\t3\n0024\t"+value+"\t单件\t0\t2\t4"),/第 2 行/);
  }
  for(const bad of [{channelName:{}},{channelName:["USPS"]},{channelType:{error:"#N/A"}},
    {channelName:"[object Object]混件"},{channelName:"#N/A"},{channelName:null,client:"#VALUE!"},{pieceCount:"#FIELD!"}]){
    const response=await importWaves([valid,{...valid,...bad}]);
    assert.equal(response.status,400);
    assert.match((await response.json()).error,/第 2 条/);
  }
});

test("pasted planning rows ignore employee and time columns with or without a header",()=>{
  const expected=parseWaveText(first.join("\t"));
  for(const time of ["#REF!",12345]){
    const row=first.with(1,"#VALUE!").with(4,time).with(8,"#N/A");
    assert.deepEqual(parseWaveText(row.join("\t")),expected);
    assert.deepEqual(parseWaveText(headers.join("\t")+"\n"+row.join("\t")),expected);
  }
});

test("wave plan and pasted rows agree, including channel suffix priority and scan groups",()=>{
  const rows=[["单件 + 混件（扫描优先）"],first,headers.map(()=>"---"),["爆品 + 多件（扫描优先）"],second];
  const sheet={headers,rows:rows.map(row=>Object.fromEntries(headers.map((key,i)=>[key,row[i]]))),rowNumbers:[2,3,4,5,6]};
  const waves=parseWaveWorksheet(sheet);
  assert.deepEqual(waves,parseWaveText([headers,...rows].map(row=>row.join("\t")).join("\n")));
  assert.equal(waves[1].channelType,"爆品");
  assert.equal(waves[0].channelName,"USPS-H");
  assert.throws(()=>parseWaveWorksheet({...sheet,headers:headers.slice(0,7)}),/应拣件数/);
  assert.throws(()=>parseWaveWorksheet({...sheet,rows:Array(251).fill(sheet.rows[1])}),/250/);
  sheet.rows[4].应拣件数="";
  assert.throws(()=>parseWaveWorksheet(sheet),/第 6 行的应拣件数/);
});

test("wave API requires the shared key, selects only 波次表 and validates before saving",async t=>{
  const saved=[];
  const load=exportLoader({
    "@/db/runtime":{ensureRuntimeSchema:async()=>{}},
    "@/lib/timekeeping/import-waves":{importWaves:async items=>{
      saved.push(items);
      return Response.json({imported:items.length},{status:201});
    }},
  });
  const {POST}=load("app/api/v1/imports/waves/route.ts");
  const previous=process.env.NEIKU_API_TOKEN;
  const token=crypto.randomUUID();
  process.env.NEIKU_API_TOKEN=token;
  t.after(()=>{
    if(previous===undefined)delete process.env.NEIKU_API_TOKEN;
    else process.env.NEIKU_API_TOKEN=previous;
  });
  const url="http://localhost/api/v1/imports/waves";
  const workbook=new ExcelJS.Workbook();
  workbook.addWorksheet("分组结果").addRows([headers,first]);
  async function send(){
    const body=new FormData();
    body.set("file",new Blob([await workbook.xlsx.writeBuffer()]),"波次规划.xlsx");
    return POST(new Request(url,{method:"POST",headers:{Authorization:"Bearer "+token},body}));
  }
  assert.equal((await POST(new Request(url,{method:"POST"}))).status,401);
  const missing=await send();
  assert.equal(missing.status,400);
  assert.match((await missing.json()).error,/缺少“波次表”/);
  const sheet=workbook.addWorksheet("波次表");
  sheet.addRows([headers,second,[],[...first.slice(0,2),"bad",...first.slice(3)]]);
  const invalid=await send();
  assert.equal(invalid.status,400);
  assert.match((await invalid.json()).error,/第 4 行/);
  assert.equal(saved.length,0);
  sheet.getCell("C4").value=first[2];
  sheet.getCell("A2").value={error:"#N/A"};
  sheet.getCell("A4").value={formula:"VLOOKUP(1,A1:B2,2,FALSE)"};
  sheet.getCell("F4").value={formula:"1/0",result:{error:"#DIV/0!"}};
  const badCells=await send();
  assert.equal(badCells.status,400);
  const {error}=await badCells.json();
  assert.match(error,/第 2 行，渠道类型：#N\/A/);
  assert.match(error,/第 4 行，渠道类型：公式缺少计算结果/);
  assert.match(error,/第 4 行，SKU数量：#DIV\/0!/);
  sheet.getCell("A2").value=second[0];
  sheet.getCell("F4").value=first[5];
  for(const value of ["[object Object]","#REF!","#BUSY!",{formula:"1/0",result:{error:"#DIV/0!"}}]){
    sheet.getCell("A4").value=value;
    assert.equal((await send()).status,400);
  }
  assert.equal(saved.length,0);
  sheet.getCell("A4").value=first[0];
  sheet.getCell("B4").value="员工";
  sheet.getCell("E4").value=12345;
  assert.equal((await send()).status,201);
  assert.deepEqual(saved,[parseWaveText([second,first].map(row=>row.join("\t")).join("\n"))]);
});
