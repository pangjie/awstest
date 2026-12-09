"use client";
import {useState,useEffect,type ChangeEvent} from "react";
import {inventoryColumns,inventoryKeys,inventoryTotals,validateInventory,type InventoryEntry} from "@/lib/inventory-snapshot";
import {readFirstWorksheet} from "@/lib/excel-workbook";

type Snapshot={warehouse:string;revision:number;imported_at:string;imported_by:string;entries:InventoryEntry[]};
const endpoint="/api/v1/inventory-snapshot";
export default function InventorySnapshot(){
  const [current,setCurrent]=useState<Snapshot|null>(null);
  const [preview,setPreview]=useState<{rows:InventoryEntry[];revision:number;previous:number}|null>(null);
  const [error,setError]=useState(""),[busy,setBusy]=useState(false),[version,setVersion]=useState(0),[q,setQ]=useState(""),[page,setPage]=useState(0);
  useEffect(()=>{let active=true;fetch(endpoint,{cache:"no-store"}).then(async r=>{
    const data=await r.json();if(!r.ok)throw Error(data.error);if(active){setCurrent(data.current);setPage(0)}
  }).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[version]);
  async function select(e:ChangeEvent<HTMLInputElement>){
    const file=e.target.files?.[0];e.target.value="";if(!file)return;
    setBusy(true);setError("");setPreview(null);
    try{const {headers,rows}=await readFirstWorksheet(await file.arrayBuffer());
      const missing=inventoryColumns.filter(h=>!headers.includes(h));if(missing.length)throw Error("缺少列："+missing.join("、"));
      const entries=validateInventory(rows.map(row=>Object.fromEntries(inventoryKeys.map((key,i)=>[key,row[inventoryColumns[i]]]))));
      const res=await fetch(endpoint+"?summary=1",{cache:"no-store"});const data=await res.json();if(!res.ok)throw Error(data.error);
      if(data.current&&data.current.warehouse!==entries[0].warehouse)throw Error("该文件的仓库与本系统的库存仓库不一致");
      setPage(0);setQ("");setPreview({rows:entries,revision:data.current?.revision??0,previous:data.current?.count??0});
    }catch(err){setError(err instanceof Error?err.message:"无法读取文件")}finally{setBusy(false)}
  }
  async function save(){if(!preview||busy)return;setBusy(true);setError("");
    try{const r=await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({entries:preview.rows,revision:preview.revision})});
      if(!r.ok)throw Error((await r.json()).error);setVersion(v=>v+1);setPreview(null);setQ("");
    }catch(e){setError(e instanceof Error?e.message:"导入失败")}finally{setBusy(false)}
  }
  const entries=preview?.rows??current?.entries??[],s=inventoryTotals(entries),needle=q.trim().toLowerCase();
  const rows=entries.filter(r=>!needle||[r.sku,r.location,r.customer].some(v=>v.toLowerCase().includes(needle)));
  return <section className="panel location-management"><div className="management-head"><div><h3>当前库存</h3>{current&&<p>{current.warehouse} · {new Date(current.imported_at).toLocaleString()} · {current.imported_by}</p>}</div><div className="management-head-actions">
    <label className="location-import-button">{busy?"处理中…":"导入库存 Excel"}<input type="file" accept=".xlsx" disabled={busy} onChange={select}/></label></div></div>
    {error&&<p className="management-error" role="alert">{error}</p>}
    {preview&&<div className="management-head"><strong>预览 · {entries[0].warehouse} · 将整仓替换，上次 {preview.previous} 行，本次 {entries.length} 行</strong><div className="management-head-actions"><button disabled={busy} onClick={()=>setPreview(null)}>取消</button><button className="primary" disabled={busy} onClick={save}>确认替换</button></div></div>}
    <div className="management-head"><span>{entries.length} 条 · {new Set(entries.map(r=>r.sku)).size} SKU · {new Set(entries.map(r=>r.location)).size} 个库位</span><b>总库存 {s.total.toLocaleString()}　可用 {s.available.toLocaleString()}　锁定 {s.locked.toLocaleString()}</b></div>
    <div className="management-toolbar"><label>⌕<input aria-label="搜索库存" placeholder="搜索 SKU、客户或库位" value={q} onChange={e=>{setQ(e.target.value);setPage(0)}}/></label></div>
    <div className="table-scroll"><table><thead><tr>{["SKU","客户","库位","库区","库存属性","总库存","可用","锁定"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.slice(page*100,page*100+100).map((r,i)=><tr key={i}>{[r.sku,r.customer,r.location,r.area,r.property,r.total,r.available,r.locked].map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>
    <div className="location-pagination"><span>{rows.length} 条</span><div><button disabled={!page} onClick={()=>setPage(page-1)}>上一页</button>{page+1} / {Math.max(1,Math.ceil(rows.length/100))}<button disabled={(page+1)*100>=rows.length} onClick={()=>setPage(page+1)}>下一页</button></div></div></section>
}
