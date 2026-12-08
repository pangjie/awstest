export const catalogHeaders = [
  "Location Code/库位编码",
  "Location Type Name/库位类型名称",
  "Belonging Area/所属库区",
  "Area Type/库区类型",
  "Picking list location display priority/拣货单库位展示优先级",
  "Picking recommendation priority/拣货推荐优先级",
] as const;

export function normalizeCatalogRows(input: unknown) {
  if (!Array.isArray(input) || !input.length || input.length > 100000)
    throw new Error("全仓库位文件须包含 1 至 100000 条记录");
  const codes = new Set<string>();
  return input.map((cells: unknown, index) => {
    if (!Array.isArray(cells) || cells.length !== 6)
      throw new Error(`第 ${index + 2} 行格式错误`);
    const [code, kind, zone, area] = cells.slice(0, 4).map(value => {
      if (value != null && typeof value !== "string" && typeof value !== "number")
        throw new Error(`第 ${index + 2} 行的库位属性无效`);
      return String(value ?? "").trim();
    });
    if (!code || codes.has(code)) throw new Error(`第 ${index + 2} 行库位编码为空或重复：${code}`);
    codes.add(code);
    const [display_priority, pick_priority] = cells.slice(4).map(value => {
      if (value == null || String(value).trim() === "") return null;
      if (!/^-?\d+$/.test(String(value).trim()) || !Number.isSafeInteger(Number(value)))
        throw new Error(`第 ${index + 2} 行的优先级必须为整数`);
      return Number(value);
    });
    return {code, kind, zone, area, display_priority, pick_priority};
  });
}

export type CatalogLocation = ReturnType<typeof normalizeCatalogRows>[number];
