import {createHash, timingSafeEqual} from "node:crypto";
import {GetSecretValueCommand, SecretsManagerClient} from "@aws-sdk/client-secrets-manager";

const hash=(text:string)=>createHash("sha256").update(text).digest();
let cachedDigest:Promise<string>|undefined;
let expiresAt=0;

async function configuredDigest() {
  const token=process.env.NEIKU_API_TOKEN ?? process.env.INVENTORY_UPLOAD_TOKEN;
  if(token!==undefined){
    return token ? hash(token).toString("hex") : "";
  }
  if(process.env.NODE_ENV!=="production")return "";
  // Existing EC2 roles can read this per-account secret. Only its dedicated digest grants uploads.
  if(!cachedDigest || Date.now()>=expiresAt){
    expiresAt=Date.now()+60_000;
    const client=new SecretsManagerClient({region:process.env.AWS_REGION??"us-east-2"});
    cachedDigest=client.send(new GetSecretValueCommand({
      SecretId:process.env.INITIAL_ADMIN_SECRET_ID??"aws-miniflow/initial-admin",
    })).then(value=>{
      const secret=JSON.parse(value.SecretString||"{}");
      return secret.apiTokenSha256 ?? secret.inventoryUploadTokenSha256;
    })
      .catch(()=> "").finally(()=>client.destroy());
  }
  return cachedDigest;
}

export async function integrationApiAccess(request:Request) {
  const match=/^Bearer ([^\s]+)$/i.exec(request.headers.get("authorization")??"");
  if(!match)return 401;
  const digest=await configuredDigest();
  if(typeof digest!=="string" || !/^[a-f0-9]{64}$/i.test(digest))return 503;
  return timingSafeEqual(hash(match[1]),Buffer.from(digest,"hex")) ? 200 : 401;
}
