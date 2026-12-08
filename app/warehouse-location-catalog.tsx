"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { t } from "./ui-language";
import { readFirstWorksheet } from "@/lib/excel-workbook";
import { catalogHeaders, type CatalogLocation } from "@/lib/warehouse-location-catalog";

type ApiRequest = (url:string, options?:RequestInit) => Promise<unknown>;
const endpoint = "/api/v1/warehouse-location-catalog";

export function useWarehouseLocationCatalog(api:ApiRequest, visible:boolean, selected:boolean, query:string, page:number) {
  const [catalogCount,setCatalogCount] = useState<number|null>(null);
  const [revision,setRevision] = useState(0);
  const [result,setResult] = useState<{data:CatalogLocation[];total:number}>({data:[],total:0});
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  const search=selected?query.trim():"";
  const currentPage=selected?page:1;
  useEffect(() => {
    if (!visible) return;
    let active = true;
    const params=new URLSearchParams({page:String(currentPage),q:search});
    if(!selected)params.set("countOnly","1");
    const timer=window.setTimeout(()=>{
      api(endpoint+"?"+params).then(response => {
        if (!active) return;
        const value=response as {data:CatalogLocation[];total:number;catalogCount:number};
        setCatalogCount(value.catalogCount);
        if(selected)setResult(value);
      }).catch(() => { if (active) setError(t("全仓库位读取失败")); });
    },search?180:0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [api,visible,selected,currentPage,search,revision]);
  async function importFile(event:ChangeEvent<HTMLInputElement>,reset:()=>void) {
    const input = event.currentTarget, file = input.files?.[0];
    if (!file) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const {headers,rows} = await readFirstWorksheet(await file.arrayBuffer());
      const missing = catalogHeaders.filter(header => !headers.includes(header));
      if (missing.length) throw new Error(t("缺少列") + "：" + missing.join(", "));
      const response = await api(endpoint,{method:"POST",body:JSON.stringify(rows.map(row => catalogHeaders.map(header => row[header])))}) as {imported:number};
      setMessage(t("已导入 {0} 个库位",{0:response.imported}));
      reset(); setRevision(value => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "全仓库位导入失败");
    } finally {
      setBusy(false); input.value = "";
    }
  }
  return {catalogCount, rows:result.data, total:result.total, busy, message, error, importFile};
}
