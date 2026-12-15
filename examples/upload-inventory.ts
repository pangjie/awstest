// Node.js 22.17+. Copy this file into your server project.
import {openAsBlob} from "node:fs";
import {basename} from "node:path";

export interface InventoryReceipt {
  ok: true;
  warehouse: string;
  revision: number;
  rows: number;
  skuCount: number;
  locationCount: number;
  totalStock: number;
  importedAt: string;
}

export class InventoryUploadError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function checkResponse(response: Response) {
  if (!response.ok) {
    const details = await response.json().catch(() => null);
    throw new InventoryUploadError(response.status, details?.error ?? `HTTP ${response.status}`);
  }
}

type IntegrationConfig = { baseUrl: string; token: string };

function integrationEndpoint(kind: "current-inventory" | "sku-catalog" | "pick-locations" | "waves", config?: IntegrationConfig) {
  const base = config?.baseUrl ?? (process.env.NEIKU_API_BASE_URL || process.env.INVENTORY_UPLOAD_URL);
  const token = config?.token ?? process.env.NEIKU_API_TOKEN ?? process.env.INVENTORY_UPLOAD_TOKEN;
  if (!base || !token) throw new Error("请配置内库地址和对接密钥");
  const url = kind === "current-inventory" && !config && !process.env.NEIKU_API_BASE_URL
    ? base : new URL("/api/v1/imports/" + kind, base).href;
  return { url, headers: { Authorization: `Bearer ${token}` } };
}

async function postWorkbook<T>(
  endpoint: ReturnType<typeof integrationEndpoint>, file: Blob, filename: string, revision?: number,
): Promise<T> {
  const form = new FormData();
  if (revision !== undefined) form.set("revision", String(revision));
  form.set("file", file, basename(filename));
  const result = await fetch(endpoint.url, {
    method: "POST", headers: endpoint.headers, body: form, redirect: "error", signal: AbortSignal.timeout(120_000),
  });
  await checkResponse(result);
  return await result.json() as T;
}

export function uploadSkuCatalog(file: Blob, filename: string, config?: IntegrationConfig) {
  return postWorkbook<{ok:true;importedRows:number;uniqueCodes:number;addedCodes:number;updatedCodes:number;duplicateCodes:number;importedAt:string}>(
    integrationEndpoint("sku-catalog", config), file, filename,
  );
}

export function uploadPickLocations(file: Blob, filename: string, config?: IntegrationConfig) {
  return postWorkbook<{ok:true;importedRows:number;createdRows:number;updatedRows:number}>(
    integrationEndpoint("pick-locations", config), file, filename,
  );
}

export function uploadWaves(file: Blob, filename: string, config?: IntegrationConfig) {
  return postWorkbook<{ok:true;imported:number;skipped:string[];message:string}>(
    integrationEndpoint("waves", config), file, filename,
  );
}

export async function uploadInventory(file: Blob, filename: string): Promise<InventoryReceipt> {
  const endpoint = integrationEndpoint("current-inventory");
  const {url, headers} = endpoint;
  const summary = await fetch(url, {
    headers, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15_000),
  });
  await checkResponse(summary);
  const { revision } = await summary.json();
  if (!Number.isSafeInteger(revision) || revision < 0) throw new Error("内库返回的库存版本无效");

  return postWorkbook<InventoryReceipt>(endpoint, file, filename, revision);
}

export async function uploadInventoryPath(path: string) {
  return uploadInventory(await openAsBlob(path), basename(path));
}

export function uploadInventoryBuffer(buffer: Buffer, filename: string) {
  return uploadInventory(new Blob([new Uint8Array(buffer)]), filename);
}
