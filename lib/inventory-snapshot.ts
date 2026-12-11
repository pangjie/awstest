export const inventoryColumns = ["sku","Barcode/产品条码","productName","Warehouse/仓库","Customer/客户","Location/库位","Area/库区","Stock Property/库存属性","Total Stock/总库存","Available Inventory/可用库存","Locked Inventory/锁定库存"] as const;
export const inventoryKeys = ["sku","barcode","product","warehouse","customer","location","area","property","total","available","locked"] as const;
export type InventoryEntry = Record<Exclude<typeof inventoryKeys[number],"total"|"available"|"locked">,string> & {total:number;available:number;locked:number};

export function inventoryWorksheetEntries(sheet:{headers:unknown[];rows:Record<string,unknown>[];rowNumbers:number[]}) {
  const missing=inventoryColumns.filter(header=>!sheet.headers.includes(header));
  if(missing.length)throw Error("缺少列："+missing.join("、"));
  const entries=sheet.rows.map(row=>Object.fromEntries(
    inventoryKeys.map((key,i)=>[key,row[inventoryColumns[i]]])
  ));
  return validateInventory(entries,sheet.rowNumbers);
}

export function validateInventory(input:unknown,rowNumbers?:number[]):InventoryEntry[] {
  if(!Array.isArray(input)||!input.length||input.length>100000)throw Error("请使用含 1 至 100000 条明细的整仓库存表");
  let warehouse="";
  const seen=new Set<string>();
  return input.map((row,i)=>{
    const fail=(message:string):never=>{throw Error(`第 ${rowNumbers?.[i]??i+2} 行：${message}`)};
    if(!row||typeof row!=="object")return fail("数据格式错误");
    const text=(key:string)=>String(row[key]??"").trim();
    const values:InventoryEntry={
      sku:text("sku"),barcode:text("barcode"),product:text("product"),warehouse:text("warehouse"),
      customer:text("customer"),location:text("location"),area:text("area"),property:text("property"),
      total:0,available:0,locked:0,
    };
    if(!values.sku||!values.warehouse||!values.customer||!values.location)return fail("SKU、仓库、客户和库位为必填项");
    if(warehouse&&values.warehouse!==warehouse)return fail("一次只能导入一个仓库");
    warehouse=values.warehouse;
    const key=JSON.stringify([values.sku.toUpperCase(),values.customer,values.location,values.property]);
    if(seen.has(key))return fail("库存明细重复");
    seen.add(key);
    for(const k of ["total","available","locked"] as const){
      if(!/^\d+$/.test(String(row[k]??"").trim())||!Number.isSafeInteger(Number(row[k])))return fail("数量必须为非负整数");
      values[k]=Number(row[k]);
    }
    if(values.total!==values.available+values.locked)return fail("总库存必须等于可用库存与锁定库存之和");
    return values;
  });
}

export function inventoryTotals(rows:InventoryEntry[]){
  return rows.reduce((s,r)=>({total:s.total+r.total,available:s.available+r.available,locked:s.locked+r.locked}),{total:0,available:0,locked:0});
}
