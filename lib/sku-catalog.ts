export const SKU_CATALOG_HEADERS = [
  "SKU",
  "Product Barcode(EAN/UPC)/产品条码 (EAN/UPC)",
  "Client/客户",
  "Product Name/产品名称",
  "Declared Chinese Name/申报中文名",
] as const;

export const skuDetailHeaders = {
  skuId:"SKU ID", alias:"Product Alias/产品别名", description:"Product Description/产品描述",
  uniqueCode:"Unique Code/唯一码管理", fnsku:"FNSKU", otherBarcode:"Other Barcode/其他条码",
  omsSizeUnit:"SIZE UNIT/尺寸单位", omsLength:"OMS Length/OMS长", omsWidth:"OMS Width/OMS宽",
  omsHeight:"OMS Height/OMS高", omsWeightUnit:"WEIGHT UNIT/重量单位", omsWeight:"OMS Weight/OMS重量",
  wmsSizeUnit:"WMS SIZE UNIT/WMS尺寸单位", wmsLength:"WMS Length/WMS长", wmsWidth:"WMS Width/WMS宽",
  wmsHeight:"WMS Height/WMS高", wmsWeightUnit:"WMS WEIGHT UNIT/WMS重量单位", wmsWeight:"WMS Weight/WMS重量",
  declaredEnglishName:"Declared English Name/申报英文名", hsCode:"Hscode/海关编码",
  productLink:"Product Information Link/产品信息链接", declaredPrice:"Declared Price/申报价格",
  currency:"Currency/币种", origin:"Country Code of Origin/原产地简码", dangerousGoods:"Dangerous Goods Type/危险品类型",
} as const;
export type SkuDetails=Partial<Record<keyof typeof skuDetailHeaders,string|number|null>>;

const numericFields=new Set(["omsLength","omsWidth","omsHeight","omsWeight","wmsLength","wmsWidth","wmsHeight","wmsWeight","declaredPrice"]);
export function readSkuDetails(row:Record<string,unknown>,sourceRow:number,fromSheet:boolean):SkuDetails {
  const details:SkuDetails={};
  for(const key of Object.keys(skuDetailHeaders) as (keyof SkuDetails)[]){
    const header=skuDetailHeaders[key], column=fromSheet?header:key;
    if(!Object.hasOwn(row,column))continue;
    const raw=row[column];
    const value=textValue(raw);
    if(!value){details[key]=null;continue}
    if(numericFields.has(key)){
      const number=Number(value);
      if(!Number.isFinite(number)||number<0)throw new Error(`第 ${sourceRow} 行的 ${header} 必须是非负数`);
      details[key]=number;
    }else details[key]=value;
  }
  return details;
}

export type SkuCatalogSourceRow = Record<string, unknown>;

export type NormalizedSkuCatalogRow = {
  code:string;
  barcode:string;
  client:string;
  productName:string;
  declaredChineseName:string;
  details:SkuDetails;
  sourceRow:number;
};

function textValue(value:unknown) {
  return value===null||value===undefined?"":String(value).trim();
}

export function normalizeSkuCatalogRow(row:SkuCatalogSourceRow,sourceRow:number):NormalizedSkuCatalogRow|null {
  const code=textValue(row["SKU"]).toUpperCase();
  if(!code)return null;
  return {
    code,
    barcode:textValue(row["Product Barcode(EAN/UPC)/产品条码 (EAN/UPC)"]),
    client:textValue(row["Client/客户"]),
    productName:textValue(row["Product Name/产品名称"]),
    declaredChineseName:textValue(row["Declared Chinese Name/申报中文名"]),
    details:readSkuDetails(row,sourceRow,true),
    sourceRow,
  };
}

export function validateSkuCatalogHeaders(headers:unknown[]) {
  const actual=headers.map(value=>textValue(value));
  const missing=SKU_CATALOG_HEADERS.filter(header=>!actual.includes(header));
  if(missing.length) throw new Error(`Excel 格式不符合要求，缺少列：${missing.join("、")}`);
}

export function parseSkuCatalogWorksheet(sheet:{headers:unknown[];rows:Record<string,unknown>[];rowNumbers:number[]}){
  validateSkuCatalogHeaders(sheet.headers);
  const rows=sheet.rows.flatMap((row,index)=>{
    const item=normalizeSkuCatalogRow(row,sheet.rowNumbers[index]);
    return item?[item]:[];
  });
  if(!rows.length)throw Error("Excel 中没有可导入的 SKU 数据");
  return rows;
}
