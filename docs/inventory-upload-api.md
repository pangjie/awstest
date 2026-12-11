# 从 Node 服务更新当前库存

将 [upload-inventory.ts](../examples/upload-inventory.ts) 复制到现有服务。示例适用于 Node.js 22.17+，使用原生 fetch 和 FormData。发布内库新版本并配置该环境的上传密钥后即可调用。

## 配置一次

当前库存、SKU、拣货库位共用内库对接密钥。新配置使用 `NEIKU_API_BASE_URL`（第一套为 `https://dldvn9qewx9fn.cloudfront.net`）和 `NEIKU_API_TOKEN`。已有的 `INVENTORY_UPLOAD_URL`、`INVENTORY_UPLOAD_TOKEN` 和 AWS 密钥摘要继续有效。[共用密钥设置和全部接口](import-api.md)

## 两种接法

在本地服务**收完整个文件后**调用。磁盘文件应保留到 await 完成。

```ts
import { uploadInventoryPath } from "./upload-inventory.js";

const result = await uploadInventoryPath("/path/to/库存表.xlsx");
console.log(result.warehouse, result.rows, result.totalStock, result.revision);
```

若服务使用 Express 和 Multer 的 memoryStorage，在已有上传回调中调用 Buffer 版本。

```ts
import { uploadInventoryBuffer, InventoryUploadError } from "./upload-inventory.js";

if (!req.file) {
  res.status(400).json({ error: "请选择库存 Excel" });
  return;
}
try {
  const result = await uploadInventoryBuffer(req.file.buffer, req.file.originalname);
  res.json(result);
} catch (err) {
  if (err instanceof InventoryUploadError) {
    res.status(err.status).json({ error: err.message });
  } else {
    res.status(502).json({ error: "未能确认上传结果，请查询内库快照后再提交" });
  }
}
```

## 调用约定

同一地址的 GET 和 POST 都需要 `Authorization: Bearer <原始密钥>`。示例自动执行两次请求。GET 返回 `warehouse, revision, rows, importedAt, importedBy`；首次无库存时版本为 0。POST 发送 multipart 表单，`file` 为一份库存表，`revision` 为刚读到的版本。成功回执示例：

```json
{"ok":true,"warehouse":"NJ","revision":18,"rows":3824,"skuCount":916,"locationCount":742,"totalStock":58620,"importedAt":"2026-12-11T18:35:42.000Z"}
```

**每个文件替换整个仓库的库存。** 使用与网页「当前库存」相同的首张工作表和列名。核对文件确实是最新的整仓导出。版本号可防止同时写入时覆盖其他人的更新，无法判断源文件的业务日期。单文件上限 16 MiB，工作簿解压后上限 48 MiB，最多 100,000 条明细。库存页及动态沙盘下次读取即使用新快照。

| HTTP | 处理方法 |
|---|---|
| 400 | 根据返回的 `error` 修正文件、列名、行数据或表单字段。 |
| 401 | 检查请求头、环境和上传密钥。 |
| 409 | 检查仓库及最新版本，确认文件后再提交。 |
| 413 | 核对文件大小，去掉多余工作表或格式。请勿拆分整仓文件分别上传。 |
| 429 | 该内库进程正在处理另一份上传，待其完成后核对最新快照。 |
| 503 | 检查内库服务端的密钥配置和读取权限。 |

如果提交后超时或出现服务器故障，先 GET 核对当前版本、仓库、行数、更新时间和来源。示例不会自动以新版本重传。机传来源为 `inventory-api`。
