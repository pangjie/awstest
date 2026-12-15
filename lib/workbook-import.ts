import JSZip from "jszip";
import {ensureRuntimeSchema} from "@/db/runtime";
import {integrationApiAccess} from "./integration-auth";
import {readFirstWorksheet} from "./excel-workbook";

const fileLimit=16*1024*1024;
const bodyLimit=fileLimit+64*1024;
const expandedLimit=48*1024*1024;
// Route bundles can have separate module instances in the same Next.js process.
const processState=globalThis as typeof globalThis & {neikuWorkbookImportBusy?:boolean};

export function reply(body:unknown,status=200){
  return Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
}
export async function deny(request:Request){
  const status=await integrationApiAccess(request);
  if(status===401)return reply({error:"对接密钥无效"},401);
  if(status===503)return reply({error:"对接密钥尚未配置或暂不可用"},503);
  return null;
}

class UploadTooLarge extends Error {}

// Bound the actual bytes even for clients using chunked transfer.
async function readForm(request:Request,contentType:string){
  if(Number(request.headers.get("content-length"))>bodyLimit)throw new UploadTooLarge();
  const reader=request.body?.getReader();
  if(!reader)throw Error("缺少上传内容");
  const chunks:Uint8Array<ArrayBuffer>[]=[];
  let bytes=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>bodyLimit){await reader.cancel();throw new UploadTooLarge()}
      chunks.push(new Uint8Array(value));
    }
  }finally{reader.releaseLock()}
  return new Response(new Blob(chunks),{headers:{"Content-Type":contentType}}).formData();
}

async function readWorkbook(file:File,readSheet?:typeof readFirstWorksheet){
  const buffer=await file.arrayBuffer();
  try{
    const zip=await JSZip.loadAsync(buffer);
    // Count expanded bytes before ExcelJS builds its in-memory workbook.
    let expanded=0;
    for(const part of Object.values(zip.files)){
      if(part.dir)continue;
      const stream=part.nodeStream();
      await new Promise<void>((resolve,reject)=>{
        stream.on("data",(chunk:Buffer)=>{
          expanded+=chunk.byteLength;
          if(expanded>expandedLimit){stream.pause();reject(new UploadTooLarge())}
        }).once("end",resolve).once("error",reject);
      });
    }
    if(!readSheet)return await readFirstWorksheet(buffer);
  }catch(error){
    if(error instanceof UploadTooLarge)throw error;
    throw Error("无法读取 Excel，请使用有效的 .xlsx 工作簿");
  }
  return readSheet(buffer);
}

export async function importWorkbook<T>(
  request:Request,
  parse:(sheet:Awaited<ReturnType<typeof readFirstWorksheet>>,form:FormData)=>T,
  save:(input:T)=>Promise<Response>,
  readSheet?:typeof readFirstWorksheet,
){
  const denied=await deny(request);
  if(denied)return denied;
  const type=request.headers.get("content-type")??"";
  if(!/^multipart\/form-data\s*;/i.test(type))return reply({error:"请使用 multipart/form-data 上传 Excel"},400);
  if(processState.neikuWorkbookImportBusy)return reply({error:"另一份文件正在导入，请稍后再试"},429);
  processState.neikuWorkbookImportBusy=true;
  try{
    let input:T;
    try{
      const form=await readForm(request,type);
      const file=form.get("file");
      if(form.getAll("file").length!==1||!file||typeof file==="string"||!file.size||!file.name.toLowerCase().endsWith(".xlsx"))
        return reply({error:"请在 file 字段上传一份 .xlsx 文件"},400);
      if(file.size>fileLimit)throw new UploadTooLarge();
      input=parse(await readWorkbook(file,readSheet),form);
    }catch(error){
      if(error instanceof UploadTooLarge)return reply({error:"文件超过 16 MiB 或解压后超过 48 MiB"},413);
      return reply({error:error instanceof Error?error.message:"文件格式无效"},400);
    }
    await ensureRuntimeSchema();
    return await save(input);
  }finally{processState.neikuWorkbookImportBusy=false}
}
