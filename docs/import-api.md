# 内库对接 API · Excel 导入

每套内库环境用一把专用密钥调用下列接口。第一套生产站点为 `https://dldvn9qewx9fn.cloudfront.net`，本地为 `http://127.0.0.1:3000`。部署对应版本后启用。

| 用途 | 方法与路径 | 请求字段 | 写入方式 |
|---|---|---|---|
| 查询当前库存摘要 | GET `/api/v1/imports/current-inventory` | 无 | 读取仓库、版本、行数、最近导入时间和来源 |
| 更新当前库存 | POST `/api/v1/imports/current-inventory` | file、revision | 替换整个仓库的快照 |
| SKU 管理 → 导入 SKU 数据 | POST `/api/v1/imports/sku-catalog` | file | 按 SKU 新增或更新 |
| 库位管理 → 批量导入拣货库位 | POST `/api/v1/imports/pick-locations` | file | 按拣货库位编码新增或更新容量 |
| 现场看板 → 导入当前波次 | POST `/api/v1/imports/waves` | file | 按「波次表」顺序添加当前波次 |

## 一次配置

- 每次请求携带 `Authorization: Bearer <原始密钥>`。在上传服务的服务器进程配置密钥。每个 AWS 账户使用自己的密钥。
- 新配置使用 `NEIKU_API_TOKEN`。已有的 `INVENTORY_UPLOAD_TOKEN` 可以继续使用原值。服务器优先取 `NEIKU_API_TOKEN`，仅在该变量未定义时才读取旧变量；显式设置为空表示停用。改环境变量后重启进程。
- AWS 也支持将原始密钥的 SHA-256 十六进制摘要写入该账户 Secrets Manager 的 `aws-miniflow/initial-admin` **密钥值**的 `apiTokenSha256` 字段，保留已有字段。现有 `inventoryUploadTokenSha256` 可继续使用；同时存在时以新字段为准。生产服务仅在两个环境变量都未定义时读取该配置，缓存最多 60 秒。生成摘要：

```bash
node -e 'const t=process.env.NEIKU_API_TOKEN??process.env.INVENTORY_UPLOAD_TOKEN; if(!t)throw Error("缺少对接密钥"); console.log(require("node:crypto").createHash("sha256").update(t).digest("hex"))'
```

- 你的「定时任务系统」可以继续从原有的 `config/secrets.json` 的 `inventoryUpload.token` 读取原始密钥，再作为 Bearer 发送。下面的 TypeScript 示例支持直接传入这个值。

## Node / TypeScript 调用

将 [upload-inventory.ts](../examples/upload-inventory.ts) 复制到上传服务。Node.js 22.17+ 可直接使用。调用示例以第一套环境为例：

```ts
import { openAsBlob } from "node:fs";
import { uploadSkuCatalog, uploadPickLocations } from "./upload-inventory.js";

const config = {
  baseUrl: "https://dldvn9qewx9fn.cloudfront.net",
  token: resolvedToken, // 上传服务从环境变量或 inventoryUpload.token 读取的原始值
};

const skus = await uploadSkuCatalog(await openAsBlob(skuPath), "WMS_PRODUCT.xlsx", config);
const picks = await uploadPickLocations(await openAsBlob(locationPath), "拣货库位.xlsx", config);
console.log(skus.addedCodes, skus.updatedCodes, picks.createdRows, picks.updatedRows);
```

已有 Buffer 时使用 `new Blob([new Uint8Array(buffer)])` 替代 `await openAsBlob(path)`。也可以在上传进程设置 `NEIKU_API_BASE_URL` 和 `NEIKU_API_TOKEN` 后省略第三个参数。示例兼容原有 `INVENTORY_UPLOAD_URL` 和 `INVENTORY_UPLOAD_TOKEN`。

## 1. 当前库存

先 GET 获取 `revision`（首次为 0），再用表单上传 `file` 和该版本号。采用库存表首张工作表，最多 100,000 行。文件中的仓库须与当前快照一致。写入成功返回新版本；期间其他人已保存则返回 409。未列入新文件的记录从当前快照移除。[库存调用样例、回执和异常处理](inventory-upload-api.md)

## 2. SKU 管理

```bash
curl --fail-with-body \
  -H "Authorization: Bearer $NEIKU_API_TOKEN" \
  -F "file=@/path/to/WMS_PRODUCT.xlsx" \
  https://dldvn9qewx9fn.cloudfront.net/api/v1/imports/sku-catalog
```

使用 WMS_PRODUCT 的第一张工作表，第一行包含以下五个列名，顺序任意。

| 必需列名 | 含义 |
|---|---|
| SKU | 忽略大小写匹配，空 SKU 行跳过 |
| Product Barcode(EAN/UPC)/产品条码 (EAN/UPC) | 产品条码 |
| Client/客户 | 客户 |
| Product Name/产品名称 | 产品名称 |
| Declared Chinese Name/申报中文名 | 申报中文名 |

保留文件中的文本编码时，请将含前导零的 SKU、条码单元格设为文本。与页面相同，系统也识别 WMS_PRODUCT 中的 OMS/WMS 长、宽、高、重量、单位等扩展列。数值须为非负数。同一文件重复 SKU 以最后一条为准；基础字段按导入行更新。扩展列缺席时保留旧值，列存在且单元格为空时清空该字段。未出现在文件中的旧 SKU 保留。

成功返回 HTTP 200，例如：

```json
{"ok":true,"importedRows":102,"uniqueCodes":100,"addedCodes":12,"updatedCodes":88,"duplicateCodes":2,"importedAt":"2026-12-11T18:35:42.000Z"}
```

`importedRows` 计入有效重复行，`uniqueCodes` 是不同 SKU 数，`duplicateCodes` 是多出的重复行数。已存在的编码计入 `updatedCodes`，包括内容相同的编码。

## 3. 批量导入拣货库位

```bash
curl --fail-with-body \
  -H "Authorization: Bearer $NEIKU_API_TOKEN" \
  -F "file=@/path/to/拣货库位.xlsx" \
  https://dldvn9qewx9fn.cloudfront.net/api/v1/imports/pick-locations
```

使用库位管理中的三列表头，类型列填写「拣货库位」。也接受页面兼容值「拣货」「主库位」和 `pick`。

| 库位 | 类型 | 容量 |
|---|---|---:|
| A-01-01 | 拣货库位 | 2 |
| A-01-02 | 拣货库位 | 5 |

- 单次最多 10,000 条。容量是 1–999 的整数，库位编码转大写匹配。文件内重复库位会返回 400 和重复行号。
- **文件含有备货库位即整份拒绝**。同名的备货库位独立保存。全仓库位继续使用已有的目录导入入口。
- 新编码创建拣货库位，已有拣货库位更新容量，所属区域按网页规则取编码首个连字符前的部分。文件外库位保留。若新容量小于当前占用托数，整份返回 409。
- 成功回执中的 `updatedRows` 是命中已有拣货库位的行数，包括容量相同的行。

```json
{"ok":true,"importedRows":2,"createdRows":1,"updatedRows":1}
```

## 4. 导入波次规划

在「现场看板 → 导入波次」窗口拖入整份规划文件或点击选择文件，会立即导入「波次表」。粘贴文本时仍需点击导入。通过 API 上传同一份文件可使用以下命令。

```bash
curl --fail-with-body \
  -H "Authorization: Bearer $NEIKU_API_TOKEN" \
  -F "file=@/path/to/波次规划.xlsx" \
  https://dldvn9qewx9fn.cloudfront.net/api/v1/imports/waves
```

Node.js / TypeScript 调用示例使用上面的共用密钥和 [upload-inventory.ts](../examples/upload-inventory.ts)。

```ts
import { openAsBlob } from "node:fs";
import { uploadWaves } from "./upload-inventory.js";

const result = await uploadWaves(await openAsBlob("/path/to/波次规划.xlsx"), "波次规划.xlsx", {
  baseUrl: "https://dldvn9qewx9fn.cloudfront.net",
  token: process.env.NEIKU_API_TOKEN!,
});
console.log(result.imported, result.skipped);
```

- 工作表须命名为「波次表」，位置不限。第一行须包含「渠道类型、波次号、类型、SKU数量、应拣单数、应拣件数」，列顺序不限。忽略分组标题、空行、分隔线、姓名、分发时间和结束时间。
- 渠道类型末尾的爆品、单件、多件、混件优先于「类型」列。例如 Gofo爆品 配合 单件 会识别为 Gofo 的爆品。数量须为 0 至 10,000,000 的整数。
- 数字渠道按纯零格式保留前导零。例如数值 24 配合格式 `0000` 导入为 `0024`，普通数值 24 导入为 `24`。
- 公式使用文件内已保存的结果，包含数字 0。遇到 Excel 错误、公式缺少计算结果或 `[object Object]` 时，整批拒绝并提示行号和列名（最多列出 10 处）。请修正错误，在 Excel 中重新计算并保存后再上传。
- 每次 1–250 行波次，按导入时刻加入当前波次。文件名中的日期不参与计算。文件内相同波次号取第一行，系统已有的未完结波次跳过，保留原有数据。任何一行无效会返回 400，遇到已完结的波次号会返回 409，两种情况整批取消。
- 有新增时返回 201，全部重复时返回 200。`imported` 是新增数量，`skipped` 是跳过的重复波次号列表，按号码去重。

```json
{"ok":true,"imported":2,"skipped":[],"message":"已保存 2 个当前波次"}
```

## 文件限制与错误处理

POST 使用 `multipart/form-data`，`file` 字段恰好一个非空的 .xlsx。curl 和 FormData 会自动填写请求头及 boundary。单份文件最多 16 MiB，解压后最多 48 MiB。每个服务进程同时处理一份机器上传。每个文件的写入在数据库中整体提交。

| HTTP | 意义及调用方处理 |
|---|---|
| 400 | 文件、列名、行数据或表单不符。根据响应 `{"error":"具体原因"}` 修正。 |
| 401 | 缺少 Bearer 密钥或密钥不匹配。核对账号环境和原始值。 |
| 409 | 库存版本或仓库冲突、拣货库位当前占用超出请求容量，或波次已经完结。核对数据后再提交。 |
| 413 | 文件或解压内容太大。库存快照必须整仓上传。 |
| 429 | 此进程正在导入另一份文件。等待其结束。 |
| 503 | 内库端密钥未配置、已停用或暂时无法读取。 |

提交后超时或遇到 5xx 时，先核对目标页面或库存摘要再重传。SKU 和库位按编码合并，重复提交会更新回执计数和变更记录。

## 后续新增导入接口

在 `app/api/v1/imports/` 增加对应的路由，调用 `lib/workbook-import.ts` 的 `importWorkbook(request, parse, save)`，提供本接口的模板校验和事务写入。共用的 Bearer 校验位于 `lib/integration-auth.ts`。新增接口须显式接入，网页权限仍由网页接口校验。
