/* OZM LLC — NJ dynamic warehouse sandbox + floor-plan editor.
   Three.js r128. All textures are generated at runtime. */
(function () {
  "use strict";

  // -------------------------------------------------------------------------
  // Constants & model
  // -------------------------------------------------------------------------
  const CELL = 1.6;
  const PADDING = 1.25;
  const PALLET_W = 1.3;
  const PALLET_H = 0.25;
  const MAX_LAYERS = 3;
  // Pallet loads are quantised into four fixed carton tiers. Every tier is
  // four boxes in a 2x2 arrangement; heights never stretch the cartons.
  const PALLET_TIER_H = 0.45;
  const PALLET_HEIGHT_PRESETS = [0.45, 0.90, 1.35, 1.80];
  const LIMITS = { minCols: 8, maxCols: 100, minRows: 6, maxRows: 100 };
  const DEFAULT_COLS = 14;
  const DEFAULT_ROWS = 10;
  const SAVE_KEY = "pixelDepotPlan.v8";
  const SKU_SPEC_STORAGE_KEY = "pixelDepotSkuSpecs.v2";
  const SKU_SPEC_ENDPOINT_KEY = "pixelDepotSkuSpecEndpoint.v1";
  const WALL_H = 6.0;
  const MAX_TAGS = 8;
  const RACK_SLOT_HEIGHT = { min: 0.45, max: 1.8, step: 0.45 };
  const SHELF_SLOT_HEIGHT = { min: 0.18, max: 0.34, step: 0.01 };
  const SMALL_SHELF_LOCATION_ORDER = [
    [1, 0, 3], [1, 0, 2], [1, 0, 1], [1, 0, 0],
    [1, 1, 3], [1, 1, 2], [1, 1, 1], [1, 1, 0],
    [-1, 0, 3], [-1, 0, 2], [-1, 0, 1], [-1, 0, 0],
    [-1, 1, 3], [-1, 1, 2], [-1, 1, 1], [-1, 1, 0]
  ];
  const SLOT_NOTE_MAX = 24;
  const MAX_BIN_CODES_PER_CELL = 16;

  const FLOOR_DEFS = {
    concrete: { key: "concrete", label: "普通地坪", short: "CONCRETE", color: "#a39a87", accent: "#c6beaa", map: "#918a79" },
    office: { key: "office", label: "办公区", short: "OFFICE", color: "#7d7561", accent: "#d8c89c", map: "#766f5c" },
    throughput: { key: "throughput", label: "吞吐区", short: "THRU", color: "#385c5d", accent: "#e9c767", map: "#3c6263" },
    rest: { key: "rest", label: "休息区", short: "REST", color: "#596b55", accent: "#afd187", map: "#566b52" },
    operation: { key: "operation", label: "操作区", short: "OPS", color: "#4d5f68", accent: "#94bfce", map: "#4d5f68" },
    flow: { key: "flow", label: "生产动线", short: "FLOW", color: "#b58a3d", accent: "#ffe2a1", map: "#b58a3d" },
    dock: { key: "dock", label: "装卸区", short: "LOADING DOCK", color: "#5b5045", accent: "#f0c95e", map: "#564b40" },
    floorA: { key: "floorA", label: "A 色地坪", short: "FLOOR A", color: "#a95c52", accent: "#e9a08f", map: "#9f554c", colored: true },
    floorB: { key: "floorB", label: "B 色地坪", short: "FLOOR B", color: "#b77a3e", accent: "#efc080", map: "#ac7038", colored: true },
    floorC: { key: "floorC", label: "C 色地坪", short: "FLOOR C", color: "#b49a47", accent: "#eadb92", map: "#a88f40", colored: true },
    floorD: { key: "floorD", label: "D 色地坪", short: "FLOOR D", color: "#5e8a62", accent: "#a9d2a4", map: "#567f5c", colored: true },
    floorE: { key: "floorE", label: "E 色地坪", short: "FLOOR E", color: "#527d99", accent: "#a5cee2", map: "#4b748e", colored: true },
    floorF: { key: "floorF", label: "F 色地坪", short: "FLOOR F", color: "#776c9e", accent: "#c3b4e2", map: "#6d6393", colored: true }
  };
  const FLOOR_ORDER = ["concrete", "office", "throughput", "rest", "operation", "flow", "dock", "floorA", "floorB", "floorC", "floorD", "floorE", "floorF"];

  const OBJECT_DEFS = {
    cargo: {
      key: "cargo",
      label: "货物托盘",
      short: "CARGO PALLET",
      placement: "cell",
      footprint: "1 × 1",
      height: "可变",
      desc: "标准纸箱托盘，可分层移动、叠放和编辑属性标签。",
      color: "#c58c56"
    },
    bigRack: {
      key: "bigRack",
      label: "双层大货架",
      short: "BIG RACK",
      placement: "edge",
      footprint: "N × 1–2 格",
      height: "层高 2.5m",
      minLength: 2,
      maxLength: 100,
      defaultLength: 4,
      desc: "双层大货架，可单面或双面、宽度可调，每层净高 2.5m、总高约 5m；主页面只读；货架托盘由自动装载或库存数据生成。放置大货架时，占地内地坪上的货物会自动转入货架托盘位（单格最多 2 层）。托盘位只读取所在地坪的库位信息；宽2双面架两端二层带深色OZM侧标。",
      color: "#d6a34b"
    },
    smallShelf: {
      key: "smallShelf",
      label: "四层小货架",
      short: "4-LEVEL SHELF",
      placement: "cell",
      flexible: true,
      footprint: "宽 1 格",
      height: "2.0m",
      minLength: 1,
      maxLength: 100,
      defaultLength: 3,
      desc: "2.0m 高四层双面小货架，宽 1 托、长度 1–100 格；每层前后各两个单箱位，1 个单元共 16 个可编辑位置。",
      color: "#72b997"
    },
    container: {
      key: "container",
      label: "半截集装箱",
      short: "HALF CONTAINER",
      placement: "cell",
      footprint: "3 × 2 格",
      height: "2.6m",
      desc: "半截开口集装箱，顶部透明，内部堆放多种货箱；靠近库区边界放置时会自动让开口朝向库内。",
      color: "#4f7f86"
    },
    cabinet: {
      key: "cabinet",
      label: "立柜设备",
      short: "EQUIPMENT CABINET",
      placement: "cell",
      footprint: "2 × 4 格",
      height: "2.4m",
      desc: "2 格宽 × 4 格深的立柜设备组，含配电立柜和消防立柜两种外观；可旋转为 4 × 2。",
      color: "#586a70"
    },
    desk: {
      key: "desk",
      label: "扫描打包贴单台",
      short: "SCAN · PACK · LABEL",
      placement: "cell",
      footprint: "2 × 1 格",
      height: "2.0m",
      desc: "占两个托盘位的可移动操作平台：激光扫描、打包设备、标签打印机与电脑一体，NJ仓动态沙盘统一风格。",
      color: "#5f9f93"
    },
    jack: {
      key: "jack",
      label: "地牛",
      short: "PALLET JACK",
      placement: "cell",
      footprint: "1 × 1",
      height: "1.2m",
      desc: "黄色手动液压托盘车，用于搬运托盘。",
      color: "#e7bd4d"
    },
    restTable: {
      key: "restTable",
      label: "休息桌",
      short: "REST TABLE",
      placement: "cell",
      footprint: "1 × 1",
      height: "0.8m",
      desc: "带两只凳子的休息桌，适合放在休息区地块。",
      color: "#9eb47b"
    },
    stretchWrapper: {
      key: "stretchWrapper",
      label: "自动转台式缠膜机",
      short: "ROTARY STRETCH WRAPPER",
      placement: "cell",
      footprint: "2 × 2 格",
      height: "3.0m",
      rotatable: false,
      desc: "2×2 自动转台式缠膜机：转台连续旋转，缠绕臂上下走膜，带冷光感应灯带，适合出货打包区。",
      color: "#3d8f9b"
    },
    monitorRoom: {
      key: "monitorRoom",
      label: "玻璃外墙监控机房",
      short: "GLASS MONITOR ROOM",
      placement: "cell",
      footprint: "4 × 4 格",
      height: "3.2m",
      rotatable: true,
      desc: "4×4 玻璃外墙高科机房：内部服务器机柜、监控大屏、冷光地台与顶灯，带科幻感。",
      color: "#2f7e92"
    },
    seedWall: {
      key: "seedWall",
      label: "二次分拣播种墙",
      short: "PUT-WALL",
      placement: "cell",
      footprint: "1 × 4 格",
      height: "2.4m",
      rotatable: true,
      desc: "1×4 二次分拣播种墙，两侧密布空分拣格，适合订单播种、复核和临时缓存。",
      color: "#c98b47"
    },
    consumable: {
      key: "consumable",
      label: "耗材托盘模型",
      short: "CONSUMABLE PALLET",
      placement: "cell",
      footprint: "1 × 1 起 · 可扩展",
      height: "1.5m",
      rotatable: false,
      expandable: true,
      minWidth: 1, maxWidth: 20, minDepth: 1, maxDepth: 20,
      defaultWidth: 1, defaultDepth: 1,
      desc: "1.5m 高耗材模型托盘；可扩展长度和宽度，每个 1×1 格各放一托耗材，可切换胶带、面单纸、办公纸和打包袋。它不是货物，不会进入库存货物列表。",
      color: "#c49a5a"
    },
    gaylord: {
      key: "gaylord",
      label: "Gaylord 大货箱模型",
      short: "GAYLORD",
      placement: "cell",
      footprint: "1 × 1 起 · 可扩展",
      height: "2.4m",
      rotatable: false,
      expandable: true,
      minWidth: 1, maxWidth: 20, minDepth: 1, maxDepth: 20,
      defaultWidth: 1, defaultDepth: 1,
      desc: "2.4m 高 Gaylord 模型；可扩展长度和宽度，每个 1×1 格各放一托装满货物的大箱，可切换 CBT、UPS、FedEx、USPS、GOFO、SwiftX、SpeedX 和 YanWen 主题。它不是货物。",
      color: "#b57643"
    },
    pantryCounter: {
      key: "pantryCounter",
      label: "1×8 豪华茶水间桌台",
      short: "LUXURY PANTRY ISLAND",
      placement: "cell",
      footprint: "1 × 8 格",
      height: "1.2m",
      rotatable: true,
      desc: "1×8 豪华茶水间岛台：石材台面、胡桃木柜体，配咖啡机、微波炉、烤箱、饮水机、一次性餐具架、冰箱和饮料架。",
      color: "#b48a5d"
    },
    brand: {
      key: "brand",
      label: "OZM 品牌物料",
      short: "OZM BRAND",
      placement: "brand",
      footprint: "1×1–1×6",
      height: "可选",
      desc: "OZM LLC 品牌灯牌、招牌、海报、货架端头牌、地贴与车贴，可落地或安装到墙面。",
      color: "#0d7d91"
    }
  };
  const OBJECT_ORDER = ["cargo", "bigRack", "smallShelf", "stretchWrapper", "monitorRoom", "seedWall", "pantryCounter", "consumable", "gaylord", "cabinet", "desk", "jack", "restTable"];

  const CARGO_VARIANTS = {
    standard: {
      key: "standard",
      label: "普通货物",
      short: "GENERAL CARGO",
      code: "STD",
      swatch: "kraft",
      side: "#c89560",
      top: "#ddb07a",
      edge: "#9d6538",
      tape: "#ebd8b5",
      labelBg: "#f4e7cc",
      labelInk: "#4d3320",
      accent: "#70452a",
      stripe: null
    },
    consumable: {
      key: "consumable",
      label: "耗材",
      short: "CONSUMABLES",
      code: "CONS",
      swatch: "consumable",
      side: "#b7d2d0",
      top: "#d4e4df",
      edge: "#7faaa3",
      tape: "#eef1e5",
      labelBg: "#f7fbf5",
      labelInk: "#245b58",
      accent: "#2f7771",
      stripe: "#4b9b91"
    },
    cbt: {
      key: "cbt",
      label: "CBT",
      short: "CBT FREIGHT",
      code: "CBT",
      swatch: "cbt",
      side: "#566678",
      top: "#6e7e8d",
      edge: "#354350",
      tape: "#d6a24d",
      labelBg: "#f1dfbd",
      labelInk: "#26323c",
      accent: "#c98d36",
      stripe: "#e4a841"
    },
    usps: {
      key: "usps",
      label: "USPS",
      short: "USPS MAIL",
      code: "USPS",
      swatch: "usps",
      side: "#e5e2d9",
      top: "#f2eee3",
      edge: "#a8aaa5",
      tape: "#d6e1ea",
      labelBg: "#ffffff",
      labelInk: "#203b69",
      accent: "#bf3f3a",
      stripe: "#315f9a"
    },
    returns: {
      key: "returns",
      label: "退货",
      short: "RETURNS",
      code: "RTN",
      swatch: "returns",
      side: "#b98569",
      top: "#c99a79",
      edge: "#85553d",
      tape: "#e7d6bd",
      labelBg: "#f7e7d5",
      labelInk: "#513125",
      accent: "#8a3b2e",
      stripe: "#a95742"
    }
  };

  const BRAND_GRID_SIZE_KEYS = ["1x1", "1x2", "1x3", "1x4", "1x5", "1x6"];
  const BRAND_SIZE_ORDER = [...BRAND_GRID_SIZE_KEYS];
  const BRAND_SIZE_LABELS = {
    // Legacy keys remain readable so pre-existing layouts still render, but
    // they are no longer exposed as selectable sizes.
    s: "S", m: "M", l: "L",
    "1x1": "1×1", "1x2": "1×2", "1x3": "1×3",
    "1x4": "1×4", "1x5": "1×5", "1x6": "1×6"
  };
  const BRAND_PRODUCTS = {
    lightbox: {
      key: "lightbox",
      label: "OZM 发光灯牌",
      short: "OZM LIGHTBOX",
      icon: "▣",
      color: "#0d7d91",
      mounts: ["floor", "wall"],
      defaultMount: "floor",
      sizes: {
        s: { w: 3.8, h: 0.691, stand: 1.5, footW: 3, footD: 1 },
        m: { w: 4.8, h: 0.873, stand: 1.8, footW: 3, footD: 1 },
        l: { w: 8.0, h: 1.455, stand: 2.2, footW: 5, footD: 1 }
      },
      desc: "横向发光灯牌，适合入口、主通道或墙面高位。"
    },
    sign: {
      key: "sign",
      label: "OZM 立体招牌",
      short: "OZM LOGO SIGN",
      icon: "◆",
      color: "#0a6577",
      mounts: ["floor", "wall"],
      defaultMount: "floor",
      sizes: {
        s: { w: 1.4, h: 1.4, stand: 1.55, footW: 1, footD: 1 },
        m: { w: 4.8, h: 4.8, stand: 1.9, footW: 3, footD: 1 },
        l: { w: 8.0, h: 8.0, stand: 2.4, footW: 5, footD: 1 }
      },
      desc: "方形立体招牌，水滴标与 OZM 字标纵向组合。"
    },
    poster: {
      key: "poster",
      label: "OZM 品牌海报",
      short: "OZM POSTER",
      icon: "▤",
      color: "#b56a26",
      mounts: ["floor", "wall"],
      defaultMount: "floor",
      sizes: {
        s: { w: 1.3, h: 1.86, stand: 0.5, footW: 1, footD: 1 },
        m: { w: 4.8, h: 6.857, stand: 0.65, footW: 3, footD: 1 },
        l: { w: 8.0, h: 11.429, stand: 0.8, footW: 5, footD: 1 }
      },
      desc: "三款 OZM 海报，可落地或贴在墙面，适合休息区、办公区与入口。"
    },
    rackPlate: {
      key: "rackPlate",
      label: "OZM 货架端头牌",
      short: "OZM RACK PLATE",
      icon: "▭",
      color: "#224a73",
      mounts: ["floor", "wall"],
      defaultMount: "wall",
      sizes: {
        s: { w: 1.35, h: 0.6, stand: 1.55, footW: 1, footD: 1 },
        m: { w: 4.8, h: 2.133, stand: 1.8, footW: 3, footD: 1 },
        l: { w: 8.0, h: 3.556, stand: 2.3, footW: 5, footD: 1 }
      },
      desc: "蓝色 OZM 货架端头牌，可贴墙、贴货架端面或落地。"
    },
    decal: {
      key: "decal",
      label: "OZM 地面导视贴",
      short: "OZM FLOOR DECAL",
      icon: "◎",
      color: "#087d91",
      mounts: ["floor"],
      defaultMount: "floor",
      sizes: {
        s: { w: 3.0, h: 3.0, stand: 0, footW: 2, footD: 2 },
        m: { w: 4.8, h: 4.8, stand: 0, footW: 3, footD: 3 },
        l: { w: 8.0, h: 8.0, stand: 0, footW: 5, footD: 5 }
      },
      desc: "哑光防滑地面导视贴，只可铺在地面，不遮挡货物。"
    },
    sticker: {
      key: "sticker",
      label: "OZM 品牌车贴",
      short: "OZM CART STICKER",
      icon: "▰",
      color: "#9f6b38",
      mounts: ["floor", "wall"],
      defaultMount: "floor",
      sizes: {
        s: { w: 1.5, h: 0.9, stand: 0.05, footW: 1, footD: 1 },
        m: { w: 4.8, h: 2.88, stand: 0.05, footW: 3, footD: 1 },
        l: { w: 8.0, h: 4.8, stand: 0.05, footW: 5, footD: 1 }
      },
      desc: "OZM 浅色车贴/标贴，可铺地或贴在墙面。"
    }
  };
  // 1×1 … 1×6 are integer-cell width sizes. The panel keeps the native
  // artwork aspect ratio; floor signs use a one-cell-deep footprint. Flat
  // decals/stickers get a footprint deep enough for their rendered plane.
  BRAND_GRID_SIZE_KEYS.forEach((key, index) => {
    const widthCells = index + 1;
    Object.values(BRAND_PRODUCTS).forEach((product) => {
      const base = product.sizes.s;
      const aspect = base.w / base.h;
      const w = widthCells * CELL;
      const h = w / aspect;
      const flatDepth = product.key === "decal" || product.key === "sticker"
        ? Math.max(1, Math.round(h / CELL))
        : 1;
      const stand = product.key === "decal"
        ? 0
        : product.key === "sticker"
          ? 0.05
          : product.key === "poster"
            ? Math.max(0.45, Math.min(4.0, h * 0.28))
            : 0.35 + widthCells * 0.12;
      product.sizes[key] = {
        w,
        h,
        stand,
        footW: widthCells,
        footD: flatDepth
      };
    });
  });

  const BRAND_PRODUCT_ORDER = ["lightbox", "sign", "poster", "rackPlate", "decal", "sticker"];
  function brandProductConfig(product) {
    return BRAND_PRODUCTS[product] || BRAND_PRODUCTS.lightbox;
  }
  function brandSizeConfig(product, size) {
    const config = brandProductConfig(product);
    return config.sizes[size] || config.sizes["1x3"] || config.sizes.m;
  }
  function brandMountConfig(product, size, mount) {
    const config = brandSizeConfig(product, size);
    if (mount !== "wall") return config;
    const maxH = WALL_H - 0.35;
    if (config.h <= maxH) return config;
    const factor = maxH / config.h;
    return Object.assign({}, config, { w: config.w * factor, h: maxH });
  }

  const CONSUMABLE_OPTIONS = {
    tape: { key: "tape", label: "胶带", short: "TAPE", accent: "#d79b3a", body: "#c9a66a", detail: "#e8d7b4" },
    labels: { key: "labels", label: "面单纸", short: "LABELS", accent: "#3f8fc4", body: "#e9e3d2", detail: "#f8f5ea" },
    paper: { key: "paper", label: "办公纸", short: "PAPER", accent: "#6d8f83", body: "#d8d1bd", detail: "#f1ecdd" },
    bag: { key: "bag", label: "打包袋", short: "MAILERS", accent: "#5c6f9f", body: "#465270", detail: "#e8e5ef" }
  };

  const GAYLORD_THEMES = {
    cbt: { key: "cbt", label: "CBT · TikTok", short: "CBT", bg: "#101114", body: "#1e2024", accent: "#25f4ee", accent2: "#fe2c55", ink: "#ffffff" },
    ups: { key: "ups", label: "UPS", short: "UPS", bg: "#351c15", body: "#5a3525", accent: "#ffb500", accent2: "#ffffff", ink: "#ffffff" },
    fedex: { key: "fedex", label: "FedEx", short: "FEDEX", bg: "#4d148c", body: "#5f259f", accent: "#ff6600", accent2: "#ffffff", ink: "#ffffff" },
    usps: { key: "usps", label: "USPS", short: "USPS", bg: "#004b87", body: "#0b5b9c", accent: "#da291c", accent2: "#ffffff", ink: "#ffffff" },
    gofo: { key: "gofo", label: "GOFO", short: "GOFO", bg: "#1b1b1b", body: "#2a2a2a", accent: "#fc4c02", accent2: "#f8f5f0", ink: "#ffffff" },
    swiftx: { key: "swiftx", label: "SwiftX", short: "SWIFTX", bg: "#0e2f52", body: "#174b7a", accent: "#38c6ff", accent2: "#ffffff", ink: "#ffffff" },
    speedx: { key: "speedx", label: "SpeedX", short: "SPEEDX", bg: "#11395a", body: "#1c557f", accent: "#1aa3ff", accent2: "#ffffff", ink: "#ffffff" },
    yanwen: { key: "yanwen", label: "YanWen", short: "YANWEN", bg: "#8e1f2d", body: "#b7353e", accent: "#f2c84b", accent2: "#ffffff", ink: "#ffffff" }
  };

  const ASSET_CATEGORIES = [
    { key: "cargo", label: "货物托盘", short: "PALLETS", icon: "▦" },
    { key: "rack", label: "货架", short: "RACKING", icon: "▥" },
    { key: "equipment", label: "设备家具", short: "EQUIPMENT", icon: "⚙" },
    { key: "brand", label: "品牌物料", short: "OZM BRAND", icon: "◈" },
    { key: "floor", label: "地坪", short: "FLOORS", icon: "▩" }
  ];

  const ASSET_LIBRARY = [
    { key: "cargo-standard", category: "cargo", kind: "cargo", variant: "standard", label: "普通货物托盘", short: "GENERAL CARGO", icon: "▦", footprint: "1 × 1", desc: "标准牛皮纸箱，适合一般入库、拣货和出库货物。" },
    { key: "cargo-consumable", category: "cargo", kind: "cargo", variant: "consumable", label: "耗材托盘", short: "CONSUMABLES", icon: "◫", footprint: "1 × 1", desc: "浅青色耗材包装，适合胶带、标签、包装材料等耗材库存。" },
    { key: "cargo-cbt", category: "cargo", kind: "cargo", variant: "cbt", label: "CBT 托盘", short: "CBT FREIGHT", icon: "◆", footprint: "1 × 1", desc: "深蓝色 CBT 货物包装，橙色胶带和标签便于快速识别。" },
    { key: "cargo-usps", category: "cargo", kind: "cargo", variant: "usps", label: "USPS 托盘", short: "USPS MAIL", icon: "✉", footprint: "1 × 1", desc: "浅色 USPS 邮件包装，带蓝色和红色识别条，适合待交邮货物。" },
    { key: "cargo-returns", category: "cargo", kind: "cargo", variant: "returns", label: "退货托盘", short: "RETURNS", icon: "↩", footprint: "1 × 1", desc: "偏红棕色退货纸箱，适合退货待检、返仓处理区域。" },

    { key: "rack-big", category: "rack", kind: "bigRack", label: "双层大货架", short: "BIG RACK", icon: "▥", footprint: "N × 1–2", desc: "双层大货架，可单面或双面、宽度可调，每层净高 2.5m、总高约 5m；放置时会把占地内的地坪货物转入空闲货位。" },
    { key: "rack-small", category: "rack", kind: "smallShelf", label: "四层小货架", short: "4-LEVEL SHELF", icon: "≡", footprint: "宽 1 格", desc: "2.0m 高四层双面小货架，宽 1 托、长度 1–100 格；每单元 16 个单箱位。" },

    { key: "equipment-jack", category: "equipment", kind: "jack", label: "地牛", short: "PALLET JACK", icon: "⌁", footprint: "1 × 1", desc: "黄色手动液压托盘车，用于短距离搬运托盘。" },
    { key: "equipment-rest-small", category: "equipment", kind: "restTable", variant: "rest-small", width: 1, label: "1×1 休息桌", short: "REST TABLE · S", icon: "○", footprint: "1 × 1", desc: "一张小方桌配两只凳子，带咖啡杯和绿植，适合休息区角落。" },
    { key: "equipment-rest-large", category: "equipment", kind: "restTable", variant: "rest-large", width: 2, label: "2×1 休息桌", short: "REST TABLE · L", icon: "▭", footprint: "2 × 1", desc: "长条休息桌配座椅、绿植、杂志和饮品，适合休息区或洽谈角。" },
    { key: "equipment-lunch-small", category: "equipment", kind: "restTable", variant: "lunch-small", width: 1, label: "1×1 午餐桌", short: "LUNCH · S", icon: "◒", footprint: "1 × 1", desc: "小午餐桌配餐盘、饮料和水果，适合快速用餐。" },
    { key: "equipment-lunch-large", category: "equipment", kind: "restTable", variant: "lunch-large", width: 2, label: "2×1 午餐桌", short: "LUNCH · L", icon: "◓", footprint: "2 × 1", desc: "双人午餐桌，桌上有餐盘、汉堡、披萨、饮料和纸巾盒，配两张座椅。" },
    { key: "equipment-container", category: "equipment", kind: "container", variant: "unloading", width: 3, depth: 2, label: "半截集装箱", short: "HALF CONTAINER", icon: "▤", footprint: "3 × 2", desc: "半截集装箱，顶部为透明顶棚、单端开口，内部有纸箱、木箱和桶装货；靠近库区边界放置时会自动转向，让开口朝向库内，表示正在卸货。" },
    { key: "equipment-electrical-cabinet", category: "equipment", kind: "cabinet", variant: "electrical", width: 2, depth: 4, label: "2×4 立柜电气设备", short: "ELECTRICAL CABINETS", icon: "▤", footprint: "2 × 4", desc: "2 格宽 × 4 格深配电立柜组：四组深灰柜体、百叶门、状态灯、线槽与高压警示标识，可旋转。" },
    { key: "equipment-fire-cabinet", category: "equipment", kind: "cabinet", variant: "fire", width: 2, depth: 4, label: "2×4 立柜消防设备", short: "FIRE CABINETS", icon: "▥", footprint: "2 × 4", desc: "2 格宽 × 4 格深消防立柜组：四组红色柜体、玻璃门、灭火器与消防水带，可旋转。" },
    { key: "equipment-scan", category: "equipment", kind: "desk", variant: "scan", width: 2, label: "扫描打包台", short: "SCAN · PACK · LABEL", icon: "⌗", footprint: "2 × 1", desc: "激光扫描、打包设备、标签打印机和电脑一体化操作平台。" },
    { key: "equipment-office-small", category: "equipment", kind: "desk", variant: "office-small", width: 1, label: "1×1 办公桌", short: "OFFICE DESK · S", icon: "▱", footprint: "1 × 1", desc: "紧凑办公桌，配笔记本电脑、文件、笔筒和马克杯。" },
    { key: "equipment-office-medium", category: "equipment", kind: "desk", variant: "office-medium", width: 2, label: "2×1 办公桌", short: "OFFICE DESK · M", icon: "▰", footprint: "2 × 1", desc: "标准办公桌，配显示器、键盘、打印机、电话和绿植。" },
    { key: "equipment-office-large", category: "equipment", kind: "desk", variant: "office-large", width: 3, label: "3×1 主管桌", short: "EXECUTIVE DESK", icon: "▰", footprint: "3 × 1", desc: "宽大办公桌，双显示器、打印机、扫描仪、电话、文件与绿植齐备。" },

    { key: "equipment-pantry-counter", category: "equipment", kind: "pantryCounter", label: "1×8 豪华茶水间桌台", short: "LUXURY PANTRY", icon: "▬", footprint: "1 × 8", desc: "1×8 豪华茶水间岛台，石材台面、木柜、咖啡机、微波炉、烤箱、饮水机、一次性餐具架、冰箱与饮料架齐全。" },
    { key: "equipment-stretch-wrapper", category: "equipment", kind: "stretchWrapper", label: "2×2 自动缠膜机", short: "ROTARY WRAPPER", icon: "◌", footprint: "2 × 2", desc: "2×2 自动转台式缠膜机，转台持续旋转、膜架上下走膜，适合出货缠膜区。" },
    { key: "equipment-monitor-room", category: "equipment", kind: "monitorRoom", label: "4×4 玻璃监控机房", short: "GLASS MONITOR ROOM", icon: "▦", footprint: "4 × 4", desc: "4×4 玻璃外墙高科机房，内部服务器机柜、监控大屏和冷光地台。" },
    { key: "equipment-seed-wall", category: "equipment", kind: "seedWall", label: "1×4 二次分拣播种墙", short: "PUT-WALL", icon: "▥", footprint: "1 × 4", desc: "1×4 双面播种墙，两侧密布空分拣格，适合二次分拣、复核。" },
    { key: "equipment-consumable-pallets", category: "equipment", kind: "consumable", variant: "tape", width: 1, depth: 1, label: "耗材托盘模型", short: "CONSUMABLE PALLETS", icon: "◫", footprint: "1×1 起 · 可扩展", desc: "1.5m 高耗材模型托盘，可扩展成长宽网格；每格一托，可切换胶带、面单纸、办公纸、打包袋。不是 cargo。" },
    { key: "equipment-gaylord-pallets", category: "equipment", kind: "gaylord", theme: "cbt", width: 1, depth: 1, label: "Gaylord 大货箱模型", short: "GAYLORD PALLETS", icon: "▣", footprint: "1×1 起 · 可扩展", desc: "2.4m 高 Gaylord 模型，可扩展成长宽网格；每格一托，支持 CBT、UPS、FedEx、USPS、GOFO、SwiftX、SpeedX、YanWen 主题。不是 cargo。" },

    { key: "brand-lightbox", category: "brand", kind: "brand", brandProduct: "lightbox", label: "OZM 发光灯牌", short: "OZM LIGHTBOX", icon: "▣", footprint: "1×1–1×6 · 落地/墙面", desc: "横向发光灯牌，可选 1×1 至 1×6 ；放置时可切换落地或墙面安装，双面均有图样。" },
    { key: "brand-sign", category: "brand", kind: "brand", brandProduct: "sign", label: "OZM 立体招牌", short: "OZM LOGO SIGN", icon: "◆", footprint: "1×1–1×6 · 落地/墙面", desc: "方形 OZM 立体招牌，可选 1×1 至 1×6 ，适合落地或挂在墙面上，双面均有图样。" },
    { key: "brand-poster-pack", category: "brand", kind: "brand", brandProduct: "poster", variant: "pack", label: "海报 · PACK WITH CARE", short: "POSTER · PACK", icon: "▤", footprint: "1×1–1×6 · 落地/墙面/墙板", desc: "奶油色 PACK WITH CARE 海报；可选落地展架、墙面或无支架落地立板。" },
    { key: "brand-poster-flow", category: "brand", kind: "brand", brandProduct: "poster", variant: "flow", label: "海报 · FLOW WITH PURPOSE", short: "POSTER · FLOW", icon: "▤", footprint: "1×1–1×6 · 落地/墙面/墙板", desc: "深青色 FLOW WITH PURPOSE 海报；可选落地展架、墙面或无支架落地立板。" },
    { key: "brand-poster-team", category: "brand", kind: "brand", brandProduct: "poster", variant: "team", label: "海报 · ONE TEAM", short: "POSTER · TEAM", icon: "▤", footprint: "1×1–1×6 · 落地/墙面/墙板", desc: "深蓝色 ONE TEAM ONE PROMISE 海报；可选落地展架、墙面或无支架落地立板。" },
    { key: "brand-rackplate", category: "brand", kind: "brand", brandProduct: "rackPlate", label: "OZM 货架端头牌", short: "OZM RACK PLATE", icon: "▭", footprint: "1×1–1×6 · 落地/墙面", desc: "蓝色 OZM 货架端头牌，可选 1×1 至 1×6 ，适合墙面或货架端头。" },
    { key: "brand-decal", category: "brand", kind: "brand", brandProduct: "decal", label: "OZM 地面导视贴", short: "OZM FLOOR DECAL", icon: "◎", footprint: "1×1–1×6 · 地面", desc: "OZM 圆形地面导视贴，只可铺在地面，可选 1×1 至 1×6 。" },
    { key: "brand-sticker", category: "brand", kind: "brand", brandProduct: "sticker", label: "OZM 品牌车贴", short: "OZM CART STICKER", icon: "▰", footprint: "1×1–1×6 · 地面/墙面", desc: "OZM 浅色标贴，可作为地面贴或墙面小标贴，双面图样正确。" }
  ];

  const ASSET_BY_KEY = Object.fromEntries(ASSET_LIBRARY.map((asset) => [asset.key, asset]));

  // Project location directory. The source workbook is stored in
  // data/Locationexport_20261202075159.xlsx and embedded as a local JS list so
  // it also works when index.html is opened directly from disk.
  const PROJECT_LOCATION_CODES = (() => {
    const raw = Array.isArray(window.OZM_LOCATION_CODES) ? window.OZM_LOCATION_CODES : [];
    const seen = new Set();
    return raw.map((code) => String(code || "").trim()).filter((code) => {
      if (!code || seen.has(code)) return false;
      seen.add(code);
      return true;
    });
  })();
  const LOCATION_RANK = new Map(PROJECT_LOCATION_CODES.map((code, index) => [code, index]));

  let locationRankCache = null;

  function currentLocationCodes() {
    const own = layout && Array.isArray(layout.locationCodes) ? layout.locationCodes : null;
    return own && own.length ? own : PROJECT_LOCATION_CODES;
  }

  function currentLocationRank() {
    const codes = currentLocationCodes();
    if (locationRankCache && locationRankCache.source === codes) return locationRankCache.map;
    const map = new Map(codes.map((code, index) => [code, index]));
    locationRankCache = { source: codes, map };
    return map;
  }

  function defaultAssetVariant(kind) {
    if (kind === "desk") return "scan";
    if (kind === "restTable") return "rest-small";
    if (kind === "container") return "unloading";
    if (kind === "cabinet") return "electrical";
    if (kind === "consumable") return "tape";
    if (kind === "gaylord") return "cbt";
    if (kind === "cargo") return "standard";
    return null;
  }

  function normalizeConsumableType(value) {
    if (value === "strap") return "bag";
    return CONSUMABLE_OPTIONS[value] ? value : "tape";
  }

  function normalizeGaylordTheme(value) {
    return GAYLORD_THEMES[value] ? value : "cbt";
  }

  function newModelDimensions(obj) {
    if (!obj || !obj.kind) return { width: 1, depth: 1 };
    if (obj.kind === "stretchWrapper") return { width: 2, depth: 2 };
    if (obj.kind === "monitorRoom") return { width: 4, depth: 4 };
    if (obj.kind === "seedWall") return { width: 1, depth: 4 };
    if (obj.kind === "pantryCounter") return { width: 1, depth: 8 };
    if (obj.kind === "consumable" || obj.kind === "gaylord") {
      return {
        width: clamp(Math.round(Number(obj.width) || 1), 1, 20),
        depth: clamp(Math.round(Number(obj.depth) || 1), 1, 20)
      };
    }
    return { width: 1, depth: 1 };
  }

  function newModelFootprint(obj) {
    const { width, depth } = newModelDimensions(obj);
    const turn = mod(Math.round((Number(obj.rotation) || 0) / (Math.PI / 2)), 4);
    const cells = [];
    for (let i = 0; i < width; i += 1) {
      for (let j = 0; j < depth; j += 1) {
        cells.push(turn % 2 === 0
          ? { col: obj.col + i, row: obj.row + j }
          : { col: obj.col + j, row: obj.row + i });
      }
    }
    return cells;
  }

  function assetForObject(obj) {
    if (!obj) return null;
    if (obj.assetKey && ASSET_BY_KEY[obj.assetKey]) return ASSET_BY_KEY[obj.assetKey];
    if (obj.kind === "brand") {
      return ASSET_LIBRARY.find((asset) => asset.kind === "brand"
        && asset.brandProduct === (obj.brandProduct || "lightbox")
        && (asset.variant || null) === (obj.variant || null)) || null;
    }
    if (obj.kind === "stretchWrapper") return ASSET_BY_KEY["equipment-stretch-wrapper"];
    if (obj.kind === "monitorRoom") return ASSET_BY_KEY["equipment-monitor-room"];
    if (obj.kind === "seedWall") return ASSET_BY_KEY["equipment-seed-wall"];
    if (obj.kind === "pantryCounter") return ASSET_BY_KEY["equipment-pantry-counter"];
    if (obj.kind === "consumable") return ASSET_BY_KEY["equipment-consumable-pallets"];
    if (obj.kind === "gaylord") return ASSET_BY_KEY["equipment-gaylord-pallets"];
    const variant = obj.variant || (obj.layers && obj.layers[0] && obj.layers[0].variant) || defaultAssetVariant(obj.kind);
    let match = ASSET_LIBRARY.find((asset) => asset.kind === obj.kind && (asset.variant || null) === (variant || null) && (!asset.width || asset.width === (Number(obj.width) || asset.width)));
    if (!match) match = ASSET_LIBRARY.find((asset) => asset.kind === obj.kind && (asset.variant || null) === (variant || null));
    if (!match) match = ASSET_LIBRARY.find((asset) => asset.kind === obj.kind);
    return match || null;
  }

  function cargoVariantFor(obj, layer) {
    const key = (layer && layer.variant) || (obj && obj.variant) || "standard";
    return CARGO_VARIANTS[key] ? key : "standard";
  }

  function cargoVariantLabel(obj, layer) {
    return CARGO_VARIANTS[cargoVariantFor(obj, layer)].label;
  }

  const PRESET_TAGS = [
    { name: "耗材", tone: "consumable" },
    { name: "退货", tone: "return" },
    { name: "待交邮", tone: "mail" },
    { name: "待检", tone: "inspect" },
    { name: "加急", tone: "urgent" }
  ];
  const TAG_TONES = Object.fromEntries(PRESET_TAGS.map((tag) => [tag.name, tag.tone]));

  const UI_FONT = '"SF Pro Display", "SF Pro Text", "Inter", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif';
  const TAG_FONT = UI_FONT;
  // OZM water-drop mark, embedded so the app stays fully offline/file:// safe.
  const OZM_MARK_DATA = "data:image/png;base64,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";
  const OZM_MARK_IMAGE = new Image();
  let ozmMarkReady = false;
  OZM_MARK_IMAGE.onload = () => {
    ozmMarkReady = true;
    if (layout && objectRoot) renderAllObjects();
  };
  OZM_MARK_IMAGE.src = OZM_MARK_DATA;

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.prototype.slice.call((root || document).querySelectorAll(selector));
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const round2 = (n) => Math.round(n * 100) / 100;

  function snapPalletHeight(value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return PALLET_HEIGHT_PRESETS[1];
    let best = PALLET_HEIGHT_PRESETS[0];
    let bestDistance = Infinity;
    PALLET_HEIGHT_PRESETS.forEach((preset) => {
      const distance = Math.abs(preset - numeric);
      if (distance < bestDistance) {
        best = preset;
        bestDistance = distance;
      }
    });
    return best;
  }

  function palletTierCount(value) {
    return clamp(Math.round(snapPalletHeight(value) / PALLET_TIER_H), 1, PALLET_HEIGHT_PRESETS.length);
  }
  const pad = (n, len) => String(n).padStart(len, "0");
  const mod = (n, m) => ((n % m) + m) % m;
  const formatHeight = (n) => Number(n).toFixed(2);
  const formatKg = (n) => Math.round(n).toLocaleString("en-US");

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function uid(prefix, num, len) {
    return prefix + "-" + pad(num, len);
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
    }[ch]));
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function cellIndex(col, row) {
    return row * layout.cols + col;
  }

  function inBounds(col, row) {
    return col >= 0 && row >= 0 && col < layout.cols && row < layout.rows;
  }

  function cellKey(col, row) {
    return col + ":" + row;
  }

  function cellCenter(col, row) {
    const width = layout.cols * CELL;
    const depth = layout.rows * CELL;
    return {
      x: -width / 2 + CELL / 2 + col * CELL,
      z: -depth / 2 + CELL / 2 + row * CELL
    };
  }

  function floorAt(col, row) {
    if (!inBounds(col, row)) return "concrete";
    return layout.floors[cellIndex(col, row)] || "concrete";
  }

  function normalizeBinCode(value) {
    return String(value || "").trim().replace(/\s+/g, " ").slice(0, 16);
  }

  function floorBinsObject() {
    if (!layout) return {};
    if (!layout.floorBins || typeof layout.floorBins !== "object" || Array.isArray(layout.floorBins)) {
      layout.floorBins = {};
    }
    return layout.floorBins;
  }

  function floorBinCodesAt(col, row) {
    if (!layout || !inBounds(col, row)) return [];
    const bins = layout.floorBins;
    if (!bins || typeof bins !== "object") return [];
    const list = bins[cellKey(col, row)];
    return Array.isArray(list) ? list.filter((code) => typeof code === "string" && code) : [];
  }

  function floorBinLabelAt(col, row) {
    return floorBinCodesAt(col, row).join(" / ");
  }

  function floorBinCellsForCode(code) {
    const bins = floorBinsObject();
    const cells = [];
    Object.keys(bins).forEach((key) => {
      if (!Array.isArray(bins[key]) || !bins[key].includes(code)) return;
      const [col, row] = key.split(":").map(Number);
      if (Number.isInteger(col) && Number.isInteger(row)) cells.push({ col, row });
    });
    return cells;
  }

  function binSelectionIsConnected(cells) {
    if (!cells || cells.length <= 1) return true;
    const keys = new Set(cells.map((cell) => cellKey(cell.col, cell.row)));
    const queue = [cells[0]];
    const seen = new Set([cellKey(cells[0].col, cells[0].row)]);
    while (queue.length) {
      const cur = queue.shift();
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dc, dr]) => {
        const nc = cur.col + dc;
        const nr = cur.row + dr;
        const key = cellKey(nc, nr);
        if (!keys.has(key) || seen.has(key)) return;
        seen.add(key);
        queue.push({ col: nc, row: nr });
      });
    }
    return seen.size === keys.size;
  }

  function shelfSlotBayCell(obj, slot) {
    if (!obj || !slot) return { col: 0, row: 0 };
    return obj.orient === "v"
      ? { col: obj.col, row: obj.row + slot.bay }
      : { col: obj.col + slot.bay, row: obj.row };
  }

  function smallShelfSlotLocationRank(slot) {
    if (!slot) return -1;
    return SMALL_SHELF_LOCATION_ORDER.findIndex(([side, column, level]) =>
      slot.side === side && slot.column === column && slot.level === level
    );
  }

  function smallShelfSlotsInLocationOrder(shelf, bay) {
    if (!shelf || shelf.kind !== "smallShelf") return [];
    const slots = (Array.isArray(shelf.slots) ? shelf.slots : []).filter((slot) => slot.bay === bay);
    return SMALL_SHELF_LOCATION_ORDER.map(([side, column, level]) =>
      slots.find((slot) => slot.side === side && slot.column === column && slot.level === level)
    ).filter(Boolean);
  }

  function shelfSlotOccupied(slot) {
    return !!slot && slot.present !== false && !!(slot.itemLabel || slot.itemKey);
  }

  function smallShelfSlotLocationCode(shelf, bay, slot) {
    const rank = smallShelfSlotLocationRank(slot);
    if (rank < 0) return "";
    const cell = shelfSlotBayCell(shelf, { bay });
    return floorBinCodesAt(cell.col, cell.row)[rank] || "";
  }

  function slotFloorCell(obj, slot) {
    if (!obj || !slot) return null;
    if (obj.kind === "bigRack") return rackSlotBayCell(obj, slot);
    if (obj.kind === "smallShelf") return shelfSlotBayCell(obj, slot);
    return null;
  }

  function slotFloorBinLabel(obj, slot) {
    if (!obj || !slot) return "";
    if (obj.kind === "smallShelf") {
      return smallShelfSlotLocationCode(obj, slot.bay, slot);
    }
    // 大货架：一个地坪绑定多个码时，托盘位无法唯一确定库位码，暂显示全部。
    const cell = slotFloorCell(obj, slot);
    return cell ? floorBinLabelAt(cell.col, cell.row) : "";
  }
  function layerWeight(layer) {
    return Math.round(280 + layer.height * 94 + 25);
  }

  function cargoWeight(cargo) {
    return cargo.layers.reduce((sum, layer) => sum + layerWeight(layer), 0);
  }

  function layerUnitHeight(layer) {
    return PALLET_H + layer.height + 0.025;
  }

  function layerOffset(cargo, index) {
    let y = 0;
    for (let i = 0; i < index; i += 1) y += layerUnitHeight(cargo.layers[i]);
    return y;
  }

  function cargoHeight(cargo) {
    return cargo.layers.reduce((sum, layer) => sum + layerUnitHeight(layer), 0);
  }

  function normalizeCargoVariant(value) {
    return CARGO_VARIANTS[value] ? value : "standard";
  }

  function makeLayer(height, tags, variant) {
    return {
      id: uid("PLT", layout.nextPalletNo++, 4),
      height: snapPalletHeight(Number(height) || 1.35),
      tags: (tags || []).slice(0, MAX_TAGS),
      variant: normalizeCargoVariant(variant)
    };
  }

  function rackSlotId(objId, bay, level, side) {
    return objId + "-B" + (bay + 1) + "L" + (level + 1) + (side > 0 ? "F" : "B");
  }

  function shelfSlotId(objId, bay, level, side, column) {
    return objId + "-B" + (bay + 1) + "L" + (level + 1) + (side > 0 ? "F" : "B") + "C" + (column + 1);
  }

  function makeRackSlots(objId, length, width) {
    const slots = [];
    const depthCells = width === 1 ? 1 : 2;
    let seq = 0;
    for (let bay = 0; bay < length; bay += 1) {
      for (let level = 0; level < 2; level += 1) {
        (depthCells === 1 ? [1] : [-1, 1]).forEach((side) => {
          slots.push({
            id: rackSlotId(objId, bay, level, side),
            bay,
            level,
            side
          });
          seq += 1;
        });
      }
    }
    return slots;
  }

  function makeShelfSlots(objId, length) {
    const slots = [];
    let seq = 0;
    for (let bay = 0; bay < length; bay += 1) {
      for (let level = 0; level < 4; level += 1) {
        [-1, 1].forEach((side) => {
          [0, 1].forEach((column) => {
            slots.push({
              id: shelfSlotId(objId, bay, level, side, column),
              bay,
              level,
              side,
              column,
              present: true,
              height: round2(0.24 + (seq % 3) * 0.04),
              note: "",
              autoGenerated: false,
              itemKey: "",
              itemLabel: "",
              autoLocation: ""
            });
            seq += 1;
          });
        });
      }
    }
    return slots;
  }

  function slotHeightRangeFor(obj) {
    return obj && obj.kind === "bigRack" ? RACK_SLOT_HEIGHT : SHELF_SLOT_HEIGHT;
  }

  function refreshObjectSlots(obj) {
    if (!obj || (obj.kind !== "bigRack" && obj.kind !== "smallShelf")) return;
    const length = Math.max(1, Math.round(obj.length) || 1);
    const defaults = obj.kind === "bigRack"
      ? makeRackSlots(obj.id, length, obj.width)
      : makeShelfSlots(obj.id, length);
    const previous = new Map((Array.isArray(obj.slots) ? obj.slots : []).map((slot) => [slot.id, slot]));
    const range = slotHeightRangeFor(obj);
    obj.slots = defaults.map((slot) => {
      const old = previous.get(slot.id);
      if (obj.kind === "bigRack") return slot;
      // Newly lengthened shelf bays start empty instead of materialising
      // hundreds of boxes at once. Existing stock is preserved by slot id.
      if (!old) return { ...slot, present: false };
      return {
        ...slot,
        present: old.present !== false,
        height: clamp(Number(old.height) || slot.height, range.min, range.max),
        note: typeof old.note === "string" ? old.note.slice(0, SLOT_NOTE_MAX) : "",
        autoGenerated: old.autoGenerated === true,
        itemKey: typeof old.itemKey === "string" ? old.itemKey.slice(0, 64) : "",
        itemLabel: typeof old.itemLabel === "string" ? old.itemLabel.slice(0, 40) : "",
        autoLocation: typeof old.autoLocation === "string" ? old.autoLocation.slice(0, 32) : ""
      };
    });
  }

  function applyLoadedSlots(obj, rawSlots) {
    if (!Array.isArray(rawSlots)) return;
    const byId = new Map();
    rawSlots.forEach((raw) => {
      if (raw && typeof raw.id === "string") byId.set(raw.id, raw);
    });
    const range = slotHeightRangeFor(obj);
    obj.slots = obj.slots.map((slot) => {
      const raw = byId.get(slot.id);
      if (!raw) return slot;
      if (obj.kind === "bigRack") return slot;
      const present = raw.present !== undefined ? raw.present !== false : (raw.hasBox !== undefined ? raw.hasBox !== false : true);
      return {
        ...slot,
        present: !!present,
        height: clamp(Number(raw.height) || slot.height, range.min, range.max),
        note: typeof raw.note === "string" ? raw.note.slice(0, SLOT_NOTE_MAX) : "",
        autoGenerated: raw.autoGenerated === true,
        itemKey: typeof raw.itemKey === "string" ? raw.itemKey.slice(0, 64) : "",
        itemLabel: typeof raw.itemLabel === "string" ? raw.itemLabel.slice(0, 40) : "",
        autoLocation: typeof raw.autoLocation === "string" ? raw.autoLocation.slice(0, 32) : ""
      };
    });
  }

  function getObjectSlot(obj, slotId) {
    if (!obj || !Array.isArray(obj.slots)) return null;
    return obj.slots.find((slot) => slot.id === slotId) || null;
  }

  function getCargoAtRackSlot(rackId, slotId) {
    return layout.objects.find((obj) =>
      obj.kind === "cargo" &&
      obj.rackId === rackId &&
      obj.rackSlotId === slotId &&
      obj.layers &&
      obj.layers.length
    ) || null;
  }

  function getRackForCargo(cargo) {
    if (!cargo || !cargo.rackId) return null;
    return layout.objects.find((obj) => obj.id === cargo.rackId && obj.kind === "bigRack") || null;
  }

  function getRackSlotForCargo(cargo) {
    const rack = getRackForCargo(cargo);
    if (!rack) return null;
    return getObjectSlot(rack, cargo.rackSlotId);
  }

  function rackSlotBayCell(rack, slot) {
    if (!rack || !slot) return { col: 0, row: 0 };
    const width = rackWidthCells(rack);
    if (rack.orient === "h") {
      return {
        col: rack.start + slot.bay,
        row: width === 1 ? rack.line : (slot.side > 0 ? rack.line : rack.line - 1)
      };
    }
    return {
      col: width === 1 ? rack.line : (slot.side > 0 ? rack.line : rack.line - 1),
      row: rack.start + slot.bay
    };
  }

  function rackSlotWorldPlacement(rack, slot) {
    const group = allObjectGroups.get(rack.id);
    if (!group || !slot) return null;
    group.updateMatrixWorld(true);
    const lengthWorld = rack.length * CELL;
    const width = rackWidthCells(rack);
    const local = new THREE.Vector3(
      -lengthWorld / 2 + CELL * (slot.bay + 0.5),
      slot.level === 0 ? 0.02 : 2.5 + 0.05 + 0.01,
      width === 1 ? 0 : slot.side * CELL / 2
    );
    const world = group.localToWorld(local);
    let rotation = group.rotation.y;
    if (width === 2 && slot.side < 0) rotation += Math.PI;
    return { x: world.x, y: world.y, z: world.z, rotation };
  }

  function cargoLocationCell(cargo) {
    if (!cargo) return null;
    if (cargo.rackId) {
      const rack = getRackForCargo(cargo);
      const slot = getRackSlotForCargo(cargo);
      return rack && slot ? rackSlotBayCell(rack, slot) : null;
    }
    return { col: cargo.col, row: cargo.row };
  }

  function cargoLocationLabel(cargo) {
    if (!cargo) return "";
    const cell = cargoLocationCell(cargo);
    const codes = cell ? floorBinCodesAt(cell.col, cell.row) : [];
    // Prefer the exact per-SKU locations recorded by automatic loading. The
    // floor cell can have up to 16 bound codes; showing all of them would be
    // wrong for cargo that belongs to only one or two of those codes. A stored
    // code is only visible while it is still bound to this cargo's cell.
    const exact = [...new Set((Array.isArray(cargo.itemLines) ? cargo.itemLines : [])
      .map((line) => String(line && line.location || "").trim())
      .filter((code) => code && codes.includes(code)))];
    if (exact.length) return exact.join(" / ");
    if (cargo.autoBin && codes.includes(cargo.autoBin)) return cargo.autoBin;
    return "";
  }

  function cargoSkuLocations(cargo) {
    if (!cargo) return [];
    const cell = cargoLocationCell(cargo);
    const codes = cell ? floorBinCodesAt(cell.col, cell.row) : [];
    const lines = cargoItemLines(cargo);
    if (!lines.length) {
      return [{
        sku: "未登记 SKU",
        location: cargo.autoBin && codes.includes(cargo.autoBin) ? cargo.autoBin : "",
        spec: null
      }];
    }
    return lines.map((line, index) => {
      let location = String(line.location || line.binCode || line.bin || "").trim();
      if (!location && cargo.autoBin && codes.includes(cargo.autoBin)) location = cargo.autoBin;
      if (location && !codes.includes(location)) location = "";
      return {
        sku: String(line.sku || line.label || "未登记 SKU"),
        location,
        spec: skuSpecForLine(line)
      };
    });
  }

  const AUTO_LEVEL_LABELS = { lower: "下层", upper: "上层" };
  const AUTO_FILL_DEFAULT = "east";
  const AUTO_CARGO_TYPE_ALIASES = {
    standard: "standard",
    normal: "standard",
    "普通": "standard",
    cbt: "cbt",
    "CBT": "cbt",
    consumable: "consumable",
    "耗材": "consumable"
  };

  function normalizeAutoCargoType(value) {
    return AUTO_CARGO_TYPE_ALIASES[value] || "standard";
  }

  function autoTierHeight(tier) {
    return PALLET_HEIGHT_PRESETS[clamp(Math.round(Number(tier) || 2), 1, 4) - 1];
  }

  function parseSkuNumber(value) {
    if (typeof value === "number") return value;
    const match = String(value === undefined || value === null ? "" : value).replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
    return match ? Number(match[0]) : NaN;
  }

  function normalizeSkuSpec(source) {
    if (!source || typeof source !== "object") return null;
    let dimsRaw = source.dims || source.dimsMm || source.dimensions;
    let dims = null;
    if (Array.isArray(dimsRaw)) dims = dimsRaw.slice(0, 3);
    else if (typeof dimsRaw === "string") {
      const parts = dimsRaw.split(/[×xX*]/).map((part) => part.trim()).filter(Boolean);
      if (parts.length >= 3) dims = parts.slice(0, 3);
    } else if (dimsRaw && typeof dimsRaw === "object") {
      dims = [
        dimsRaw.length !== undefined ? dimsRaw.length : dimsRaw.l,
        dimsRaw.width !== undefined ? dimsRaw.width : dimsRaw.w,
        dimsRaw.height !== undefined ? dimsRaw.height : dimsRaw.h
      ];
    } else if (source.lengthMm !== undefined || source.length !== undefined) {
      dims = [source.lengthMm !== undefined ? source.lengthMm : source.length, source.widthMm !== undefined ? source.widthMm : source.width, source.heightMm !== undefined ? source.heightMm : source.height];
    }
    if (!dims || dims.length !== 3) return null;
    const values = dims.map(parseSkuNumber);
    const weight = parseSkuNumber(source.weightKg !== undefined ? source.weightKg : source.weight);
    if (!values.every((value) => Number.isFinite(value) && value > 0) || !Number.isFinite(weight) || weight <= 0) return null;
    return {
      dims: values.map((value) => Number(value.toFixed(1))),
      weight: Number(weight.toFixed(3))
    };
  }

  function skuSpecKey(value) {
    return String(value === undefined || value === null ? "" : value).trim().toUpperCase();
  }

  function readSkuSpecItems(input) {
    const map = new Map();
    const put = (sku, raw) => {
      const key = skuSpecKey(sku);
      if (!key) return;
      let spec = null;
      if (Array.isArray(raw)) spec = normalizeSkuSpec({ dims: raw.slice(0, 3), weightKg: raw[3] });
      else spec = normalizeSkuSpec(raw && typeof raw === "object" ? raw : null);
      if (spec) map.set(key, spec);
    };
    if (input && !Array.isArray(input) && Array.isArray(input.records)) {
      input.records.forEach((entry) => {
        if (!entry || typeof entry !== "object") return;
        put(entry.sku !== undefined ? entry.sku : entry.SKU, entry);
      });
      return map;
    }
    if (Array.isArray(input)) {
      input.forEach((entry) => {
        if (!entry || typeof entry !== "object") return;
        put(entry.sku !== undefined ? entry.sku : entry.SKU, entry);
      });
    } else if (input && typeof input === "object") {
      Object.keys(input).forEach((sku) => put(sku, input[sku]));
    }
    return map;
  }

  function rebuildSkuSpecLookup() {
    skuSpecLookup = new Map(skuSpecBuiltin);
    skuSpecOverrides.forEach((spec, key) => skuSpecLookup.set(key, spec));
  }

  function loadSkuSpecRegistry() {
    // The previous full WMS overlay is obsolete after pruning to active SKUs.
    try { sessionMemory.removeItem("pixelDepotSkuSpecs.v1"); } catch (error) { /* ignore */ }
    const payload = window.OZM_PROJECT_SKU_SPECS && typeof window.OZM_PROJECT_SKU_SPECS === "object"
      ? window.OZM_PROJECT_SKU_SPECS
      : {};
    skuSpecBuiltinMeta = {
      version: String(payload.version || ""),
      source: String(payload.source || ""),
      updatedAt: String(payload.updatedAt || "")
    };
    skuSpecBuiltin = readSkuSpecItems(payload.items);
    skuSpecOverrides = new Map();
    try {
      const raw = sessionMemory.getItem(SKU_SPEC_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        skuSpecOverrides = readSkuSpecItems(saved && saved.items ? saved.items : saved);
      }
    } catch (error) {
      skuSpecOverrides = new Map();
    }
    rebuildSkuSpecLookup();
  }

  function persistSkuSpecOverrides() {
    const items = {};
    [...skuSpecOverrides.keys()].sort().forEach((key) => {
      const spec = skuSpecOverrides.get(key);
      items[key] = [spec.dims[0], spec.dims[1], spec.dims[2], spec.weight];
    });
    try {
      sessionMemory.setItem(SKU_SPEC_STORAGE_KEY, JSON.stringify({
        schema: 1,
        updatedAt: new Date().toISOString(),
        items
      }));
      return true;
    } catch (error) {
      return false;
    }
  }

  function findSkuRecord(records, sku) {
    const key = skuSpecKey(sku);
    if (!key) return null;
    const direct = records.get(key);
    if (direct) return direct;
    for (const part of key.split(/[\/|,，;；]+/)) {
      const record = records.get(part.trim());
      if (record) return record;
    }
    return null;
  }

  function getSkuSpec(sku) {
    const spec = findSkuRecord(skuSpecLookup, sku);
    return spec ? { dims: spec.dims.slice(), weight: spec.weight } : null;
  }

  function skuSpecForLine(line) {
    const sku = line?.sku || line?.label;
    const master = findSkuRecord(snapshotSkuRecords, sku);
    const embedded = normalizeSkuSpec(line) || getSkuSpec(sku);
    return {
      dims: master?.dimsMm ?? embedded?.dims ?? null,
      weight: master?.weightKg ?? embedded?.weight ?? null
    };
  }

  function skuSpecCoverage() {
    const skus = new Set();
    if (layout && Array.isArray(layout.objects)) {
      layout.objects.forEach((obj) => {
        if (obj.kind !== "cargo") return;
        (Array.isArray(obj.itemLines) ? obj.itemLines : []).forEach((line) => {
          const sku = String(line && (line.sku || line.label) || "").trim();
          if (sku) skus.add(sku);
        });
      });
    }
    let covered = 0;
    skus.forEach((sku) => { if (getSkuSpec(sku)) covered += 1; });
    return { covered, total: skus.size, missing: Math.max(0, skus.size - covered) };
  }

  function skuSpecCountLabel(value) {
    return Number(value || 0).toLocaleString("zh-CN");
  }

  function setSkuSpecStatus(text, tone) {
    if (!dom.skuSpecStatus) return;
    dom.skuSpecStatus.textContent = text;
    dom.skuSpecStatus.classList.remove("is-ok", "is-error");
    if (tone === "ok") dom.skuSpecStatus.classList.add("is-ok");
    if (tone === "error") dom.skuSpecStatus.classList.add("is-error");
  }

  function refreshSkuSpecDialog() {
    if (!dom.skuSpecDialog) return;
    const coverage = skuSpecCoverage();
    if (dom.skuSpecBuiltinCount) dom.skuSpecBuiltinCount.textContent = skuSpecCountLabel(skuSpecBuiltin.size);
    if (dom.skuSpecTotalCount) dom.skuSpecTotalCount.textContent = skuSpecCountLabel(skuSpecLookup.size);
    if (dom.skuSpecOverrideCount) dom.skuSpecOverrideCount.textContent = skuSpecCountLabel(skuSpecOverrides.size);
    if (dom.skuSpecCoverageCount) dom.skuSpecCoverageCount.textContent = coverage.covered + " / " + coverage.total;
    if (dom.skuSpecEndpointInput && !dom.skuSpecEndpointInput.value) {
      let endpoint = "";
      try { endpoint = sessionMemory.getItem(SKU_SPEC_ENDPOINT_KEY) || ""; } catch (error) { endpoint = ""; }
      dom.skuSpecEndpointInput.value = endpoint || String(window.OZM_SKU_SPECS_ENDPOINT || "").trim();
    }
  }

  function snapshotSkuSpecs() {
    const items = {};
    [...skuSpecLookup.keys()].sort().forEach((key) => {
      const spec = skuSpecLookup.get(key);
      items[key] = [spec.dims[0], spec.dims[1], spec.dims[2], spec.weight];
    });
    return {
      schema: 1,
      version: skuSpecBuiltinMeta.version || "local",
      source: skuSpecBuiltinMeta.source || "local",
      updatedAt: new Date().toISOString(),
      units: { dims: "mm", weight: "kg" },
      items
    };
  }

  function notifySkuSpecsUpdated(detail) {
    refreshSkuSpecDialog();
    if (mode === "operation" && layout) renderOperationUI();
    try {
      window.dispatchEvent(new CustomEvent("ozm:sku-specs-updated", { detail: detail || {} }));
    } catch (error) {
      // ignore
    }
  }

  function mergeSkuSpecPayload(payload, options) {
    const opts = options || {};
    const source = opts.source || "update";
    const incoming = readSkuSpecItems(payload && payload.items !== undefined ? payload.items : payload);
    let added = 0;
    let updated = 0;
    incoming.forEach((spec, key) => {
      if (skuSpecOverrides.has(key)) updated += 1;
      else added += 1;
      skuSpecOverrides.set(key, spec);
    });
    if (incoming.size) {
      persistSkuSpecOverrides();
      rebuildSkuSpecLookup();
      notifySkuSpecsUpdated({ source, received: incoming.size, added, updated, total: skuSpecLookup.size });
    }
    return { received: incoming.size, added, updated, total: skuSpecLookup.size, source };
  }

  function clearSkuSpecOverrides() {
    skuSpecOverrides = new Map();
    try { sessionMemory.removeItem(SKU_SPEC_STORAGE_KEY); } catch (error) { /* ignore */ }
    rebuildSkuSpecLookup();
    notifySkuSpecsUpdated({ source: "reset", received: 0, added: 0, updated: 0, total: skuSpecLookup.size });
    return skuSpecLookup.size;
  }

  function downloadSkuSpecs() {
    const payload = snapshotSkuSpecs();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    anchor.href = url;
    anchor.download = "sku-specs-" + stamp + ".json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function convertSkuLengthToMm(value, unit) {
    const number = parseSkuNumber(value);
    if (!Number.isFinite(number)) return NaN;
    const label = String(unit || "").toLowerCase();
    if (label.includes("mm") || label.includes("毫米")) return number;
    if (label.includes("cm") || label.includes("厘米")) return number * 10;
    if (label.includes("inch") || label.includes(" in") || label.includes("英寸")) return number * 25.4;
    if (label.includes("m") || label.includes("米")) return number * 1000;
    return number;
  }

  function convertSkuWeightToKg(value, unit) {
    const number = parseSkuNumber(value);
    if (!Number.isFinite(number)) return NaN;
    const label = String(unit || "").toLowerCase();
    if (label.includes("kg") || label.includes("千克") || label.includes("公斤")) return number;
    if (label.includes("g") || label.includes("克")) return number / 1000;
    if (label.includes("lb") || label.includes("磅")) return number * 0.45359237;
    return number;
  }

  async function parseSkuSpecWorkbook(file) {
    if (!file) throw new Error("没有选择 SKU Excel。");
    const buffer = await file.arrayBuffer();
    const zip = await xlsxReadZip(buffer);
    const sheetName = [...zip.entries.keys()].find((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name));
    if (!sheetName) throw new Error("Excel 中没有工作表。");
    const [sheetXml, sharedXml] = await Promise.all([
      zip.read(sheetName),
      zip.read("xl/sharedStrings.xml")
    ]);
    const parser = new DOMParser();
    const sharedStrings = [];
    if (sharedXml) {
      const sharedDoc = parser.parseFromString(sharedXml, "application/xml");
      [...sharedDoc.getElementsByTagNameNS("*", "si")].forEach((si) => {
        sharedStrings.push([...si.getElementsByTagNameNS("*", "t")].map((node) => node.textContent || "").join(""));
      });
    }
    const sheetDoc = parser.parseFromString(sheetXml, "application/xml");
    const rowNodes = [...sheetDoc.getElementsByTagNameNS("*", "row")];
    if (!rowNodes.length) throw new Error("Excel 工作表为空。");
    let headerRow = -1;
    let headers = [];
    for (let i = 0; i < Math.min(rowNodes.length, 20); i += 1) {
      const cells = [...rowNodes[i].getElementsByTagNameNS("*", "c")];
      const values = cells.map((cell) => xlsxCellText(cell, sharedStrings));
      const keys = values.map(xlsxHeaderKey);
      const hasSku = keys.some((key) => key.includes("sku"));
      const hasDims = keys.some((key) => key.includes("length") || key.includes("长") || key.includes("尺寸"));
      if (hasSku && hasDims) {
        headerRow = i;
        headers = values;
        break;
      }
    }
    if (headerRow < 0) throw new Error("找不到 SKU 或尺寸列。");
    const find = (predicate) => headers.findIndex((header) => predicate(xlsxHeaderKey(header)));
    const indexes = {
      sku: find((key) => key.includes("sku")),
      wmsLength: find((key) => key.includes("wms") && (key.includes("length") || key.includes("长"))),
      wmsWidth: find((key) => key.includes("wms") && (key.includes("width") || key.includes("宽"))),
      wmsHeight: find((key) => key.includes("wms") && (key.includes("height") || key.includes("高"))),
      wmsWeight: find((key) => key.includes("wms") && (key.includes("weight") || key.includes("重量"))),
      omsLength: find((key) => key.includes("oms") && (key.includes("length") || key.includes("长"))),
      omsWidth: find((key) => key.includes("oms") && (key.includes("width") || key.includes("宽"))),
      omsHeight: find((key) => key.includes("oms") && (key.includes("height") || key.includes("高"))),
      omsWeight: find((key) => key.includes("oms") && (key.includes("weight") || key.includes("重量"))),
      wmsSizeUnit: find((key) => key.includes("wms") && (key.includes("size unit") || key.includes("尺寸单位"))),
      omsSizeUnit: find((key) => !key.includes("wms") && (key.includes("size unit") || key.includes("尺寸单位"))),
      sizeUnit: find((key) => key.includes("size unit") || key.includes("尺寸单位")),
      weightUnit: find((key) => key.includes("weight unit") || key.includes("重量单位"))
    };
    if (indexes.sku < 0) throw new Error("Excel 缺少 SKU 列。");
    const records = [];
    let skipped = 0;
    for (let i = headerRow + 1; i < rowNodes.length; i += 1) {
      const cells = [...rowNodes[i].getElementsByTagNameNS("*", "c")];
      const values = [];
      cells.forEach((cell) => {
        const col = xlsxColumnIndex(cell.getAttribute("r"));
        if (col >= 0) values[col] = xlsxCellText(cell, sharedStrings);
      });
      const sku = String(values[indexes.sku] || "").trim();
      if (!sku) { skipped += 1; continue; }
      const wmsDims = [values[indexes.wmsLength], values[indexes.wmsWidth], values[indexes.wmsHeight]];
      const omsDims = [values[indexes.omsLength], values[indexes.omsWidth], values[indexes.omsHeight]];
      const wmsWeight = values[indexes.wmsWeight];
      const omsWeight = values[indexes.omsWeight];
      const useWms = wmsDims.every((value) => Number.isFinite(parseSkuNumber(value))) && Number.isFinite(parseSkuNumber(wmsWeight));
      const dims = useWms ? wmsDims : omsDims;
      const rawWeight = useWms ? wmsWeight : omsWeight;
      const sizeUnit = values[useWms ? (indexes.wmsSizeUnit >= 0 ? indexes.wmsSizeUnit : indexes.sizeUnit) : (indexes.omsSizeUnit >= 0 ? indexes.omsSizeUnit : indexes.sizeUnit)];
      const weightUnit = values[indexes.weightUnit];
      const mm = dims.map((value) => convertSkuLengthToMm(value, sizeUnit));
      const kg = convertSkuWeightToKg(rawWeight, weightUnit);
      if (!mm.every((value) => Number.isFinite(value) && value > 0) || !Number.isFinite(kg) || kg <= 0) {
        skipped += 1;
        continue;
      }
      records.push({ sku, dims: mm, weightKg: kg });
    }
    if (!records.length) throw new Error("Excel 中没有可用的 SKU 规格行。");
    return { records, skipped, headers };
  }

  async function syncSkuSpecsFromUrl(url) {
    const response = await fetch(url, { cache: "no-store", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("接口返回 HTTP " + response.status);
    const payload = await response.json();
    return mergeSkuSpecPayload(payload, { source: "endpoint:" + url });
  }

  function installSkuSpecApi() {
    const api = {
      get: (sku) => {
        const spec = getSkuSpec(sku);
        return spec ? { dims: spec.dims.slice(), weightKg: spec.weight } : null;
      },
      has: (sku) => !!getSkuSpec(sku),
      count: () => skuSpecLookup.size,
      coverage: () => skuSpecCoverage(),
      upsert: (payload) => mergeSkuSpecPayload(payload, { source: "api" }),
      reset: () => clearSkuSpecOverrides(),
      snapshot: () => snapshotSkuSpecs(),
      sync: (url) => syncSkuSpecsFromUrl(url),
      importWorkbook: async (file) => {
        const parsed = await parseSkuSpecWorkbook(file);
        return mergeSkuSpecPayload({ records: parsed.records }, { source: "api-workbook" });
      }
    };
    window.OZM_SKU_SPECS = Object.freeze(api);
  }

  function openSkuSpecDialog() {
    refreshSkuSpecDialog();
    const coverage = skuSpecCoverage();
    setSkuSpecStatus(
      "内置 " + skuSpecCountLabel(skuSpecBuiltin.size) + " 条，当前可用 " +
      skuSpecCountLabel(skuSpecLookup.size) + " 条；当前布局覆盖 " +
      coverage.covered + " / " + coverage.total + " 个 SKU。",
      coverage.total && coverage.covered === coverage.total ? "ok" : ""
    );
    openDialog(dom.skuSpecDialog);
  }

  async function importSkuSpecExcel(file) {
    if (!file) return;
    setSkuSpecStatus("正在读取 " + file.name + " …", "");
    try {
      const parsed = await parseSkuSpecWorkbook(file);
      const stats = mergeSkuSpecPayload({ records: parsed.records }, { source: file.name });
      refreshSkuSpecDialog();
      setSkuSpecStatus(
        "已导入 " + skuSpecCountLabel(stats.received) + " 条 SKU 规格（新增 " +
        stats.added + " / 覆盖 " + stats.updated + "）；当前可用 " +
        skuSpecCountLabel(stats.total) + " 条。", "ok"
      );
      showToast("SKU 规格已更新：" + stats.received + " 条。", "success", "SKU");
    } catch (error) {
      setSkuSpecStatus("SKU Excel 读取失败：" + error.message, "error");
    } finally {
      dom.skuSpecExcelFile.value = "";
    }
  }

  async function importSkuSpecJson(file) {
    if (!file) return;
    setSkuSpecStatus("正在读取 " + file.name + " …", "");
    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      const stats = mergeSkuSpecPayload(payload, { source: file.name });
      if (!stats.received) throw new Error("没有有效的 SKU 规格记录。");
      refreshSkuSpecDialog();
      setSkuSpecStatus(
        "已导入 JSON：" + stats.received + " 条（新增 " + stats.added +
        " / 覆盖 " + stats.updated + "）。", "ok"
      );
      showToast("SKU 规格 JSON 已更新。", "success", "SKU");
    } catch (error) {
      setSkuSpecStatus("JSON 导入失败：" + error.message, "error");
    } finally {
      dom.skuSpecJsonFile.value = "";
    }
  }

  async function syncSkuSpecsFromDialog() {
    const url = String(dom.skuSpecEndpointInput.value || "").trim();
    if (!url) {
      setSkuSpecStatus("请先填写规格 JSON 接口地址。", "error");
      return;
    }
    setSkuSpecStatus("正在从接口同步 …", "");
    try {
      sessionMemory.setItem(SKU_SPEC_ENDPOINT_KEY, url);
    } catch (error) {
      // ignore
    }
    try {
      const stats = await syncSkuSpecsFromUrl(url);
      if (!stats.received) throw new Error("接口没有返回有效记录。");
      refreshSkuSpecDialog();
      setSkuSpecStatus(
        "接口同步完成：" + skuSpecCountLabel(stats.received) + " 条（新增 " +
        stats.added + " / 覆盖 " + stats.updated + "）。", "ok"
      );
      showToast("SKU 规格接口已同步。", "success", "↻");
    } catch (error) {
      setSkuSpecStatus("接口同步失败：" + error.message, "error");
    }
  }

  function resetSkuSpecOverrides() {
    const total = clearSkuSpecOverrides();
    refreshSkuSpecDialog();
    setSkuSpecStatus("已清除本机增量，恢复内置目录（" + skuSpecCountLabel(total) + " 条）。", "ok");
    showToast("已恢复内置 SKU 规格。", "success", "↺");
  }

  function installInventoryApi() {
    const pallet = Object.freeze({
      lengthMm: 1219,
      widthMm: 1016,
      fullHeightMm: 1800,
      areaM2: 1.219 * 1.016,
      fullVolumeM3: 1.219 * 1.016 * 1.8
    });
    window.OZM_INVENTORY = Object.freeze({
      get version() { return dataWorkspace.active ? "imported-excel" : "unloaded"; },
      pallet,
      getSku: (sku, customerCode) => {
        const rawSku = String(sku || "").trim();
        const code = String(customerCode || "").trim().toUpperCase();
        if (dataWorkspace.active) {
          let master = dataWorkspace.skuMaster.get(rawSku.toUpperCase() + "|" + code);
          if (!master) {
            master = [...dataWorkspace.skuMaster.values()].find((record) =>
              String(record.sku || "").toUpperCase() === rawSku.toUpperCase());
          }
          return master ? JSON.parse(JSON.stringify(master)) : null;
        }
        const data = inventoryDataset();
        if (!data) return null;
        let master = data.master[rawSku.toUpperCase() + "|" + code];
        if (!master) {
          const list = inventorySkuIndex(data)[rawSku.toUpperCase()];
          master = list && list[0];
        }
        return master ? JSON.parse(JSON.stringify(master)) : null;
      },
      rowsForSku: (sku) => {
        const needle = String(sku || "").trim().toUpperCase();
        if (dataWorkspace.active) {
          return dataWorkspace.inventoryRows.filter((row) => String(row.sku || "").toUpperCase() === needle);
        }
        const data = inventoryDataset();
        return data ? (data.rows || []).filter((row) => String(row.sku || "").toUpperCase() === needle) : [];
      },
      counts: () => ({
        locations: currentLocationCodes().length,
        skuRecords: dataWorkspace.skuMaster.size,
        stockRows: dataWorkspace.stockRows.length,
        inventoryRows: dataWorkspace.inventoryRows.length
      }),
      applyVolume: () => applyInventoryVolume()
    });
  }

  function sanitizeItemLines(rawLines, fallbackVariant) {
    if (!Array.isArray(rawLines)) return [];
    const seen = new Set();
    const lines = [];
    rawLines.slice(0, 32).forEach((raw) => {
      if (!raw || typeof raw !== "object") return;
      const key = typeof raw.key === "string" && raw.key.trim()
        ? raw.key.trim().slice(0, 64)
        : (typeof raw.sku === "string" && raw.sku.trim()
          ? "SKU:" + raw.sku.trim().slice(0, 40)
          : "");
      if (!key || seen.has(key)) return;
      seen.add(key);
      const kind = raw.kind === "special" ? "special" : "normal";
      const cargoType = normalizeAutoCargoType(raw.cargoType || fallbackVariant);
      const sku = kind === "normal" && typeof raw.sku === "string" ? raw.sku.trim().slice(0, 40) : "";
      const spec = normalizeSkuSpec(raw);
      lines.push({
        key,
        kind,
        sku,
        cargoType,
        label: String(raw.label || raw.sku || (kind === "special" ? CARGO_VARIANTS[cargoType].label : "SKU")).slice(0, 40),
        location: String(raw.location || raw.binCode || raw.bin || "").slice(0, 32),
        dims: spec ? spec.dims : null,
        weightKg: spec ? spec.weight : null,
        qty: Math.max(0, Math.round(Number(raw.qty) || 0)),
        heightTier: clamp(Math.round(Number(raw.heightTier) || 2), 1, 4)
      });
    });
    return lines;
  }

  function cargoItemLines(cargo) {
    return cargo && Array.isArray(cargo.itemLines) ? cargo.itemLines : [];
  }

  function cargoItemLabels(cargo) {
    return cargoItemLines(cargo).map((line) => line.label).filter(Boolean);
  }

  // Temporary resolver boundary. The eventual SKU/qty -> pallet-count/tier
  // algorithm can replace the body of this function without changing the
  // placement engine. Today qty/palletCount are interpreted as pallets and
  // heightTier defaults to the second (0.90m) bucket.
  function resolvePalletPlan(stock, item, target) {
    const numericCount = Number(stock && stock.palletCount !== undefined ? stock.palletCount : stock && stock.qty);
    const palletCount = Math.max(0, Math.round(Number.isFinite(numericCount) ? numericCount : 0));
    const rawTier = stock && stock.heightTier !== undefined ? stock.heightTier : (item && item.heightTier);
    const heightTier = clamp(Math.round(Number(rawTier) || 2), 1, 4);
    const height = autoTierHeight(heightTier);
    const pallets = Array.from({ length: palletCount }, () => ({
      heightTier,
      height,
      qty: 1
    }));
    return {
      palletCount,
      heightTier,
      height,
      pallets,
      mergedPallet: {
        heightTier,
        height,
        itemLines: []
      }
    };
  }

  function makeCargoObject(col, row, layers, rotation, variant) {
    const cargoVariant = normalizeCargoVariant(variant);
    const sourceLayers = layers && layers.length ? layers : [makeLayer(1.3, [], cargoVariant)];
    const normalizedLayers = sourceLayers.map((layer) => ({
      ...layer,
      variant: normalizeCargoVariant(layer.variant || cargoVariant)
    }));
    return {
      id: uid("STK", layout.nextCargoNo++, 3),
      kind: "cargo",
      col,
      row,
      rotation: rotation || 0,
      variant: cargoVariant,
      layers: normalizedLayers
    };
  }

  function makeFurniture(kind, col, row, rotation, options) {
    const opts = options || {};
    const obj = {
      id: uid("OBJ", layout.nextObjectNo++, 3),
      kind,
      col,
      row,
      rotation: rotation || 0
    };
    if (opts.variant) obj.variant = opts.variant;
    if (opts.assetKey) obj.assetKey = opts.assetKey;
    if (kind === "desk" || kind === "restTable") obj.width = clamp(Math.round(Number(opts.width) || (kind === "desk" ? 2 : 1)), 1, 4);
    if (kind === "container") {
      obj.width = clamp(Math.round(Number(opts.width) || 3), 2, 4);
      obj.depth = clamp(Math.round(Number(opts.depth) || 2), 1, 3);
    }
    if (kind === "stretchWrapper" || kind === "monitorRoom" || kind === "seedWall" || kind === "pantryCounter") {
      const dims = newModelDimensions({ kind });
      obj.width = dims.width;
      obj.depth = dims.depth;
    }
    if (kind === "consumable" || kind === "gaylord") {
      obj.width = clamp(Math.round(Number(opts.width) || 1), 1, 20);
      obj.depth = clamp(Math.round(Number(opts.depth) || 1), 1, 20);
      obj.variant = kind === "consumable" ? normalizeConsumableType(opts.variant) : normalizeGaylordTheme(opts.theme || opts.variant);
    }
    if (kind === "cabinet") {
      obj.width = 2;
      obj.depth = 4;
      obj.variant = opts.variant === "fire" ? "fire" : "electrical";
    }
    return obj;
  }

  function makeBrandObject(candidate) {
    const product = brandProductConfig(candidate.brandProduct);
    const size = BRAND_SIZE_LABELS[candidate.size] ? candidate.size : "1x3";
    const mount = product.mounts.includes(candidate.mount) ? candidate.mount : product.defaultMount;
    const obj = {
      id: uid("OBJ", layout.nextObjectNo++, 3),
      kind: "brand",
      brandProduct: product.key,
      size,
      mount,
      rotation: Number(candidate.rotation) || 0
    };
    if (candidate.variant) obj.variant = candidate.variant;
    if (candidate.assetKey) obj.assetKey = candidate.assetKey;
    if (product.key === "poster" && candidate.panelStyle === "board") obj.panelStyle = "board";
    if (mount === "wall" && obj.panelStyle !== "board") {
      obj.wall = candidate.wall === "left" ? "left" : "back";
      obj.u = clamp(Number(candidate.u) || 0.5, 0, 1);
      obj.y = Number(candidate.y) || 2.2;
    } else {
      obj.col = Number(candidate.col) || 0;
      obj.row = Number(candidate.row) || 0;
    }
    return obj;
  }

  function makeBigRack(line, start, length, orient, width) {
    const id = uid("OBJ", layout.nextObjectNo++, 3);
    const rackWidth = width === 1 ? 1 : 2;
    return {
      id,
      kind: "bigRack",
      line,
      start,
      length,
      orient: orient || "h",
      width: rackWidth,
      slots: makeRackSlots(id, length, rackWidth)
    };
  }

  function makeSmallShelf(col, row, length, orient) {
    const id = uid("OBJ", layout.nextObjectNo++, 3);
    return {
      id,
      kind: "smallShelf",
      col,
      row,
      length,
      orient: orient || "h",
      slots: makeShelfSlots(id, length)
    };
  }

  function rackWidthCells(obj) {
    return obj && obj.width === 1 ? 1 : 2;
  }

  // Footprints are always expressed in whole cells.
  function furnitureWidthCells(obj) {
    const fallback = obj && obj.kind === "desk" ? 2 : 1;
    return clamp(Math.round(Number(obj && obj.width) || fallback), 1, 4);
  }

  function containerWidthCells(obj) {
    return clamp(Math.round(Number(obj && obj.width) || 3), 2, 4);
  }

  function containerDepthCells(obj) {
    return clamp(Math.round(Number(obj && obj.depth) || 2), 1, 3);
  }

  function cabinetWidthCells() {
    return 2;
  }

  function cabinetDepthCells() {
    return 4;
  }

  function objectFootprint(obj) {
    if (!obj) return [];
    if (obj.kind === "brand") return brandFootprintCells(obj);
    if (obj.kind === "bigRack") {
      const cells = [];
      const depthCells = rackWidthCells(obj);
      for (let i = 0; i < obj.length; i += 1) {
        if (obj.orient === "h") {
          const col = obj.start + i;
          if (depthCells === 1) cells.push({ col, row: obj.line });
          else {
            cells.push({ col, row: obj.line - 1 });
            cells.push({ col, row: obj.line });
          }
        } else {
          const row = obj.start + i;
          if (depthCells === 1) cells.push({ col: obj.line, row });
          else {
            cells.push({ col: obj.line - 1, row });
            cells.push({ col: obj.line, row });
          }
        }
      }
      return cells;
    }
    if (obj.kind === "smallShelf") {
      const cells = [];
      for (let i = 0; i < obj.length; i += 1) {
        cells.push({
          col: obj.orient === "v" ? obj.col : obj.col + i,
          row: obj.orient === "v" ? obj.row + i : obj.row
        });
      }
      return cells;
    }
    if (["stretchWrapper", "monitorRoom", "seedWall", "pantryCounter", "consumable", "gaylord"].includes(obj.kind)) {
      return newModelFootprint(obj);
    }
    if (obj.kind === "container" || obj.kind === "cabinet") {
      const width = obj.kind === "cabinet" ? cabinetWidthCells() : containerWidthCells(obj);
      const depth = obj.kind === "cabinet" ? cabinetDepthCells() : containerDepthCells(obj);
      const turn = mod(Math.round((obj.rotation || 0) / (Math.PI / 2)), 4);
      const cells = [];
      for (let i = 0; i < width; i += 1) {
        for (let j = 0; j < depth; j += 1) {
          cells.push(turn % 2 === 0
            ? { col: obj.col + i, row: obj.row + j }
            : { col: obj.col + j, row: obj.row + i });
        }
      }
      return cells;
    }
    if (obj.kind === "desk" || obj.kind === "restTable") {
      const width = furnitureWidthCells(obj);
      const turn = mod(Math.round((obj.rotation || 0) / (Math.PI / 2)), 4);
      const cells = [];
      for (let i = 0; i < width; i += 1) {
        cells.push(turn % 2 === 0
          ? { col: obj.col + i, row: obj.row }
          : { col: obj.col, row: obj.row + i });
      }
      return cells;
    }
    if (obj.kind === "cargo" && obj.rackId) return [];
    return [{ col: obj.col, row: obj.row }];
  }

  function objectInsideGrid(obj) {
    if (obj.kind === "brand" && obj.mount === "wall") return true;
    if (obj.kind === "bigRack") {
      // Width 2 straddles a boundary; width 1 sits in the cell after the
      // boundary, which keeps width changes lossless for the front row.
      const minLine = rackWidthCells(obj) === 1 ? 0 : 1;
      if (obj.orient === "h") {
        return obj.start >= 0 && obj.start + obj.length <= layout.cols && obj.line >= minLine && obj.line < layout.rows;
      }
      return obj.start >= 0 && obj.start + obj.length <= layout.rows && obj.line >= minLine && obj.line < layout.cols;
    }
    const cells = objectFootprint(obj);
    return cells.length > 0 && cells.every((c) => inBounds(c.col, c.row));
  }

  function occupancyMap(ignoreCargoId) {
    const map = new Map();
    layout.objects.forEach((obj) => {
      if (obj.id === ignoreCargoId) return;
      if (obj.kind === "cargo" && (!obj.layers || !obj.layers.length)) return;
      if (obj.kind === "cargo" && obj.rackId) return;
      objectFootprint(obj).forEach((cell) => map.set(cellKey(cell.col, cell.row), obj));
    });
    return map;
  }

  function getCargo(id) {
    return layout.objects.find((obj) => obj.id === id && obj.kind === "cargo") || null;
  }

  function getObject(id) {
    return layout.objects.find((obj) => obj.id === id) || null;
  }

  function getSelectedCargo() {
    return getCargo(selected.cargoId);
  }

  function getSelectedLayer() {
    const cargo = getSelectedCargo();
    if (!cargo) return null;
    return cargo.layers.find((layer) => layer.id === selected.layerId) || null;
  }

  function normaliseRotation(rotation) {
    return mod(Math.round((rotation || 0) / (Math.PI / 2)), 4) * (Math.PI / 2);
  }

  function canPlace(obj) {
    if (!obj) return false;
    if (obj.kind === "brand" && obj.mount === "wall") return canPlaceBrandWall(obj);
    if (!objectInsideGrid(obj)) return false;
    const cells = objectFootprint(obj);
    if (!cells.length) return false;
    const occupied = new Set();
    layout.objects.forEach((other) => {
      if (other.id === obj.id) return;
      if (other.kind === "cargo" && (!other.layers || !other.layers.length)) return;
      objectFootprint(other).forEach((c) => occupied.add(cellKey(c.col, c.row)));
    });
    return cells.every((c) => !occupied.has(cellKey(c.col, c.row)));
  }


  function rackCargoAbsorptionPlan(candidate) {
    if (!candidate || candidate.kind !== "bigRack") return null;
    if (!objectInsideGrid(candidate)) return { valid: false, reason: "bounds", entries: [], blockers: [] };
    const footprint = objectFootprint(candidate);
    const footprintKeys = new Set(footprint.map((cell) => cellKey(cell.col, cell.row)));
    const width = rackWidthCells(candidate);
    const entries = [];
    const blockers = [];
    const cargoCells = new Set();
    layout.objects.forEach((other) => {
      if (other.id === candidate.id) return;
      if (other.kind === "cargo" && (!other.layers || !other.layers.length)) return;
      const otherCells = objectFootprint(other);
      if (!otherCells.some((cell) => footprintKeys.has(cellKey(cell.col, cell.row)))) return;
      if (other.kind !== "cargo" || other.rackId) {
        blockers.push(other);
        return;
      }
      if (other.layers.length > 2) {
        blockers.push(other);
        return;
      }
      const cargoKey = cellKey(other.col, other.row);
      if (cargoCells.has(cargoKey)) {
        blockers.push(other);
        return;
      }
      let bay;
      let side;
      if (candidate.orient === "h") {
        bay = other.col - candidate.start;
        side = width === 1 ? 1 : (other.row === candidate.line ? 1 : -1);
      } else {
        bay = other.row - candidate.start;
        side = width === 1 ? 1 : (other.col === candidate.line ? 1 : -1);
      }
      if (bay < 0 || bay >= candidate.length) {
        blockers.push(other);
        return;
      }
      cargoCells.add(cargoKey);
      entries.push({ cargo: other, bay, side, layerCount: other.layers.length });
    });
    const reason = blockers.some((obj) => obj.kind === "cargo" && !obj.rackId && obj.layers && obj.layers.length > 2)
      ? "stackedCargo"
      : "object";
    return { valid: blockers.length === 0, reason, entries, blockers };
  }

  function absorbRackCargo(rack, plan) {
    if (!rack || !plan || !plan.valid || !plan.entries.length) return 0;
    let moved = 0;
    plan.entries.forEach((entry) => {
      const cargo = entry.cargo;
      if (!cargo || !cargo.layers || !cargo.layers.length) return;
      const snapshot = JSON.parse(JSON.stringify(cargo));
      const layer0 = cargo.layers[0];
      const layer1 = cargo.layers[1] || null;
      const assign = (obj, layer, level) => {
        obj.layers = [layer];
        obj.rackId = rack.id;
        obj.rackSlotId = rackSlotId(rack.id, entry.bay, level, entry.side);
        if (cargo.autoGenerated) {
          obj.autoTarget = "bigRack";
          obj.autoLevel = level === 1 ? "upper" : "lower";
        }
        obj.col = cargo.col;
        obj.row = cargo.row;
        obj.rotation = 0;
      };
      assign(cargo, layer0, 0);
      moved += 1;
      if (layer1) {
        const extra = JSON.parse(JSON.stringify(snapshot));
        extra.id = uid("STK", layout.nextCargoNo++, 3);
        extra.layers = [JSON.parse(JSON.stringify(layer1))];
        assign(extra, extra.layers[0], 1);
        layout.objects.push(extra);
        moved += 1;
      }
    });
    return moved;
  }

  function findFreeCell(preferFloors) {
    const occupied = occupancyMap();
    const floors = preferFloors || ["operation", "concrete", "throughput"];
    const candidates = [];
    for (let row = 0; row < layout.rows; row += 1) {
      for (let col = 0; col < layout.cols; col += 1) {
        if (occupied.has(cellKey(col, row))) continue;
        const floor = floorAt(col, row);
        if (floors.includes(floor)) candidates.push({ col, row, score: Math.abs(col - (layout.cols - 1) / 2) + Math.abs(row - (layout.rows - 1) / 2) });
      }
    }
    if (!candidates.length) return null;
    candidates.sort((a, b) => a.score - b.score);
    return candidates[0];
  }

  function occupiedCellCount() {
    const set = new Set();
    layout.objects.forEach((obj) => {
      if (obj.kind === "cargo" && (!obj.layers || !obj.layers.length)) return;
      objectFootprint(obj).forEach((cell) => set.add(cellKey(cell.col, cell.row)));
    });
    return set.size;
  }

  function totalPallets() {
    return layout.objects.reduce((sum, obj) => sum + (obj.kind === "cargo" ? obj.layers.length : 0), 0);
  }

  function cargoCount() {
    return layout.objects.filter((obj) => obj.kind === "cargo" && obj.layers.length).length;
  }

  // -------------------------------------------------------------------------
  // Default floor plan
  // -------------------------------------------------------------------------
  function createDefaultLayout() {
    // The project-bundled default replaces the legacy in-code sample. Keeping
    // the old construction below as a fallback means the app still boots if
    // default-layout.js is missing or invalid.
    const projectDefault = window.OZM_PROJECT_DEFAULT;
    if (projectDefault && projectDefault.layout) {
      const validated = validateLoadedLayout(projectDefault.layout);
      if (validated) return validated;
    }
    const oldLayout = layout;
    layout = {
      version: 7,
      cols: DEFAULT_COLS,
      rows: DEFAULT_ROWS,
      floors: Array(DEFAULT_COLS * DEFAULT_ROWS).fill("concrete"),
      objects: [],
      floorBins: {},
      nextCargoNo: 18,
      nextPalletNo: 220,
      nextObjectNo: 1
    };
    const setRect = (c0, r0, w, h, type) => {
      for (let r = r0; r < r0 + h; r += 1) {
        for (let c = c0; c < c0 + w; c += 1) {
          if (inBounds(c, r)) layout.floors[cellIndex(c, r)] = type;
        }
      }
    };

    setRect(0, 0, 3, 3, "office");
    setRect(4, 0, 10, 1, "throughput");
    setRect(11, 3, 3, 2, "rest");
    setRect(0, 5, 4, 4, "operation");
    setRect(8, 7, 3, 2, "operation");
    for (let r = 0; r < 9; r += 1) {
      if (inBounds(3, r)) layout.floors[cellIndex(3, r)] = "flow";
    }
    for (let c = 4; c <= 10; c += 1) {
      if (inBounds(c, 4)) layout.floors[cellIndex(c, 4)] = "flow";
    }

    const makeDefaultLayer = (height, tags) => ({
      id: uid("PLT", layout.nextPalletNo++, 4),
      height: snapPalletHeight(height),
      tags: tags.slice()
    });
    const cargo = (col, row, specs, rotation) => {
      const obj = {
        id: uid("STK", layout.nextCargoNo++, 3),
        kind: "cargo",
        col,
        row,
        rotation: rotation || 0,
        layers: specs.map(([height, tags]) => makeDefaultLayer(height, tags || []))
      };
      layout.objects.push(obj);
    };
    const furniture = (kind, col, row, rotation) => {
      layout.objects.push(makeFurniture(kind, col, row, rotation));
    };

    // Pallet racks sit exactly on grid boundaries; the pallet footprint in the
    // adjacent cells is smaller than the lot, so it clears the frame.
    layout.objects.push(makeBigRack(4, 5, 4, "h"));
    layout.objects.push(makeBigRack(8, 8, 4, "h"));
    layout.objects.push(makeSmallShelf(5, 8, 3, "h"));

    furniture("desk", 0, 1, 0);
    furniture("desk", 2, 1, Math.PI / 2);
    furniture("desk", 0, 6, 0);
    furniture("restTable", 12, 3, 0);
    furniture("jack", 2, 8, 0);
    furniture("jack", 12, 8, Math.PI);

    cargo(4, 1, [[1.3, ["耗材"]], [0.9, ["待交邮"]]], 0);
    cargo(5, 1, [[1.05, ["待交邮"]]], Math.PI / 2);
    cargo(6, 2, [[1.2, ["退货"]], [0.95, ["待检"]], [0.8, []]], 0);
    cargo(8, 2, [[1.55, ["耗材", "加急"]]], Math.PI / 2);
    cargo(4, 2, [[0.9, []], [1.2, ["待交邮"]]], 0);
    cargo(8, 5, [[1.3, ["耗材"]], [0.75, []]], Math.PI / 2);
    cargo(10, 6, [[1.6, ["退货"]]], 0);
    cargo(12, 6, [[1.0, []], [1.15, ["待交邮"]]], Math.PI / 2);
    cargo(1, 7, [[1.25, ["加急"]]], 0);

    // Rack stock is made of real, draggable cargo objects rather than baked-in
    // pallet meshes. These can be dragged off, and the racks may be left empty.
    layout.objects
      .filter((obj) => obj.kind === "bigRack")
      .forEach((rack) => {
        rack.slots.forEach((slot, slotIndex) => {
          // Leave visible front positions empty here and there, plus part of
          // the rear row, so the sample demonstrates both manual loading and
          // empty pallet positions without hiding all of the cargo.
          const seeded = slot.side > 0
            ? (slot.bay + slot.level) % 3 !== 0
            : (slot.bay + slot.level) % 2 === 0;
          if (!seeded) return;
          const cell = rackSlotBayCell(rack, slot);
          const height = slotIndex % 3 === 0 ? 1.35 : 0.90;
          const tags = slotIndex % 4 === 0 ? ["待交邮"] : [];
          layout.objects.push({
            id: uid("STK", layout.nextCargoNo++, 3),
            kind: "cargo",
            col: cell.col,
            row: cell.row,
            rotation: 0,
            layers: [makeDefaultLayer(height, tags)],
            rackId: rack.id,
            rackSlotId: slot.id
          });
        });
      });

    const built = layout;
    layout = oldLayout;
    return built;
  }

  // -------------------------------------------------------------------------
  // Data-driven automatic load
  // -------------------------------------------------------------------------
  // Minimal XLSX reader for inventory uploads. An .xlsx is a ZIP of XML
  // parts; this reads the first worksheet without adding a runtime library.
  function xlsxU16(view, offset) {
    return view.getUint16(offset, true);
  }
  function xlsxU32(view, offset) {
    return view.getUint32(offset, true);
  }
  function xlsxFindEocd(view) {
    const min = Math.max(0, view.byteLength - 65557);
    for (let offset = view.byteLength - 22; offset >= min; offset -= 1) {
      if (view.getUint32(offset, true) === 0x06054b50) return offset;
    }
    return -1;
  }
  async function xlsxInflate(bytes, method) {
    if (method === 0) return bytes;
    if (method !== 8) throw new Error("不支持的 Excel 压缩格式。");
    if (typeof DecompressionStream === "undefined") throw new Error("当前浏览器无法解压 Excel 文件。");
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function xlsxReadZip(buffer) {
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);
    const eocd = xlsxFindEocd(view);
    if (eocd < 0) throw new Error("Excel 文件不是有效的 XLSX。");
    const count = xlsxU16(view, eocd + 10);
    const centralOffset = xlsxU32(view, eocd + 16);
    const entries = new Map();
    let offset = centralOffset;
    for (let i = 0; i < count; i += 1) {
      if (xlsxU32(view, offset) !== 0x02014b50) break;
      const method = xlsxU16(view, offset + 10);
      const compressedSize = xlsxU32(view, offset + 20);
      const nameLength = xlsxU16(view, offset + 28);
      const extraLength = xlsxU16(view, offset + 30);
      const commentLength = xlsxU16(view, offset + 32);
      const localOffset = xlsxU32(view, offset + 42);
      const name = new TextDecoder().decode(bytes.slice(offset + 46, offset + 46 + nameLength));
      entries.set(name, { method, compressedSize, localOffset });
      offset += 46 + nameLength + extraLength + commentLength;
    }
    async function read(name) {
      const entry = entries.get(name);
      if (!entry) return null;
      if (view.getUint32(entry.localOffset, true) !== 0x04034b50) return null;
      const nameLength = xlsxU16(view, entry.localOffset + 26);
      const extraLength = xlsxU16(view, entry.localOffset + 28);
      const start = entry.localOffset + 30 + nameLength + extraLength;
      const compressed = bytes.slice(start, start + entry.compressedSize);
      const raw = await xlsxInflate(compressed, entry.method);
      return new TextDecoder().decode(raw);
    }
    return { entries, read };
  }
  function xlsxColumnIndex(reference) {
    const match = /^([A-Z]+)/i.exec(String(reference || ""));
    if (!match) return -1;
    let index = 0;
    match[1].toUpperCase().split("").forEach((char) => {
      index = index * 26 + char.charCodeAt(0) - 64;
    });
    return index - 1;
  }
  function xlsxCellText(cell, sharedStrings) {
    const type = cell.getAttribute("t") || "";
    if (type === "inlineStr") {
      return [...cell.getElementsByTagNameNS("*", "t")].map((node) => node.textContent || "").join("");
    }
    const value = cell.getElementsByTagNameNS("*", "v")[0];
    if (!value) return "";
    if (type === "s") return sharedStrings[Number(value.textContent)] || "";
    return value.textContent || "";
  }
  function xlsxHeaderKey(value) {
    return String(value || "").toLowerCase().replace(/\s+/g, " ").trim();
  }
  async function xlsxWorkbookRows(file) {
    if (!file) throw new Error("没有选择 Excel 文件。");
    const buffer = await file.arrayBuffer();
    const zip = await xlsxReadZip(buffer);
    const sheetName = [...zip.entries.keys()].find((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name));
    if (!sheetName) throw new Error("Excel 中没有工作表。");
    const [sheetXml, sharedXml] = await Promise.all([
      zip.read(sheetName),
      zip.read("xl/sharedStrings.xml")
    ]);
    const parser = new DOMParser();
    const sharedStrings = [];
    if (sharedXml) {
      const sharedDoc = parser.parseFromString(sharedXml, "application/xml");
      [...sharedDoc.getElementsByTagNameNS("*", "si")].forEach((si) => {
        sharedStrings.push([...si.getElementsByTagNameNS("*", "t")].map((node) => node.textContent || "").join(""));
      });
    }
    const sheetDoc = parser.parseFromString(sheetXml, "application/xml");
    const rowNodes = [...sheetDoc.getElementsByTagNameNS("*", "row")];
    const rows = rowNodes.map((row) => {
      const values = [];
      [...row.getElementsByTagNameNS("*", "c")].forEach((cell) => {
        const col = xlsxColumnIndex(cell.getAttribute("r"));
        if (col >= 0) values[col] = xlsxCellText(cell, sharedStrings);
      });
      return values;
    });
    return { rows, rowNodes, sheetName };
  }

  function parseCustomerIdentity(value) {
    const raw = String(value || "").trim();
    const pieces = raw.split(/[()（）]/).map((part) => part.trim()).filter(Boolean);
    let code = "";
    let name = "";
    pieces.forEach((part) => {
      if (!code && /^[A-Za-z0-9._-]+$/.test(part) && /\d/.test(part)) code = part;
    });
    if (!code && pieces.length && /^[A-Za-z0-9._-]+$/.test(pieces[0])) code = pieces[0];
    pieces.forEach((part) => {
      if (!name && part !== code && /[\u4e00-\u9fa5]/.test(part)) name = part;
    });
    if (!name) name = pieces.find((part) => part !== code) || raw;
    return { code: code.toUpperCase(), name: name || raw };
  }

  async function parseDataLocationWorkbook(file) {
    const table = await xlsxWorkbookRows(file);
    const rows = table.rows.filter((row) => Array.isArray(row) && row.some((value) => String(value || "").trim()));
    if (!rows.length) throw new Error("库位表为空。");
    let column = 0;
    let start = 0;
    for (let i = 0; i < Math.min(rows.length, 12); i += 1) {
      const index = rows[i].findIndex((value) => {
        const key = xlsxHeaderKey(value);
        return key.includes("库位") || key === "location" || key === "location code" || key === "code" || key.includes("库位编码");
      });
      if (index >= 0) {
        column = index;
        start = i + 1;
        break;
      }
    }
    const codes = [];
    const seen = new Set();
    for (let i = start; i < rows.length; i += 1) {
      const raw = rows[i] && rows[i][column];
      const code = normalizeBinCode(raw);
      if (!code || /^(库位|location|code|编码)$/i.test(code)) continue;
      if (!/[A-Za-z]/.test(code) || !code.includes("-")) continue;
      if (seen.has(code)) continue;
      seen.add(code);
      codes.push(code);
    }
    if (!codes.length) throw new Error("库位表中没有识别到库位编码。");
    return { codes };
  }

  async function parseDataSkuWorkbook(file) {
    const table = await xlsxWorkbookRows(file);
    const rows = table.rows;
    let headerRow = -1;
    let headers = [];
    for (let i = 0; i < Math.min(rows.length, 20); i += 1) {
      const keys = (rows[i] || []).map(xlsxHeaderKey);
      const hasSku = keys.some((key) => key === "sku" || key.startsWith("sku") || (key.includes("sku") && !key.includes("id")));
      const hasDims = keys.some((key) => key.includes("length") || key.includes("长") || key.includes("width") || key.includes("宽"));
      const hasWeight = keys.some((key) => key.includes("weight") || key.includes("重量"));
      if (hasSku && (hasDims || hasWeight)) {
        headerRow = i;
        headers = rows[i] || [];
        break;
      }
    }
    if (headerRow < 0) throw new Error("找不到 SKU 表头行。");
    const find = (predicate, fallback = -1) => {
      const index = headers.findIndex((header) => predicate(xlsxHeaderKey(header)));
      return index >= 0 ? index : fallback;
    };
    const indexes = {
      sku: find((key) => key === "sku" || key.startsWith("sku ")) >= 0
        ? find((key) => key === "sku" || key.startsWith("sku ")) : find((key) => key.includes("sku") && !key.includes("id")),
      customer: find((key) => key.includes("client") || key.includes("customer") || key.includes("客户")),
      productName: find((key) => key.includes("product name") || key.includes("产品名称")),
      barcode: find((key) => key.includes("barcode") || key.includes("条码")),
      wmsLength: find((key) => key.includes("wms") && (key.includes("length") || key.includes("长"))),
      wmsWidth: find((key) => key.includes("wms") && (key.includes("width") || key.includes("宽"))),
      wmsHeight: find((key) => key.includes("wms") && (key.includes("height") || key.includes("高"))),
      wmsWeight: find((key) => key.includes("wms") && (key.includes("weight") || key.includes("重量"))),
      omsLength: find((key) => key.includes("oms") && (key.includes("length") || key.includes("长"))),
      omsWidth: find((key) => key.includes("oms") && (key.includes("width") || key.includes("宽"))),
      omsHeight: find((key) => key.includes("oms") && (key.includes("height") || key.includes("高"))),
      omsWeight: find((key) => key.includes("oms") && (key.includes("weight") || key.includes("重量"))),
      length: find((key) => !key.includes("wms") && !key.includes("oms") && (key.includes("length") || key.includes("长"))),
      width: find((key) => !key.includes("wms") && !key.includes("oms") && (key.includes("width") || key.includes("宽"))),
      height: find((key) => !key.includes("wms") && !key.includes("oms") && (key.includes("height") || key.includes("高"))),
      weight: find((key) => !key.includes("wms") && !key.includes("oms") && (key.includes("weight") || key.includes("重量"))),
      sizeUnit: find((key) => key.includes("size unit") || key.includes("尺寸单位")),
      wmsSizeUnit: find((key) => key.includes("wms") && (key.includes("size unit") || key.includes("尺寸单位"))),
      omsSizeUnit: find((key) => !key.includes("wms") && (key.includes("size unit") || key.includes("尺寸单位"))),
      weightUnit: find((key) => key.includes("weight unit") || key.includes("重量单位"))
    };
    if (indexes.sku < 0) throw new Error("SKU 表缺少 SKU 列。");
    const master = new Map();
    const specRecords = [];
    let skipped = 0;
    for (let i = headerRow + 1; i < rows.length; i += 1) {
      const values = rows[i] || [];
      const sku = String(values[indexes.sku] || "").trim();
      if (!sku) { skipped += 1; continue; }
      const genericDims = [values[indexes.length], values[indexes.width], values[indexes.height]];
      const wmsDims = [values[indexes.wmsLength], values[indexes.wmsWidth], values[indexes.wmsHeight]];
      const omsDims = [values[indexes.omsLength], values[indexes.omsWidth], values[indexes.omsHeight]];
      const wmsValid = wmsDims.every((value) => Number.isFinite(parseSkuNumber(value)))
        && Number.isFinite(parseSkuNumber(values[indexes.wmsWeight]));
      const omsValid = omsDims.every((value) => Number.isFinite(parseSkuNumber(value)))
        && Number.isFinite(parseSkuNumber(values[indexes.omsWeight]));
      const genericValid = genericDims.every((value) => Number.isFinite(parseSkuNumber(value)))
        && Number.isFinite(parseSkuNumber(values[indexes.weight]));
      const dimensionSource = wmsValid ? "wms" : (omsValid ? "oms" : "generic");
      const dimsRaw = dimensionSource === "wms" ? wmsDims : (dimensionSource === "oms" ? omsDims : genericDims);
      const weightRaw = dimensionSource === "wms" ? values[indexes.wmsWeight]
        : (dimensionSource === "oms" ? values[indexes.omsWeight] : values[indexes.weight]);
      const sizeUnitIndex = dimensionSource === "wms"
        ? (indexes.wmsSizeUnit >= 0 ? indexes.wmsSizeUnit : indexes.sizeUnit)
        : (dimensionSource === "oms" && indexes.omsSizeUnit >= 0 ? indexes.omsSizeUnit : indexes.sizeUnit);
      if (dimensionSource === "generic" && !genericValid) { skipped += 1; continue; }
      const dimsMm = dimsRaw.map((value) => convertSkuLengthToMm(value, values[sizeUnitIndex]));
      const weightKg = convertSkuWeightToKg(weightRaw, values[indexes.weightUnit]);
      if (!dimsMm.every((value) => Number.isFinite(value) && value > 0) || !Number.isFinite(weightKg) || weightKg <= 0) {
        skipped += 1;
        continue;
      }
      const customerRaw = indexes.customer >= 0 ? String(values[indexes.customer] || "").trim() : "";
      const customer = parseCustomerIdentity(customerRaw);
      const key = sku.toUpperCase() + "|" + customer.code;
      if (master.has(key)) continue;
      const record = {
        sku,
        customerCode: customer.code,
        customer: customer.name,
        productName: indexes.productName >= 0 ? String(values[indexes.productName] || "").trim() : "",
        barcode: indexes.barcode >= 0 ? String(values[indexes.barcode] || "").trim() : "",
        dimsMm,
        weightKg
      };
      master.set(key, record);
      specRecords.push({ sku, dims: dimsMm, weightKg });
    }
    if (!master.size) throw new Error("SKU 表中没有可用的三维和重量数据。");
    return { master, records: [...master.values()], specRecords, skipped };
  }

  function rebindInventoryRows() {
    if (!dataWorkspace.inventoryRows.length || !dataWorkspace.skuMaster.size) return;
    const bySku = new Map();
    dataWorkspace.skuMaster.forEach((record) => {
      const sku = String(record.sku || "").toUpperCase();
      if (!bySku.has(sku)) bySku.set(sku, []);
      bySku.get(sku).push(record);
    });
    dataWorkspace.inventoryRows.forEach((row) => {
      const direct = dataWorkspace.skuMaster.get(String(row.sku || "").toUpperCase() + "|" + String(row.customerCode || "").toUpperCase());
      const candidates = bySku.get(String(row.sku || "").toUpperCase()) || [];
      const chosen = direct || candidates[0] || null;
      row.masterKey = chosen ? String(chosen.sku || "").toUpperCase() + "|" + String(chosen.customerCode || "").toUpperCase() : "";
    });
  }

  async function parseInventoryWorkbook(file) {
    if (!file) throw new Error("没有选择 Excel 文件。");
    const buffer = await file.arrayBuffer();
    const zip = await xlsxReadZip(buffer);
    const sheetName = [...zip.entries.keys()].find((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name));
    if (!sheetName) throw new Error("Excel 中没有工作表。");
    const [sheetXml, sharedXml] = await Promise.all([
      zip.read(sheetName),
      zip.read("xl/sharedStrings.xml")
    ]);
    const parser = new DOMParser();
    const sharedStrings = [];
    if (sharedXml) {
      const sharedDoc = parser.parseFromString(sharedXml, "application/xml");
      [...sharedDoc.getElementsByTagNameNS("*", "si")].forEach((si) => {
        sharedStrings.push([...si.getElementsByTagNameNS("*", "t")].map((node) => node.textContent || "").join(""));
      });
    }
    const sheetDoc = parser.parseFromString(sheetXml, "application/xml");
    const rowNodes = [...sheetDoc.getElementsByTagNameNS("*", "row")];
    if (!rowNodes.length) throw new Error("Excel 工作表为空。");
    let headerRow = null;
    let headers = [];
    for (let i = 0; i < Math.min(rowNodes.length, 20); i += 1) {
      const cells = [...rowNodes[i].getElementsByTagNameNS("*", "c")];
      const values = [];
      cells.forEach((cell) => {
        const col = xlsxColumnIndex(cell.getAttribute("r"));
        if (col >= 0) values[col] = xlsxCellText(cell, sharedStrings);
      });
      if (values.some((value) => xlsxHeaderKey(value).includes("sku"))) {
        headerRow = i;
        headers = values;
        break;
      }
    }
    if (headerRow === null) throw new Error("找不到 SKU 列。");
    const indexes = { sku: -1, customer: -1, location: -1, stock: -1, available: -1, locked: -1 };
    headers.forEach((header, index) => {
      const key = xlsxHeaderKey(header);
      if (indexes.sku < 0 && key.includes("sku")) indexes.sku = index;
      else if (indexes.customer < 0 && (key.includes("customer") || key.includes("客户"))) indexes.customer = index;
      else if (indexes.location < 0 && (key.includes("location") || key.includes("库位"))) indexes.location = index;
      else if (indexes.stock < 0 && (
        key.includes("total stock") || key.includes("总库存") ||
        key.includes("quantity") || key.includes("数量") ||
        key.includes("on hand") || key.includes("onhand") ||
        key === "库存" || key === "stock"
      )) indexes.stock = index;
      else if (indexes.available < 0 && (
        key.includes("available") || key.includes("可用")
      )) indexes.available = index;
      else if (indexes.locked < 0 && (
        key.includes("locked") || key.includes("锁定") || key.includes("冻结")
      )) indexes.locked = index;
    });
    if (indexes.sku < 0 || indexes.location < 0) throw new Error("Excel 缺少 SKU 或库位列。");
    const rows = [];
    for (let i = headerRow + 1; i < rowNodes.length; i += 1) {
      const cells = [...rowNodes[i].getElementsByTagNameNS("*", "c")];
      const values = [];
      cells.forEach((cell) => {
        const col = xlsxColumnIndex(cell.getAttribute("r"));
        if (col >= 0) values[col] = xlsxCellText(cell, sharedStrings);
      });
      const sku = String(values[indexes.sku] || "").trim();
      const location = String(values[indexes.location] || "").trim();
      if (!sku || !location) continue;
      const readNumber = (index) => {
        if (index < 0) return 0;
        const value = Number(String(values[index] || "").replace(/,/g, ""));
        return Number.isFinite(value) ? value : 0;
      };
      const stock = readNumber(indexes.stock);
      rows.push({
        sku,
        customer: indexes.customer >= 0 ? String(values[indexes.customer] || "").trim() : "",
        location: normalizeBinCode(location),
        stock,
        available: indexes.available >= 0 ? readNumber(indexes.available) : stock,
        locked: readNumber(indexes.locked)
      });
    }
    if (!rows.length) throw new Error("Excel 中没有有效的库存行。");
    return { headers, rows };
  }


  async function parseStockWorkbook(file) {
    if (!file) throw new Error("没有选择备货 Excel。");
    const buffer = await file.arrayBuffer();
    const zip = await xlsxReadZip(buffer);
    const sheetName = [...zip.entries.keys()].find((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name));
    if (!sheetName) throw new Error("Excel 中没有工作表。");
    const [sheetXml, sharedXml] = await Promise.all([
      zip.read(sheetName),
      zip.read("xl/sharedStrings.xml")
    ]);
    const parser = new DOMParser();
    const sharedStrings = [];
    if (sharedXml) {
      const sharedDoc = parser.parseFromString(sharedXml, "application/xml");
      [...sharedDoc.getElementsByTagNameNS("*", "si")].forEach((si) => {
        sharedStrings.push([...si.getElementsByTagNameNS("*", "t")].map((node) => node.textContent || "").join(""));
      });
    }
    const sheetDoc = parser.parseFromString(sheetXml, "application/xml");
    const rowNodes = [...sheetDoc.getElementsByTagNameNS("*", "row")];
    if (!rowNodes.length) throw new Error("Excel 工作表为空。");
    let headerRow = -1;
    let headers = [];
    for (let i = 0; i < Math.min(rowNodes.length, 20); i += 1) {
      const cells = [...rowNodes[i].getElementsByTagNameNS("*", "c")];
      const values = [];
      cells.forEach((cell) => {
        const col = xlsxColumnIndex(cell.getAttribute("r"));
        if (col >= 0) values[col] = xlsxCellText(cell, sharedStrings);
      });
      const hasLocation = values.some((value) => xlsxHeaderKey(value).includes("库位"));
      const hasSku = values.some((value) => xlsxHeaderKey(value).includes("sku"));
      if (hasLocation && hasSku) {
        headerRow = i;
        headers = values;
        break;
      }
    }
    if (headerRow < 0) throw new Error("找不到库位或 SKU 列。");
    const indexes = { location: -1, sku: -1, status: -1, tray: -1, trayNo: -1, note: -1, length: -1, width: -1, height: -1, weight: -1, dims: -1 };
    headers.forEach((header, index) => {
      const key = xlsxHeaderKey(header);
      if (indexes.location < 0 && key.includes("库位")) indexes.location = index;
      else if (indexes.sku < 0 && key.includes("sku")) indexes.sku = index;
      else if (indexes.status < 0 && key.includes("状态")) indexes.status = index;
      else if (indexes.tray < 0 && key.includes("托盘位")) indexes.tray = index;
      else if (indexes.trayNo < 0 && key.includes("托盘号")) indexes.trayNo = index;
      else if (indexes.note < 0 && key.includes("备注")) indexes.note = index;
      else if (indexes.length < 0 && (key.includes("长") || key.includes("length"))) indexes.length = index;
      else if (indexes.width < 0 && (key.includes("宽") || key.includes("width"))) indexes.width = index;
      else if (indexes.height < 0 && (key.includes("高") || key.includes("height"))) indexes.height = index;
      else if (indexes.weight < 0 && (key.includes("重量") || key.includes("weight"))) indexes.weight = index;
      else if (indexes.dims < 0 && (key.includes("尺寸") || key.includes("dimension"))) indexes.dims = index;
    });
    if (indexes.location < 0 || indexes.sku < 0) throw new Error("备货表缺少库位或 SKU 列。");
    const rows = [];
    for (let i = headerRow + 1; i < rowNodes.length; i += 1) {
      const cells = [...rowNodes[i].getElementsByTagNameNS("*", "c")];
      const values = [];
      cells.forEach((cell) => {
        const col = xlsxColumnIndex(cell.getAttribute("r"));
        if (col >= 0) values[col] = xlsxCellText(cell, sharedStrings);
      });
      const location = String(values[indexes.location] || "").trim();
      if (!location) continue;
      rows.push({
        location,
        sku: indexes.sku >= 0 ? String(values[indexes.sku] || "").trim() : "",
        status: indexes.status >= 0 ? String(values[indexes.status] || "").trim() : "",
        tray: indexes.tray >= 0 ? String(values[indexes.tray] || "").trim() : "",
        trayNo: indexes.trayNo >= 0 ? String(values[indexes.trayNo] || "").trim() : "",
        note: indexes.note >= 0 ? String(values[indexes.note] || "").trim() : "",
        lengthMm: indexes.length >= 0 ? values[indexes.length] : undefined,
        widthMm: indexes.width >= 0 ? values[indexes.width] : undefined,
        heightMm: indexes.height >= 0 ? values[indexes.height] : undefined,
        weightKg: indexes.weight >= 0 ? values[indexes.weight] : undefined,
        dimsText: indexes.dims >= 0 ? String(values[indexes.dims] || "").trim() : ""
      });
    }
    if (!rows.length) throw new Error("备货表中没有有效行。");
    return { headers, rows };
  }

  function rackUpperSlotForStockCell(cell) {
    if (!cell) return null;
    let chosen = null;
    layout.objects.forEach((rack) => {
      if (rack.kind !== "bigRack") return;
      const width = rackWidthCells(rack);
      if (rack.orient === "h") {
        if (cell.col < rack.start || cell.col >= rack.start + rack.length) return;
        if (cell.row !== rack.line && cell.row !== rack.line - 1 && cell.row !== rack.line + 1) return;
        // Table sides are arranged on the rack line and one row below. Prefer
        // the rack immediately above a location (the second side), then the
        // rack on the location row itself.
        const priority = cell.row === rack.line + 1 ? 0 : (cell.row === rack.line ? 1 : 2);
        if (!chosen || priority < chosen.priority) chosen = { rack, bay: cell.col - rack.start, delta: cell.row - rack.line, priority };
      } else {
        if (cell.row < rack.start || cell.row >= rack.start + rack.length) return;
        if (cell.col !== rack.line && cell.col !== rack.line - 1 && cell.col !== rack.line + 1) return;
        const priority = cell.col === rack.line + 1 ? 0 : (cell.col === rack.line ? 1 : 2);
        if (!chosen || priority < chosen.priority) chosen = { rack, bay: cell.row - rack.start, delta: cell.col - rack.line, priority };
      }
    });
    if (!chosen) return null;
    const width = rackWidthCells(chosen.rack);
    const side = width === 1 ? 1 : (chosen.delta === 0 ? 1 : -1);
    const slot = getObjectSlot(chosen.rack, rackSlotId(chosen.rack.id, chosen.bay, 1, side));
    return slot ? { rack: chosen.rack, slot } : null;
  }

  function applyStockUpperLoad(rows) {
    const affectedRacks = new Map();
    const prepared = [];
    const ignoredRows = [];
    let ignored = 0;
    rows.forEach((row) => {
      const code = normalizeBinCode(row.location);
      const cells = floorBinCellsForCode(code);
      if (!cells.length) { ignored += 1; ignoredRows.push(row.location); return; }
      let mapping = null;
      for (let i = 0; i < cells.length && !mapping; i += 1) mapping = rackUpperSlotForStockCell(cells[i]);
      if (!mapping) { ignored += 1; ignoredRows.push(row.location); return; }
      affectedRacks.set(mapping.rack.id, mapping.rack);
      prepared.push({ row, ...mapping });
    });
    if (!prepared.length) throw new Error("备货表没有匹配到任何大货架二层库位。");
    let cleared = 0;
    layout.objects = layout.objects.filter((obj) => {
      if (obj.kind !== "cargo" || !obj.rackId || !affectedRacks.has(obj.rackId)) return true;
      const rack = affectedRacks.get(obj.rackId);
      const slot = getObjectSlot(rack, obj.rackSlotId);
      if (!slot || slot.level !== 1) return true;
      cleared += 1;
      return false;
    });
    const usedSlots = new Set();
    const filled = [];
    let empty = 0;
    prepared.forEach(({ row, rack, slot }) => {
      if (!row.sku || row.status === "空库位") { empty += 1; return; }
      if (usedSlots.has(slot.id)) { ignored += 1; ignoredRows.push(row.location); return; }
      const status = row.status || "在库";
      const dimParts = String(row.dimsText || "").split(/[×xX*\s,，]+/).map((part) => Number(part)).filter((value) => Number.isFinite(value) && value > 0);
      const spec = normalizeSkuSpec({
        lengthMm: row.lengthMm !== undefined ? row.lengthMm : dimParts[0],
        widthMm: row.widthMm !== undefined ? row.widthMm : dimParts[1],
        heightMm: row.heightMm !== undefined ? row.heightMm : dimParts[2],
        weightKg: row.weightKg
      });
      const item = {
        key: "STOCK:" + row.sku,
        kind: "normal",
        sku: row.sku,
        cargoType: "standard",
        heightTier: 2,
        label: row.sku,
        location: row.location,
        dims: spec ? spec.dims : null,
        weightKg: spec ? spec.weight : null
      };
      const layer = makeLayer(0.9, status === "作业中" ? ["作业中"] : [], "standard");
      layer.itemLines = [item];
      const cargo = {
        id: uid("STK", layout.nextCargoNo++, 3),
        kind: "cargo",
        col: slot ? rackSlotBayCell(rack, slot).col : 0,
        row: slot ? rackSlotBayCell(rack, slot).row : 0,
        rotation: 0,
        variant: "standard",
        layers: [layer],
        rackId: rack.id,
        rackSlotId: slot.id,
        autoGenerated: true,
        autoSource: "stockExcel",
        autoTarget: "bigRack",
        autoLevel: "upper",
        stockStatus: status,
        trayNo: row.trayNo,
        itemLines: [item]
      };
      layout.objects.push(cargo);
      usedSlots.add(slot.id);
      filled.push(cargo);
    });
    return {
      prepared: prepared.length,
      filled: filled.length,
      empty,
      ignored,
      cleared,
      racks: affectedRacks.size,
      ignoredRows
    };
  }

  function buildInventoryLoadData(rows) {
    const binsObj = floorBinsObject();
    const existing = new Set();
    Object.keys(binsObj).forEach((key) => {
      if (Array.isArray(binsObj[key])) binsObj[key].forEach((code) => existing.add(code));
    });
    const matched = new Map();
    const ignored = new Map();
    const codeLookup = new Map();
    existing.forEach((code) => codeLookup.set(code.toUpperCase(), code));
    rows.forEach((row) => {
      const actualCode = codeLookup.get(row.location.toUpperCase());
      if (!actualCode) {
        ignored.set(row.location, (ignored.get(row.location) || 0) + 1);
        return;
      }
      if (!matched.has(actualCode)) matched.set(actualCode, []);
      matched.get(actualCode).push(row);
    });
    const items = [];
    const seenItems = new Set();
    const bins = [];
    const stock = [];
    let priority = 1;
    matched.forEach((lines, location) => {
      const cells = floorBinCellsForCode(location);
      if (!cells.length) return;
      bins.push({ code: location, cells, fillFrom: "east" });
      lines.forEach((row) => {
        const key = "SKU:" + row.sku;
        if (!seenItems.has(key)) {
          seenItems.add(key);
          items.push({
            key,
            kind: "normal",
            sku: row.sku,
            cargoType: "standard",
            heightTier: 2,
            label: row.sku,
            customer: row.customer
          });
        }
        stock.push({
          bin: location,
          item: key,
          qty: 1,
          palletCount: 1,
          heightTier: 2,
          level: "lower",
          priority: priority++
        });
      });
    });
    return {
      data: { bins, items, stock },
      stats: {
        rows: rows.length,
        matchedLocations: matched.size,
        matchedRows: stock.length,
        matchedCustomers: new Set([...matched.values()].flat().map((row) => row.customer).filter(Boolean)).size,
        ignoredRows: rows.length - stock.length,
        ignoredLocations: ignored.size
      }
    };
  }

  async function importInventoryExcel(file) {
    const parsed = await parseInventoryWorkbook(file);
    const built = buildInventoryLoadData(parsed.rows);
    if (!built.data.stock.length) throw new Error("Excel 中的库位与当前地坪库位没有匹配，未装载货品。");
    const summary = applyAutoLoadData(built.data, { preserveStockUpper: true });
    return { summary, stats: built.stats };
  }
  const INVENTORY_VOLUME_SOURCE = "inventoryVolume";

  function inventoryDataset() {
    if (dataWorkspace.active) {
      if (!dataWorkspace.inventoryRows.length) return null;
      rebindInventoryRows();
      const master = Object.create(null);
      dataWorkspace.skuMaster.forEach((record, key) => { master[key] = record; });
      return {
        schema: 1,
        version: "imported-excel",
        pallet: { lengthMm: 1219, widthMm: 1016, fullHeightMm: 1800, areaM2: 1.219 * 1.016, fullVolumeM3: 1.219 * 1.016 * 1.8 },
        master,
        rows: dataWorkspace.inventoryRows
      };
    }
    const data = window.OZM_INVENTORY_DATA;
    if (!data || !data.master || !Array.isArray(data.rows)) return null;
    return data;
  }

  function inventorySkuIndex(data) {
    if (data._skuIndex) return data._skuIndex;
    const index = Object.create(null);
    Object.values(data.master || {}).forEach((master) => {
      const key = String(master.sku || "").toUpperCase();
      if (!index[key]) index[key] = [];
      index[key].push(master);
    });
    data._skuIndex = index;
    return index;
  }

  function inventoryMasterFor(row, data) {
    if (row.masterKey && data.master[row.masterKey]) return data.master[row.masterKey];
    const direct = data.master[String(row.sku || "").toUpperCase() + "|" + String(row.customerCode || "").toUpperCase()];
    if (direct) return direct;
    return null;
  }

  function inventoryUnitsForVolume(volumeM3, data) {
    const fullVolume = Number(data && data.pallet && data.pallet.fullVolumeM3) || 2.2293072;
    const equivalents = Math.max(0, Number(volumeM3) || 0) / fullVolume;
    let full = Math.floor(equivalents);
    let remainder = equivalents - full;
    let tier = Math.round(remainder * 4);
    if (tier >= 4) {
      full += 1;
      tier = 0;
    } else if (tier === 0 && remainder > 0.000001) {
      // Keep positive stock visible instead of rounding the whole pallet away.
      tier = 1;
    }
    return {
      equivalents,
      full,
      tier,
      partialHeight: tier ? PALLET_HEIGHT_PRESETS[tier - 1] : 0
    };
  }

  function inventoryAggregate(data) {
    const grouped = new Map();
    const unboundLocations = new Set();
    let unresolved = 0;
    data.rows.forEach((row) => {
      const total = Number(row.total) || 0;
      if (total <= 0) return;
      const master = inventoryMasterFor(row, data);
      if (!master || !Array.isArray(master.dimsMm) || master.dimsMm.length !== 3) {
        unresolved += 1;
        return;
      }
      const location = normalizeBinCode(row.location);
      if (!location) return;
      const cells = floorBinCellsForCode(location);
      if (!cells.length) {
        unboundLocations.add(location);
        return;
      }
      const dims = master.dimsMm.map((value) => Number(value));
      if (!dims.every((value) => Number.isFinite(value) && value > 0)) {
        unresolved += 1;
        return;
      }
      const volumeM3 = (dims[0] / 1000) * (dims[1] / 1000) * (dims[2] / 1000) * total;
      const key = String(row.sku || "").toUpperCase() + "|" + String(row.customerCode || "").toUpperCase() + "|" + location;
      let entry = grouped.get(key);
      if (!entry) {
        entry = {
          sku: String(row.sku || "").trim(),
          customerCode: String(row.customerCode || "").trim(),
          customer: String(row.customer || "").trim(),
          location,
          cells,
          volumeM3: 0,
          totalStock: 0,
          master
        };
        grouped.set(key, entry);
      }
      entry.volumeM3 += volumeM3;
      entry.totalStock += total;
    });
    return { records: [...grouped.values()], unresolved, unbound: unboundLocations.size, unboundLocations };
  }

  function inventoryCellIndex() {
    const rack = new Map();
    const shelf = new Map();
    layout.objects.forEach((obj) => {
      if (obj.kind === "bigRack") {
        (obj.slots || []).forEach((slot) => {
          if (slot.level !== 0) return;
          const cell = rackSlotBayCell(obj, slot);
          const key = cellKey(cell.col, cell.row);
          if (!rack.has(key)) rack.set(key, { rack: obj, slot, cell });
        });
      } else if (obj.kind === "smallShelf") {
        (obj.slots || []).forEach((slot) => {
          const cell = shelfSlotBayCell(obj, slot);
          const key = cellKey(cell.col, cell.row);
          let entry = shelf.get(key);
          if (!entry) {
            entry = { shelf: obj, cell, slots: [] };
            shelf.set(key, entry);
          }
          entry.slots.push(slot);
        });
      }
    });
    return { rack, shelf };
  }

  function inventoryItemLine(entry) {
    const master = entry.master;
    return {
      key: "SKU:" + entry.sku,
      kind: "normal",
      sku: entry.sku,
      cargoType: "standard",
      label: entry.sku,
      location: entry.location,
      customer: entry.customer,
      customerCode: entry.customerCode,
      dims: master.dimsMm.slice(),
      weightKg: master.weightKg,
      stockQty: entry.totalStock,
      qty: 1,
      heightTier: 4
    };
  }

  function inventoryItemsFor(entries) {
    const seen = new Set();
    const lines = [];
    entries.forEach((entry) => {
      const line = inventoryItemLine(entry);
      const key = line.key + "|" + line.location + "|" + line.customerCode;
      if (seen.has(key)) return;
      seen.add(key);
      lines.push(line);
    });
    return lines;
  }

  function inventoryCellHasManualCargo(cell) {
    return layout.objects.some((obj) =>
      obj.kind === "cargo" && !obj.rackId && !obj.autoGenerated &&
      obj.col === cell.col && obj.row === cell.row
    );
  }

  function inventoryRackHasManualCargo(rack, slot) {
    return layout.objects.some((obj) =>
      obj.kind === "cargo" && obj.rackId === rack.id && obj.rackSlotId === slot.id && !obj.autoGenerated
    );
  }

  function inventoryVolumeHashEnabled() {
    return /(?:^#|&)inventory-volume(?:$|&)/.test(String(window.location.hash || ""));
  }

  function setInventoryVolumeHash(enabled) {
    try {
      const url = new URL(window.location.href);
      const parts = url.hash.replace(/^#/, "").split("&").filter((part) => part && part !== "inventory-volume");
      if (enabled) parts.push("inventory-volume");
      url.hash = parts.join("&");
      window.history.replaceState(null, "", url.toString());
    } catch (error) {
      // Sandboxed previews can block history changes; local autosave still applies.
    }
  }

  function applyInventoryVolume(options) {
    const opts = options || {};
    const data = inventoryDataset();
    if (!data) throw new Error("没有加载库存数据文件。");
    const aggregate = inventoryAggregate(data);
    if (!aggregate.records.length) throw new Error("库存数据没有可匹配的库位和 SKU 规格。");
    clearAutoGeneratedLoad({ skipRender: true, skipSave: true, preserveStockUpper: true });
    const targets = inventoryCellIndex();
    const floorPlans = new Map();
    const rackPlans = new Map();
    const shelfPlans = new Map();
    const matchedLocationSet = new Set();
    let unmatchedLocations = aggregate.unbound;
    let unresolved = aggregate.unresolved;
    let overflow = 0;

    const ensureFloorPlan = (cell) => {
      const key = cellKey(cell.col, cell.row);
      if (!floorPlans.has(key)) {
        floorPlans.set(key, { cell, full: 0, partialTier: 0, items: [] });
      }
      return floorPlans.get(key);
    };

    aggregate.records.forEach((entry) => {
      const shelfCells = entry.cells.filter((cell) => targets.shelf.has(cellKey(cell.col, cell.row)));
      const rackCells = entry.cells.filter((cell) => targets.rack.has(cellKey(cell.col, cell.row)));
      const floorCells = entry.cells.filter((cell) =>
        !targets.shelf.has(cellKey(cell.col, cell.row)) && !targets.rack.has(cellKey(cell.col, cell.row))
      );
      matchedLocationSet.add(entry.location);
      const items = [entry];
      if (shelfCells.length) {
        shelfCells.forEach((cell) => {
          const entryTarget = targets.shelf.get(cellKey(cell.col, cell.row));
          const codes = floorBinCodesAt(cell.col, cell.row);
          const index = codes.findIndex((code) => code === entry.location);
          const slot = index >= 0 ? smallShelfSlotsInLocationOrder(entryTarget.shelf, index >= 0 ? entryTarget.slots[0].bay : 0)[index] : null;
          if (!slot) return;
          if (slot.itemLabel && !slot.autoGenerated) return;
          slot.present = true;
          slot.autoGenerated = true;
          slot.itemKey = entry.sku;
          slot.itemLabel = entry.sku.slice(0, 40);
          slot.autoLocation = entry.location;
          slot.height = 0.26;
          shelfPlans.set(entry.location + "|" + cellKey(cell.col, cell.row), slot);
        });
        return;
      }
      if (rackCells.length) {
        const share = entry.volumeM3 / rackCells.length;
        rackCells.forEach((cell) => {
          const key = cellKey(cell.col, cell.row);
          let plan = rackPlans.get(key);
          if (!plan) {
            const target = targets.rack.get(key);
            plan = { cell, rack: target.rack, slot: target.slot, volumeM3: 0, items: [] };
            rackPlans.set(key, plan);
          }
          plan.volumeM3 += share;
          plan.items.push(entry);
        });
        return;
      }
      if (floorCells.length) {
        const units = inventoryUnitsForVolume(entry.volumeM3, data);
        const fillZones = new Set(floorCells.map((cell) => floorAt(cell.col, cell.row)));
        const fillFrom = (fillZones.has("floorE") || fillZones.has("dock"))
          ? "east"
          : ((fillZones.has("floorC") || fillZones.has("floorD")) ? "south" : "north");
        const ordered = autoSortCells(floorCells, fillFrom);
        if (ordered.length === 1) {
          // A location covering a single floor cell is a one-pallet slot.
          // Never stack a second full or partial pallet on it.
          const cell = ordered[0];
          const plan = ensureFloorPlan(cell);
          if (units.full >= 1) {
            if (plan.full === 0 && !plan.partialTier) {
              plan.full = 1;
              plan.volumeM3 = (plan.volumeM3 || 0) + (data.pallet.fullVolumeM3 || 2.2293072);
            } else {
              overflow += Math.max(1, units.equivalents);
            }
            if (units.equivalents > 1) overflow += units.equivalents - 1;
          } else if (units.tier) {
            if (plan.full === 0 && !plan.partialTier) {
              plan.partialTier = units.tier;
              plan.volumeM3 = (plan.volumeM3 || 0) + units.tier / 4 * (data.pallet.fullVolumeM3 || 2.2293072);
            } else {
              overflow += units.tier / 4;
            }
          }
          if (!plan.items.includes(entry)) plan.items.push(entry);
          return;
        }
        // Materialise plans for every cell so a remainder can use an empty
        // cell instead of being forced onto a partially filled one.
        ordered.forEach((cell) => ensureFloorPlan(cell));
        let full = units.full;
        const usedCells = [];
        ordered.forEach((cell) => {
          if (full <= 0) return;
          const plan = ensureFloorPlan(cell);
          const room = Math.max(0, 2 - plan.full);
          if (!room) return;
          const add = Math.min(room, full);
          plan.full += add;
          full -= add;
          plan.volumeM3 = (plan.volumeM3 || 0) + add * (data.pallet.fullVolumeM3 || 2.2293072);
          usedCells.push(plan);
        });
        if (full > 0) {
          // Remaining full pallets exceed the available floor stack capacity.
          overflow += full;
        }
        let partialPlaced = false;
        if (units.tier > 0) {
          const partialCandidates = ordered
            .map((cell) => floorPlans.get(cellKey(cell.col, cell.row)))
            .filter((plan) => plan && !plan.partialTier && !inventoryCellHasManualCargo(plan.cell));
          // Prefer a still-empty floor cell, then a cell with one full pallet.
          // This keeps the corrected layout "2 full stacked / 1 full / quarter"
          // instead of putting the quarter on top of the single full.
          const partialCell = partialCandidates.find((plan) => plan.full === 0)
            || partialCandidates.find((plan) => plan.full < 2)
            || partialCandidates[0];
          if (partialCell) {
            partialCell.partialTier = units.tier;
            partialCell.volumeM3 = (partialCell.volumeM3 || 0) + units.tier / 4 * (data.pallet.fullVolumeM3 || 2.2293072);
            usedCells.push(partialCell);
            partialPlaced = true;
          } else {
            // Try a cell with two full pallets as a third layer.
            const fallback = ordered
              .map((cell) => floorPlans.get(cellKey(cell.col, cell.row)))
              .find((plan) => plan && !plan.partialTier && !inventoryCellHasManualCargo(plan.cell));
            if (fallback) {
              fallback.partialTier = units.tier;
              fallback.volumeM3 = (fallback.volumeM3 || 0) + units.tier / 4 * (data.pallet.fullVolumeM3 || 2.2293072);
              usedCells.push(fallback);
              partialPlaced = true;
            }
          }
          if (!partialPlaced) overflow += units.tier / 4;
        }
        usedCells.forEach((plan) => {
          items.forEach((item) => {
            if (!plan.items.includes(item)) plan.items.push(item);
          });
        });
        return;
      }
      unmatchedLocations += 1;
    });

    let floorCargo = 0;
    let rackCargo = 0;
    let shelfBoxes = 0;
    let totalVolume = aggregate.records.reduce((sum, entry) => sum + entry.volumeM3, 0);

    floorPlans.forEach((plan) => {
      if (inventoryCellHasManualCargo(plan.cell)) return;
      const layers = [];
      const itemLines = inventoryItemsFor(plan.items);
      if (!itemLines.length) return;
      for (let i = 0; i < plan.full; i += 1) {
        const layer = makeLayer(1.8, [], "standard");
        layer.itemLines = itemLines;
        layers.push(layer);
      }
      if (plan.partialTier) {
        const layer = makeLayer(PALLET_HEIGHT_PRESETS[plan.partialTier - 1], [], "standard");
        layer.itemLines = itemLines;
        layers.push(layer);
      }
      if (!layers.length) return;
      const cargo = makeCargoObject(plan.cell.col, plan.cell.row, layers, 0, "standard");
      cargo.autoGenerated = true;
      cargo.autoSource = INVENTORY_VOLUME_SOURCE;
      cargo.autoTarget = "floor";
      cargo.itemLines = itemLines;
      cargo.volumeM3 = plan.volumeM3 || 0;
      cargo.palletEquivalents = plan.full + (plan.partialTier ? plan.partialTier / 4 : 0);
      layout.objects.push(cargo);
      floorCargo += 1;
    });

    rackPlans.forEach((plan) => {
      if (inventoryRackHasManualCargo(plan.rack, plan.slot)) return;
      const units = inventoryUnitsForVolume(plan.volumeM3, data);
      if (units.equivalents > 1) overflow += units.equivalents - 1;
      const height = units.full >= 1 ? 1.8 : units.partialHeight;
      if (!height) return;
      const itemLines = inventoryItemsFor(plan.items);
      if (!itemLines.length) return;
      const layer = makeLayer(height, [], "standard");
      layer.itemLines = itemLines;
      const cargo = makeCargoObject(plan.cell.col, plan.cell.row, [layer], 0, "standard");
      cargo.rackId = plan.rack.id;
      cargo.rackSlotId = plan.slot.id;
      cargo.autoGenerated = true;
      cargo.autoSource = INVENTORY_VOLUME_SOURCE;
      cargo.autoTarget = "bigRack";
      cargo.autoLevel = "lower";
      cargo.itemLines = itemLines;
      cargo.volumeM3 = plan.volumeM3;
      cargo.palletEquivalents = Math.min(1, units.equivalents);
      layout.objects.push(cargo);
      rackCargo += 1;
    });

    layout.objects.forEach((obj) => {
      if (obj.kind !== "smallShelf" || !Array.isArray(obj.slots)) return;
      obj.slots.forEach((slot) => {
        if (slot.autoGenerated && shelfSlotOccupied(slot)) shelfBoxes += 1;
      });
    });

    const saved = saveState(true);
    if (!opts.skipHash) setInventoryVolumeHash(true);
    renderAllObjects();
    renderOperationUI();
    updateTopStats();
    drawMinimap();
    updateEditorInspector();
    return {
      saved,
      records: aggregate.records.length,
      matchedLocations: matchedLocationSet.size,
      unmatchedLocations,
      unresolved,
      floorCargo,
      rackCargo,
      shelfBoxes,
      totalVolume,
      overflow
    };
  }

  function normalizeAutoCell(raw) {
    if (Array.isArray(raw) && raw.length >= 2) {
      const col = Number(raw[0]);
      const row = Number(raw[1]);
      return Number.isInteger(col) && Number.isInteger(row) ? { col, row } : null;
    }
    if (raw && typeof raw === "object") {
      const col = Number(raw.col);
      const row = Number(raw.row);
      return Number.isInteger(col) && Number.isInteger(row) ? { col, row } : null;
    }
    return null;
  }

  function normalizeAutoFillFrom(value) {
    const next = String(value || "").toLowerCase();
    return ["east", "west", "north", "south"].includes(next) ? next : AUTO_FILL_DEFAULT;
  }

  function normalizeAutoLevel(value) {
    return String(value || "").toLowerCase() === "upper" ? "upper" : "lower";
  }

  function autoItemKeyFrom(entry) {
    if (entry.key) return String(entry.key).trim().slice(0, 64);
    if (entry.kind === "special") return "SPECIAL:" + normalizeAutoCargoType(entry.cargoType).toUpperCase();
    if (entry.sku) return "SKU:" + String(entry.sku).trim().slice(0, 40);
    return "";
  }

  function normalizeAutoItem(entry, errors) {
    if (!entry || typeof entry !== "object") return null;
    const sku = typeof entry.sku === "string" ? entry.sku.trim().slice(0, 40) : "";
    const kind = entry.kind === "special" ? "special" : (sku ? "normal" : "special");
    if (kind === "normal" && !sku) {
      errors.push("普通货物缺少 SKU。");
      return null;
    }
    const cargoType = kind === "normal" ? "standard" : normalizeAutoCargoType(entry.cargoType || entry.type);
    const key = autoItemKeyFrom({ ...entry, kind, sku, cargoType });
    if (!key) {
      errors.push("无法确定货物项 key。");
      return null;
    }
    const label = String(entry.label || (kind === "normal" ? sku : CARGO_VARIANTS[cargoType].label)).slice(0, 40);
    const spec = normalizeSkuSpec(entry);
    return {
      key,
      kind,
      sku: kind === "normal" ? sku : "",
      cargoType,
      heightTier: clamp(Math.round(Number(entry.heightTier) || 2), 1, 4),
      label,
      dims: spec ? spec.dims : null,
      weightKg: spec ? spec.weight : null
    };
  }

  function normalizeAutoLoad(raw) {
    const errors = [];
    const warnings = [];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { errors: ["数据必须是 JSON 对象。"], warnings, bins: [], items: new Map(), stock: [] };
    }
    const items = new Map();
    const addItem = (item) => {
      if (!item) return;
      if (!items.has(item.key)) items.set(item.key, item);
    };
    const rawItems = Array.isArray(raw.items)
      ? raw.items
      : (raw.items && typeof raw.items === "object" ? Object.values(raw.items) : []);
    rawItems.forEach((entry) => addItem(normalizeAutoItem(entry, errors)));

    const binByCode = new Map();
    (Array.isArray(raw.bins) ? raw.bins : []).forEach((entry) => {
      if (!entry || typeof entry !== "object") return;
      const code = normalizeBinCode(entry.code || entry.bin);
      if (!code) {
        errors.push("库位缺少编码。");
        return;
      }
      const cells = [];
      const seen = new Set();
      (Array.isArray(entry.cells) ? entry.cells : []).forEach((rawCell) => {
        const cell = normalizeAutoCell(rawCell);
        if (!cell || !inBounds(cell.col, cell.row)) return;
        const key = cellKey(cell.col, cell.row);
        if (seen.has(key)) return;
        seen.add(key);
        cells.push(cell);
      });
      if (!cells.length) {
        warnings.push("库位 " + code + " 没有有效的地坪。");
        return;
      }
      const existing = binByCode.get(code);
      if (existing) {
        cells.forEach((cell) => {
          if (!existing.cells.some((c) => c.col === cell.col && c.row === cell.row)) existing.cells.push(cell);
        });
        return;
      }
      binByCode.set(code, { code, cells, fillFrom: normalizeAutoFillFrom(entry.fillFrom || entry.direction) });
    });

    const stock = [];
    (Array.isArray(raw.stock) ? raw.stock : []).forEach((entry) => {
      if (!entry || typeof entry !== "object") return;
      const bin = normalizeBinCode(entry.bin || entry.binCode);
      if (!bin) {
        warnings.push("库存行缺少库位编码，已跳过。");
        return;
      }
      const requestedItem = String(entry.item || entry.itemKey || "").trim();
      let item = requestedItem ? items.get(requestedItem) : null;
      if (!item) {
        const keySku = requestedItem.startsWith("SKU:") ? requestedItem.slice(4).trim() : "";
        const keySpecial = requestedItem.startsWith("SPECIAL:") ? requestedItem.slice(8).trim() : "";
        const inferredSku = typeof entry.sku === "string" ? entry.sku.trim() : keySku;
        const inferredType = normalizeAutoCargoType(entry.cargoType || entry.type || keySpecial);
        const inferred = normalizeAutoItem({
          key: requestedItem,
          kind: inferredSku ? "normal" : "special",
          sku: inferredSku,
          cargoType: inferredSku ? "standard" : inferredType,
          heightTier: entry.heightTier,
          label: entry.label
        }, errors);
        if (inferred) {
          item = inferred;
          addItem(item);
        }
      }
      if (!item) {
        warnings.push("库位 " + bin + " 的库存没有可用 SKU/货物项，已跳过。");
        return;
      }
      const qty = Math.max(0, Math.round(Number(entry.qty !== undefined ? entry.qty : entry.quantity) || 0));
      const palletCount = entry.palletCount !== undefined
        ? Math.max(0, Math.round(Number(entry.palletCount) || 0))
        : undefined;
      stock.push({
        bin,
        item,
        qty,
        palletCount,
        heightTier: clamp(Math.round(Number(entry.heightTier) || item.heightTier || 2), 1, 4),
        level: normalizeAutoLevel(entry.level),
        priority: Number(entry.priority) || 0
      });
    });

    [...new Set(stock.map((line) => line.bin))].forEach((code) => {
      if (binByCode.has(code)) return;
      const cells = floorBinCellsForCode(code);
      if (cells.length) {
        binByCode.set(code, { code, cells, fillFrom: AUTO_FILL_DEFAULT });
      } else {
        warnings.push("库存引用的库位 " + code + " 尚未定义，已跳过。");
      }
    });

    if (!stock.length) errors.push("没有可装载的库存数据。");
    if (!binByCode.size) errors.push("没有可用的地坪库位数据。");
    return { errors, warnings, bins: [...binByCode.values()], items, stock };
  }

  function applyAutoBins(binDefs) {
    const bins = floorBinsObject();
    const targetCellsByCode = new Map();
    binDefs.forEach((entry) => {
      targetCellsByCode.set(entry.code, new Set(entry.cells.map((cell) => cellKey(cell.col, cell.row))));
    });
    // Preserve the existing binding order in every cell. Auto loading must
    // not remove-and-append codes that are already bound to the same cell;
    // doing so used to reorder the 16 shelf locations and visibly scramble
    // the shelf grid/model after every load.
    Object.keys(bins).forEach((key) => {
      if (!Array.isArray(bins[key])) return;
      bins[key] = bins[key].filter((code) => {
        const targets = targetCellsByCode.get(code);
        return !targets || targets.has(key);
      });
      if (!bins[key].length) delete bins[key];
    });
    binDefs.forEach((entry) => {
      entry.cells.forEach((cell) => {
        const key = cellKey(cell.col, cell.row);
        const list = Array.isArray(bins[key]) ? bins[key].slice() : [];
        if (!list.includes(entry.code)) list.push(entry.code);
        bins[key] = list;
      });
    });
    return binDefs.length;
  }

  function autoTargetIndex() {
    const rackCells = new Map();
    const shelfCells = new Map();
    const blocked = new Set();
    layout.objects.forEach((obj) => {
      if (obj.kind === "cargo") {
        if (!obj.rackId && obj.layers && obj.layers.length) blocked.add(cellKey(obj.col, obj.row));
        return;
      }
      if (obj.kind === "bigRack") {
        (obj.slots || []).forEach((slot) => {
          const cell = rackSlotBayCell(obj, slot);
          const key = cellKey(cell.col, cell.row);
          let entry = rackCells.get(key);
          if (!entry) {
            entry = { rack: obj, cell, levels: {} };
            rackCells.set(key, entry);
          }
          if (!entry.levels[slot.level]) entry.levels[slot.level] = slot;
        });
        return;
      }
      if (obj.kind === "smallShelf") {
        (obj.slots || []).forEach((slot) => {
          const cell = shelfSlotBayCell(obj, slot);
          const key = cellKey(cell.col, cell.row);
          let entry = shelfCells.get(key);
          if (!entry) {
            entry = { shelf: obj, cell, slots: [] };
            shelfCells.set(key, entry);
          }
          entry.slots.push(slot);
        });
        return;
      }
      objectFootprint(obj).forEach((cell) => blocked.add(cellKey(cell.col, cell.row)));
    });
    shelfCells.forEach((entry) => {
      entry.slots.sort((a, b) => smallShelfSlotLocationRank(a) - smallShelfSlotLocationRank(b));
    });
    return { rackCells, shelfCells, blocked };
  }

  function autoSortCells(cells, fillFrom) {
    const direction = normalizeAutoFillFrom(fillFrom);
    return cells.slice().sort((a, b) => {
      if (direction === "west") return a.col - b.col || a.row - b.row;
      if (direction === "north") return a.row - b.row || a.col - b.col;
      if (direction === "south") return b.row - a.row || a.col - b.col;
      return b.col - a.col || a.row - b.row;
    });
  }

  function autoBinTarget(bin, index) {
    const rackCells = [];
    const shelfCells = [];
    const floorCells = [];
    bin.cells.forEach((cell) => {
      const key = cellKey(cell.col, cell.row);
      if (index.rackCells.has(key)) rackCells.push(cell);
      else if (index.shelfCells.has(key)) shelfCells.push(cell);
      else if (!index.blocked.has(key)) floorCells.push(cell);
    });
    return {
      bin,
      type: rackCells.length ? "rack" : (shelfCells.length ? "shelf" : "floor"),
      rackCells,
      shelfCells,
      floorCells: autoSortCells(floorCells, bin.fillFrom),
      cellsCount: bin.cells.length
    };
  }

  function mergeAutoItemLine(group, line) {
    // A rack cell can carry several bound location codes. Keep the exact
    // location per SKU line instead of collapsing all lines by SKU.
    const location = String(line.bin || "").trim();
    const lineKey = location + "|" + line.item.key;
    const existing = group.items.get(lineKey);
    if (existing) {
      existing.qty += line.qty;
      existing.heightTier = Math.max(existing.heightTier, line.heightTier);
      return;
    }
    group.items.set(lineKey, {
      key: line.item.key,
      kind: line.item.kind,
      sku: line.item.sku,
      cargoType: line.item.cargoType,
      label: line.item.label,
      dims: line.item.dims || null,
      weightKg: line.item.weightKg || null,
      location,
      qty: line.qty,
      heightTier: line.heightTier
    });
  }

  function buildAutoLoadPlan(config, index) {
    const summary = {
      bins: config.bins.length,
      stockLines: config.stock.length,
      floorCargo: 0,
      floorPallets: 0,
      rackPallets: 0,
      shelfBoxes: 0,
      ignored: 0,
      warnings: config.warnings.slice()
    };
    const stockByBin = new Map();
    config.stock.forEach((line) => {
      if (!stockByBin.has(line.bin)) stockByBin.set(line.bin, []);
      stockByBin.get(line.bin).push(line);
    });
    const floorJobs = [];
    const floorApplied = [];
    const rackGroups = new Map();
    const shelfGroups = new Map();

    config.bins.forEach((bin) => {
      const target = autoBinTarget(bin, index);
      const lines = (stockByBin.get(bin.code) || []).slice().sort((a, b) => a.priority - b.priority);
      if (target.type === "rack") {
        lines.forEach((line) => {
          if (line.qty <= 0) return;
          const level = line.level === "upper" ? 1 : 0;
          target.rackCells.forEach((cell) => {
            const cellTarget = index.rackCells.get(cellKey(cell.col, cell.row));
            if (!cellTarget || !cellTarget.levels[level]) {
              summary.ignored += line.qty;
              return;
            }
            const groupKey = cellTarget.rack.id + "|" + cellKey(cell.col, cell.row) + "|" + level;
            let group = rackGroups.get(groupKey);
            if (!group) {
              group = { rack: cellTarget.rack, cell, level, slot: cellTarget.levels[level], items: new Map() };
              rackGroups.set(groupKey, group);
            }
            mergeAutoItemLine(group, line);
          });
        });
        return;
      }
      if (target.type === "shelf") {
        lines.forEach((line) => {
          if (line.qty <= 0 || line.item.kind !== "normal") {
            if (line.item.kind === "special") summary.ignored += line.qty;
            return;
          }
          target.shelfCells.forEach((cell) => {
            const key = cellKey(cell.col, cell.row);
            let group = shelfGroups.get(key);
            if (!group) {
              const shelfTarget = index.shelfCells.get(key);
              if (!shelfTarget) return;
              group = { cell, shelf: shelfTarget.shelf, slots: shelfTarget.slots, assignments: new Map() };
              shelfGroups.set(key, group);
            }
            const codes = floorBinCodesAt(cell.col, cell.row);
            const lineBin = String(line.bin || "");
            const codeIndex = codes.findIndex((code) => code === lineBin ||
              code.toUpperCase() === lineBin.toUpperCase());
            let slot = codeIndex >= 0 ? group.slots[codeIndex] : null;
            // A bound floor must match exclusively by its own code. Never
            // drop a SKU into an arbitrary empty box just because matching
            // failed; that was the source of the scrambled shelf layout.
            if (!slot && !codes.length) {
              slot = group.slots.find((candidate) => !group.assignments.has(candidate.id));
            }
            if (!slot || group.assignments.has(slot.id)) {
              summary.ignored += Math.max(1, line.qty);
              return;
            }
            group.assignments.set(slot.id, {
              slot,
              key: line.item.key,
              label: line.item.label,
              sku: line.item.sku,
              location: lineBin,
              dims: line.item.dims || null,
              weightKg: line.item.weightKg || null,
              priority: line.priority
            });
          });
        });
        return;
      }
      lines.forEach((line) => {
        if (line.qty <= 0) return;
        if (line.level === "upper") {
          summary.ignored += line.qty;
          return;
        }
        floorJobs.push({ target, line, plan: resolvePalletPlan(line, line.item, "floor") });
      });
    });

    floorJobs.sort((a, b) => a.line.priority - b.line.priority || a.line.bin.localeCompare(b.line.bin));
    const claimed = new Set();
    floorJobs.forEach(({ target, line, plan }) => {
      if (!plan.palletCount) return;
      let remaining = plan.palletCount;
      const maxStack = target.cellsCount === 1 ? 1 : 2;
      target.floorCells.forEach((cell) => {
        if (remaining <= 0) return;
        const key = cellKey(cell.col, cell.row);
        if (claimed.has(key) || index.blocked.has(key)) return;
        const take = Math.min(maxStack, remaining);
        if (take <= 0) return;
        claimed.add(key);
        summary.floorCargo += 1;
        summary.floorPallets += take;
        remaining -= take;
        floorApplied.push({
          cell,
          item: line.item,
          bin: line.bin,
          take,
          heightTier: plan.heightTier,
          height: plan.height
        });
      });
      if (remaining > 0) summary.ignored += remaining;
    });

    const appliedRackGroups = [];
    rackGroups.forEach((group) => {
      const occupied = layout.objects.some((obj) =>
        obj.kind === "cargo" && obj.rackId === group.rack.id && obj.rackSlotId === group.slot.id && obj.layers && obj.layers.length
      );
      if (occupied) {
        group.items.forEach((item) => { summary.ignored += item.qty; });
        return;
      }
      appliedRackGroups.push(group);
      summary.rackPallets += 1;
    });

    const appliedShelfGroups = [];
    shelfGroups.forEach((group) => {
      appliedShelfGroups.push(group);
      summary.shelfBoxes += group.assignments.size;
    });

    return { summary, floorJobs: floorApplied, rackGroups: appliedRackGroups, shelfGroups: appliedShelfGroups };
  }

  function createAutoFloorCargo(op) {
    const variant = normalizeCargoVariant(op.item.cargoType);
    const layers = [];
    for (let i = 0; i < op.take; i += 1) {
      layers.push(makeLayer(op.height, [], variant));
    }
    const cargo = makeCargoObject(op.cell.col, op.cell.row, layers, 0, variant);
    cargo.autoGenerated = true;
    cargo.autoSource = "autoLoad";
    cargo.autoTarget = "floor";
    cargo.autoBin = op.bin;
    cargo.autoLevel = "floor";
    cargo.itemLines = [{
      key: op.item.key,
      kind: op.item.kind,
      sku: op.item.sku,
      cargoType: op.item.cargoType,
      label: op.item.label,
      location: op.bin,
      dims: op.item.dims || null,
      weightKg: op.item.weightKg || null,
      qty: op.take,
      heightTier: op.heightTier
    }];
    layers.forEach((layer) => { layer.itemLines = cargo.itemLines; });
    layout.objects.push(cargo);
    return cargo;
  }

  function createAutoRackCargo(group) {
    const itemLines = [...group.items.values()].map((item) => ({
      ...item,
      location: item.location || ""
    }));
    const primary = itemLines[0];
    if (!primary) return null;
    const heightTier = Math.max(...itemLines.map((item) => item.heightTier || 2));
    const variant = normalizeCargoVariant(primary.cargoType);
    const layer = makeLayer(autoTierHeight(heightTier), [], variant);
    layer.itemLines = itemLines;
    const cargo = {
      id: uid("STK", layout.nextCargoNo++, 3),
      kind: "cargo",
      col: group.cell.col,
      row: group.cell.row,
      rotation: 0,
      variant,
      layers: [layer],
      rackId: group.rack.id,
      rackSlotId: group.slot.id,
      autoGenerated: true,
      autoSource: "autoLoad",
      autoTarget: "bigRack",
      autoLevel: group.level === 1 ? "upper" : "lower",
      itemLines
    };
    layout.objects.push(cargo);
    return cargo;
  }

  function applyAutoLoadPlan(plan) {
    plan.floorJobs.forEach(createAutoFloorCargo);
    plan.rackGroups.forEach((group) => {
      const occupied = layout.objects.some((obj) =>
        obj.kind === "cargo" && obj.rackId === group.rack.id && obj.rackSlotId === group.slot.id && obj.layers && obj.layers.length
      );
      if (!occupied) createAutoRackCargo(group);
    });
    plan.shelfGroups.forEach((group) => {
      group.slots.forEach((slot) => {
        slot.present = false;
        slot.autoGenerated = true;
        slot.itemKey = "";
        slot.itemLabel = "";
        slot.autoLocation = "";
        slot.note = "";
      });
      group.assignments.forEach((item) => {
        const slot = item.slot;
        if (!slot) return;
        slot.present = true;
        slot.autoGenerated = true;
        slot.itemKey = item.key;
        slot.itemLabel = item.label;
        slot.autoLocation = item.location || "";
        slot.height = 0.26;
      });
    });
  }

  function clearAutoGeneratedLoad(options) {
    const opts = options || {};
    let removedCargo = 0;
    let clearedSlots = 0;
    const before = layout.objects.length;
    layout.objects = layout.objects.filter((obj) => {
      if (obj.autoGenerated) {
        // Inventory Excel only rebuilds floor / shelf / lower-rack cargo. The
        // big-rack upper level is owned by the stock-load workflow and must
        // survive an inventory import.
        if (opts.preserveStockUpper && obj.autoSource === "stockExcel" &&
            obj.autoTarget === "bigRack" && obj.autoLevel === "upper") {
          return true;
        }
        removedCargo += 1;
        return false;
      }
      return true;
    });
    layout.objects.forEach((obj) => {
      if (obj.kind !== "smallShelf" || !Array.isArray(obj.slots)) return;
      obj.slots.forEach((slot) => {
        if (slot.autoGenerated !== true) return;
        slot.present = false;
        slot.autoGenerated = false;
        slot.itemKey = "";
        slot.itemLabel = "";
        slot.autoLocation = "";
        slot.note = "";
        clearedSlots += 1;
      });
    });
    if (selected.cargoId && !getCargo(selected.cargoId)) {
      selected = { cargoId: null, layerId: null };
    }
    // Clearing auto-generated cargo leaves inventory-volume mode; the volume
    // apply itself re-enables this after rebuilding.
    setInventoryVolumeHash(false);
    if (!opts.skipRender) {
      saveState(true);
      renderAllObjects();
      renderOperationUI();
      updateTopStats();
      drawMinimap();
      updateEditorInspector();
      showToast("已清除自动装载货物（" + removedCargo + " 托 / " + clearedSlots + " 箱位）。", "success", "×");
    }
    return { removedCargo, clearedSlots, removedObjects: before - layout.objects.length };
  }

  function buildAutoLoadExampleData() {
    const blocked = new Set();
    layout.objects.forEach((obj) => {
      if (obj.kind === "cargo" && obj.rackId) return;
      objectFootprint(obj).forEach((cell) => blocked.add(cellKey(cell.col, cell.row)));
    });
    const bins = [];
    const items = [];
    const stock = [];
    const addNormal = (sku, tier, dims, weightKg) => {
      items.push({ key: "SKU:" + sku, kind: "normal", sku, cargoType: "standard", heightTier: tier, dims, weightKg });
    };
    addNormal("DEMO-A", 2, [580, 430, 360], 12.6);
    addNormal("DEMO-B", 3, [420, 320, 280], 8.4);
    addNormal("DEMO-C", 1, [300, 220, 180], 3.2);
    items.push({ key: "SPECIAL:CBT", kind: "special", cargoType: "cbt", heightTier: 2 });
    items.push({ key: "SPECIAL:CONSUMABLE", kind: "special", cargoType: "consumable", heightTier: 1 });

    // Find one horizontal five-cell open strip for the demonstrator.
    let floorCells = [];
    for (let row = layout.rows - 1; row >= 0 && !floorCells.length; row -= 1) {
      for (let col = 0; col <= layout.cols - 5 && !floorCells.length; col += 1) {
        const candidate = [];
        for (let i = 0; i < 5; i += 1) {
          if (blocked.has(cellKey(col + i, row))) break;
          candidate.push({ col: col + i, row });
        }
        if (candidate.length === 5) floorCells = candidate;
      }
    }
    if (floorCells.length) {
      bins.push({ code: "AUTO-FLOOR", cells: floorCells, fillFrom: "east" });
      stock.push({ bin: "AUTO-FLOOR", item: "SPECIAL:CBT", qty: 5, palletCount: 5, heightTier: 2, priority: 1 });
    }

    const rack = layout.objects.find((obj) => obj.kind === "bigRack" && Array.isArray(obj.slots) && obj.slots.length);
    if (rack) {
      const slot = rack.slots.find((entry) => entry.level === 0) || rack.slots[0];
      const cell = rackSlotBayCell(rack, slot);
      bins.push({ code: "AUTO-RACK", cells: [cell], fillFrom: "east" });
      stock.push({ bin: "AUTO-RACK", item: "SKU:DEMO-A", qty: 1, palletCount: 1, level: "lower", priority: 1 });
      stock.push({ bin: "AUTO-RACK", item: "SKU:DEMO-B", qty: 1, palletCount: 1, level: "lower", priority: 2 });
      stock.push({ bin: "AUTO-RACK", item: "SPECIAL:CBT", qty: 1, palletCount: 1, level: "lower", priority: 3 });
      const upperSlot = rack.slots.find((entry) => entry.level === 1);
      if (upperSlot) {
        stock.push({ bin: "AUTO-RACK", item: "SPECIAL:CONSUMABLE", qty: 1, palletCount: 1, level: "upper", priority: 1 });
      }
    }

    const shelf = layout.objects.find((obj) => obj.kind === "smallShelf" && Array.isArray(obj.slots) && obj.slots.length);
    if (shelf) {
      const slot = shelf.slots[0];
      const cell = shelfSlotBayCell(shelf, slot);
      bins.push({ code: "AUTO-SHELF", cells: [cell], fillFrom: "east" });
      stock.push({ bin: "AUTO-SHELF", item: "SKU:DEMO-A", qty: 1, priority: 1 });
      stock.push({ bin: "AUTO-SHELF", item: "SKU:DEMO-B", qty: 1, priority: 2 });
      stock.push({ bin: "AUTO-SHELF", item: "SKU:DEMO-C", qty: 1, priority: 3 });
    }

    if (!bins.length) return "";
    return JSON.stringify({ bins, items, stock }, null, 2);
  }

  function applyAutoLoadData(raw, options) {
    const opts = options || {};
    const config = normalizeAutoLoad(raw);
    if (config.errors.length) throw new Error(config.errors.join(" "));
    clearAutoGeneratedLoad({ skipRender: true, skipSave: true, preserveStockUpper: !!opts.preserveStockUpper });
    applyAutoBins(config.bins);
    const index = autoTargetIndex();
    const plan = buildAutoLoadPlan(config, index);
    applyAutoLoadPlan(plan);
    saveState(true);
    renderAllObjects();
    renderOperationUI();
    updateTopStats();
    drawMinimap();
    updateEditorInspector();
    const summary = plan.summary;
    showToast(
      "自动装载完成：地坪 " + summary.floorPallets + " 托 / 大货架 " + summary.rackPallets + " 托 / 小货架 " + summary.shelfBoxes + " 箱。",
      "success",
      "▦"
    );
    return summary;
  }
  // -------------------------------------------------------------------------
  // Persistence & model validation
  // -------------------------------------------------------------------------
  function sanitizeTags(tags) {
    if (!Array.isArray(tags)) return [];
    const clean = [];
    tags.forEach((tag) => {
      if (typeof tag !== "string") return;
      const value = tag.trim().slice(0, 12);
      if (!value || clean.includes(value)) return;
      clean.push(value);
    });
    return clean.slice(0, MAX_TAGS);
  }

  function validateLoadedLayout(raw) {
    if (!raw || typeof raw !== "object") return null;
    const cols = clamp(Number(raw.cols) || DEFAULT_COLS, LIMITS.minCols, LIMITS.maxCols);
    const rows = clamp(Number(raw.rows) || DEFAULT_ROWS, LIMITS.minRows, LIMITS.maxRows);
    if (!Array.isArray(raw.floors) || raw.floors.length !== cols * rows) return null;
    const floors = raw.floors.map((f) => (FLOOR_DEFS[f] ? f : "concrete"));
    const objects = [];
    const usedCells = new Set();
    let nextCargoNo = Math.max(1, Number(raw.nextCargoNo) || 1);
    let nextPalletNo = Math.max(1, Number(raw.nextPalletNo) || 1);
    let nextObjectNo = Math.max(1, Number(raw.nextObjectNo) || 1);

    const rawObjects = Array.isArray(raw.objects) ? raw.objects : [];
    rawObjects.forEach((src) => {
      if (!src || !src.kind) return;
      if (src.kind === "cargo") {
        const rackId = typeof src.rackId === "string" && /^OBJ-\d+$/.test(src.rackId) ? src.rackId : null;
        const rackSlotId = typeof src.rackSlotId === "string" ? src.rackSlotId : null;
        const onRack = !!(rackId && rackSlotId);
        if (!onRack) {
          if (!Number.isInteger(src.col) || !Number.isInteger(src.row) || src.col < 0 || src.row < 0 || src.col >= cols || src.row >= rows) return;
          if (usedCells.has(cellKey(src.col, src.row))) return;
        }
        if (!Array.isArray(src.layers) || !src.layers.length) return;
        const layers = [];
        src.layers.slice(0, MAX_LAYERS).forEach((layer) => {
          if (!layer) return;
          let height = Number(layer.height);
          if (!Number.isFinite(height)) height = 1.3;
          layers.push({
            id: typeof layer.id === "string" && /^PLT-\d+$/.test(layer.id) ? layer.id : uid("PLT", nextPalletNo++, 4),
            height: snapPalletHeight(height),
            tags: sanitizeTags(layer.tags),
            variant: normalizeCargoVariant(layer.variant || src.variant),
            itemLines: sanitizeItemLines(layer.itemLines || src.itemLines, normalizeCargoVariant(layer.variant || src.variant))
          });
        });
        if (!layers.length) return;
        if (!onRack) usedCells.add(cellKey(src.col, src.row));
        const cargoAsset = ASSET_BY_KEY[src.assetKey];
        objects.push({
          id: typeof src.id === "string" && /^STK-\d+$/.test(src.id) ? src.id : uid("STK", nextCargoNo++, 3),
          kind: "cargo",
          col: Number.isInteger(src.col) ? src.col : 0,
          row: Number.isInteger(src.row) ? src.row : 0,
          rotation: Number(src.rotation) || 0,
          variant: normalizeCargoVariant(src.variant || layers[0].variant),
          assetKey: cargoAsset && cargoAsset.kind === "cargo" ? cargoAsset.key : undefined,
          layers,
          rackId: onRack ? rackId : null,
          rackSlotId: onRack ? rackSlotId : null,
          autoGenerated: src.autoGenerated === true,
          autoSource: typeof src.autoSource === "string" ? src.autoSource.slice(0, 32) : "",
          autoTarget: typeof src.autoTarget === "string" ? src.autoTarget.slice(0, 32) : "",
          autoLevel: typeof src.autoLevel === "string" ? src.autoLevel.slice(0, 16) : "",
          autoBin: typeof src.autoBin === "string" ? src.autoBin.slice(0, 32) : undefined,
          volumeM3: Number.isFinite(Number(src.volumeM3)) ? Number(src.volumeM3) : undefined,
          palletEquivalents: Number.isFinite(Number(src.palletEquivalents)) ? Number(src.palletEquivalents) : undefined,
          itemLines: sanitizeItemLines(src.itemLines, normalizeCargoVariant(src.variant || layers[0].variant))
        });
        return;
      }
      if (src.kind === "brand") {
        const product = brandProductConfig(src.brandProduct);
        const size = BRAND_SIZE_LABELS[src.size] ? src.size : "1x3";
        const mount = product.mounts.includes(src.mount) ? src.mount : product.defaultMount;
        const id = typeof src.id === "string" && /^OBJ-\d+$/.test(src.id) ? src.id : uid("OBJ", nextObjectNo++, 3);
        const obj = {
          id,
          kind: "brand",
          brandProduct: product.key,
          size,
          mount,
          rotation: Number(src.rotation) || 0
        };
        if (typeof src.variant === "string") obj.variant = src.variant.slice(0, 24);
        if (product.key === "poster" && src.panelStyle === "board" && mount !== "wall") obj.panelStyle = "board";
        if (typeof src.assetKey === "string" && ASSET_BY_KEY[src.assetKey] && ASSET_BY_KEY[src.assetKey].kind === "brand") {
          obj.assetKey = src.assetKey;
        }
        if (mount === "wall") {
          const config = brandSizeConfig(product.key, size);
          const wallLength = (src.wall === "left" ? rows : cols) * CELL + PADDING * 2;
          if (config.w > wallLength - 0.16) return;
          obj.wall = src.wall === "left" ? "left" : "back";
          obj.u = clamp(Number(src.u) || 0.5, 0, 1);
          obj.y = clamp(Number(src.y) || 2.2, config.h / 2 + 0.2, WALL_H - config.h / 2 - 0.15);
          objects.push(obj);
          return;
        }
        if (!Number.isInteger(src.col) || !Number.isInteger(src.row)) return;
        obj.col = src.col;
        obj.row = src.row;
        const cells = brandFootprintCells(obj);
        if (!cells.every((c) => c.col >= 0 && c.row >= 0 && c.col < cols && c.row < rows)) return;
        if (cells.some((c) => usedCells.has(cellKey(c.col, c.row)))) return;
        cells.forEach((c) => usedCells.add(cellKey(c.col, c.row)));
        objects.push(obj);
        return;
      }
      if (src.kind === "bigRack") {
        const orient = src.orient === "v" ? "v" : "h";
        const length = clamp(Math.round(Number(src.length) || 3), OBJECT_DEFS.bigRack.minLength, OBJECT_DEFS.bigRack.maxLength);
        const line = Math.round(Number(src.line) || 0);
        const start = Math.round(Number(src.start) || 0);
        const width = src.width === 1 ? 1 : 2;
        const id = typeof src.id === "string" && /^OBJ-\d+$/.test(src.id) ? src.id : uid("OBJ", nextObjectNo++, 3);
        const obj = {
          id,
          kind: "bigRack",
          line,
          start,
          length,
          orient,
          width,
          slots: makeRackSlots("OBJ-000", length, width)
        };
        // Rebuild with the real ID so generated slot IDs match the object.
        obj.slots = makeRackSlots(obj.id, length, width);
        applyLoadedSlots(obj, src.slots);
        if (!objectInsideGridFor(obj, cols, rows)) return;
        const cells = footprintFor(obj);
        if (cells.some((c) => c.col < 0 || c.row < 0 || c.col >= cols || c.row >= rows)) return;
        if (cells.some((c) => usedCells.has(cellKey(c.col, c.row)))) return;
        cells.forEach((c) => usedCells.add(cellKey(c.col, c.row)));
        objects.push(obj);
        // Older saves baked pallets directly into rack slots. Promote those
        // pallets to real cargo so they can be dragged off the rack.
        const legacyStock = Array.isArray(src.slots)
          ? src.slots.filter((rawSlot) => rawSlot && (rawSlot.present === true || rawSlot.hasPallet === true))
          : [];
        legacyStock.forEach((rawSlot) => {
          const slot = getObjectSlot(obj, rawSlot.id);
          if (!slot) return;
          const cell = rackSlotBayCell(obj, slot);
          const layerHeight = snapPalletHeight(Number(rawSlot.height) || 0.90);
          const tags = typeof rawSlot.note === "string" && rawSlot.note.trim()
            ? sanitizeTags([rawSlot.note.trim().slice(0, 12)])
            : [];
          objects.push({
            id: uid("STK", nextCargoNo++, 3),
            kind: "cargo",
            col: cell.col,
            row: cell.row,
            rotation: 0,
            layers: [{ id: uid("PLT", nextPalletNo++, 4), height: layerHeight, tags, variant: "standard" }],
            rackId: obj.id,
            rackSlotId: slot.id
          });
        });
        return;
      }
      if (src.kind === "smallShelf") {
        if (!Number.isInteger(src.col) || !Number.isInteger(src.row)) return;
        const length = clamp(Math.round(Number(src.length) || 2), OBJECT_DEFS.smallShelf.minLength, OBJECT_DEFS.smallShelf.maxLength);
        const id = typeof src.id === "string" && /^OBJ-\d+$/.test(src.id) ? src.id : uid("OBJ", nextObjectNo++, 3);
        const obj = {
          id,
          kind: "smallShelf",
          col: src.col,
          row: src.row,
          length,
          orient: src.orient === "v" ? "v" : "h",
          slots: []
        };
        obj.slots = makeShelfSlots(obj.id, length);
        applyLoadedSlots(obj, src.slots);
        const cells = footprintFor(obj);
        if (!cells.every((c) => c.col >= 0 && c.row >= 0 && c.col < cols && c.row < rows)) return;
        if (cells.some((c) => usedCells.has(cellKey(c.col, c.row)))) return;
        cells.forEach((c) => usedCells.add(cellKey(c.col, c.row)));
        objects.push(obj);
        return;
      }
      if (["desk", "jack", "restTable", "container", "cabinet", "stretchWrapper", "monitorRoom", "seedWall", "pantryCounter", "consumable", "gaylord"].includes(src.kind)) {
        if (!Number.isInteger(src.col) || !Number.isInteger(src.row)) return;
        const obj = {
          id: typeof src.id === "string" && /^OBJ-\d+$/.test(src.id) ? src.id : uid("OBJ", nextObjectNo++, 3),
          kind: src.kind,
          col: src.col,
          row: src.row,
          rotation: Number(src.rotation) || 0
        };
        const loadedAsset = typeof src.assetKey === "string" && ASSET_BY_KEY[src.assetKey] && ASSET_BY_KEY[src.assetKey].kind === src.kind
          ? ASSET_BY_KEY[src.assetKey]
          : null;
        if (src.kind === "desk" || src.kind === "restTable") {
          obj.width = clamp(Math.round(Number(src.width) || (loadedAsset && loadedAsset.width) || (src.kind === "desk" ? 2 : 1)), 1, 4);
        }
        if (src.kind === "container") {
          obj.width = clamp(Math.round(Number(src.width) || (loadedAsset && loadedAsset.width) || 3), 2, 4);
          obj.depth = clamp(Math.round(Number(src.depth) || (loadedAsset && loadedAsset.depth) || 2), 1, 3);
        }
        if (src.kind === "cabinet") {
          obj.width = cabinetWidthCells();
          obj.depth = cabinetDepthCells();
          obj.variant = src.variant === "fire" || (loadedAsset && loadedAsset.variant === "fire") ? "fire" : "electrical";
        }
        if (src.kind === "stretchWrapper" || src.kind === "monitorRoom" || src.kind === "seedWall" || src.kind === "pantryCounter") {
          const dims = newModelDimensions(obj);
          obj.width = dims.width;
          obj.depth = dims.depth;
          obj.rotation = (src.kind === "monitorRoom" || src.kind === "seedWall" || src.kind === "pantryCounter")
            ? normaliseRotation(Number(src.rotation) || 0)
            : 0;
        }
        if (src.kind === "consumable" || src.kind === "gaylord") {
          const defaultWidth = Number(loadedAsset && loadedAsset.width) || 1;
          const defaultDepth = Number(loadedAsset && loadedAsset.depth) || 1;
          obj.width = clamp(Math.round(Number(src.width) || defaultWidth), 1, 20);
          obj.depth = clamp(Math.round(Number(src.depth) || defaultDepth), 1, 20);
          obj.rotation = 0;
          obj.variant = src.kind === "consumable"
            ? normalizeConsumableType(src.variant || (loadedAsset && loadedAsset.variant))
            : normalizeGaylordTheme(src.theme || src.variant || (loadedAsset && loadedAsset.theme));
        }
        if (typeof src.variant === "string" && src.variant && !isNewModelKind(src.kind)) obj.variant = src.variant.slice(0, 32);
        if (loadedAsset) {
          obj.assetKey = loadedAsset.key;
          if (!obj.variant) obj.variant = loadedAsset.variant;
        }
        const cells = footprintFor(obj);
        if (!cells.every((c) => c.col >= 0 && c.row >= 0 && c.col < cols && c.row < rows)) return;
        if (cells.some((c) => usedCells.has(cellKey(c.col, c.row)))) return;
        cells.forEach((c) => usedCells.add(cellKey(c.col, c.row)));
        objects.push(obj);
      }
    });

    // Re-link cargo that lives inside a big rack. Invalid/orphaned entries are
    // discarded rather than materialised on the floor.
    const rackById = new Map(objects.filter((obj) => obj.kind === "bigRack").map((obj) => [obj.id, obj]));
    const occupiedRackSlots = new Set();
    for (let i = objects.length - 1; i >= 0; i -= 1) {
      const obj = objects[i];
      if (obj.kind !== "cargo" || !obj.rackId) continue;
      const rack = rackById.get(obj.rackId);
      const slot = rack ? getObjectSlot(rack, obj.rackSlotId) : null;
      if (!rack || !slot || occupiedRackSlots.has(slot.id)) {
        objects.splice(i, 1);
        continue;
      }
      occupiedRackSlots.add(slot.id);
      obj.col = rackSlotBayCell(rack, slot).col;
      obj.row = rackSlotBayCell(rack, slot).row;
      obj.layers = obj.layers.slice(0, 1);
    }

    const floorBins = {};
    if (raw.floorBins && typeof raw.floorBins === "object" && !Array.isArray(raw.floorBins)) {
      Object.keys(raw.floorBins).slice(0, cols * rows * 8).forEach((key) => {
        if (!/^\d+:\d+$/.test(key)) return;
        const [col, row] = key.split(":").map(Number);
        if (col < 0 || row < 0 || col >= cols || row >= rows) return;
        const list = Array.isArray(raw.floorBins[key]) ? raw.floorBins[key] : [];
        const codes = [];
        list.slice(0, MAX_BIN_CODES_PER_CELL).forEach((value) => {
          const code = normalizeBinCode(value);
          if (code && !codes.includes(code)) codes.push(code);
        });
        if (codes.length) floorBins[key] = codes;
      });
    }

    const locationCodes = [];
    const seenLocations = new Set();
    const rawLocations = Array.isArray(raw.locationCodes) ? raw.locationCodes : PROJECT_LOCATION_CODES;
    rawLocations.forEach((value) => {
      const code = normalizeBinCode(value);
      if (!code || seenLocations.has(code)) return;
      seenLocations.add(code);
      locationCodes.push(code);
    });

    return {
      version: 8,
      cols,
      rows,
      floors,
      objects,
      floorBins,
      locationCodes,
      nextCargoNo,
      nextPalletNo,
      nextObjectNo
    };
  }

  // Helpers used while validating a layout that is not yet assigned globally.
  function objectInsideGridFor(obj, cols, rows) {
    if (obj.kind === "brand") {
      if (obj.mount === "wall") return true;
      const cells = brandFootprintCells(obj);
      return cells.length > 0 && cells.every((c) => c.col >= 0 && c.row >= 0 && c.col < cols && c.row < rows);
    }
    if (obj.kind === "bigRack") {
      const minLine = rackWidthCells(obj) === 1 ? 0 : 1;
      if (obj.orient === "h") return obj.start >= 0 && obj.start + obj.length <= cols && obj.line >= minLine && obj.line < rows;
      return obj.start >= 0 && obj.start + obj.length <= rows && obj.line >= minLine && obj.line < cols;
    }
    return true;
  }

  function footprintFor(obj) {
    if (!obj) return [];
    if (obj.kind === "brand") return brandFootprintCells(obj);
    if (obj.kind === "bigRack") {
      const cells = [];
      const depthCells = rackWidthCells(obj);
      for (let i = 0; i < obj.length; i += 1) {
        if (obj.orient === "h") {
          if (depthCells === 1) cells.push({ col: obj.start + i, row: obj.line });
          else {
            cells.push({ col: obj.start + i, row: obj.line - 1 });
            cells.push({ col: obj.start + i, row: obj.line });
          }
        } else if (depthCells === 1) {
          cells.push({ col: obj.line, row: obj.start + i });
        } else {
          cells.push({ col: obj.line - 1, row: obj.start + i });
          cells.push({ col: obj.line, row: obj.start + i });
        }
      }
      return cells;
    }
    if (obj.kind === "smallShelf") {
      const result = [];
      for (let i = 0; i < obj.length; i += 1) {
        result.push({ col: obj.orient === "v" ? obj.col : obj.col + i, row: obj.orient === "v" ? obj.row + i : obj.row });
      }
      return result;
    }
    if (obj.kind === "container") {
      const width = containerWidthCells(obj);
      const depth = containerDepthCells(obj);
      const turn = mod(Math.round((obj.rotation || 0) / (Math.PI / 2)), 4);
      const cells = [];
      for (let i = 0; i < width; i += 1) {
        for (let j = 0; j < depth; j += 1) {
          cells.push(turn % 2 === 0
            ? { col: obj.col + i, row: obj.row + j }
            : { col: obj.col + j, row: obj.row + i });
        }
      }
      return cells;
    }
    if (obj.kind === "desk" || obj.kind === "restTable") {
      const width = furnitureWidthCells(obj);
      const turn = mod(Math.round((obj.rotation || 0) / (Math.PI / 2)), 4);
      const cells = [];
      for (let i = 0; i < width; i += 1) {
        cells.push(turn % 2 === 0
          ? { col: obj.col + i, row: obj.row }
          : { col: obj.col, row: obj.row + i });
      }
      return cells;
    }
    if (obj.kind === "cargo" && obj.rackId) return [];
    return [{ col: obj.col, row: obj.row }];
  }

  let storageWarningShown = false;

  function saveState() {return true}
  function setSaveLabel() {
    if(dom.editorSaveStatus)dom.editorSaveStatus.textContent="编辑草稿 · 完成时保存到服务器";
  }
  // -------------------------------------------------------------------------
  // Runtime state
  // -------------------------------------------------------------------------
  const memory = new Map();
  const sessionMemory={getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)};
  let layout = null;
  let dataWorkspace = {
    active: false,
    files: {
      model: null,
      locations: null,
      skus: null,
      stock: null,
      inventory: null
    },
    locations: [],
    skuMaster: new Map(),
    inventoryRows: [],
    stockRows: [],
    modelName: ""
  };
  let mode = "operation";
  let skuSpecBuiltin = new Map();
  let skuSpecOverrides = new Map();
  let skuSpecLookup = new Map();
  const snapshotSkuRecords = new Map();
  let skuSpecBuiltinMeta = { version: "", source: "", updatedAt: "" };
  let selected = { cargoId: null, layerId: null };
  let selectedShelfUnit = null;
  let lastOperationSelection = { cargoId: null, layerId: null };
  let selectedEditorObjectId = null;
  let editorSelectionIds = [];
  let objectClipboard = null;
  let selectedEditorSlotId = null;
  let editorSlotBay = 0;
  let editorCargoLayerCargoId = null;
  let editorCargoLayerId = null;
  const binEditState = { active: false, selected: new Set(), dragStart: null, dragCurrent: null, dragging: false, activeCode: null, hideObjects: false };
  const binLocationState = { tab: "unbound", query: "", page: 0, pageSize: 100, selected: new Set() };
  let editorState = {
    tool: "select",
    floorType: "operation",
    objectType: "cargo",
    assetCategory: "cargo",
    assetKey: "cargo-standard",
    variant: "standard",
    assetWidth: 1,
    assetDepth: 1,
    gaylordTheme: "cbt",
    brandProduct: "lightbox",
    brandSize: "1x3",
    brandVariant: null,
    brandMount: "floor",
    brandPanelStyle: "standard",
    placeLength: 4,
    placeOrient: "h",
    placeWidth: 2,
    hover: null,
    wallHover: null,
    drag: null,
    painting: false,
    paintAnchor: null,
    paintCurrent: null,
    selectedObjectId: null
  };

  const CAMERA_DISTANCE = 260;
  const CAMERA_NEAR = 0.1;
  const CAMERA_FAR = 900;
  let scene, camera, renderer, clock, raycaster, pointerNdc;
  let sunlight, fillLight;
  let worldRoot, shellRoot, floorRoot, objectRoot, cargoRoot, markerRoot, fxRoot, dragRoot, floorTagRoot;
  let actorsRoot = null;
  const actorList = [];
  const ACTORS_KEY = "pixelDepotActors.v1";
  const FLOOR_TAGS_KEY = "pixelDepotFloorTags.v1";
  const ACTOR_SPEED_SCALE = 3;
  const OP_PANEL_KEY = "pixelDepotOpPanelCollapsed.v1";
  let actorsEnabled = true;
  let floorTagsEnabled = true;
  let opPanelCollapsed = false;
  let activeOperationTab = "replenish";
  let floorPlane, floorTexture, floorCanvas, floorMaterial;
  let floorCellPx = 96;
  let floorTextureW = 0;
  let floorTextureH = 0;
  let floorPaintRoot = null;
  let floorRectPreview = null;
  const floorPaintMaterials = {};
  let gridOverlay;
  let cargoGroups = new Map();
  let cargoInteractive = [];
  let cargoInstanceRoot = null;
  let cargoPickProxies = [];
  let cargoProxyGeometry = null;
  let cargoProxyMaterial = null;
  let cargoRenderMode = "detailed";
  let shelfBoxBatches = new Map();
  let shelfBoxInstanceRoot = null;
  let editorPickables = [];
  let wallPickables = [];
  let allObjectGroups = new Map();
  let hoverState = { cargoId: null, layerId: null };
  let toastTimer = null;
  let saveFeedbackTimer = null;
  let dragState = null;
  let furnitureDrag = null;
  let pointer = {
    down: false,
    button: 0,
    mode: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
    pointerId: null,
    orbit: false,
    spacePressed: false
  };
  let panMode = false;

  const cameraState = {
    target: new THREE.Vector3(0, 1.0, 0),
    current: new THREE.Vector3(0, 1.0, 0),
    az: 0.74,
    el: 0.61,
    zoom: 0.95,
    targetAz: 0.74,
    targetEl: 0.61,
    targetZoom: 1,
    preset: "iso",
    width: 22,
    height: 18
  };

  // DOM handles are collected during boot.
  const dom = {};
  const FLOOR_MATERIAL_CACHE = new Map();
  const LINE_MATERIAL_CACHE = new Map();
  const MATERIAL_CACHE = new Map();
  const PENDING_GEOMETRY_DISPOSALS = new Set();
  const CONTACT_SHADOW_MATERIALS = new Map();
  const BIG_RACK_PLATE_MATERIALS = new Map();
  const RACK_SIDE_LOGO_MATERIALS = new Map();
  const BRAND_FLOOR_FACE_MATERIALS = new Map();
  const FLOOR_DECAL_MATERIALS = new Map();
  const OFFICE_SCREEN_MATERIALS = new Map();
  const NEW_ASSET_LABEL_MATERIALS = new Map();
  const NEW_ASSET_SCREEN_MATERIALS = new Map();
  let INSTANCED_CARGO_SHADOW_MATERIAL = null;
  let SCANNER_BEAM_MATERIAL = null;
  let BRAND_FLOOR_PROXY_MATERIAL = null;
  let BRAND_FLOOR_LAMP_MATERIAL = null;
  let WALL_PICK_PROXY_MATERIAL = null;
  let SCAN_DESK_SCREEN_MATERIAL = null;
  let SCAN_DESK_RED_STRIP_MATERIAL = null;
  let SCAN_DESK_SIGN_MATERIAL = null;
  let SCAN_DESK_LABEL_MATERIAL = null;
  let SCAN_DESK_PRINTER_LABEL_MATERIAL = null;
  let CABINET_GLASS_MATERIAL = null;
  let CABINET_AMBER_LIGHT_MATERIAL = null;
  let CABINET_RED_LIGHT_MATERIAL = null;
  let CONTAINER_GLASS_MATERIAL = null;
  let MONITOR_ROOM_GLASS_MATERIAL = null;
  let CONSUMABLE_WRAP_MATERIAL = null;
  let PANTRY_MARBLE_MATERIAL = null;
  const BRAND_TEXTURES = new Map();
  const BRAND_MATERIALS = new Map();
  const TEXTURES = { cargo: {}, contact: null, tab: {} };
  let brandRoot = null;
  let brandDecal = null;

  // -------------------------------------------------------------------------
  // DOM cache
  // -------------------------------------------------------------------------
  function cacheDom() {
    const ids = [
      "app", "stage", "scene", "loader", "loaderFill", "loaderPct",
      "statPallets", "statCargo", "statFree", "topMetrics", "modeIndicator",
      "editorToggleBtn", "editorToggleLabel", "helpBtn", "resetBtn", "mobileAddBtn",
      "opLeftPane", "opInspector", "opUnifiedPane", "opCollapseBtn", "opPanelLauncher", "operationTabBar",
      "binEditBtn", "binEditor", "binEditorMeta", "binSelectionCount", "binCodeInput",
      "binApplyBtn", "binRemoveBtn", "binClearSelectionBtn", "binCodeList",
      "binLocationLibrary", "binLocationTotal", "binLocationSearch", "binBoundCount", "binUnboundCount",
      "binLocationSelectPageBtn", "binLocationClearSelectedBtn", "binPendingCountLeft", "binLocationList",
      "binLocationPrev", "binLocationNext", "binLocationPage",
      "binPendingBind", "binPendingCountRight", "binPendingList", "binBindSelectedBtn", "binClearPendingBtn",
      "binAllCodeList", "binAllCount", "binHideObjects",
      "inspectorSideTag", "emptyState", "emptyAddBtn", "selectedState",
      "opInspectorEyebrow", "opInspectorTitle", "shelfUnitState", "shelfUnitId",
      "cargoSkuState", "cargoSkuList",
      "shelfUnitBay", "shelfUnitTitle", "shelfUnitGrid",
      "cargoTypeList", "addPalletBtn", "slotUsed", "slotTotal", "capacityFill", "capacityText",
      "gridSizeText", "minimap", "floorLegend", "leftEditorBtn",
      "selCargoId", "selSwatch", "selTypeEn", "selTypeName", "selLayerId", "selLocation", "autoCargoItems",
      "tagList", "tagPresets", "tagForm", "tagInput", "tagAddBtn", "tagCount",
      "selHeight", "selLevels", "selWeight", "heightValue", "heightPresetGrid",
      "layerList", "layerLimit", "addLayerBtn", "removeLayerBtn", "deleteCargoBtn",
      "saveLabel", "editorLeftPane", "editorRightPane", "selectToolBtn", "floorPalette",
      "objectPalette", "assetCategoryBar", "gridCols", "gridRows", "editorDoneBtn", "editorSideTag",
      "actorsToggleBtn", "displayToggleMenu", "displayActorsToggle", "displayFloorTagsToggle",
      "editorIdle", "editorIdleTitle", "editorIdleText", "editorProps", "editorPropSwatch",
      "slotEditor", "slotSummary", "slotBayPrev", "slotBayNext", "slotBayLabel", "slotBayInput", "slotMatrix",
      "slotDetail", "slotDetailTitle", "slotPresenceBtn", "slotHeightRange",
      "slotHeightValue", "slotNoteInput", "slotEditorHint", "slotHeightLabel",
      "slotHeightPresets", "slotHeightRangeRow",
      "editorPropsBtn", "editorToolsBtn",
      "editorPropEyebrow", "editorPropTitle", "editorPropMeta", "editLengthRow",
      "editLengthValue", "editLengthHint", "lengthMinusBtn", "lengthPlusBtn", "lengthInput",
      "editOrientRow", "orientHBtn", "orientVBtn", "editRotateRow", "rotateObjBtn",
      "editFootprintRow", "editFootprintValue", "editFootprintHint",
      "footprintWidthInput", "footprintWidthMinusBtn", "footprintWidthPlusBtn",
      "footprintDepthInput", "footprintDepthMinusBtn", "footprintDepthPlusBtn",
      "newAssetOptionsRow", "newAssetOptionsTitle", "newAssetOptionsGrid", "newAssetOptionsHint",
      "brandSetupRow", "brandSizeValue", "brandBoardBtn",
      "brandMountBlock", "brandFloorBtn", "brandWallBtn", "brandSetupHint",
      "editRackWidthRow", "editRackWidthValue", "editRackWidthHint", "rackWidth1Btn", "rackWidth2Btn",
      "slotCodePanel", "slotCodeLabel", "slotCodeInput", "slotOccupancyInfo", "slotPalletFields",
      "slotEditorKicker",
      "editorObjectInfo", "editorPropHint", "editorDeleteBtn",
      "editorCargoHeightBlock", "editorCargoHeightId", "editorCargoLayerTabs", "editorCargoHeightPresets",
      "viewIsoBtn", "viewTopBtn", "zoomInBtn", "zoomOutBtn", "resetViewBtn", "fitViewBtn", "panModeBtn",
      "hoverCard", "hoverType", "hoverName", "hoverMeta", "dragHud", "dragHudTitle", "dragHudSub",
      "toast", "toastIcon", "toastText", "helpDialog", "resetDialog", "confirmResetBtn",
      "clearAllBtn", "clearAllDialog", "confirmClearAllBtn",
      "exportLayoutBtn", "importLayoutBtn", "importLayoutFile", "editorSaveStatus",
      "autoLoadBtn", "autoLoadDialog", "autoLoadStockBtn", "autoLoadStockFile", "autoLoadExampleBtn",
      "inventoryVolumeBtn",
      "skuSpecBtn", "skuSpecDialog", "skuSpecBuiltinCount", "skuSpecTotalCount", "skuSpecOverrideCount",
      "skuSpecCoverageCount", "skuSpecExcelBtn", "skuSpecJsonBtn", "skuSpecExportBtn",
      "skuSpecExcelFile", "skuSpecJsonFile", "skuSpecEndpointInput", "skuSpecSyncBtn",
      "skuSpecStatus", "skuSpecResetBtn",
      "autoLoadInput", "autoLoadStatus", "autoLoadClearBtn", "autoLoadRunBtn",
      "autoLoadInventoryBtn", "autoLoadInventoryFile",
      "dataFilesBtn", "dataFilesDialog", "dataModelStatus", "dataLocationsStatus",
      "dataSkusStatus", "dataStockStatus", "dataInventoryStatus",
      "dataModelImportBtn", "dataModelExportBtn", "dataPackageExportBtn", "dataLocationsBtn", "dataSkusBtn",
      "dataStockBtn", "dataInventoryBtn", "dataFilesApplyBtn", "dataFilesSummary",
      "dataModelFile", "dataLocationsFile", "dataSkusFile", "dataStockFile", "dataInventoryFile",
      "opDockHelp", "editorDockHelp"
    ];
    ids.forEach((id) => { dom[id] = document.getElementById(id); });
    dom.opPanes = $$(".op-pane");
    dom.topbar = $(".topbar");
  }

  function setLoader(priority, label) {
    if (!dom.loaderFill) return;
    const p = clamp(Math.round(priority), 0, 100);
    dom.loaderFill.style.width = p + "%";
    dom.loaderPct.textContent = pad(p, 2) + "%";
    if (label) {
      const sub = $(".loader-sub");
      if (sub) sub.textContent = label;
    }
  }

  // -------------------------------------------------------------------------
  // Three.js setup
  // -------------------------------------------------------------------------
  function initThree() {
    renderer = new THREE.WebGLRenderer({
      canvas: dom.scene,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false
    });
    renderer.setClearColor(0x000000, 0);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;

    scene = new THREE.Scene();
    camera = new THREE.OrthographicCamera(-20, 20, 14, -14, CAMERA_NEAR, CAMERA_FAR);
    clock = new THREE.Clock();
    raycaster = new THREE.Raycaster();
    pointerNdc = new THREE.Vector2();

    worldRoot = new THREE.Group();
    shellRoot = new THREE.Group();
    floorRoot = new THREE.Group();
    objectRoot = new THREE.Group();
    objectRoot.name = "objectRoot";
    cargoRoot = new THREE.Group();
    cargoRoot.name = "cargoRoot";
    markerRoot = new THREE.Group();
    fxRoot = new THREE.Group();
    dragRoot = new THREE.Group();
    floorTagRoot = new THREE.Group();
    actorsRoot = new THREE.Group();
    actorsRoot.name = "dynamic-crew";
    worldRoot.add(shellRoot, floorRoot, objectRoot, cargoRoot, markerRoot, fxRoot, dragRoot, floorTagRoot, actorsRoot);
    scene.add(worldRoot);

    buildLights();
    resizeRenderer();
    updateCameraImmediate();
  }

  function markShadowDirty() {
    if (renderer && renderer.shadowMap) renderer.shadowMap.needsUpdate = true;
  }

  function fitShadowCameraToContent() {
    if (!sunlight || !layout) return;
    const box = sceneContentBounds();
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(size.x, size.z) * 0.5 + 4;
    sunlight.position.set(center.x - 12, 24, center.z + 17);
    sunlight.target.position.set(center.x, 0, center.z);
    sunlight.target.updateMatrixWorld();
    const shadowCamera = sunlight.shadow.camera;
    shadowCamera.left = -radius;
    shadowCamera.right = radius;
    shadowCamera.top = radius;
    shadowCamera.bottom = -radius;
    shadowCamera.near = 1;
    shadowCamera.far = radius * 2 + 80;
    shadowCamera.updateProjectionMatrix();
    markShadowDirty();
  }

  function buildLights() {
    const hemi = new THREE.HemisphereLight(0xbcd8d6, 0x4b4131, 0.68);
    scene.add(hemi);
    scene.add(new THREE.AmbientLight(0x6f8b88, 0.18));

    sunlight = new THREE.DirectionalLight(0xffe1b3, 1.08);
    sunlight.position.set(-12, 24, 17);
    sunlight.target.position.set(0, 0, 0);
    sunlight.castShadow = true;
    sunlight.shadow.mapSize.set(2048, 2048);
    sunlight.shadow.camera.left = -38;
    sunlight.shadow.camera.right = 38;
    sunlight.shadow.camera.top = 38;
    sunlight.shadow.camera.bottom = -38;
    sunlight.shadow.camera.near = 1;
    sunlight.shadow.camera.far = 80;
    sunlight.shadow.bias = -0.00018;
    sunlight.shadow.normalBias = 0.028;
    sunlight.shadow.radius = 2;
    scene.add(sunlight);
    scene.add(sunlight.target);

    fillLight = new THREE.DirectionalLight(0x7fb9c8, 0.28);
    fillLight.position.set(17, 12, -12);
    fillLight.target.position.set(0, 0, 0);
    scene.add(fillLight);
    scene.add(fillLight.target);

    const catcher = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 75),
      new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.34 })
    );
    catcher.rotation.x = -Math.PI / 2;
    catcher.position.y = -1.12;
    catcher.receiveShadow = true;
    scene.add(catcher);
  }

  function pixelRatioForViewport(width, height) {
    const dpr = window.devicePixelRatio || 1;
    const maxDimension = 2800;
    return Math.max(1, Math.min(dpr, 1.5, maxDimension / Math.max(width, height)));
  }

  function gridWorldSize() {
    return { w: layout.cols * CELL, d: layout.rows * CELL };
  }

  function computeViewHeight(aspect) {
    const { w, d } = gridWorldSize();
    const projectedWidth = Math.max(w + 6.5, (w + d) * 0.72 + 7.5);
    const projectedDepth = Math.max(d + 8.5, (w + d) * 0.4 + 14.5);
    const heightNeeded = Math.max(projectedDepth, projectedWidth / Math.max(aspect, 0.35));
    return clamp(heightNeeded, 23, 800);
  }

  function resizeRenderer() {
    if (!renderer) return;
    const width = Math.max(320, window.innerWidth);
    const height = Math.max(480, window.innerHeight);
    const ratio = pixelRatioForViewport(width, height);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);

    const aspect = width / height;
    cameraState.baseHeight = computeViewHeight(aspect);
    const hh = cameraState.baseHeight / 2;
    camera.left = -hh * aspect;
    camera.right = hh * aspect;
    camera.top = hh;
    camera.bottom = -hh;
    camera.updateProjectionMatrix();
  }

  function fitSceneView(animate) {
    if (!camera) return;
    const aspect = Math.max(0.3, window.innerWidth / Math.max(480, window.innerHeight));
    cameraState.baseHeight = computeViewHeight(aspect);
    const hh = cameraState.baseHeight / 2;
    camera.left = -hh * aspect;
    camera.right = hh * aspect;
    camera.top = hh;
    camera.bottom = -hh;
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    if (animate) {
      cameraState.targetZoom = 1;
    } else {
      cameraState.zoom = 1;
    }
    cameraState.target.set(0, 1.0, 0);
    cameraState.current.set(0, 1.0, 0);
  }

  function sceneContentBounds() {
    const box = new THREE.Box3();
    const halfW = layout.cols * CELL / 2;
    const halfD = layout.rows * CELL / 2;
    box.expandByPoint(new THREE.Vector3(-halfW, 0, -halfD));
    box.expandByPoint(new THREE.Vector3(halfW, 0, halfD));
    [shellRoot, objectRoot, cargoRoot].forEach((root) => {
      if (root) box.expandByObject(root);
    });
    return box;
  }

  function fitCameraToContent(options) {
    const opts = options || {};
    const padding = opts.padding || 1.18;
    if (!camera || !layout) return;
    const box = sceneContentBounds();
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(2, size.length() / 2);
    camera.near = CAMERA_NEAR;
    camera.far = Math.max(CAMERA_FAR, radius * 5 + CAMERA_DISTANCE + 120);
    cameraState.target.set(center.x, Math.max(0.4, center.y), center.z);
    cameraState.current.set(center.x, Math.max(0.4, center.y), center.z);
    // Snap the orbit orientation to its pending target as well. Otherwise the
    // next animation frame can continue an old orbit and invalidate this fit.
    cameraState.az = cameraState.targetAz;
    cameraState.el = cameraState.targetEl;
    // Measure the projected bounds at the current orbit angles and zoom = 1.
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    const cosEl = Math.cos(cameraState.el);
    const dist = CAMERA_DISTANCE;
    camera.position.set(
      center.x + dist * cosEl * Math.cos(cameraState.az),
      cameraState.target.y + dist * Math.sin(cameraState.el),
      center.z + dist * cosEl * Math.sin(cameraState.az)
    );
    camera.lookAt(cameraState.current);
    camera.updateMatrixWorld(true);
    const corners = [];
    [-1, 1].forEach((sx) => [-1, 1].forEach((sy) => [-1, 1].forEach((sz) => {
      corners.push(new THREE.Vector3(
        sx < 0 ? box.min.x : box.max.x,
        sy < 0 ? box.min.y : box.max.y,
        sz < 0 ? box.min.z : box.max.z
      ).project(camera));
    })));
    let extentX = 0;
    let extentY = 0;
    corners.forEach((point) => {
      extentX = Math.max(extentX, Math.abs(point.x));
      extentY = Math.max(extentY, Math.abs(point.y));
    });
    const required = Math.max(extentX, extentY, 0.0001);
    const zoom = clamp(0.9 / (required * padding), 0.16, 12);
    cameraState.zoom = zoom;
    cameraState.targetZoom = zoom;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    updateCameraImmediate();
    updateFloorTagScales();
    updateOperationTagScale();
    updateBinTagScale();
    updateCameraButtons();
  }

  // -------------------------------------------------------------------------
  // Geometry / material helpers
  // -------------------------------------------------------------------------
  function material(color, opts) {
    const options = opts || {};
    const key = [color, options.roughness ?? 0.87, options.metalness ?? 0.02, options.emissive ?? 0,
      options.emissiveIntensity ?? 1, options.transparent ? options.opacity ?? 1 : "opaque",
      options.depthWrite === false ? "nd" : "d"].join("|");
    if (!MATERIAL_CACHE.has(key)) {
      const params = {
        color,
        roughness: options.roughness ?? 0.87,
        metalness: options.metalness ?? 0.02,
        flatShading: true
      };
      if (options.emissive) {
        params.emissive = options.emissive;
        params.emissiveIntensity = options.emissiveIntensity ?? 1;
      }
      if (options.transparent) {
        params.transparent = true;
        params.opacity = options.opacity ?? 1;
      }
      if (options.depthWrite === false) params.depthWrite = false;
      MATERIAL_CACHE.set(key, new THREE.MeshStandardMaterial(params));
    }
    return MATERIAL_CACHE.get(key);
  }

  function basicMaterial(color, opts) {
    const options = opts || {};
    const key = "b|" + color + "|" + (options.transparent ? options.opacity ?? 1 : "o") + "|" +
      (options.depthTest === false ? "nt" : "t") + "|" + (options.side ?? 0);
    if (!MATERIAL_CACHE.has(key)) {
      const params = { color };
      if (options.transparent) {
        params.transparent = true;
        params.opacity = options.opacity ?? 1;
      }
      if (options.depthTest === false) params.depthTest = false;
      if (options.depthWrite === false) params.depthWrite = false;
      if (options.side) params.side = options.side;
      MATERIAL_CACHE.set(key, new THREE.MeshBasicMaterial(params));
    }
    return MATERIAL_CACHE.get(key);
  }

  function lineMaterial(color, opacity) {
    const key = color + "|" + opacity;
    if (!LINE_MATERIAL_CACHE.has(key)) {
      LINE_MATERIAL_CACHE.set(key, new THREE.LineBasicMaterial({
        color,
        transparent: (opacity ?? 1) < 1,
        opacity: opacity ?? 1,
        depthWrite: false
      }));
    }
    return LINE_MATERIAL_CACHE.get(key);
  }

  function box(parent, w, h, d, color, x, y, z, opts) {
    const options = opts || {};
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), options.material || material(color, options.matOptions));
    mesh.position.set(x, y, z);
    mesh.rotation.y = options.rotationY || 0;
    mesh.castShadow = options.cast !== false;
    mesh.receiveShadow = options.receive !== false;
    parent.add(mesh);
    if (options.outline) {
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(mesh.geometry, 28),
        lineMaterial(options.outlineColor ?? 0x172326, options.outlineOpacity ?? 0.3)
      );
      edges.userData.noPick = true;
      mesh.add(edges);
    }
    return mesh;
  }

  function plane(parent, w, h, materialRef, x, y, z, rotationX, rotationZ) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), materialRef);
    mesh.rotation.x = rotationX || 0;
    mesh.rotation.z = rotationZ || 0;
    mesh.position.set(x, y, z);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    parent.add(mesh);
    return mesh;
  }

  function cylinder(parent, rt, rb, h, segments, color, x, y, z, rotationX, rotationZ, opts) {
    const options = opts || {};
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(rt, rb, h, segments),
      options.material || material(color, options.matOptions)
    );
    mesh.position.set(x, y, z);
    if (rotationX) mesh.rotation.x = rotationX;
    if (rotationZ) mesh.rotation.z = rotationZ;
    mesh.castShadow = options.cast !== false;
    mesh.receiveShadow = options.receive !== false;
    parent.add(mesh);
    return mesh;
  }

  function canvasTexture(width, height, draw) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    draw(ctx, width, height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.encoding = THREE.sRGBEncoding;
    if (renderer && renderer.capabilities) {
      texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    }
    return texture;
  }

  function flushUnusedMergedGeometries() {
    if (!scene || !PENDING_GEOMETRY_DISPOSALS.size) return;
    const used = new Set();
    scene.traverse((node) => {
      if (node.geometry) used.add(node.geometry);
    });
    PENDING_GEOMETRY_DISPOSALS.forEach((geometry) => {
      if (!used.has(geometry)) geometry.dispose();
    });
    PENDING_GEOMETRY_DISPOSALS.clear();
  }

  function mergeStaticGroupMeshes(group, options) {
    if (!group) return 0;
    const mergeOptions = options || {};
    const preserve = mergeOptions.preserve || null;
    group.updateMatrixWorld(true);
    const groupInverse = new THREE.Matrix4().copy(group.matrixWorld).invert();
    const batches = new Map();
    const nodes = [];
    const consider = (node) => {
      if (preserve && preserve.has(node)) return;
      if (!node.isMesh || node.isInstancedMesh || node.isSkinnedMesh) return;
      if (!node.visible || node.userData.noPick) return;
      if (node.children && node.children.length) return;
      if (!node.geometry || !node.geometry.attributes.position) return;
      if (Array.isArray(node.material) || !node.material) return;
      const material = node.material;
      if (material.transparent || material.opacity < 1 || material.visible === false) return;
      const hasUv = !!node.geometry.attributes.uv;
      if ((material.map || material.alphaMap) && !hasUv) return;
      const key = [
        material.uuid,
        node.castShadow ? 1 : 0,
        node.receiveShadow ? 1 : 0,
        node.renderOrder || 0,
        hasUv ? 1 : 0
      ].join("|");
      let batch = batches.get(key);
      if (!batch) {
        batch = {
          material,
          castShadow: node.castShadow,
          receiveShadow: node.receiveShadow,
          renderOrder: node.renderOrder || 0,
          positions: [],
          normals: [],
          uvs: [],
          hasUv
        };
        batches.set(key, batch);
      }
      const relative = new THREE.Matrix4().multiplyMatrices(groupInverse, node.matrixWorld);
      const geometry = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
      geometry.applyMatrix4(relative);
      if (!geometry.attributes.normal) geometry.computeVertexNormals();
      const pos = geometry.attributes.position.array;
      const nor = geometry.attributes.normal.array;
      const uv = hasUv ? geometry.attributes.uv.array : null;
      for (let i = 0; i < pos.length; i += 1) batch.positions.push(pos[i]);
      for (let i = 0; i < nor.length; i += 1) batch.normals.push(nor[i]);
      if (hasUv) for (let i = 0; i < uv.length; i += 1) batch.uvs.push(uv[i]);
      nodes.push(node);
    };
    if (mergeOptions.directOnly) group.children.slice().forEach(consider);
    else group.traverse(consider);
    if (!nodes.length) return 0;
    batches.forEach((batch) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(batch.positions, 3));
      geometry.setAttribute("normal", new THREE.Float32BufferAttribute(batch.normals, 3));
      if (batch.hasUv) geometry.setAttribute("uv", new THREE.Float32BufferAttribute(batch.uvs, 2));
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, batch.material);
      mesh.castShadow = batch.castShadow;
      mesh.receiveShadow = batch.receiveShadow;
      mesh.renderOrder = batch.renderOrder;
      // A merged shell/object can span most of the warehouse. Its bounding
      // sphere is valid, but disabling per-mesh culling prevents a whole merged
      // chunk from popping out at grazing camera angles.
      mesh.frustumCulled = false;
      group.add(mesh);
    });
    nodes.forEach((node) => {
      if (node.parent) node.parent.remove(node);
      if (node.geometry) PENDING_GEOMETRY_DISPOSALS.add(node.geometry);
    });
    return nodes.length;
  }

  function clearRoot(root) {
    while (root.children.length) {
      const child = root.children.pop();
      child.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
      });
    }
  }

  function contactShadow(parent, width, depth, opacity) {
    if (!TEXTURES.contact) return null;
    const shadowOpacity = opacity ?? 0.62;
    if (!CONTACT_SHADOW_MATERIALS.has(shadowOpacity)) {
      CONTACT_SHADOW_MATERIALS.set(shadowOpacity, new THREE.MeshBasicMaterial({
        map: TEXTURES.contact,
        transparent: true,
        opacity: shadowOpacity,
        depthWrite: false
      }));
    }
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      CONTACT_SHADOW_MATERIALS.get(shadowOpacity)
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    shadow.renderOrder = 1;
    shadow.userData.noPick = true;
    parent.add(shadow);
    return shadow;
  }

  function createContactShadowTexture() {
    return canvasTexture(128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      g.addColorStop(0, "rgba(0,0,0,0.45)");
      g.addColorStop(0.52, "rgba(0,0,0,0.24)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }

  // -------------------------------------------------------------------------
  // Cargo texture / palette
  // -------------------------------------------------------------------------
  const KRAFT = {
    top: "#d4a068",
    left: "#a76d3d",
    right: "#c28a53",
    edge: "#332519",
    tape: "#ebd8b5",
    label: "#f4e7cc",
    accent: "#70452a"
  };

  function createCargoTexture(type, skin, top) {
    const style = CARGO_VARIANTS[type] || CARGO_VARIANTS.standard;
    const variant = Math.abs(Number(skin) || 0) % 3;
    return canvasTexture(512, 512, (ctx) => {
      const w = 64;
      const h = 64;
      ctx.scale(8, 8);
      const base = top ? style.top : style.side;
      const grad = ctx.createLinearGradient(0, 0, top ? 0 : w, h);
      if (style.key === "standard") {
        grad.addColorStop(0, top ? "#ddb07a" : "#c89560");
        grad.addColorStop(0.58, base);
        grad.addColorStop(1, top ? "#c79762" : "#9d6538");
      } else {
        grad.addColorStop(0, top ? "#ffffff" : style.side);
        grad.addColorStop(0.58, base);
        grad.addColorStop(1, top ? style.top : style.edge);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Brand/type stripe. USPS also gets a red secondary rule.
      if (style.stripe) {
        ctx.fillStyle = style.stripe;
        if (top) {
          ctx.fillRect(0, h - 7.2, w, 2.2);
        } else {
          ctx.fillRect(w - 7.2, 0, 2.2, h);
        }
        if (style.key === "usps") {
          ctx.fillStyle = "#b9443f";
          if (top) ctx.fillRect(0, h - 4.2, w, 1.35);
          else ctx.fillRect(w - 4.4, 0, 1.35, h);
        }
      }

      // Fine paper fibre and a soft edge shade instead of a chunky pixel texture.
      ctx.save();
      ctx.strokeStyle = "rgba(70,45,24,0.09)";
      ctx.lineWidth = 0.45;
      for (let i = 0; i < 13; i += 1) {
        const y = 3 + i * 5 + (variant * 1.7) % 3;
        ctx.beginPath();
        ctx.moveTo(1, y);
        ctx.bezierCurveTo(18, y + 0.7, 42, y - 0.8, w - 1, y + 0.2);
        ctx.stroke();
      }
      ctx.restore();

      // Faint vertical corrugation and print registration marks keep the
      // cardboard from reading as a flat brown box at close range.
      ctx.strokeStyle = "rgba(255, 239, 211, 0.055)";
      ctx.lineWidth = 0.35;
      for (let i = 0; i < 8; i += 1) {
        const x = 3 + i * 8.2;
        ctx.beginPath(); ctx.moveTo(x, 2); ctx.lineTo(x, h - 2); ctx.stroke();
      }

      if (!top) {
        const sideShade = ctx.createLinearGradient(0, 0, 9, 0);
        sideShade.addColorStop(0, "rgba(47,29,16,0.25)");
        sideShade.addColorStop(1, "rgba(47,29,16,0)");
        ctx.fillStyle = sideShade;
        ctx.fillRect(0, 0, 9, h);
        ctx.fillStyle = "rgba(255,255,255,0.055)";
        ctx.fillRect(5.4, 0, 1.1, h);
      } else {
        ctx.fillStyle = "rgba(255,255,255,0.075)";
        ctx.fillRect(0, 0, w, 3.8);
      }

      // A wide paper tape seam and a subtle cross-tape.
      ctx.fillStyle = "rgba(42,31,21,0.14)";
      ctx.fillRect(28.7, 0, 6.9, h);
      if (top) ctx.fillRect(0, 29.7, w, 2.6);
      ctx.fillStyle = style.tape;
      ctx.globalAlpha = top ? 0.64 : 0.48;
      ctx.fillRect(29, 0, 6.3, h);
      if (top) ctx.fillRect(0, 30.2, w, 1.8);
      ctx.globalAlpha = 1;

      // Shipping label with a barcode and tiny print so the cartons read at
      // close camera distance without becoming pixel art.
      if (top) {
        const lx = variant === 0 ? 8 : variant === 1 ? 34 : 17;
        const ly = variant === 1 ? 8 : 42;
        ctx.fillStyle = "rgba(29,18,10,0.24)";
        ctx.fillRect(lx + 0.5, ly + 0.6, 21, 13);
        ctx.fillStyle = style.labelBg;
        ctx.fillRect(lx, ly, 21, 13);
        ctx.strokeStyle = "rgba(83,55,31,0.35)";
        ctx.lineWidth = 0.4;
        ctx.strokeRect(lx + 0.3, ly + 0.3, 20.4, 12.4);
        ctx.fillStyle = style.labelInk;
        ctx.font = '700 2.7px ' + TAG_FONT;
        ctx.fillText(style.code, lx + 1.6, ly + 5.3);
        ctx.fillStyle = "rgba(51,37,25,0.65)";
        for (let i = 0; i < 10; i += 1) {
          const bw = i % 3 === 0 ? 0.8 : 0.45;
          ctx.fillRect(lx + 1.7 + i * 1.45, ly + 7.2, bw, 3.2);
        }
      } else {
        const lx = variant === 0 ? 36 : variant === 1 ? 7 : 40;
        const ly = variant === 0 ? 36 : variant === 1 ? 31 : 10;
        const lw = variant === 1 ? 21 : variant === 2 ? 17 : 23;
        const lh = variant === 1 ? 17 : variant === 2 ? 15 : 19;
        ctx.fillStyle = "rgba(29,18,10,0.24)";
        ctx.fillRect(lx + 0.6, ly + 0.7, lw, lh);
        ctx.fillStyle = style.labelBg;
        ctx.fillRect(lx, ly, lw, lh);
        ctx.strokeStyle = "rgba(83,55,31,0.4)";
        ctx.lineWidth = 0.38;
        ctx.strokeRect(lx + 0.25, ly + 0.25, lw - 0.5, lh - 0.5);
        ctx.fillStyle = style.labelInk;
        ctx.font = '700 2.6px ' + TAG_FONT;
        ctx.fillText(style.code, lx + 1.2, ly + 5.2);
        ctx.fillStyle = "rgba(51,37,25,0.7)";
        for (let i = 0; i < (variant === 2 ? 5 : 8); i += 1) {
          ctx.fillRect(lx + 1.3 + i * 1.5, ly + 7.4, i % 2 === 0 ? 0.8 : 0.45, 3.2);
        }
        ctx.fillStyle = style.accent;
        ctx.font = '600 1.8px ' + TAG_FONT;
        ctx.fillText(style.key === "standard" ? "FRAGILE" : style.short, lx + 1.2, ly + lh - 2);
        // Handling arrows in the lower corner.
        ctx.strokeStyle = style.accent;
        ctx.lineWidth = 0.45;
        const ax = Math.max(2.5, lx - 8);
        const ay = Math.min(h - 5, ly + lh + 3);
        ctx.beginPath();
        ctx.moveTo(ax, ay + 4); ctx.lineTo(ax, ay);
        ctx.moveTo(ax - 1.6, ay + 1.4); ctx.lineTo(ax, ay); ctx.lineTo(ax + 1.6, ay + 1.4);
        ctx.stroke();
      }

      // Slight wear at the bottom/side edges.
      ctx.fillStyle = "rgba(19,29,26,0.14)";
      ctx.fillRect(0, h - 1.4, w, 1.4);
      ctx.fillRect(w - 1.3, 0, 1.3, h);
      ctx.fillStyle = "rgba(255,247,224,0.08)";
      ctx.fillRect(0, 0, w, 0.5);
    });
  }

  function cargoMaterials(type, skin) {
    const safeType = CARGO_VARIANTS[type] ? type : "standard";
    const safeSkin = Math.abs(Number(skin) || 0) % 3;
    const key = safeType + ":" + safeSkin;
    if (!TEXTURES.cargo[key]) {
      const side = createCargoTexture(safeType, safeSkin, false);
      const top = createCargoTexture(safeType, safeSkin, true);
      const sideMat = new THREE.MeshStandardMaterial({
        map: side, roughness: 0.93, metalness: 0.01, flatShading: true,
        polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1
      });
      const topMat = new THREE.MeshStandardMaterial({
        map: top, roughness: 0.93, metalness: 0.01, flatShading: true,
        polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1
      });
      TEXTURES.cargo[key] = [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];
    }
    return TEXTURES.cargo[key];
  }

  function getPalletSlatMaterial() {
    if (!MATERIAL_CACHE.has("pallet-wood")) {
      const grain = canvasTexture(256, 128, (ctx, w, h) => {
        const base = ctx.createLinearGradient(0, 0, 0, h);
        base.addColorStop(0, "#a97749");
        base.addColorStop(0.5, "#946138");
        base.addColorStop(1, "#7d4d2a");
        ctx.fillStyle = base;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "rgba(57,34,18,0.24)";
        for (let i = 0; i < 22; i += 1) {
          const y = (i / 22) * h + ((i * 37) % 9) * 0.35;
          ctx.lineWidth = i % 4 === 0 ? 1.4 : 0.65;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.bezierCurveTo(w * 0.28, y + 2.4, w * 0.64, y - 2.2, w, y + 0.8);
          ctx.stroke();
        }
        ctx.strokeStyle = "rgba(255,235,201,0.08)";
        for (let i = 0; i < 9; i += 1) {
          const y = 6 + i * 13;
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.bezierCurveTo(w * 0.35, y - 1.2, w * 0.68, y + 1.4, w, y);
          ctx.stroke();
        }
        ctx.fillStyle = "rgba(48,28,14,0.22)";
        [ [44, 38, 5], [181, 74, 4], [116, 17, 3] ].forEach(([x, y, r]) => {
          ctx.beginPath();
          ctx.ellipse(x, y, r, r * 0.55, 0.3, 0, Math.PI * 2);
          ctx.fill();
        });
      });
      grain.wrapS = THREE.RepeatWrapping;
      grain.wrapT = THREE.RepeatWrapping;
      MATERIAL_CACHE.set("pallet-wood", new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: grain,
        roughness: 0.9,
        flatShading: true
      }));
      MATERIAL_CACHE.set("pallet-dark", new THREE.MeshStandardMaterial({ color: 0x5f3f28, roughness: 0.92, flatShading: true }));
    }
    return MATERIAL_CACHE.get("pallet-wood");
  }

  function makePalletBase() {
    const group = new THREE.Group();
    const wood = getPalletSlatMaterial();
    const dark = MATERIAL_CACHE.get("pallet-dark") || material(0x5f3f28);
    for (let i = 0; i < 3; i += 1) {
      box(group, 0.16, 0.08, PALLET_W, 0x5f3f28, -0.48 + i * 0.48, 0.055, 0, { material: dark });
    }
    for (let i = 0; i < 5; i += 1) {
      box(group, PALLET_W, 0.055, 0.18, 0x9d6c41, 0, 0.14, -0.5 + i * 0.25, { material: wood });
    }
    box(group, PALLET_W, 0.04, 0.065, 0x5f3f28, 0, 0.07, -0.56, { material: dark, cast: false });
    box(group, PALLET_W, 0.04, 0.065, 0x5f3f28, 0, 0.07, 0.56, { material: dark, cast: false });
    return group;
  }

  function makePalletLoadVisual(height, variant, options) {
    const opts = options || {};
    const cargoType = CARGO_VARIANTS[opts.cargoType] ? opts.cargoType : "standard";
    const normalizedHeight = snapPalletHeight(height);
    const tiers = palletTierCount(normalizedHeight);
    const tierHeight = normalizedHeight / tiers;
    const group = new THREE.Group();
    if (opts.shadow) contactShadow(group, PALLET_W + 0.34, PALLET_W + 0.34, 0.68);
    group.add(makePalletBase());

    const cargoBase = 0.21;
    const boxW = 0.54;
    const boxH = Math.max(0.12, tierHeight - 0.012);
    const gap = 0.025;
    const mats = cargoMaterials(cargoType, Math.abs(variant) % 3);
    const offsets = [
      [-boxW / 2 - gap / 2, -boxW / 2 - gap / 2],
      [boxW / 2 + gap / 2, -boxW / 2 - gap / 2],
      [-boxW / 2 - gap / 2, boxW / 2 + gap / 2],
      [boxW / 2 + gap / 2, boxW / 2 + gap / 2]
    ];

    // Four fixed-proportion cartons per tier. The four height presets only
    // change the number of tiers; box geometry is never stretched.
    for (let tier = 0; tier < tiers; tier += 1) {
      offsets.forEach(([ox, oz], cell) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(boxW, boxH, boxW), mats);
        mesh.position.set(ox, cargoBase + tier * tierHeight + boxH / 2, oz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(mesh.geometry, 28),
          lineMaterial(0x1d2624, 0.24)
        );
        edges.userData.noPick = true;
        mesh.add(edges);
        mesh.userData.cellIndex = cell;
        group.add(mesh);
      });
    }

    // Pale strapping and a cross of top tape give each pallet the same refined
    // shipped-carton read as the hand-built samples.
    const strapMat = material(0xe2d3ad, { roughness: 0.84 });
    const strapH = Math.max(0.18, normalizedHeight - 0.02);
    const strapY = cargoBase + strapH / 2;
    [-1, 1].forEach((side) => {
      box(group, 0.052, strapH, 0.018, 0xe2d3ad, 0, strapY, side * 0.56, { material: strapMat, cast: false });
      box(group, 0.018, strapH, 0.052, 0xe2d3ad, side * 0.56, strapY, 0, { material: strapMat, cast: false });
    });
    const topY = cargoBase + normalizedHeight + 0.006;
    box(group, 0.075, 0.012, 1.06, 0xe2d3ad, 0, topY, 0, { material: strapMat, cast: false });
    box(group, 1.06, 0.012, 0.075, 0xe2d3ad, 0, topY + 0.004, 0, { material: strapMat, cast: false });

    // Small buckles and corner protectors give the detailed pallet a finished
    // shipped-goods read at close camera distance.
    const hardware = material(0x5b4a37, { roughness: 0.7, metalness: 0.08 });
    [-1, 1].forEach((side) => {
      box(group, 0.11, 0.06, 0.026, 0x5b4a37, 0, cargoBase + strapH * 0.56, side * 0.568, {
        material: hardware,
        cast: false
      });
    });
    // Small shipping tab on the outward face.
    if (opts.tab !== false) {
      const tab = new THREE.Mesh(
        new THREE.PlaneGeometry(0.42, 0.14),
        getCargoTabMaterial(cargoType)
      );
      tab.position.set(0.28, cargoBase + normalizedHeight * 0.24, PALLET_W / 2 + 0.014);
      tab.userData.noPick = true;
      group.add(tab);
    }
    return group;
  }

  function makeCargoLayerVisual(layer, bottom, cargoType) {
    return makePalletLoadVisual(layer.height, hashString(layer.id) % 3, {
      shadow: bottom,
      tab: true,
      cargoType: cargoType
    });
  }


  function getCargoTabMaterial(type) {
    const safeType = CARGO_VARIANTS[type] ? type : "standard";
    const key = "cargo:" + safeType;
    if (!TEXTURES.tab[key]) {
      const style = CARGO_VARIANTS[safeType];
      const tex = canvasTexture(128, 40, (ctx, w, h) => {
        ctx.fillStyle = style.labelBg;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = style.labelInk;
        ctx.fillRect(4, 4, 42, 4);
        ctx.fillRect(4, 12, 74, 2);
        ctx.fillRect(4, 18, 58, 2);
        ctx.fillRect(4, 27, 32, 8);
        ctx.fillStyle = style.accent;
        ctx.fillRect(80, 8, 30, 22);
        ctx.fillStyle = style.labelBg;
        ctx.font = '700 8px ' + TAG_FONT;
        ctx.fillText(style.code, 6, 35);
        ctx.fillRect(84, 12, 10, 3);
        ctx.fillRect(84, 18, 18, 2);
      });
      TEXTURES.tab[key] = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    }
    return TEXTURES.tab[key];
  }

  // -------------------------------------------------------------------------
  // Floor plan texture / shell
  // -------------------------------------------------------------------------
  function hash2(x, y) {
    const value = Math.sin(x * 127.1 + y * 311.7 + 18.73) * 43758.5453;
    return value - Math.floor(value);
  }

  function drawFloorCell(ctx, col, row, size, type) {
    const x = col * size;
    const y = row * size;
    const def = FLOOR_DEFS[type] || FLOOR_DEFS.concrete;
    const seed = hash2(col, row);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, size, size);
    ctx.clip();
    ctx.fillStyle = def.color;
    ctx.fillRect(x, y, size, size);
    ctx.globalAlpha = 1;
    const dark = "rgba(20,30,30,0.1)";
    const light = "rgba(255,250,232,0.08)";

    if (type === "concrete") {
      ctx.fillStyle = "rgba(255,248,228,0.035)";
      ctx.fillRect(x + 2, y + 2, size - 4, 3);
      ctx.fillStyle = dark;
      ctx.fillRect(x, y + size - 1, size, 1);
      ctx.fillStyle = light;
      for (let i = 0; i < 4; i += 1) {
        const px = x + 8 + Math.floor(hash2(col * 9 + i, row * 7) * (size - 16));
        const py = y + 8 + Math.floor(hash2(col * 5, row * 13 + i) * (size - 16));
        ctx.fillRect(px, py, 1, 1);
      }
      ctx.strokeStyle = "rgba(56,62,53,0.055)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y + size / 2);
      ctx.lineTo(x + size, y + size / 2);
      ctx.moveTo(x + size / 2, y);
      ctx.lineTo(x + size / 2, y + size);
      ctx.stroke();
    } else if (type === "office") {
      ctx.fillStyle = "rgba(233,209,162,0.075)";
      ctx.fillRect(x + 3, y + 3, size - 6, size - 6);
      ctx.strokeStyle = "rgba(56,46,33,0.14)";
      ctx.lineWidth = 2;
      for (let py = y + 12; py < y + size - 5; py += 20) {
        ctx.beginPath();
        ctx.moveTo(x + 5, py);
        ctx.lineTo(x + size - 5, py);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(255,247,221,0.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + size - 2, y + 10);
      ctx.lineTo(x + size - 2, y + size - 10);
      ctx.stroke();
    } else if (type === "throughput") {
      ctx.fillStyle = "rgba(0,0,0,0.12)";
      ctx.fillRect(x + 5, y + size - 13, size - 10, 3);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, size, size);
      ctx.clip();
      ctx.strokeStyle = "rgba(255,215,118,0.22)";
      ctx.lineWidth = 6;
      for (let i = -size; i < size * 2; i += 26) {
        ctx.beginPath();
        ctx.moveTo(x + i, y + size);
        ctx.lineTo(x + i + size, y);
        ctx.stroke();
      }
      ctx.restore();
    } else if (type === "rest") {
      ctx.fillStyle = "rgba(255,255,255,0.03)";
      for (let i = 0; i < 4; i += 1) {
        const px = x + 10 + i * 18;
        ctx.beginPath();
        ctx.arc(px, y + 19 + (i % 2) * 16, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(208,231,186,0.12)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 6, y + 6, size - 12, size - 12);
    } else if (type === "operation") {
      ctx.strokeStyle = "rgba(170,211,222,0.09)";
      ctx.lineWidth = 1;
      for (let px = x - size; px < x + size * 2; px += 12) {
        ctx.beginPath();
        ctx.moveTo(px, y);
        ctx.lineTo(px + size, y + size);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(210,232,236,0.12)";
      ctx.strokeRect(x + 7, y + 7, size - 14, size - 14);
    } else if (type === "flow") {
      ctx.fillStyle = "rgba(255,230,164,0.11)";
      ctx.fillRect(x, y, size, size);
      ctx.strokeStyle = "rgba(51,41,20,0.32)";
      ctx.lineWidth = 5;
      ctx.lineCap = "square";
      const cx = x + size / 2;
      ctx.beginPath();
      ctx.moveTo(cx - 14, y + size / 2 - 10);
      ctx.lineTo(cx, y + size / 2 + 4);
      ctx.lineTo(cx + 14, y + size / 2 - 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 14, y + size / 2 + 16);
      ctx.lineTo(cx, y + size / 2 + 30);
      ctx.lineTo(cx + 14, y + size / 2 + 16);
      ctx.stroke();
    } else if (type === "dock") {
      // Keep the loading dock as one quiet slab. Only draw the outer perimeter;
      // do not repeat chevrons, hazard bands or labels in every floor cell.
      ctx.fillStyle = "rgba(0,0,0,0.12)";
      ctx.fillRect(x, y, size, size);
      ctx.strokeStyle = "rgba(240,201,94,0.34)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (floorAt(col, row - 1) !== "dock") {
        ctx.moveTo(x + 1, y + 1);
        ctx.lineTo(x + size - 1, y + 1);
      }
      if (floorAt(col, row + 1) !== "dock") {
        ctx.moveTo(x + 1, y + size - 1);
        ctx.lineTo(x + size - 1, y + size - 1);
      }
      if (floorAt(col - 1, row) !== "dock") {
        ctx.moveTo(x + 1, y + 1);
        ctx.lineTo(x + 1, y + size - 1);
      }
      if (floorAt(col + 1, row) !== "dock") {
        ctx.moveTo(x + size - 1, y + 1);
        ctx.lineTo(x + size - 1, y + size - 1);
      }
      ctx.stroke();
    } else if (def.colored) {
      // Coloured epoxy finish: soft mottling, fine flakes and a lighter edge
      // highlight so A–F floors read as distinct materials, not flat swatches.
      ctx.fillStyle = def.accent;
      ctx.globalAlpha = 0.08;
      for (let i = 0; i < 5; i += 1) {
        const px = x + 8 + hash2(col * 11 + i, row * 5) * (size - 16);
        const py = y + 8 + hash2(col * 3, row * 13 + i) * (size - 16);
        ctx.beginPath();
        ctx.arc(px, py, 3 + hash2(i, col + row) * 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.22;
      for (let i = 0; i < 9; i += 1) {
        const px = x + 4 + Math.floor(hash2(col * 7 + i, row * 19) * (size - 8));
        const py = y + 4 + Math.floor(hash2(col * 17, row * 7 + i) * (size - 8));
        ctx.fillRect(px, py, 1, 1);
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = def.accent;
      ctx.globalAlpha = 0.18;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 5, y + 5, size - 10, size - 10);
      ctx.globalAlpha = 1;
    }

    // Every plot keeps a readable boundary, even in dense plans.
    ctx.strokeStyle = "rgba(35,44,38,0.22)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.75, y + 0.75, size - 1.5, size - 1.5);
    ctx.strokeStyle = "rgba(255,246,221,0.045)";
    ctx.strokeRect(x + 2.25, y + 2.25, size - 4.5, size - 4.5);
    ctx.restore();
  }

  function rebuildFloorTexture() {
    // Keep the canvas bounded for very large 100x100 plans. Smaller grids get
    // the full 96 px/cell treatment; huge grids trade some texture resolution
    // for a stable frame while remaining fully editable.
    const maxTexture = window.innerWidth <= 860 ? 2048 : 3072;
    const PX = clamp(Math.floor(maxTexture / Math.max(layout.cols, layout.rows)), 14, 96);
    floorCellPx = PX;
    const width = layout.cols * PX;
    const height = layout.rows * PX;
    if (!floorCanvas) {
      floorCanvas = document.createElement("canvas");
    }
    const resized = floorCanvas.width !== width || floorCanvas.height !== height;
    floorCanvas.width = width;
    floorCanvas.height = height;
    const ctx = floorCanvas.getContext("2d");
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#8e8777";
    ctx.fillRect(0, 0, width, height);
    for (let row = 0; row < layout.rows; row += 1) {
      for (let col = 0; col < layout.cols; col += 1) {
        drawFloorCell(ctx, col, row, PX, floorAt(col, row));
      }
    }
    // Outer painted safety border.
    ctx.strokeStyle = "rgba(255,203,92,0.68)";
    ctx.lineWidth = Math.max(3, Math.floor(PX * 0.07));
    ctx.strokeRect(3, 3, width - 6, height - 6);
    if (!floorTexture || resized || floorTextureW !== width || floorTextureH !== height) {
      if (floorTexture) floorTexture.dispose();
      floorTexture = new THREE.CanvasTexture(floorCanvas);
      floorTexture.magFilter = THREE.LinearFilter;
      floorTexture.minFilter = THREE.LinearMipmapLinearFilter;
      floorTexture.generateMipmaps = true;
      floorTexture.encoding = THREE.sRGBEncoding;
      floorTexture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      floorTextureW = width;
      floorTextureH = height;
    } else {
      floorTexture.needsUpdate = true;
    }
  }

  function clearFloorPaintPreview() {
    if (!floorPaintRoot) return;
    floorRoot.remove(floorPaintRoot);
    floorPaintRoot.traverse((node) => {
      if (node.geometry) node.geometry.dispose();
    });
    floorPaintRoot = null;
  }

  function clearExistingFloor() {
    floorPaintRoot = null;
    clearRoot(floorRoot);
    floorPlane = null;
    gridOverlay = null;
  }

  const FLOOR_TAG_HEIGHT = 7.0;

  function getFloorTagMaterial(type) {
    const key = "floor-tag:" + type;
    if (!MATERIAL_CACHE.has(key)) {
      const def = FLOOR_DEFS[type] || FLOOR_DEFS.concrete;
      const accent = new THREE.Color(def.accent).getStyle();
      const colored = !!def.colored;
      const letter = colored ? type.replace("floor", "") : "";
      const canvasW = colored ? 260 : 760;
      const canvasH = 220;
      const tex = canvasTexture(canvasW, canvasH, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        if (colored) {
          ctx.fillStyle = def.color;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(10, 8, w - 20, 208, 16);
          else ctx.rect(10, 8, w - 20, 208);
          ctx.fill();
          ctx.strokeStyle = accent;
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.fillStyle = "#fbf5e5";
          ctx.font = '800 144px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(letter, w / 2, 116);
          ctx.fillStyle = accent;
          ctx.fillRect(24, 188, w - 48, 4);
        } else {
          ctx.fillStyle = "rgba(6, 19, 23, 0.94)";
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(8, 8, w - 16, 207, 14);
          else ctx.rect(8, 8, w - 16, 207);
          ctx.fill();
          ctx.strokeStyle = accent;
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.fillStyle = def.color;
          ctx.fillRect(22, 24, 14, 175);
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.arc(60, 82, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#f7f2e4";
          ctx.font = '700 72px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.fillText(def.label, 86, 96);
          ctx.fillStyle = "rgba(205, 226, 216, 0.8)";
          ctx.font = '600 23px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.fillText(def.short + "  ·  FLOOR TYPE", 88, 150);
          ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
          ctx.fillRect(88, 182, w - 124, 2);
        }
      });
      MATERIAL_CACHE.set(key, new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthTest: true,
        depthWrite: false
      }));
    }
    return MATERIAL_CACHE.get(key);
  }

  function addFloorTagArrow(sprite, type) {
    if (!floorTagRoot) return;
    const def = FLOOR_DEFS[type] || FLOOR_DEFS.concrete;
    const accent = new THREE.Color(def.accent).getHex();
    const stemMat = basicMaterial(accent, { depthTest: false, depthWrite: false, transparent: true, opacity: 0.94 });
    const headMat = basicMaterial(accent, { depthTest: false, depthWrite: false, transparent: true, opacity: 0.98 });
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1, 0.16), stemMat);
    stem.userData.noPick = true;
    stem.renderOrder = 13;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 12), headMat);
    head.rotation.z = Math.PI;
    head.position.set(sprite.position.x, 0.27, sprite.position.z);
    head.userData.noPick = true;
    head.renderOrder = 13;
    stem.position.set(sprite.position.x, 3.6, sprite.position.z);
    floorTagRoot.add(stem, head);
    sprite.userData.arrowStem = stem;
    sprite.userData.arrowHead = head;
  }

  function updateFloorTagArrow(sprite) {
    const stem = sprite.userData.arrowStem;
    const head = sprite.userData.arrowHead;
    if (!stem || !head) return;
    const top = Math.max(0.5, sprite.position.y);
    const bottom = 0.5;
    const height = Math.max(0.15, top - bottom);
    stem.scale.y = height;
    stem.position.set(sprite.position.x, bottom + height / 2, sprite.position.z);
    head.position.set(sprite.position.x, 0.27, sprite.position.z);
  }

  function updateFloorTagScales() {
    if (!floorTagRoot || !floorTagRoot.children.length || !renderer) return;
    const viewportH = Math.max(1, renderer.domElement.clientHeight || window.innerHeight);
    const frustumH = Math.max(1, camera.top - camera.bottom);
    const worldPerPixel = frustumH / (Math.max(0.25, camera.zoom || 1) * viewportH);
    const responsive = window.innerWidth <= 860 ? 0.72 : 1;
    const topbarBottom = dom.topbar ? dom.topbar.getBoundingClientRect().bottom : 60;
    const safeTop = topbarBottom + 10;
    floorTagRoot.children.forEach((sprite) => {
      const px = sprite.userData.basePx;
      if (!px) return;
      sprite.scale.set(px.x * responsive * worldPerPixel, px.y * responsive * worldPerPixel, 1);
      sprite.position.y = sprite.userData.baseY;
      const anchor = sprite.position.clone().project(camera);
      const screenBottom = (-anchor.y * 0.5 + 0.5) * viewportH;
      const screenTop = screenBottom - px.y * responsive;
      if (screenTop < safeTop) {
        const above = sprite.position.clone().add(new THREE.Vector3(0, 1, 0)).project(camera);
        const pixelsPerWorldY = Math.abs((above.y - anchor.y) * 0.5) * viewportH;
        if (pixelsPerWorldY > 0.01) {
          sprite.position.y -= (safeTop - screenTop) / pixelsPerWorldY;
        }
      }
      updateFloorTagArrow(sprite);
    });
  }


  function updateBinTagScale() {
    if (!binTagSprite || !binTagRoot || !binTagRoot.visible || !renderer) return;
    const viewportH = Math.max(1, renderer.domElement.clientHeight || window.innerHeight);
    const frustumH = Math.max(1, camera.top - camera.bottom);
    const worldPerPixel = frustumH / (Math.max(0.25, camera.zoom || 1) * viewportH);
    const responsive = window.innerWidth <= 860 ? 0.72 : 1;
    const px = binTagSprite.userData.basePx || { x: 300, y: 104 };
    binTagSprite.scale.set(px.x * responsive * worldPerPixel, px.y * responsive * worldPerPixel, 1);
    binTagSprite.position.y = binTagSprite.userData.baseY || 3.8;
  }

  function clearBinTag() {
    if (binTagRoot) binTagRoot.visible = false;
  }

  function showBinTag(code) {
    if (!binTagRoot || !code) return;
    const cells = floorBinCellsForCode(code);
    if (!cells.length) {
      clearBinTag();
      return;
    }
    const texture = canvasTexture(600, 190, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(5, 22, 27, 0.95)";
      ctx.strokeStyle = "rgba(255, 202, 98, 0.88)";
      ctx.lineWidth = 3;
      const left = 14;
      const top = 8;
      const width = w - 28;
      const height = h - 32;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(left, top, width, height, 12);
      else ctx.rect(left, top, width, height);
      ctx.fill();
      ctx.stroke();
      // Anchor pointer.
      ctx.beginPath();
      ctx.moveTo(w / 2 - 13, top + height);
      ctx.lineTo(w / 2, h - 6);
      ctx.lineTo(w / 2 + 13, top + height);
      ctx.closePath();
      ctx.fillStyle = "rgba(5, 22, 27, 0.95)";
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#9ed3c5";
      ctx.font = '600 26px "SF Pro Display", "Segoe UI", "PingFang SC", sans-serif';
      ctx.fillText("库位编码", 34, 48);
      ctx.fillStyle = "#f2ead8";
      const codeSize = code.length > 12 ? 32 : code.length > 8 ? 37 : 42;
      ctx.font = '650 ' + codeSize + 'px "SF Pro Display", "Segoe UI", "PingFang SC", sans-serif';
      ctx.fillText(code, 34, 102);
      ctx.fillStyle = "#ffca62";
      ctx.font = '600 25px "SF Pro Display", "Segoe UI", "PingFang SC", sans-serif';
      ctx.fillText(cells.length + " 格", 34, 145);
      ctx.strokeStyle = "rgba(120, 205, 188, 0.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(34, 119);
      ctx.lineTo(w - 34, 119);
      ctx.stroke();
    });
    let material;
    if (!binTagSprite) {
      material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false });
      binTagSprite = new THREE.Sprite(material);
      binTagSprite.center.set(0.5, 0);
      binTagSprite.renderOrder = 40;
      binTagSprite.userData.baseY = 3.8;
      binTagSprite.userData.basePx = { x: 226, y: 72 };
      binTagRoot.add(binTagSprite);
    } else {
      material = binTagSprite.material;
      if (material.map && material.map !== texture) material.map.dispose();
      material.map = texture;
      material.needsUpdate = true;
    }
    const center = cells.reduce((acc, cell) => {
      const p = cellCenter(cell.col, cell.row);
      acc.x += p.x;
      acc.z += p.z;
      return acc;
    }, { x: 0, z: 0 });
    center.x /= cells.length;
    center.z /= cells.length;
    // Sit the label above (north of) the selected cells so it does not cover
    // the highlighted floor itself, especially in the top view.
    binTagSprite.position.set(center.x, 3.8, center.z - CELL * 0.6);
    binTagRoot.visible = true;
    updateBinTagScale();
  }

  function rebuildFloorZoneTags() {
    if (!floorTagRoot) return;
    while (floorTagRoot.children.length) floorTagRoot.remove(floorTagRoot.children[0]);
    const visited = new Set();
    for (let row = 0; row < layout.rows; row += 1) {
      for (let col = 0; col < layout.cols; col += 1) {
        const type = floorAt(col, row);
        if (type === "concrete" || !FLOOR_DEFS[type]) continue;
        const key = cellKey(col, row);
        if (visited.has(key)) continue;
        const queue = [{ col, row }];
        const cells = [];
        visited.add(key);
        while (queue.length) {
          const current = queue.shift();
          cells.push(current);
          [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dc, dr]) => {
            const nc = current.col + dc;
            const nr = current.row + dr;
            const nk = cellKey(nc, nr);
            if (!inBounds(nc, nr) || visited.has(nk) || floorAt(nc, nr) !== type) return;
            visited.add(nk);
            queue.push({ col: nc, row: nr });
          });
        }
        if (!cells.length) continue;
        const x = cells.reduce((sum, cell) => sum + cellCenter(cell.col, cell.row).x, 0) / cells.length;
        const z = cells.reduce((sum, cell) => sum + cellCenter(cell.col, cell.row).z, 0) / cells.length;
        const sprite = new THREE.Sprite(getFloorTagMaterial(type));
        sprite.center.set(0.5, 0);
        sprite.position.set(x, FLOOR_TAG_HEIGHT, z);
        sprite.userData.baseY = FLOOR_TAG_HEIGHT;
        sprite.userData.basePx = FLOOR_DEFS[type] && FLOOR_DEFS[type].colored
          ? { x: 96, y: 81 }
          : { x: 260, y: 75 };
        sprite.renderOrder = 15;
        floorTagRoot.add(sprite);
        addFloorTagArrow(sprite, type);
        updateFloorTagArrow(sprite);
      }
    }
    updateFloorTagScales();
    updateFloorTagsVisibility();
  }

  // -------------------------------------------------------------------------
  // Dynamic warehouse crew
  // -------------------------------------------------------------------------
  function getWaybillMaterial(index) {
    const key = "waybill:" + (index % 8);
    if (!MATERIAL_CACHE.has(key)) {
      const n = index % 8;
      const tex = canvasTexture(320, 192, (ctx, w, h) => {
        ctx.fillStyle = "#f8f4e9";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#283b3a";
        ctx.lineWidth = 4;
        ctx.strokeRect(5, 5, w - 10, h - 10);
        ctx.fillStyle = "#b7493f";
        ctx.fillRect(0, 0, w, 15);
        ctx.fillStyle = "#253b3b";
        ctx.font = '800 30px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("EXPRESS", 18, 52);
        ctx.font = '700 19px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("1Z " + pad(73 + n * 31, 3) + " " + pad(82 + n * 17, 3) + " " + pad(10 + n, 2), 18, 82);
        ctx.fillStyle = "#263a39";
        for (let i = 0; i < 26; i += 1) {
          const bw = i % 4 === 0 ? 5 : i % 3 === 0 ? 3 : 2;
          ctx.fillRect(18 + i * 9, 100, bw, 50);
        }
        ctx.fillStyle = "#7d6b54";
        ctx.font = '15px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("OZM LLC · NJ仓 · SORT / SCAN", 18, 172);
        ctx.fillStyle = "#b7493f";
        ctx.fillRect(258, 96, 42, 42);
        ctx.fillStyle = "#f8f4e9";
        ctx.font = '700 17px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("EXP", 266, 123);
      });
      MATERIAL_CACHE.set(key, new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthTest: true,
        depthWrite: false
      }));
    }
    return MATERIAL_CACHE.get(key);
  }

  function createWaybillStream(seed) {
    const bills = [];
    for (let i = 0; i < 3; i += 1) {
      const index = (seed + i * 3) % 8;
      const material = getWaybillMaterial(index).clone();
      material.transparent = true;
      material.depthWrite = false;
      material.opacity = 0;
      material.userData.waybillClone = true;
      const sprite = new THREE.Sprite(material);
      sprite.center.set(0.5, 0.5);
      sprite.renderOrder = 10;
      const baseScaleX = 0.44 + Math.random() * 0.1;
      const baseScaleY = baseScaleX * 0.62;
      sprite.scale.set(baseScaleX, baseScaleY, 1);
      sprite.visible = false;
      bills.push({
        sprite,
        phase: (i / 3 + Math.random() * 0.045) % 1,
        speed: (0.95 + Math.random() * 0.18) * 0.25,
        baseY: 1.62 + i * 0.03,
        rise: 1.28 + Math.random() * 0.12,
        baseScaleX,
        baseScaleY
      });
    }
    return bills;
  }

  function updateWaybillStream(bills, elapsed) {
    bills.forEach((bill) => {
      // Three staggered bills per worker: a short rolling stream rather than
      // a single isolated pop, while keeping the draw count low.
      const p = (elapsed * bill.speed * ACTOR_SPEED_SCALE + bill.phase) % 1;
      const active = p < 0.86;
      if (!active) {
        bill.sprite.visible = false;
        bill.sprite.material.opacity = 0;
        return;
      }
      const t = p / 0.86;
      const fade = t < 0.1 ? t / 0.1 : t > 0.7 ? Math.max(0, (1 - t) / 0.3) : 1;
      const sprite = bill.sprite;
      sprite.visible = true;
      // Pure vertical rolling stream: no scale pop, no material rotation.
      sprite.position.set(0, bill.baseY + t * bill.rise, 0);
      sprite.scale.set(bill.baseScaleX, bill.baseScaleY, 1);
      sprite.material.opacity = fade * 0.94;
      sprite.material.rotation = 0;
    });
  }

  function getWindTrailTexture() {
    if (!TEXTURES.windTrail) {
      TEXTURES.windTrail = canvasTexture(256, 96, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.lineCap = "round";
        [[16, 28, 6, 0.3], [18, 48, 10, 0.22], [34, 56, 3, 0.26], [44, 38, 2, 0.18]].forEach(([y, x2, width, alpha]) => {
          const grad = ctx.createLinearGradient(12, 0, w - 12, 0);
          grad.addColorStop(0, "rgba(240,247,238,0)");
          grad.addColorStop(0.25, "rgba(240,247,238," + alpha + ")");
          grad.addColorStop(0.7, "rgba(205,232,219," + alpha * 0.8 + ")");
          grad.addColorStop(1, "rgba(205,232,219,0)");
          ctx.strokeStyle = grad;
          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.moveTo(12, y);
          ctx.bezierCurveTo(w * 0.3, y - 5, w * 0.66, y + 6, x2 + w - 12, y - 1);
          ctx.stroke();
        });
      });
    }
    return TEXTURES.windTrail;
  }

  function createWindTrail(root) {
    const group = new THREE.Group();
    group.position.y = 0.035;
    const trails = [];
    for (let i = 0; i < 4; i += 1) {
      const material = new THREE.MeshBasicMaterial({
        map: getWindTrailTexture(),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      material.userData.windClone = true;
      const width = 0.2 + Math.random() * 0.16;
      const length = 0.75 + Math.random() * 0.55;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length), material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.x = (Math.random() - 0.5) * 0.55;
      mesh.position.z = -0.45;
      mesh.renderOrder = 4;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      group.add(mesh);
      trails.push({
        mesh,
        phase: Math.random(),
        baseX: mesh.position.x,
        wobble: (Math.random() - 0.5) * 0.22
      });
    }
    const ringMaterial = new THREE.MeshBasicMaterial({
      color: 0xa9ecd2,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    ringMaterial.userData.windClone = true;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.42, 22), ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.006;
    ring.renderOrder = 5;
    group.add(ring);
    root.add(group);
    return { group, trails, ring };
  }

  function createWorkerRig(seed) {
    const root = new THREE.Group();
    const pantsColors = [0x304653, 0x3a4148, 0x4a4b42, 0x273c43];
    const shirtColors = [0xc9d6d2, 0xb5c5c1, 0xd4c9b5, 0x8fa9a5];
    const vestColors = [0xe7b64a, 0xd7e36d, 0xe18d4e];
    const skinColors = [0xc98f6b, 0xb77b57, 0xe0b38a];
    const pants = material(pantsColors[seed % pantsColors.length], { roughness: 0.88 });
    const shirt = material(shirtColors[seed % shirtColors.length], { roughness: 0.9 });
    const vest = material(vestColors[seed % vestColors.length], { roughness: 0.76 });
    const skin = material(skinColors[seed % skinColors.length], { roughness: 0.82 });
    const dark = material(0x263536, { roughness: 0.78 });
    const hiVis = material(0xf2d36b, { roughness: 0.58, emissive: 0x4a3b10, emissiveIntensity: 0.08 });

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.11, 0.67, 0);
    box(leftLeg, 0.14, 0.62, 0.16, 0x304653, 0, -0.31, 0, { material: pants });
    box(leftLeg, 0.16, 0.08, 0.24, 0x202b2d, 0, -0.62, 0.035, { material: dark, cast: false });
    root.add(leftLeg);
    const rightLeg = leftLeg.clone();
    rightLeg.position.x = 0.11;
    rightLeg.children[0].material = pants;
    root.add(rightLeg);

    box(root, 0.34, 0.5, 0.23, 0xb7c6c1, 0, 0.94, 0, { material: shirt });
    box(root, 0.38, 0.37, 0.27, 0xe3b64b, 0, 1.0, 0, { material: vest });
    box(root, 0.37, 0.045, 0.27, 0xf5d76d, 0, 1.08, 0, { material: hiVis, cast: false });
    box(root, 0.36, 0.045, 0.27, 0xece7d8, 0, 0.87, 0, { material: hiVis, cast: false });
    box(root, 0.055, 0.28, 0.05, 0x202b2d, 0, 1.2, -0.03, { material: dark, cast: false });

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), skin);
    head.position.set(0, 1.42, 0.01);
    root.add(head);
    box(root, 0.27, 0.08, 0.24, 0xd7a84d, 0, 1.55, -0.01, { material: hiVis, cast: false });
    box(root, 0.2, 0.03, 0.11, 0xd7a84d, 0, 1.54, 0.15, { material: hiVis, cast: false });
    box(root, 0.025, 0.025, 0.018, 0x1e2c2d, -0.055, 1.44, 0.156, { material: dark, cast: false });
    box(root, 0.025, 0.025, 0.018, 0x1e2c2d, 0.055, 1.44, 0.156, { material: dark, cast: false });

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.235, 1.17, 0);
    box(leftArm, 0.1, 0.48, 0.11, 0xb7c6c1, 0, -0.24, 0, { material: shirt });
    box(leftArm, 0.1, 0.09, 0.12, 0xe0b38a, 0, -0.5, 0.01, { material: skin, cast: false });
    root.add(leftArm);
    const rightArm = new THREE.Group();
    rightArm.position.set(0.235, 1.17, 0);
    box(rightArm, 0.1, 0.48, 0.11, 0xb7c6c1, 0, -0.24, 0, { material: shirt });
    box(rightArm, 0.1, 0.09, 0.12, 0xe0b38a, 0, -0.5, 0.01, { material: skin, cast: false });
    root.add(rightArm);

    root.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = false;
        node.receiveShadow = true;
      }
    });
    mergeStaticGroupMeshes(root, { directOnly: true, preserve: new Set([head]) });
    return { root, leftLeg, rightLeg, leftArm, rightArm, head };
  }

  function prepareDynamicActorShadows(root) {
    root.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = false;
        node.receiveShadow = true;
      }
    });
  }

  function createPickingCart() {
    const cart = new THREE.Group();
    const frame = material(0xe4b647, { roughness: 0.7, metalness: 0.08 });
    const dark = material(0x2b3d3d, { roughness: 0.78 });
    const wheelMat = material(0x1b292b, { roughness: 0.82 });
    const wheels = [];
    box(cart, 0.72, 0.08, 0.74, 0x2e4b4c, 0, 0.24, 0, { material: dark });
    [[-0.32, -0.3], [0.32, -0.3], [-0.32, 0.3], [0.32, 0.3]].forEach(([x, z]) => {
      box(cart, 0.045, 0.95, 0.045, 0xe4b647, x, 0.7, z, { material: frame });
      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(x, 0.13, z);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.055, 8), wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.castShadow = false;
      wheelGroup.add(wheel);
      cart.add(wheelGroup);
      wheels.push(wheelGroup);
    });
    box(cart, 0.74, 0.045, 0.045, 0xe4b647, 0, 1.17, 0.29, { material: frame });
    box(cart, 0.045, 0.045, 0.64, 0xe4b647, -0.34, 0.74, 0, { material: frame, cast: false });
    box(cart, 0.045, 0.045, 0.64, 0xe4b647, 0.34, 0.74, 0, { material: frame, cast: false });
    box(cart, 0.05, 0.62, 0.05, 0x2b3d3d, 0, 0.5, 0.36, { material: dark });
    box(cart, 0.66, 0.035, 0.04, 0xe4b647, 0, 0.78, 0.37, { material: frame, cast: false });
    const packageColors = [0xb8875c, 0xd1ad79, 0x89aeb0, 0xc9b28d];
    [[-0.18, 0.5, -0.1, 0.4, 0.4], [0.17, 0.5, 0.08, 0.34, 0.34], [0.02, 0.78, -0.04, 0.38, 0.28]].forEach(([x, y, z, w, h], i) => {
      box(cart, w, h, w * 0.84, packageColors[i % packageColors.length], x, y, z);
      box(cart, w * 0.55, 0.02, 0.07, 0xf0e3c8, x, y + h / 2 + 0.012, z + w * 0.25, { cast: false });
    });
    mergeStaticGroupMeshes(cart, { directOnly: true });
    return { group: cart, wheels };
  }

  function createPickerActor(index, startCell) {
    const root = new THREE.Group();
    const worker = createWorkerRig(index + 2);
    root.add(worker.root);
    const cart = createPickingCart();
    cart.group.position.set(0, 0, 0.86);
    root.add(cart.group);
    const bills = createWaybillStream(index + 3);
    bills.forEach((bill) => root.add(bill.sprite));
    contactShadow(root, 0.86, 1.9, 0.38);
    const wind = createWindTrail(root);
    prepareDynamicActorShadows(root);
    root.position.set(cellCenter(startCell.col, startCell.row).x, 0.018, cellCenter(startCell.col, startCell.row).z);
    root.rotation.y = Math.random() * Math.PI * 2;
    return {
      kind: "picker",
      root,
      worker,
      cart,
      wheels: cart.wheels,
      bills,
      wind,
      speed: (2.1 + Math.random() * 0.6) * ACTOR_SPEED_SCALE,
      phase: Math.random() * Math.PI * 2,
      route: null,
      routeIndex: 1,
      cell: { col: startCell.col, row: startCell.row },
      wait: 0,
      moving: false
    };
  }

  function createForkliftActor(index, startCell) {
    const root = new THREE.Group();
    const yellow = material(0xe0a62f, { roughness: 0.48, metalness: 0.14 });
    const yellowLight = material(0xf0bd4d, { roughness: 0.5, metalness: 0.1 });
    const dark = material(0x1b2d30, { roughness: 0.68, metalness: 0.16 });
    const steel = material(0x7a8d8b, { roughness: 0.34, metalness: 0.58 });
    const black = material(0x111d1e, { roughness: 0.82 });
    const wheelMat = material(0x131f20, { roughness: 0.92 });
    const amber = basicMaterial(0xffb84d, { transparent: true, opacity: 0.9 });
    const red = basicMaterial(0xff5c4d, { transparent: true, opacity: 0.9 });
    const wheels = [];
    // Low, weighted counterbalance chassis.
    box(root, 1.18, 0.24, 1.48, 0x182a2d, 0, 0.34, -0.1, { material: dark });
    box(root, 1.12, 0.3, 1.02, 0xe0a62f, 0, 0.55, -0.3, { material: yellow });
    box(root, 1.18, 0.38, 0.34, 0x2b3d3e, 0, 0.48, -0.88, { material: dark });
    box(root, 1.02, 0.16, 0.34, 0x101c1d, 0, 0.25, -0.92, { material: black });
    box(root, 0.8, 0.18, 0.72, 0x24383a, 0, 0.76, -0.22, { material: dark });
    box(root, 0.62, 0.06, 0.46, 0x0f1c1d, 0, 0.86, -0.22, { material: black });
    // Fenders, side panels and driver's step.
    [-1, 1].forEach((side) => {
      box(root, 0.08, 0.26, 1.1, 0x304546, side * 0.57, 0.37, -0.22, { material: dark, cast: false });
      box(root, 0.24, 0.045, 0.42, 0xc5922b, side * 0.48, 0.27, 0.48, { material: yellowLight, cast: false });
      box(root, 0.06, 0.22, 0.06, 0x7d8b88, side * 0.53, 1.05, -0.63, { material: steel, cast: false });
    });
    // Overhead guard and roof.
    [[-0.48, -0.65], [0.48, -0.65], [-0.48, 0.05], [0.48, 0.05]].forEach(([x, z]) => {
      box(root, 0.065, 1.18, 0.065, 0x374b4b, x, 1.56, z, { material: steel, cast: false });
    });
    box(root, 1.16, 0.07, 0.9, 0x304546, 0, 2.18, -0.32, { material: dark, cast: false });
    box(root, 0.96, 0.025, 0.7, 0x172829, 0, 2.23, -0.32, { material: black, cast: false });
    // Seat, steering column and wheel.
    box(root, 0.54, 0.14, 0.5, 0x1d3031, 0, 0.95, -0.34, { material: black });
    box(root, 0.5, 0.44, 0.1, 0x263b3c, 0, 1.18, -0.59, { material: dark });
    box(root, 0.42, 0.05, 0.35, 0x3f5755, 0, 0.82, -0.02, { material: steel, cast: false });
    box(root, 0.06, 0.42, 0.06, 0x1e3334, 0, 1.06, 0.16, { material: dark });
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 7, 18), black);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(0, 1.28, 0.16);
    root.add(wheel);
    // Instrument pod and levers.
    box(root, 0.5, 0.12, 0.24, 0x172b2c, 0, 1.16, 0.24, { material: black, cast: false });
    box(root, 0.3, 0.02, 0.12, 0x66e4cb, 0, 1.23, 0.24, { material: basicMaterial(0x66e4cb, { transparent: true, opacity: 0.55 }), cast: false });
    [-0.16, 0.16].forEach((x) => {
      cylinder(root, 0.018, 0.018, 0.26, 6, 0x758783, x, 1.38, 0.17, 0, 0, { material: steel, cast: false });
      cylinder(root, 0.05, 0.05, 0.04, 8, 0x141f20, x, 1.52, 0.17, 0, 0, { material: black, cast: false });
    });
    // LPG tank behind the seat.
    cylinder(root, 0.16, 0.16, 0.5, 12, 0xaeb7aa, 0, 0.56, -0.79, Math.PI / 2, 0, { material: material(0xaeb7aa, { roughness: 0.48 }), cast: false });
    // Mast: two upright channels, crossbars, hydraulic rams and carriage.
    [-0.42, 0.42].forEach((x) => {
      box(root, 0.12, 1.45, 0.16, 0x314849, x, 1.15, 0.72, { material: steel });
      box(root, 0.16, 0.12, 0.22, 0x162a2b, x, 0.47, 0.72, { material: dark, cast: false });
      box(root, 0.1, 0.1, 0.1, 0x162a2b, x, 1.92, 0.72, { material: dark, cast: false });
      cylinder(root, 0.045, 0.045, 0.9, 8, 0x849493, x, 0.98, 0.8, 0, 0, { material: steel, cast: false });
    });
    box(root, 0.92, 0.1, 0.12, 0x6c807e, 0, 0.72, 0.8, { material: steel, cast: false });
    box(root, 0.96, 0.16, 0.06, 0x32494a, 0, 0.35, 0.82, { material: steel, cast: false });
    [-1, 1].forEach((side) => {
      box(root, 0.16, 0.06, 0.92, 0x6c7c78, side * 0.3, 0.18, 1.15, { material: steel, cast: false });
      box(root, 0.16, 0.05, 0.3, 0x3d5553, side * 0.3, 0.09, 1.55, { material: steel, cast: false });
    });
    box(root, 0.64, 0.035, 0.035, 0x6c7c78, 0, 0.18, 1.5, { material: steel, cast: false });
    // Amber front work lights and red rear lamps.
    [-0.42, 0.42].forEach((x) => box(root, 0.1, 0.08, 0.05, 0xffb84d, x, 1.86, 0.78, { material: amber, cast: false }));
    [-0.5, 0.5].forEach((x) => box(root, 0.1, 0.07, 0.04, 0xff5c4d, x, 0.78, -1.04, { material: red, cast: false }));
    // Detailed wheels with steel hubs.
    [[-0.53, -0.55, 0.23], [0.53, -0.55, 0.23], [-0.53, 0.55, 0.19], [0.53, 0.55, 0.19]].forEach(([x, z, r]) => {
      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(x, r, z);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.13, 14), wheelMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = false;
      wheelGroup.add(tire);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.42, r * 0.42, 0.14, 10), steel);
      hub.rotation.z = Math.PI / 2;
      wheelGroup.add(hub);
      root.add(wheelGroup);
      wheels.push(wheelGroup);
    });
    // Seat driver with hi-vis vest.
    box(root, 0.3, 0.36, 0.24, 0x283c3c, 0, 1.1, -0.22, { material: material(0x283c3c, { roughness: 0.88 }) });
    box(root, 0.34, 0.08, 0.3, 0xd9b03f, 0, 1.3, -0.25, { material: yellowLight, cast: false });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), material(0xb9805f, { roughness: 0.82 }));
    head.position.set(0, 1.48, -0.23);
    head.castShadow = false;
    root.add(head);
    box(root, 0.23, 0.09, 0.23, 0xd6a43d, 0, 1.6, -0.23, { material: yellowLight, cast: false });
    // Pallet load on the forks.
    const load = new THREE.Group();
    load.position.set(0, 0.22, 1.23);
    box(load, 0.86, 0.07, 0.68, 0x8e663f, 0, 0, 0, { material: material(0x8e663f, { roughness: 0.9 }) });
    box(load, 0.62, 0.48, 0.48, 0xb98758, 0, 0.3, 0, { material: material(0xb98758, { roughness: 0.9 }) });
    box(load, 0.46, 0.32, 0.38, 0xc59b6e, 0.02, 0.7, 0.01, { material: material(0xc59b6e, { roughness: 0.9 }), cast: false });
    box(load, 0.26, 0.02, 0.18, 0xf0e4c8, 0.02, 0.88, 0.2, { cast: false });
    root.add(load);
    prepareDynamicActorShadows(root);
    mergeStaticGroupMeshes(root, { directOnly: true });
    contactShadow(root, 1.55, 2.05, 0.4);
    root.position.set(cellCenter(startCell.col, startCell.row).x, 0.018, cellCenter(startCell.col, startCell.row).z);
    root.rotation.y = Math.random() * Math.PI * 2;
    return {
      kind: "forklift",
      root,
      wheels,
      load,
      loadBase: 0.22,
      speed: (0.9 + Math.random() * 0.35) * ACTOR_SPEED_SCALE * 3,
      phase: Math.random() * Math.PI * 2,
      route: null,
      routeIndex: 1,
      cell: {
        col: startCell.col,
        row: startCell.row
      },
      wait: 0,
      moving: false
    };
  }

  function createScannerActor(index, position, rotationY) {
    const root = new THREE.Group();
    const worker = createWorkerRig(index + 8);
    root.add(worker.root);
    const scanner = new THREE.Group();
    scanner.position.set(0.1, 1.02, 0.38);
    box(scanner, 0.18, 0.09, 0.25, 0x273b3c, 0, 0, 0, { material: material(0x273b3c, { roughness: 0.7 }) });
    box(scanner, 0.12, 0.035, 0.12, 0x6ea89c, 0, 0.07, 0.02, { cast: false });
    if (!SCANNER_BEAM_MATERIAL) {
      SCANNER_BEAM_MATERIAL = new THREE.MeshBasicMaterial({ color: 0xff5e4f, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false });
    }
    const beam = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, 0.1),
      SCANNER_BEAM_MATERIAL
    );
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(0, -0.04, 0.08);
    scanner.add(beam);
    root.add(scanner);
    const bills = createWaybillStream(index + 5);
    bills.forEach((bill) => root.add(bill.sprite));
    contactShadow(root, 0.68, 0.68, 0.34);
    prepareDynamicActorShadows(root);
    root.position.set(position.x, 0.018, position.z);
    root.rotation.y = rotationY;
    return {
      kind: "scanner",
      root,
      worker,
      bills,
      phase: Math.random() * Math.PI * 2,
      wait: 0,
      moving: false
    };
  }

  function buildActorWalkData() {
    const occupied = new Set();
    const pickFaces = new Map();
    for (const object of layout.objects) {
      for (const cell of objectFootprint(object)) {
        const key = cellKey(cell.col, cell.row);
        occupied.add(key);
        if (object.kind === "bigRack" || object.kind === "smallShelf" || (object.kind === "cargo" && object.layers?.length)) {
          pickFaces.set(key, {id: object.id || key, stocked: object.kind === "cargo"});
        }
      }
    }
    const loaded=new Set([...dataWorkspace.inventoryRows,...dataWorkspace.stockRows].map(r=>r.location));
    for(const [cell,codes] of Object.entries(layout.floorBins)){
      const location = codes.find(code => loaded.has(code));
      if (location) {
        occupied.add(cell);
        pickFaces.set(cell, {id: location, stocked: true});
      }
    }
    // One grid cell of clearance keeps the cart and forks clear even while turning.
    const blocked=new Set(),free=[];
    for(let row=0;row<layout.rows;row++)for(let col=0;col<layout.cols;col++){
      let clear=true;
      for(let y=row-1;y<=row+1&&clear;y++)for(let x=col-1;x<=col+1;x++){
        if(!inBounds(x,y)||occupied.has(cellKey(x,y))){clear=false;break}
      }
      if(clear)free.push({col,row});else blocked.add(cellKey(col,row));
    }
    const data={blocked,free};
    // A dense warehouse can contain several disconnected free pockets. Spawning
    // workers in tiny pockets leaves them permanently idle while a few workers
    // in the main aisle do all the work. Keep only the largest connected aisle
    // component so every picker can always route to a new destination.
    const freeSet = new Set(data.free.map((cell) => cellKey(cell.col, cell.row)));
    const seen = new Set();
    let largest = [];
    data.free.forEach((cell) => {
      const startKey = cellKey(cell.col, cell.row);
      if (seen.has(startKey)) return;
      const queue = [cell];
      const component = [];
      seen.add(startKey);
      while (queue.length) {
        const current = queue.shift();
        component.push(current);
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dc, dr]) => {
          const nc = current.col + dc;
          const nr = current.row + dr;
          const key = cellKey(nc, nr);
          if (!inBounds(nc, nr) || seen.has(key) || !freeSet.has(key)) return;
          seen.add(key);
          queue.push({ col: nc, row: nr });
        });
      }
      if (component.length > largest.length) largest = component;
    });
    data.free = largest;
    data.stops = new Map();
    for (const cell of largest) {
      for (const [dx, dz] of [[1,0], [-1,0], [0,1], [0,-1]]) {
        // One clear cell between the cart centre and the rack lets it turn at the pick face.
        if (occupied.has(cellKey(cell.col + dx, cell.row + dz))) continue;
        const face = pickFaces.get(cellKey(cell.col + 2 * dx, cell.row + 2 * dz));
        if (!face) continue;
        const key = cellKey(cell.col, cell.row);
        if (!data.stops.has(key) || face.stocked) data.stops.set(key, {...face, ...cell, yaw: Math.atan2(dx, dz)});
      }
    }
    return data;
  }

  function axisGap(a, b, c, d) {
    return Math.max(0, Math.min(a, b) - Math.max(c, d), Math.min(c, d) - Math.max(a, b));
  }

  // All segments follow the grid axes, so the distance between their bounding
  // intervals gives the exact clearance, including at perpendicular crossings.
  function laneBusy(actor, start, end) {
    return actorList.some(other => {
      if (other === actor) return false;
      const p = other.root.position;
      const q = other.destination || p;
      const clearance = actor.radius + other.radius + 0.08;
      const dx = axisGap(start.x, end.x, p.x, q.x);
      if (dx >= clearance) return false;
      const dz = axisGap(start.z, end.z, p.z, q.z);
      return dx * dx + dz * dz < clearance * clearance;
    });
  }

  function planActorRoute(actor) {
    const start = actor.cell;
    const nodes = [{cell: start, position: actor.root.position, parent: -1, depth: 0}];
    const seen = new Set([cellKey(start.col, start.row)]);
    const directions = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    const offset = Math.floor(Math.random() * 4);
    const stops = actor.walkData.stops;
    let best = -1, bestScore = -Infinity, nearest = 0, nearestDistance = Infinity;
    const otherGoals = actorList.filter(other => other !== actor && other.pickStop).map(other => other.pickStop);
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (!actor.pickStop && best >= 0 && node.depth > 24) break;
      if (i > 0) {
        const stop = stops.get(cellKey(node.cell.col, node.cell.row));
        if (stop && stop === actor.pickStop) {
          best = i;
          break;
        }
        if (stop && !otherGoals.some(g => Math.abs(g.col - stop.col) + Math.abs(g.row - stop.row) < 3)) {
          const distance = node.depth;
          const score = Math.random() * 9 + (stop.stocked ? 3 : 0)
            - Math.abs(distance - 12) * 0.5 - (stop.id === actor.lastPickId ? 14 : 0);
          if (score > bestScore) { best = i; bestScore = score; }
        }
        if (actor.pickStop) {
          const distance = Math.abs(node.cell.col - actor.pickStop.col) + Math.abs(node.cell.row - actor.pickStop.row);
          if (distance < nearestDistance) { nearest = i; nearestDistance = distance; }
        }
      }
      for (let j = 0; j < 4; j++) {
        const [dc, dr] = directions[(offset + j) % 4];
        const col = node.cell.col + dc, row = node.cell.row + dr;
        const key = cellKey(col, row);
        if (!inBounds(col, row) || seen.has(key) || actor.walkData.blocked.has(key)) continue;
        const position = cellCenter(col, row);
        if (laneBusy(actor, node.position, position)) continue;
        seen.add(key);
        nodes.push({cell: {col, row}, position, parent: i, depth: node.depth + 1});
      }
    }
    actor.route = [];
    actor.routeIndex = 0;
    if (best >= 0) {
      actor.pickStop = stops.get(cellKey(nodes[best].cell.col, nodes[best].cell.row));
    } else if (!actor.pickStop) {
      // Temporarily cut off from all available faces: approach the nearest work aisle.
      for (const stop of stops.values()) {
        for (let i = 1; i < nodes.length; i++) {
          const cell = nodes[i].cell;
          const distance = Math.abs(cell.col - stop.col) + Math.abs(cell.row - stop.row);
          if (distance < nearestDistance) { nearest = i; nearestDistance = distance; actor.pickStop = stop; }
        }
      }
    }
    let index = best >= 0 ? best : nearest;
    if (index === 0) {
      actor.wait = 0.25 + Math.random() * 0.35;
      return;
    }
    while (index > 0) {
      actor.route.push(nodes[index].cell);
      index = nodes[index].parent;
    }
    actor.route.reverse();
  }

  function addDeskOperators() {
    for (const desk of layout.objects) {
      if (desk.kind !== "desk" || (desk.variant && desk.variant !== "scan")) continue;
      const cells = objectFootprint(desk);
      const centers = cells.map(cell => cellCenter(cell.col, cell.row));
      const yaw = normaliseRotation(desk.rotation);
      const at = {
        x: centers.reduce((sum, p) => sum + p.x, 0) / centers.length + Math.sin(yaw) * 0.96,
        z: centers.reduce((sum, p) => sum + p.z, 0) / centers.length + Math.cos(yaw) * 0.96
      };
      const actor = createScannerActor(actorList.length, at, yaw + Math.PI);
      actor.radius = 0.65;
      actorsRoot.add(actor.root);
      actorList.push(actor);
    }
  }

  function rebuildActors() {
    if (!actorsRoot) return;
    actorsRoot.traverse((node) => {
      if (node.isSprite && node.material && node.material.userData.waybillClone) {
        node.material.dispose();
      }
      if (node.isMesh && node.material && node.material.userData.windClone) {
        node.material.dispose();
      }
    });
    clearRoot(actorsRoot);
    actorList.length = 0;
    if (!actorsEnabled || mode !== "operation") {
      actorsRoot.visible = false;
      markShadowDirty();
      flushUnusedMergedGeometries();
      return;
    }
    const data = buildActorWalkData();
    const pool=data.free.slice();
    for(let i=pool.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];
    }
    addDeskOperators();
    let mobileCount = 0;
    // Leave room to turn and pass on smaller user-edited layouts.
    const limit = Math.min(Math.floor(pool.length / 28), data.stops.size);
    for (const [kind, count, radius] of [["forklift", 3, 2.1], ["picker", 20, 1.7]]) {
      for (let n = 0; n < count && mobileCount < limit; n++) {
        // Prefer separated starting points so narrow passages do not start packed.
        const i = pool.findIndex(cell => {
          const p = cellCenter(cell.col, cell.row);
          return actorList.every(other => Math.hypot(p.x - other.root.position.x, p.z - other.root.position.z)
            >= radius + other.radius + CELL * 2);
        });
        if (i < 0) break;
        const [cell] = pool.splice(i, 1);
        const actor = kind === "forklift" ? createForkliftActor(n, cell) : createPickerActor(n, cell);
        actor.radius = radius;
        actor.walkData = data;
        actorsRoot.add(actor.root);
        actorList.push(actor);
        mobileCount++;
      }
    }
    actorsRoot.visible = true;
    markShadowDirty();
    flushUnusedMergedGeometries();
  }

  function updateActorsToggleUI() {
    if (!dom.actorsToggleBtn) return;
    const menuOpen = !!(dom.displayToggleMenu && !dom.displayToggleMenu.hidden);
    dom.actorsToggleBtn.classList.toggle("is-off", !actorsEnabled && !floorTagsEnabled);
    dom.actorsToggleBtn.setAttribute("aria-expanded", String(menuOpen));
    dom.actorsToggleBtn.setAttribute("aria-label", "打开显示图层设置");
    dom.actorsToggleBtn.title = "显示图层设置";
    if (dom.displayActorsToggle) dom.displayActorsToggle.checked = actorsEnabled;
    if (dom.displayFloorTagsToggle) dom.displayFloorTagsToggle.checked = floorTagsEnabled;
  }

  function setDisplayMenuOpen(open) {
    if (!dom.displayToggleMenu) return;
    dom.displayToggleMenu.hidden = !open;
    updateActorsToggleUI();
    if (open) {
      const first = dom.displayActorsToggle;
      if (first) first.focus({ preventScroll: true });
    }
  }

  function closeDisplayMenu() {
    if (dom.displayToggleMenu && !dom.displayToggleMenu.hidden) setDisplayMenuOpen(false);
  }

  function toggleDisplayMenu() {
    if (!dom.displayToggleMenu) return;
    setDisplayMenuOpen(dom.displayToggleMenu.hidden);
  }

  function setActorsEnabled(enabled, announce) {
    const next = !!enabled;
    if (actorsEnabled === next) return;
    actorsEnabled = next;
    try {
      sessionMemory.setItem(ACTORS_KEY, actorsEnabled ? "1" : "0");
    } catch (error) {
      // Session-only toggle is still useful when storage is unavailable.
    }
    updateActorsToggleUI();
    if (!actorsEnabled) {
      if (actorsRoot) actorsRoot.visible = false;
      markShadowDirty();
    } else if (mode === "operation") {
      rebuildActors();
    }
    if (announce !== false) {
      showToast(actorsEnabled ? "动态作业已开启。" : "动态作业已关闭。", "success", actorsEnabled ? "◉" : "○");
    }
  }

  function updateFloorTagsVisibility() {
    if (!floorTagRoot) return;
    floorTagRoot.visible = floorTagsEnabled && !binEditState.hideObjects && !binEditState.active;
  }

  function setFloorTagsEnabled(enabled, announce) {
    const next = !!enabled;
    if (floorTagsEnabled === next) return;
    floorTagsEnabled = next;
    try {
      sessionMemory.setItem(FLOOR_TAGS_KEY, floorTagsEnabled ? "1" : "0");
    } catch (error) {
      // Session-only preference is still valid.
    }
    updateFloorTagsVisibility();
    updateActorsToggleUI();
    if (announce !== false) showToast(floorTagsEnabled ? "地坪标签已显示。" : "地坪标签已隐藏。", "success", "▩");
  }

  function updateActorRoute(actor, dt) {
    if (actor.wait > 0) {
      actor.wait -= dt;
      if (actor.workYaw != null) {
        const delta = actor.workYaw - actor.root.rotation.y;
        actor.root.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * Math.min(1, dt * 9);
        if (actor.wait <= 0) actor.workYaw = null;
      }
      actor.moving = false;
      return;
    }
    if (!actor.route || actor.routeIndex >= actor.route.length) {
      planActorRoute(actor);
      if (!actor.route.length) {
        actor.moving = false;
        return;
      }
    }
    const targetCell = actor.route[actor.routeIndex];
    const target = cellCenter(targetCell.col, targetCell.row);
    if (!actor.destination) {
      if (laneBusy(actor, actor.root.position, target)) {
        actor.route = [];
        actor.moving = false;
        return;
      }
      actor.destination = target;
    }
    const dx = target.x - actor.root.position.x;
    const dz = target.z - actor.root.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.012) {
      actor.root.position.set(target.x, 0.018, target.z);
      actor.destination=null;
      actor.cell = { col: targetCell.col, row: targetCell.row };
      actor.routeIndex += 1;
      if (actor.pickStop && actor.cell.col === actor.pickStop.col && actor.cell.row === actor.pickStop.row) {
        actor.lastPickId = actor.pickStop.id;
        actor.workYaw = actor.pickStop.yaw;
        actor.wait = 0.9 + Math.random() * 1.1;
        actor.pickStop = null;
      }
      actor.moving = false;
      return;
    }
    const step = Math.min(distance, actor.speed * dt);
    actor.root.position.x += (dx / distance) * step;
    actor.root.position.z += (dz / distance) * step;
    const targetYaw = Math.atan2(dx, dz);
    const delta = Math.atan2(Math.sin(targetYaw - actor.root.rotation.y), Math.cos(targetYaw - actor.root.rotation.y));
    actor.root.rotation.y += delta * Math.min(1, dt * 11);
    actor.moving = true;
  }

  function updateActors(elapsed, dt) {
    if (!actorsRoot || !actorsRoot.visible || !actorsEnabled) return;
    actorList.forEach((actor) => {
      if (actor.kind === "picker" || actor.kind === "forklift") {
        updateActorRoute(actor, dt);
        actor.phase += dt * (actor.moving ? actor.speed * 6 : 1.4);
      }
      if (actor.kind === "picker") {
        const swing = actor.moving ? Math.sin(actor.phase) * 0.82 : Math.sin(actor.phase) * 0.05;
        actor.worker.leftLeg.rotation.x = swing;
        actor.worker.rightLeg.rotation.x = -swing;
        actor.worker.leftArm.rotation.x = -0.62 + Math.sin(actor.phase) * 0.16;
        actor.worker.rightArm.rotation.x = -0.62 - Math.sin(actor.phase) * 0.16;
        actor.worker.root.position.y = actor.moving ? Math.abs(Math.sin(actor.phase)) * 0.045 : 0;
        actor.wheels.forEach((wheel) => {
          wheel.rotation.x -= actor.moving ? dt * 7.5 * ACTOR_SPEED_SCALE : 0;
        });
        updateWaybillStream(actor.bills, elapsed);
        const windActive = actor.moving || (actor.route && actor.routeIndex < actor.route.length && actor.wait <= 0);
        actor.wind.group.visible = windActive;
        if (actor.wind.ring) {
          const ringPulse = (elapsed * 2.4 * ACTOR_SPEED_SCALE + actor.phase * 0.13) % 1;
          actor.wind.ring.scale.setScalar(0.72 + ringPulse * 0.95);
          actor.wind.ring.material.opacity = windActive ? (1 - ringPulse) * 0.32 : 0;
          actor.wind.ring.rotation.z = elapsed * 1.8 * ACTOR_SPEED_SCALE;
        }
        actor.wind.trails.forEach((trail) => {
          if (!windActive) return;
          const p = (elapsed * 2.7 * ACTOR_SPEED_SCALE + trail.phase) % 1;
          trail.mesh.position.z = -0.32 - p * 1.15;
          trail.mesh.position.x = trail.baseX + Math.sin(elapsed * 5 + trail.phase * 7) * trail.wobble;
          trail.mesh.material.opacity = Math.sin(Math.PI * p) * 0.52;
          trail.mesh.scale.x = 0.7 + Math.sin(Math.PI * p) * 0.55;
        });
      } else if (actor.kind === "forklift") {
        actor.wheels.forEach((wheel) => {
          wheel.rotation.x += actor.moving ? dt * 4.2 * ACTOR_SPEED_SCALE : 0;
        });
        actor.load.position.y = actor.loadBase + (actor.moving ? 0 : Math.sin(elapsed * 1.8 * ACTOR_SPEED_SCALE + actor.phase) * 0.04);
      } else if (actor.kind === "scanner") {
        const busy = elapsed * 5.4 * ACTOR_SPEED_SCALE + actor.phase;
        actor.worker.leftArm.rotation.x = -0.55 + Math.sin(busy) * 0.24;
        actor.worker.rightArm.rotation.x = -0.9 + Math.cos(busy * 0.9) * 0.18;
        actor.worker.head.rotation.x = Math.sin(busy * 0.7) * 0.05;
        actor.worker.root.position.y = Math.sin(busy) * 0.008;
        updateWaybillStream(actor.bills, elapsed);
      }
    });
  }

  // -------------------------------------------------------------------------
  // OZM brand system (offline, procedural low-poly signage)
  // -------------------------------------------------------------------------
  function brandRounded(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function drawBrandMark(ctx, x, y, w, h) {
    if (!ozmMarkReady || !OZM_MARK_IMAGE.naturalWidth) return;
    const ratio = Math.min(w / OZM_MARK_IMAGE.naturalWidth, h / OZM_MARK_IMAGE.naturalHeight);
    const dw = OZM_MARK_IMAGE.naturalWidth * ratio;
    const dh = OZM_MARK_IMAGE.naturalHeight * ratio;
    ctx.drawImage(OZM_MARK_IMAGE, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }

  function getBrandTexture(key, width, height, draw) {
    if (BRAND_TEXTURES.has(key)) return BRAND_TEXTURES.get(key);
    if (!ozmMarkReady) return null;
    const texture = canvasTexture(width, height, draw);
    BRAND_TEXTURES.set(key, texture);
    return texture;
  }

  function getBrandSignTexture() {
    return getBrandTexture("sign", 2048, 372, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#071f25";
      brandRounded(ctx, 0, 0, w, h, 14);
      ctx.fill();
      ctx.fillStyle = "#0a2b32";
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(w * 0.38, 0); ctx.lineTo(w * 0.29, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#08252b";
      ctx.beginPath();
      ctx.moveTo(w * 0.48, 0); ctx.lineTo(w * 0.78, 0); ctx.lineTo(w * 0.64, h); ctx.lineTo(w * 0.36, h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#00a6b8";
      ctx.fillRect(0, 0, w, 5);
      ctx.fillStyle = "#e5b24b";
      ctx.fillRect(0, h - 7, w, 4);
      drawBrandMark(ctx, 48, 30, 300, 300);
      ctx.fillStyle = "#f5f0e2";
      ctx.font = '700 124px ' + TAG_FONT;
      ctx.fillText("OZM LLC", 378, 174);
      ctx.fillStyle = "#b1ebcb";
      ctx.font = '600 43px ' + TAG_FONT;
      ctx.fillText("欧之萌  ·  OUZHIMENG", 382, 247);
      ctx.fillStyle = "#e5b24b";
      ctx.font = '700 72px ' + TAG_FONT;
      ctx.fillText("NJ仓", 1588, 152);
      ctx.fillStyle = "#d7e9df";
      ctx.font = '500 30px ' + TAG_FONT;
      ctx.fillText("NJ WAREHOUSE / FULFILLMENT", 1592, 204);
      ctx.fillStyle = "rgba(139, 190, 181, 0.55)";
      ctx.fillRect(1550, 91, 3, 198);
    });
  }

  function getBrandPosterTexture(kind) {
    const config = {
      pack: { bg: "#efe9d8", ink: "#092b31", accent: "#0b7d8f", top: "#00a6b8" },
      flow: { bg: "#082c33", ink: "#f4f0e2", accent: "#b1ebcb", top: "#00a6b8" },
      team: { bg: "#11374d", ink: "#f4f0e2", accent: "#b1ebcb", top: "#e5b24b" }
    }[kind];
    return getBrandTexture("poster-" + kind, 600, 858, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = config.bg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = config.top;
      ctx.fillRect(0, 0, w, 8);
      ctx.fillStyle = "#e5b24b";
      ctx.fillRect(0, h - 8, w, 8);
      ctx.strokeStyle = kind === "pack" ? "rgba(9,43,49,0.22)" : "rgba(177,235,203,0.2)";
      ctx.lineWidth = 2;
      ctx.strokeRect(16, 16, w - 32, h - 32);
      if (kind === "team") {
        ctx.fillStyle = "#164a64";
        for (let i = 0; i < 7; i += 1) {
          ctx.beginPath();
          ctx.moveTo(340 + i * 40, 0); ctx.lineTo(w, 0); ctx.lineTo(w, 320); ctx.lineTo(220 + i * 40, 320); ctx.closePath(); ctx.fill();
        }
      }
      if (kind === "flow") {
        ctx.lineWidth = 8;
        for (let i = 0; i < 5; i += 1) {
          ctx.strokeStyle = "rgba(" + [70 + i * 18, 145 + i * 18, 150 + i * 12][0] + "," + [70 + i * 18, 145 + i * 18, 150 + i * 12][1] + "," + [70 + i * 18, 145 + i * 18, 150 + i * 12][2] + ",0.45)";
          ctx.beginPath();
          ctx.arc(60 - i * 12, 700 + i * 34, 230 + i * 12, Math.PI * 1.13, Math.PI * 1.86);
          ctx.stroke();
        }
      }
      drawBrandMark(ctx, kind === "pack" ? 46 : 40, 34, 132, 132);
      ctx.fillStyle = config.ink;
      ctx.font = '700 78px ' + TAG_FONT;
      const title = kind === "pack" ? "PACK" : kind === "flow" ? "FLOW" : "ONE TEAM";
      const title2 = kind === "pack" ? "WITH CARE" : kind === "flow" ? "WITH PURPOSE" : "ONE PROMISE";
      ctx.fillText(title, 42, 315);
      ctx.fillText(title2, 42, 395);
      ctx.fillStyle = config.accent;
      ctx.font = '700 34px ' + TAG_FONT;
      const sub = kind === "pack" ? "认真打包，安心抵达" : kind === "flow" ? "让货物流动更顺畅" : "同一个团队，同一个承诺";
      ctx.fillText(sub, 42, 475);
      ctx.fillStyle = "#e5b24b";
      ctx.fillRect(42, 515, w - 84, 4);
      ctx.fillStyle = config.ink;
      ctx.globalAlpha = 0.74;
      ctx.font = '500 23px ' + TAG_FONT;
      const line1 = kind === "pack" ? "每一单，都按 OZM 标准完成。" : kind === "flow" ? "从入库、拣选到出库，每一步都有方向。" : "欧之萌 NJ仓 · 以专业与速度服务每一票货物。";
      ctx.fillText(line1, 42, 560);
      ctx.globalAlpha = 1;
      ctx.fillStyle = config.accent;
      ctx.font = '600 18px ' + TAG_FONT;
      ctx.fillText("EVERY ORDER. EVERY DAY.", 42, 598);
      ctx.fillStyle = config.ink;
      ctx.globalAlpha = 0.62;
      ctx.font = '500 18px ' + TAG_FONT;
      ctx.fillText("OZM LLC  ·  欧之萌  ·  NJ仓", 42, 800);
      ctx.globalAlpha = 1;
    });
  }

  function getBrandRackTexture() {
    return getBrandTexture("rack", 720, 320, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#103759";
      brandRounded(ctx, 0, 0, w, h, 8);
      ctx.fill();
      ctx.fillStyle = "#16446b";
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(305, 0); ctx.lineTo(226, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#b56a26";
      ctx.fillRect(0, 0, w, 5);
      ctx.fillStyle = "#e5b24b";
      ctx.fillRect(0, h - 8, w, 8);
      drawBrandMark(ctx, 26, 28, 158, 158);
      ctx.fillStyle = "#f4f0e2";
      ctx.font = '700 78px ' + TAG_FONT;
      ctx.fillText("OZM", 204, 111);
      ctx.fillStyle = "#b1ebcb";
      ctx.font = '600 30px ' + TAG_FONT;
      ctx.fillText("欧之萌 · NJ仓", 207, 157);
      ctx.fillStyle = "#d6e6df";
      ctx.font = '500 21px ' + TAG_FONT;
      ctx.fillText("AISLE / RACK", 207, 200);
      ctx.fillStyle = "#e5b24b";
      ctx.font = '700 44px ' + TAG_FONT;
      ctx.fillText("NJ仓", 486, 207);
      ctx.fillStyle = "#d6e6df";
      ctx.font = '500 22px ' + TAG_FONT;
      ctx.fillText("OZM LLC", 486, 253);
    });
  }

  function getBrandDecalTexture() {
    return getBrandTexture("decal", 700, 700, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(0,166,184,0.78)";
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(350, 350, 326, Math.PI * 1.15, Math.PI * 1.84); ctx.stroke();
      ctx.strokeStyle = "rgba(177,235,203,0.55)";
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(350, 350, 292, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
      drawBrandMark(ctx, 175, 88, 350, 350);
      ctx.fillStyle = "#edf5e8";
      ctx.font = '700 50px ' + TAG_FONT;
      ctx.textAlign = "center";
      ctx.fillText("OZM LLC", 350, 500);
      ctx.fillStyle = "#b1ebcb";
      ctx.font = '600 28px ' + TAG_FONT;
      ctx.fillText("欧之萌 · NJ仓", 350, 548);
      ctx.fillStyle = "#e5b24b";
      ctx.font = '600 17px ' + TAG_FONT;
      ctx.fillText("NJ仓  /  OZM LLC", 350, 588);
      ctx.textAlign = "left";
    });
  }

  function getBrandCartTexture() {
    return getBrandTexture("cart", 600, 360, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#f4f0e2";
      brandRounded(ctx, 0, 0, w, h, 24);
      ctx.fill();
      ctx.strokeStyle = "#086e94";
      ctx.lineWidth = 4;
      brandRounded(ctx, 14, 14, w - 28, h - 28, 16);
      ctx.stroke();
      drawBrandMark(ctx, 28, 40, 180, 180);
      ctx.fillStyle = "#092b31";
      ctx.font = '700 58px ' + TAG_FONT;
      ctx.fillText("OZM LLC", 225, 104);
      ctx.fillStyle = "#086e94";
      ctx.font = '700 34px ' + TAG_FONT;
      ctx.fillText("欧之萌", 228, 154);
      ctx.fillStyle = "#e5b24b";
      ctx.fillRect(225, 185, 325, 5);
      ctx.fillStyle = "#1f4b52";
      ctx.font = '600 17px ' + TAG_FONT;
      ctx.fillText("PICK  ·  PACK  ·  DELIVER", 225, 223);
      ctx.fillStyle = "#376d72";
      ctx.font = '500 19px ' + TAG_FONT;
      ctx.fillText("NJ仓  /  OZM LLC", 228, 270);
    });
  }

  function getBrandFaceMaterial(texture, transparent) {
    const cacheKey = texture.uuid + (transparent === true ? ":alpha" : ":solid");
    if (!BRAND_MATERIALS.has(cacheKey)) {
      BRAND_MATERIALS.set(cacheKey, new THREE.MeshBasicMaterial({
        map: texture,
        transparent: transparent === true,
        alphaTest: transparent === true ? 0 : 0.01,
        depthWrite: transparent !== true,
        side: THREE.FrontSide,
        toneMapped: false
      }));
    }
    return BRAND_MATERIALS.get(cacheKey);
  }

  function brandFace(parent, texture, width, height, x, y, z, ry) {
    if (!texture) return null;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), getBrandFaceMaterial(texture));
    mesh.position.set(x, y, z);
    if (ry) mesh.rotation.y = ry;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    parent.add(mesh);
    return mesh;
  }

  function getBrandLogoPlaqueTexture() {
    return getBrandTexture("logo-plaque", 600, 600, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#08272d";
      brandRounded(ctx, 0, 0, w, h, 22);
      ctx.fill();
      ctx.fillStyle = "#0b3c43";
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w * 0.58, 0); ctx.lineTo(w * 0.36, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#00a6b8"; ctx.fillRect(0, 0, w, 7);
      ctx.fillStyle = "#e5b24b"; ctx.fillRect(0, h - 9, w, 5);
      drawBrandMark(ctx, 145, 32, 310, 310);
      ctx.fillStyle = "#f4f0e2";
      ctx.font = '700 64px ' + TAG_FONT;
      ctx.textAlign = "center";
      ctx.fillText("OZM LLC", w / 2, 395);
      ctx.fillStyle = "#b1ebcb";
      ctx.font = '600 30px ' + TAG_FONT;
      ctx.fillText("欧之萌  ·  OUZHIMENG", w / 2, 446);
      ctx.fillStyle = "#e5b24b";
      ctx.font = '600 22px ' + TAG_FONT;
      ctx.fillText("NJ仓  /  NJ WAREHOUSE", w / 2, 500);
      ctx.fillStyle = "rgba(177,235,203,0.45)";
      ctx.fillRect(150, 525, 300, 2);
      ctx.textAlign = "left";
    });
  }

  function getRackSideLogoTexture() {
    return getBrandTexture("rack-side-logo", 590, 500, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#071b20";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#0a2b31";
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(w * 0.34, 0); ctx.lineTo(w * 0.22, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#c99e4c";
      ctx.lineWidth = 4;
      ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.strokeStyle = "rgba(177,235,203,0.28)";
      ctx.lineWidth = 2;
      ctx.strokeRect(25, 25, w - 50, h - 50);
      drawBrandMark(ctx, 195, 40, 200, 200);
      ctx.fillStyle = "#f4f0e2";
      ctx.textAlign = "center";
      ctx.font = '700 55px ' + TAG_FONT;
      ctx.fillText("OZM LLC", w / 2, 308);
      ctx.fillStyle = "#b1ebcb";
      ctx.font = '600 26px ' + TAG_FONT;
      ctx.fillText("欧之萌 · OUZHIMENG", w / 2, 353);
      ctx.fillStyle = "#e5b24b";
      ctx.fillRect(150, 380, w - 300, 3);
      ctx.fillStyle = "#d4e4db";
      ctx.font = '600 19px ' + TAG_FONT;
      ctx.fillText("NJ仓  /  RACK SIDE", w / 2, 425);
      ctx.fillStyle = "rgba(177,235,203,0.52)";
      ctx.font = '500 14px ' + TAG_FONT;
      ctx.fillText("OZM RACK IDENTITY", w / 2, 457);
      ctx.textAlign = "left";
    });
  }

  function brandTextureForObject(obj) {
    const product = brandProductConfig(obj.brandProduct);
    if (product.key === "lightbox") return getBrandSignTexture();
    if (product.key === "sign") return getBrandLogoPlaqueTexture();
    if (product.key === "poster") return getBrandPosterTexture(obj.variant || "pack");
    if (product.key === "rackPlate") return getBrandRackTexture();
    if (product.key === "decal") return getBrandDecalTexture();
    if (product.key === "sticker") return getBrandCartTexture();
    return getBrandSignTexture();
  }

  function brandFootprintCells(obj) {
    if (!obj || obj.kind !== "brand" || obj.mount === "wall") return [];
    const config = brandSizeConfig(obj.brandProduct, obj.size);
    const turn = mod(Math.round((obj.rotation || 0) / (Math.PI / 2)), 4);
    const width = config.footW;
    const depth = config.footD;
    const cells = [];
    for (let i = 0; i < (turn % 2 === 0 ? width : depth); i += 1) {
      for (let j = 0; j < (turn % 2 === 0 ? depth : width); j += 1) {
        cells.push({ col: obj.col + i, row: obj.row + j });
      }
    }
    return cells;
  }

  function brandFloorCenter(obj) {
    const cells = brandFootprintCells(obj);
    if (!cells.length) return null;
    const minCol = Math.min(...cells.map((c) => c.col));
    const maxCol = Math.max(...cells.map((c) => c.col));
    const minRow = Math.min(...cells.map((c) => c.row));
    const maxRow = Math.max(...cells.map((c) => c.row));
    const a = cellCenter(minCol, minRow);
    const b = cellCenter(maxCol, maxRow);
    return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, w: (maxCol - minCol + 1) * CELL, d: (maxRow - minRow + 1) * CELL };
  }

  function brandWallMetrics(obj) {
    const config = brandMountConfig(obj.brandProduct, obj.size, "wall");
    const { w, d } = gridWorldSize();
    const floorW = w + PADDING * 2;
    const floorD = d + PADDING * 2;
    const u = clamp(Number(obj.u) || 0, 0, 1);
    if (obj.wall === "left") {
      return {
        x: -floorW / 2 + 0.43,
        y: Number(obj.y) || 2.2,
        z: -floorD / 2 + u * floorD,
        rotation: Math.PI / 2,
        w: config.w,
        h: config.h
      };
    }
    return {
      x: -floorW / 2 + u * floorW,
      y: Number(obj.y) || 2.2,
      z: -floorD / 2 + 0.43,
      rotation: 0,
      w: config.w,
      h: config.h
    };
  }

  function buildBrandPanel(parent, texture, width, height, centerY, depth, materialColor) {
    const dark = material(0x071b20, { roughness: 0.8, metalness: 0.18 });
    const amber = material(0xe5b24b, { roughness: 0.5, metalness: 0.22 });
    box(parent, width + 0.13, height + 0.13, depth + 0.045, 0xe5b24b, 0, centerY, 0.01, { material: amber, cast: false });
    box(parent, width + 0.06, height + 0.06, depth + 0.01, materialColor || 0x071b20, 0, centerY, 0.03, { material: dark, cast: false });
    const face = brandFace(parent, texture, width, height, 0, centerY, depth / 2 + 0.065);
    if (face) face.userData.objectId = parent.userData.objectId;
    // The back is a separate forward-facing plane rotated around Y. Using the
    // same texture on this plane (rather than DoubleSide) keeps the artwork
    // readable from the back instead of mirroring it.
    const backFace = brandFace(parent, texture, width, height, 0, centerY, -(depth / 2 + 0.065), Math.PI);
    if (backFace) backFace.userData.objectId = parent.userData.objectId;
    box(parent, width * 0.82, 0.025, depth + 0.09, 0xb56a26, 0, centerY + height / 2 + 0.08, 0.05, { cast: false, material: material(0xb56a26, { roughness: 0.6 }) });
    return face;
  }

  function buildBrandFloorBoardModel(group, obj) {
    const config = brandSizeConfig(obj.brandProduct, obj.size);
    const texture = brandTextureForObject(obj);
    if (!texture) return;
    const backing = material(0x071b20, { roughness: 0.82, metalness: 0.08 });
    const edge = material(0xb98a4a, { roughness: 0.62, metalness: 0.12 });
    const depth = 0.055;
    const centerY = config.h / 2 + 0.035;
    box(group, config.w + 0.03, config.h + 0.03, depth, 0x071b20, 0, centerY, 0, { material: backing, cast: true });
    box(group, config.w + 0.045, 0.01, depth + 0.01, 0xb98a4a, 0, 0.028, 0, { material: edge, cast: false });
    const front = brandFace(group, texture, config.w, config.h, 0, centerY, depth / 2 + 0.006);
    const back = brandFace(group, texture, config.w, config.h, 0, centerY, -depth / 2 - 0.006, Math.PI);
    [front, back].forEach((face) => {
      if (!face) return;
      face.userData.objectId = group.userData.objectId;
      face.userData.objectKind = "brand";
    });
    contactShadow(group, Math.max(0.6, config.w * 0.86), 0.5, 0.25);
  }

  function buildBrandFloorModel(group, obj) {
    const config = brandSizeConfig(obj.brandProduct, obj.size);
    const product = brandProductConfig(obj.brandProduct);
    const texture = brandTextureForObject(obj);
    if (obj.panelStyle === "board") {
      buildBrandFloorBoardModel(group, obj);
      return;
    }
    const dark = material(0x122f33, { roughness: 0.8, metalness: 0.12 });
    const steel = material(0x526d6b, { roughness: 0.58, metalness: 0.25 });
    const amber = material(0xe5b24b, { roughness: 0.5, metalness: 0.22 });
    const isFlat = product.key === "decal" || product.key === "sticker";
    if (!texture) {
      // Keep a visible framework while the embedded mark decodes.
      box(group, config.w, config.h, 0.08, 0x0c2b31, 0, Math.max(0.3, config.stand + config.h / 2), 0, { material: dark });
      return;
    }
    if (isFlat) {
      if (!BRAND_FLOOR_FACE_MATERIALS.has(texture.uuid)) {
        BRAND_FLOOR_FACE_MATERIALS.set(texture.uuid, new THREE.MeshBasicMaterial({
          map: texture, transparent: true, depthWrite: false, toneMapped: false
        }));
      }
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(config.w, config.h),
        BRAND_FLOOR_FACE_MATERIALS.get(texture.uuid)
      );
      face.rotation.x = -Math.PI / 2;
      face.position.y = 0.045;
      face.renderOrder = 4;
      face.userData.noPick = true;
      group.add(face);
      if (!BRAND_FLOOR_PROXY_MATERIAL) {
        BRAND_FLOOR_PROXY_MATERIAL = new THREE.MeshBasicMaterial({
          transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide
        });
      }
      const pickProxy = new THREE.Mesh(
        new THREE.PlaneGeometry(config.w, config.h),
        BRAND_FLOOR_PROXY_MATERIAL
      );
      pickProxy.rotation.x = -Math.PI / 2;
      pickProxy.position.y = 0.055;
      group.add(pickProxy);
      box(group, config.w * 0.94, 0.012, 0.025, 0xe5b24b, 0, 0.05, -config.h / 2, { material: amber, cast: false });
      return;
    }
    const baseW = product.key === "poster"
      ? Math.min(config.w * 0.9, 8.4)
      : Math.min(config.w * 0.82, 5.0);
    box(group, baseW, 0.07, 0.46, 0x122f33, 0, 0.035, 0, { material: dark, cast: true });
    box(group, baseW + 0.05, 0.018, 0.4, 0xb56a26, 0, 0.075, 0, { cast: false, material: material(0xb56a26, { roughness: 0.6 }) });
    const postX = Math.max(0.18, config.w * 0.31);
    const topY = config.stand + config.h;
    [-1, 1].forEach((side) => {
      box(group, 0.055, topY, 0.055, 0x526d6b, side * postX, topY / 2 + 0.04, 0, { material: steel, cast: false });
      box(group, 0.13, 0.035, 0.13, 0x122f33, side * postX, 0.06, 0, { material: dark, cast: false });
    });
    const panelY = config.stand + config.h / 2 + 0.05;
    buildBrandPanel(group, texture, config.w, config.h, panelY, 0.08, 0x071b20);
    if (product.key === "poster" || product.key === "sign") {
      if (!BRAND_FLOOR_LAMP_MATERIAL) {
        BRAND_FLOOR_LAMP_MATERIAL = new THREE.MeshBasicMaterial({ color: 0xffe2aa, toneMapped: false });
      }
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(config.w * 0.7, 0.025, 0.04), BRAND_FLOOR_LAMP_MATERIAL);
      lamp.position.set(0, panelY + config.h / 2 + 0.12, 0.1);
      group.add(lamp);
    }
    contactShadow(group, Math.max(0.7, config.w * 0.7), 0.7, 0.28);
  }

  function buildBrandWallboardModel(group, obj) {
    const config = brandMountConfig(obj.brandProduct, obj.size, "wall");
    const texture = brandTextureForObject(obj);
    if (!texture) return;
    const backing = material(0x071b20, { roughness: 0.82, metalness: 0.08 });
    const edge = material(0xb98a4a, { roughness: 0.62, metalness: 0.12 });
    const depth = 0.045;
    box(group, config.w + 0.055, config.h + 0.055, depth, 0x071b20, 0, 0, 0, { material: backing, cast: false });
    box(group, config.w + 0.07, 0.012, depth + 0.012, 0xb98a4a, 0, -config.h / 2 - 0.025, 0.002, { material: edge, cast: false });
    const front = brandFace(group, texture, config.w, config.h, 0, 0, depth / 2 + 0.006);
    const back = brandFace(group, texture, config.w, config.h, 0, 0, -depth / 2 - 0.006, Math.PI);
    [front, back].forEach((face) => {
      if (!face) return;
      face.userData.objectId = group.userData.objectId;
      face.userData.objectKind = "brand";
    });
  }

  function buildBrandWallModel(group, obj) {
    const config = brandMountConfig(obj.brandProduct, obj.size, "wall");
    const texture = brandTextureForObject(obj);
    if (!texture) return;
    if (obj.panelStyle === "board") {
      buildBrandWallboardModel(group, obj);
      return;
    }
    buildBrandPanel(group, texture, config.w, config.h, 0, 0.06, 0x071b20);
    // Small wall stand-offs make the panel read as mounted, not painted on.
    [-1, 1].forEach((side) => {
      box(group, 0.1, 0.04, 0.16, 0x526d6b, side * config.w * 0.33, -config.h / 2 + 0.1, -0.06, { cast: false });
    });
  }

  function buildBrandObject(obj) {
    const group = new THREE.Group();
    group.userData.objectId = obj.id;
    group.userData.objectKind = "brand";
    if (obj.mount === "wall") {
      const metrics = brandWallMetrics(obj);
      group.position.set(metrics.x, metrics.y, metrics.z);
      group.rotation.y = metrics.rotation;
      buildBrandWallModel(group, obj);
    } else {
      const center = brandFloorCenter(obj);
      if (!center) return group;
      group.position.set(center.x, 0.018, center.z);
      group.rotation.y = obj.rotation || 0;
      buildBrandFloorModel(group, obj);
    }
    group.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = false;
        node.receiveShadow = true;
        node.userData.objectId = obj.id;
        node.userData.objectKind = "brand";
      }
    });
    return group;
  }

  function buildFloor() {
    clearExistingFloor();
    rebuildFloorTexture();
    const { w, d } = gridWorldSize();
    const mat = new THREE.MeshStandardMaterial({
      map: floorTexture,
      roughness: 0.94,
      metalness: 0.01,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    floorMaterial = mat;
    floorPlane = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    floorPlane.rotation.x = -Math.PI / 2;
    floorPlane.position.y = 0.012;
    floorPlane.receiveShadow = true;
    floorPlane.renderOrder = 1;
    floorRoot.add(floorPlane);

    // A crisp geometric curb hides the texture/plane seam at the perimeter.
    // This prevents the floor edge from shimmering while the camera moves.
    const trimColor = material(0xe6bd63, { roughness: 0.7 });
    const trimDark = material(0x1b3032, { roughness: 0.9 });
    const trimH = 0.032;
    [
      { x: 0, z: -d / 2, w: w + 0.16, d: 0.1 },
      { x: 0, z: d / 2, w: w + 0.16, d: 0.1 },
      { x: -w / 2, z: 0, w: 0.1, d: d + 0.16 },
      { x: w / 2, z: 0, w: 0.1, d: d + 0.16 }
    ].forEach((piece) => {
      box(floorRoot, piece.w + 0.04, trimH, piece.d + 0.04, 0x1b3032, piece.x, 0.018, piece.z, {
        material: trimDark,
        cast: false,
        receive: false
      });
      const northSouth = piece.w > piece.d;
      box(
        floorRoot,
        northSouth ? piece.w : 0.06,
        0.012,
        northSouth ? 0.06 : piece.d,
        0xe6bd63,
        piece.x,
        0.045,
        piece.z,
        { material: trimColor, cast: false, receive: false }
      );
    });

    // Grid lines are understated in operation and vivid in the plan editor.
    const points = [];
    // Internal lines only; the geometric perimeter trim provides the outer
    // boundary and hides the texture edge without z-fighting.
    for (let c = 1; c < layout.cols; c += 1) {
      const x = -w / 2 + c * CELL;
      points.push(new THREE.Vector3(x, 0.044, -d / 2), new THREE.Vector3(x, 0.044, d / 2));
    }
    for (let r = 1; r < layout.rows; r += 1) {
      const z = -d / 2 + r * CELL;
      points.push(new THREE.Vector3(-w / 2, 0.044, z), new THREE.Vector3(w / 2, 0.044, z));
    }
    const gridGeo = new THREE.BufferGeometry().setFromPoints(points);
    const gridMat = new THREE.LineBasicMaterial({
      color: 0x98f3cc,
      transparent: true,
      opacity: 0.24,
      depthWrite: false
    });
    gridOverlay = new THREE.LineSegments(gridGeo, gridMat);
    gridOverlay.visible = mode === "editor";
    gridOverlay.renderOrder = 2;
    floorRoot.add(gridOverlay);
    rebuildFloorZoneTags();
  }


  // -------------------------------------------------------------------------
  // Wall dressing: pilasters, clerestory windows, vents, split AC, cameras
  // and twin-head emergency lights. All modules live in local wall space with
  // their front facing +Z, then mount() rotates them onto the left wall.
  // -------------------------------------------------------------------------
  function wallWindow(parent, width, height) {
    const frame = material(0x233a3c, { roughness: 0.68, metalness: 0.12 });
    const frameLight = material(0x506864, { roughness: 0.56, metalness: 0.14 });
    const sill = material(0x1d3032, { roughness: 0.82 });
    const glass = material(0x9fc8c7, {
      roughness: 0.2,
      metalness: 0.16,
      emissive: 0x24545a,
      emissiveIntensity: 0.72
    });
    const rim = 0.075;
    box(parent, width + 0.16, height + 0.16, 0.08, 0x233a3c, 0, 0, 0.025, { material: frame, cast: false });
    box(parent, width - 0.04, height - 0.04, 0.035, 0x9fc8c7, 0, 0, 0.075, { material: glass, cast: false });
    box(parent, width + 0.18, rim, 0.11, 0x506864, 0, height / 2 + 0.035, 0.08, { material: frameLight, cast: false });
    box(parent, width + 0.18, rim, 0.11, 0x506864, 0, -height / 2 - 0.035, 0.08, { material: frameLight, cast: false });
    box(parent, rim, height, 0.11, 0x506864, -width / 2 - 0.035, 0, 0.08, { material: frameLight, cast: false });
    box(parent, rim, height, 0.11, 0x506864, width / 2 + 0.035, 0, 0.08, { material: frameLight, cast: false });
    [-width / 6, width / 6].forEach((x) => {
      box(parent, 0.028, height - 0.1, 0.035, 0x314b4c, x, 0, 0.1, { material: frame, cast: false });
    });
    box(parent, width - 0.08, 0.026, 0.03, 0x314b4c, 0, 0, 0.102, { material: frame, cast: false });
    box(parent, width + 0.28, 0.055, 0.18, 0x1d3032, 0, -height / 2 - 0.09, 0.085, { material: sill, cast: false });
    // A very thin warm strip under the sill makes the opening read as a real
    // exterior window rather than a blue panel.
    box(parent, width - 0.06, 0.012, 0.025, 0xffe0a0, 0, -height / 2 - 0.007, 0.115, {
      material: material(0xffdf9b, { emissive: 0xffc55e, emissiveIntensity: 0.6 }),
      cast: false
    });
  }

  function wallLargeAC(parent, width) {
    const unitH = 1.1;
    const unitD = 0.4;
    const shell = material(0xcbd4cc, { roughness: 0.62, metalness: 0.04 });
    const face = material(0xdde4da, { roughness: 0.7, metalness: 0.02 });
    const seam = material(0x6e837e, { roughness: 0.66, metalness: 0.08 });
    const vent = material(0x394f50, { roughness: 0.62, metalness: 0.14 });
    const louver = material(0x9fb2ab, { roughness: 0.52, metalness: 0.12 });
    const dark = material(0x223739, { roughness: 0.7, metalness: 0.12 });
    const amber = material(0xd4a34c, { roughness: 0.55, metalness: 0.12 });
    const led = material(0x82e8bf, { roughness: 0.34, emissive: 0x2c9f75, emissiveIntensity: 1.1 });

    // Main packaged unit and its inset front skin.
    box(parent, width, unitH, unitD, 0xcbd4cc, 0, 0, 0.2, { material: shell, cast: false });
    box(parent, width - 0.08, unitH - 0.08, 0.05, 0xdde4da, 0, 0, 0.405, { material: face, cast: false });
    box(parent, width + 0.07, 0.075, unitD + 0.035, 0x6e837e, 0, unitH / 2 - 0.012, 0.2, { material: seam, cast: false });
    box(parent, width + 0.07, 0.075, unitD + 0.035, 0x6e837e, 0, -unitH / 2 + 0.012, 0.2, { material: seam, cast: false });

    // Large louvered return-air face. Horizontal fins and vertical mullions
    // read as a packaged industrial air conditioner, not a wall fan.
    box(parent, width - 0.26, unitH * 0.56, 0.035, 0x394f50, 0, -unitH * 0.18, 0.435, {
      material: vent,
      cast: false
    });
    for (let i = 0; i < 7; i += 1) {
      const slat = box(parent, width - 0.33, 0.027, 0.025, 0x9fb2ab, 0, -0.36 + i * 0.068, 0.458, {
        material: louver,
        cast: false
      });
      slat.rotation.x = -0.28;
    }
    [-width * 0.25, width * 0.25].forEach((x) => {
      box(parent, 0.028, unitH * 0.56, 0.03, 0x6e837e, x, -unitH * 0.18, 0.46, {
        material: seam,
        cast: false
      });
    });

    // Control/access band, status LED and a small warning stripe.
    box(parent, width * 0.42, 0.23, 0.035, 0x223739, width * 0.22, 0.33, 0.438, {
      material: dark,
      cast: false
    });
    box(parent, width * 0.28, 0.045, 0.018, 0x82e8bf, width * 0.22, 0.37, 0.48, {
      material: led,
      cast: false
    });
    box(parent, width * 0.28, 0.022, 0.018, 0x9fb2ab, width * 0.22, 0.325, 0.48, {
      material: louver,
      cast: false
    });
    box(parent, 0.17, 0.035, 0.02, 0xd4a34c, -width / 2 + 0.16, 0.35, 0.45, {
      material: amber,
      cast: false
    });

    // Top discharge section with angled slats and a clean side return grille.
    box(parent, width - 0.2, 0.12, 0.36, 0x6e837e, 0, unitH / 2 + 0.055, 0.18, {
      material: seam,
      cast: false
    });
    for (let i = 0; i < 4; i += 1) {
      const topSlat = box(parent, width - 0.3, 0.028, 0.035, 0x9fb2ab, 0, unitH / 2 + 0.08, 0.04 + i * 0.085, {
        material: louver,
        cast: false
      });
      topSlat.rotation.x = 0.35;
    }
    box(parent, 0.06, unitH * 0.62, 0.28, 0x6e837e, width / 2 + 0.015, -0.12, 0.16, {
      material: seam,
      cast: false
    });
    for (let i = 0; i < 4; i += 1) {
      box(parent, 0.028, 0.035, 0.24, 0x9fb2ab, width / 2 + 0.052, -0.3 + i * 0.09, 0.16, {
        material: louver,
        cast: false
      });
    }

    // Heavy mounting brackets and a service conduit down to the wall base.
    [-width * 0.32, width * 0.32].forEach((x) => {
      box(parent, 0.1, 0.34, 0.23, 0x536965, x, -unitH / 2 - 0.16, 0.09, {
        material: seam,
        cast: false
      });
      box(parent, 0.2, 0.08, 0.28, 0x394f50, x, -unitH / 2 - 0.3, 0.11, {
        material: dark,
        cast: false
      });
    });
    const pipe = new THREE.Group();
    pipe.position.set(width / 2 - 0.1, -0.55, 0.1);
    cylinder(pipe, 0.038, 0.038, 3.95, 7, 0xa5b5ad, 0, -1.975, 0, 0, 0, {
      material: louver,
      cast: false
    });
    [[-0.36, 0.02], [-1.16, 0.02], [-1.96, 0.02], [-2.76, 0.02], [-3.56, 0.02]].forEach(([y, z]) => {
      box(pipe, 0.12, 0.045, 0.075, 0x536965, 0, y, z, { material: seam, cast: false });
    });
    box(pipe, 0.24, 0.3, 0.12, 0x223739, 0, 0.18, 0.01, { material: dark, cast: false });
    box(pipe, 0.12, 0.04, 0.02, 0xd4a34c, 0, 0.21, 0.08, { material: amber, cast: false });
    parent.add(pipe);
  }

  function wallExtinguisherStation(parent) {
    const red = material(0xc94b3d, { roughness: 0.48, metalness: 0.08 });
    const dark = material(0x263b3d, { roughness: 0.68, metalness: 0.1 });
    const label = material(0xf0eee1, { roughness: 0.74 });
    const warning = material(0xc94b3d, { roughness: 0.58 });
    const white = material(0xe9e5d6, { roughness: 0.78 });
    box(parent, 0.58, 0.055, 0.12, 0x263b3d, 0, -0.29, 0.055, { material: dark, cast: false });
    [-0.15, 0.15].forEach((x) => {
      cylinder(parent, 0.087, 0.096, 0.5, 12, 0xc94b3d, x, 0, 0.16, 0, 0, {
        material: red,
        cast: false
      });
      cylinder(parent, 0.045, 0.05, 0.085, 9, 0x263b3d, x, 0.285, 0.16, 0, 0, {
        material: dark,
        cast: false
      });
      box(parent, 0.13, 0.035, 0.055, 0x1c2e30, x, 0.33, 0.16, { material: dark, cast: false });
      box(parent, 0.025, 0.13, 0.025, 0x1c2e30, x + 0.105, 0.16, 0.16, { material: dark, cast: false });
      cylinder(parent, 0.098, 0.098, 0.045, 12, 0xe9e5d6, x, 0.07, 0.16, 0, 0, {
        material: label,
        cast: false
      });
      box(parent, 0.035, 0.16, 0.025, 0x1c2e30, x - 0.05, 0.4, 0.12, { material: dark, cast: false });
    });
    box(parent, 0.47, 0.16, 0.03, 0xe9e5d6, 0, 0.44, 0.045, { material: white, cast: false });
    box(parent, 0.08, 0.08, 0.022, 0xc94b3d, -0.12, 0.44, 0.065, { material: warning, cast: false });
    box(parent, 0.22, 0.022, 0.018, 0xc94b3d, 0.08, 0.46, 0.065, { material: warning, cast: false });
    box(parent, 0.22, 0.022, 0.018, 0xc94b3d, 0.08, 0.42, 0.065, { material: warning, cast: false });
  }

  function wallFireHose(parent) {
    const red = material(0xb73d32, { roughness: 0.5, metalness: 0.1 });
    const darkRed = material(0x732b27, { roughness: 0.62, metalness: 0.1 });
    const glass = material(0x294548, { roughness: 0.24, metalness: 0.2, transparent: true, opacity: 0.72 });
    const white = material(0xe9e5d6, { roughness: 0.7 });
    const dark = material(0x263b3d, { roughness: 0.68 });
    box(parent, 0.84, 1.05, 0.24, 0xb73d32, 0, 0, 0.14, { material: red, cast: false });
    box(parent, 0.7, 0.9, 0.025, 0x294548, 0, -0.01, 0.275, { material: glass, cast: false });
    box(parent, 0.06, 1.0, 0.06, 0x732b27, -0.395, 0, 0.275, { material: darkRed, cast: false });
    box(parent, 0.06, 1.0, 0.06, 0x732b27, 0.395, 0, 0.275, { material: darkRed, cast: false });
    box(parent, 0.84, 0.06, 0.06, 0x732b27, 0, 0.525, 0.275, { material: darkRed, cast: false });
    box(parent, 0.84, 0.06, 0.06, 0x732b27, 0, -0.525, 0.275, { material: darkRed, cast: false });
    // Hose reel and nozzle behind the smoked-glass door.
    const reel = new THREE.Mesh(
      new THREE.TorusGeometry(0.2, 0.045, 6, 16),
      material(0x9d312a, { roughness: 0.55, metalness: 0.08 })
    );
    reel.position.set(-0.03, -0.03, 0.31);
    reel.castShadow = false;
    parent.add(reel);
    cylinder(parent, 0.07, 0.07, 0.08, 10, 0xe9e5d6, 0.23, -0.25, 0.32, Math.PI / 2, 0, {
      material: white,
      cast: false
    });
    box(parent, 0.2, 0.08, 0.08, 0x263b3d, -0.13, 0.25, 0.32, { material: dark, cast: false });
    box(parent, 0.03, 0.16, 0.03, 0x263b3d, 0.38, -0.04, 0.31, { material: dark, cast: false });
    box(parent, 0.16, 0.04, 0.025, 0xe9e5d6, 0.2, 0.37, 0.32, { material: white, cast: false });
    box(parent, 0.04, 0.12, 0.025, 0xc94b3d, 0.2, 0.37, 0.335, { material: material(0xc94b3d), cast: false });
  }

  function wallAlarmBell(parent) {
    const red = material(0xc83d32, { roughness: 0.5, metalness: 0.12 });
    const darkRed = material(0x7e2a25, { roughness: 0.62 });
    const dark = material(0x263b3d, { roughness: 0.64 });
    const white = material(0xe9e5d6, { roughness: 0.76 });
    const strobe = material(0x8fd8ff, {
      roughness: 0.3,
      metalness: 0.08,
      emissive: 0x3f9fff,
      emissiveIntensity: 0.9
    });
    box(parent, 0.28, 0.3, 0.045, 0x263b3d, 0, 0, 0.03, { material: dark, cast: false });
    cylinder(parent, 0.19, 0.21, 0.095, 14, 0xc83d32, 0, 0, 0.125, Math.PI / 2, 0, {
      material: red,
      cast: false
    });
    cylinder(parent, 0.12, 0.13, 0.025, 12, 0x7e2a25, 0, 0, 0.18, Math.PI / 2, 0, {
      material: darkRed,
      cast: false
    });
    box(parent, 0.035, 0.31, 0.025, 0x263b3d, 0.26, 0.05, 0.08, { material: dark, cast: false });
    box(parent, 0.18, 0.18, 0.07, 0x2a4143, 0, -0.12, 0.11, { material: dark, cast: false });
    box(parent, 0.13, 0.13, 0.025, 0x8fd8ff, 0, -0.12, 0.15, { material: strobe, cast: false });
    box(parent, 0.32, 0.08, 0.025, 0xe9e5d6, 0, 0.23, 0.06, { material: white, cast: false });
    box(parent, 0.06, 0.06, 0.015, 0xc83d32, 0.1, 0.23, 0.078, { material: red, cast: false });
    box(parent, 0.028, 0.028, 0.012, 0x2a4143, 0.1, 0.23, 0.088, { material: dark, cast: false });
  }

  function wallCallPoint(parent) {
    const red = material(0xc83d32, { roughness: 0.52, metalness: 0.08 });
    const dark = material(0x263b3d, { roughness: 0.68 });
    const white = material(0xe9e5d6, { roughness: 0.74 });
    const led = material(0x7fe3b4, { roughness: 0.35, emissive: 0x2aa06f, emissiveIntensity: 1 });
    box(parent, 0.2, 0.26, 0.035, 0x263b3d, 0, 0, 0.025, { material: dark, cast: false });
    box(parent, 0.17, 0.21, 0.07, 0xc83d32, 0, 0, 0.075, { material: red, cast: false });
    box(parent, 0.095, 0.075, 0.022, 0xe9e5d6, 0, 0.015, 0.122, { material: white, cast: false });
    box(parent, 0.045, 0.045, 0.012, 0x263b3d, 0, 0.015, 0.138, { material: dark, cast: false });
    box(parent, 0.026, 0.026, 0.012, 0x7fe3b4, 0.055, -0.075, 0.124, { material: led, cast: false });
    box(parent, 0.16, 0.018, 0.018, 0xc83d32, 0, -0.11, 0.122, { material: red, cast: false });
  }

  function wallCamera(parent) {
    const mountMat = material(0xb7c5bd, { roughness: 0.58, metalness: 0.08 });
    const armMat = material(0x506763, { roughness: 0.52, metalness: 0.2 });
    const domeMat = material(0x172b2e, { roughness: 0.24, metalness: 0.2 });
    const lensMat = material(0x0c1b1e, { roughness: 0.15, metalness: 0.3 });
    const red = material(0xff5b4f, { emissive: 0xff2e24, emissiveIntensity: 1.3 });
    box(parent, 0.17, 0.17, 0.035, 0xb7c5bd, 0, 0, 0.028, { material: mountMat, cast: false });
    box(parent, 0.09, 0.09, 0.04, 0x506763, 0, -0.04, 0.055, { material: armMat, cast: false });
    cylinder(parent, 0.035, 0.04, 0.17, 7, 0x506763, 0, -0.09, 0.12, Math.PI / 2, 0, {
      material: armMat,
      cast: false
    });
    cylinder(parent, 0.165, 0.15, 0.055, 12, 0xb7c5bd, 0, -0.12, 0.23, Math.PI / 2, 0, {
      material: mountMat,
      cast: false
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 7), domeMat);
    dome.position.set(0, -0.15, 0.305);
    dome.scale.y = 0.8;
    dome.castShadow = false;
    parent.add(dome);
    cylinder(parent, 0.047, 0.047, 0.025, 9, 0x0c1b1e, 0, -0.15, 0.44, Math.PI / 2, 0, {
      material: lensMat,
      cast: false
    });
    box(parent, 0.14, 0.035, 0.13, 0x273d3f, 0, -0.06, 0.31, { material: armMat, cast: false });
    const diode = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), red);
    diode.position.set(0.07, -0.14, 0.355);
    diode.castShadow = false;
    parent.add(diode);
  }

  function wallEmergencyLight(parent) {
    const body = material(0xe2e4d8, { roughness: 0.64, metalness: 0.03 });
    const trim = material(0x6f827d, { roughness: 0.62 });
    const lamp = material(0xfff0c6, {
      roughness: 0.3,
      metalness: 0.02,
      emissive: 0xffd36b,
      emissiveIntensity: 1.25
    });
    const green = material(0x73e2ae, { emissive: 0x2ba76f, emissiveIntensity: 1.2 });
    box(parent, 0.48, 0.24, 0.045, 0xe2e4d8, 0, 0, 0.03, { material: body, cast: false });
    box(parent, 0.4, 0.16, 0.07, 0x6f827d, 0, 0, 0.095, { material: trim, cast: false });
    [-0.125, 0.125].forEach((x) => {
      const head = box(parent, 0.145, 0.1, 0.09, 0xfff0c6, x, 0.005, 0.16, { material: lamp, cast: false });
      head.rotation.x = -0.18;
      box(parent, 0.16, 0.032, 0.1, 0x273b3c, x, 0.06, 0.16, { material: trim, cast: false });
    });
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), green);
    light.position.set(0.155, -0.065, 0.19);
    parent.add(light);
    box(parent, 0.34, 0.012, 0.02, 0xffe6a7, 0, 0.072, 0.145, { material: lamp, cast: false });
  }

  function wallColumn(parent, height) {
    const body = material(0x2e4547, { roughness: 0.78, metalness: 0.06 });
    const edge = material(0x46615e, { roughness: 0.64, metalness: 0.1 });
    const cap = material(0x263b3d, { roughness: 0.66, metalness: 0.16 });
    const accent = material(0xc99a4d, { roughness: 0.56, metalness: 0.12 });
    box(parent, 0.2, height, 0.17, 0x2e4547, 0, 0.06 + height / 2, 0.08, { material: body, cast: false });
    box(parent, 0.08, height - 0.35, 0.045, 0x46615e, 0, 0.06 + height / 2, 0.18, { material: edge, cast: false });
    box(parent, 0.32, 0.12, 0.26, 0x263b3d, 0, 0.06, 0.1, { material: cap, cast: false });
    box(parent, 0.3, 0.1, 0.24, 0x263b3d, 0, 0.06 + height - 0.01, 0.1, { material: cap, cast: false });
    box(parent, 0.035, height - 0.4, 0.02, 0xc99a4d, 0.065, 0.06 + height / 2, 0.21, { material: accent, cast: false });
    [0.22, height - 0.15].forEach((y) => {
      box(parent, 0.23, 0.028, 0.2, 0x788c83, 0, y, 0.19, { material: edge, cast: false });
    });
  }

  function buildWallDetails(floorW, floorD, backZ, leftX) {
    const backInnerZ = backZ + 0.21 + 0.012;
    const leftInnerX = leftX + 0.21 + 0.012;
    const mount = (side, along, y, offset, build) => {
      const group = new THREE.Group();
      if (side === "back") {
        group.position.set(along, y, backInnerZ + offset);
      } else {
        group.position.set(leftInnerX + offset, y, along);
        group.rotation.y = Math.PI / 2;
      }
      shellRoot.add(group);
      build(group);
      return group;
    };

    const buildWallRun = (side, wallLength, isBack) => {
      const margin = 1.15;
      const usable = Math.max(6.2, wallLength - margin * 2);
      // 6.4m bays keep the default warehouse similar to the original wall
      // rhythm; the cap keeps very large 100×100 plans from generating
      // thousands of tiny meshes while still increasing density with size.
      const bayCount = clamp(Math.round(usable / 6.4), 2, 14);
      const bayWidth = usable / bayCount;
      const start = -wallLength / 2 + margin;
      const boundaryAt = (index) => start + index * bayWidth;
      const centerAt = (index) => start + (index + 0.5) * bayWidth;

      for (let i = 0; i <= bayCount; i += 1) {
        mount(side, boundaryAt(i), 0, 0, (g) => wallColumn(g, WALL_H - 0.25));
      }

      for (let i = 0; i < bayCount; i += 1) {
        const center = centerAt(i);
        const isACBay = i % 3 === 2;
        const isFireBay = i % 3 === 1;
        const hasEmergency = i % 2 === 0;

        if (isACBay) {
          mount(side, center, 4.55, 0.018, (g) => wallLargeAC(g, clamp(bayWidth * 0.46, 2.25, 2.95)));
        } else {
          mount(side, center, 4.38, 0.014, (g) => wallWindow(g, clamp(bayWidth * 0.42, 2.0, 2.75), 1.08));
        }

        const emergencyX = isFireBay && hasEmergency ? center - bayWidth * 0.19 : center;
        if (hasEmergency) {
          mount(side, emergencyX, 5.35, 0.014, (g) => wallEmergencyLight(g));
        }

        if (isFireBay) {
          const bellX = hasEmergency ? center + bayWidth * 0.19 : center;
          mount(side, bellX, 5.35, 0.012, (g) => wallAlarmBell(g));
          mount(side, center - bayWidth * 0.2, 0.85, 0.01, (g) => wallExtinguisherStation(g));
          mount(side, center + bayWidth * 0.2, 1.08, 0.012, (g) => wallFireHose(g));
          mount(side, center + bayWidth * 0.015, 1.3, 0.01, (g) => wallCallPoint(g));
        }
      }

      // Cameras are placed near bay boundaries and staggered between the two
      // walls. The left wall deliberately skips its rear corner so it never
      // forms a camera pair with the back wall's left corner.
      const cameraStep = Math.max(2, Math.ceil(bayCount / 3));
      const cameraBoundaries = [];
      if (isBack) {
        for (let b = 0; b <= bayCount; b += cameraStep) cameraBoundaries.push(b);
        if (cameraBoundaries[cameraBoundaries.length - 1] !== bayCount) cameraBoundaries.push(bayCount);
      } else {
        for (let b = bayCount; b >= 1; b -= cameraStep) cameraBoundaries.push(b);
      }
      cameraBoundaries.forEach((b) => {
        let along = boundaryAt(b);
        if (b === 0) along += bayWidth * 0.16;
        else if (b === bayCount) along -= bayWidth * 0.16;
        else along += bayWidth * 0.16;
        mount(side, along, 5.12, 0.012, (g) => wallCamera(g));
      });
    };

    buildWallRun("back", floorW, true);
    buildWallRun("left", floorD, false);
  }

  function rebuildWallPickProxies(floorW, floorD, backZ, leftX) {
    wallPickables = [];
    if (!WALL_PICK_PROXY_MATERIAL) {
      WALL_PICK_PROXY_MATERIAL = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        colorWrite: false,
        depthWrite: false,
        side: THREE.DoubleSide
      });
    }
    const mat = WALL_PICK_PROXY_MATERIAL;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(floorW, WALL_H), mat);
    back.position.set(0, WALL_H / 2, backZ + 0.225);
    back.userData.wallSide = "back";
    back.userData.noPick = true;
    shellRoot.add(back);
    wallPickables.push(back);
    const left = new THREE.Mesh(new THREE.PlaneGeometry(floorD, WALL_H), mat);
    left.rotation.y = Math.PI / 2;
    left.position.set(leftX + 0.225, WALL_H / 2, 0);
    left.userData.wallSide = "left";
    left.userData.noPick = true;
    shellRoot.add(left);
    wallPickables.push(left);
  }

  function buildShell() {
    clearRoot(shellRoot);
    const { w, d } = gridWorldSize();
    const floorW = w + PADDING * 2;
    const floorD = d + PADDING * 2;
    const backZ = -floorD / 2 + 0.2;
    const leftX = -floorW / 2 + 0.2;

    const base = box(shellRoot, floorW, 0.68, floorD, 0x26383b, 0, -0.36, 0, {
      cast: true,
      receive: true,
      material: material(0x53605a, { roughness: 0.95 })
    });
    // Apron floor surface. Its top is exactly 20 mm above the structural base,
    // so the two large horizontal faces can never z-fight.
    const apron = box(shellRoot, floorW, 0.02, floorD, 0x8f8878, 0, -0.01, 0, {
      receive: true,
      cast: false,
      material: material(0x98917f, { roughness: 0.97 })
    });
    // Cutaway base layers.
    box(shellRoot, floorW + 0.2, 0.3, floorD + 0.2, 0x18282d, 0, -0.82, 0, { receive: false });
    box(shellRoot, floorW + 0.42, 0.16, floorD + 0.42, 0x0e1c21, 0, -1.02, 0, { receive: false });

    // Perimeter hazard blocks.
    for (let i = 0; i < Math.ceil(floorW / 1.5); i += 1) {
      const color = i % 2 === 0 ? 0xe7b34b : 0x263438;
      box(shellRoot, 1.4, 0.15, 0.14, color, -floorW / 2 + 0.75 + i * 1.5, -0.35, floorD / 2 + 0.24, { cast: false, receive: false });
    }
    for (let i = 0; i < Math.ceil(floorD / 1.5); i += 1) {
      const color = i % 2 === 0 ? 0xe7b34b : 0x263438;
      box(shellRoot, 0.14, 0.15, 1.4, color, floorW / 2 + 0.24, -0.35, -floorD / 2 + 0.75 + i * 1.5, { cast: false, receive: false });
    }

    // Plain structural walls with a separate low-poly service package
    // (pilasters, windows, large AC units, cameras and emergency lights).
    // The left wall butts against the back wall so their tops never overlap
    // and z-fight.
    const wallColor = 0x384b4b;
    const leftWallDepth = Math.max(0.4, floorD - 0.41);
    const leftWallZ = 0.205;
    box(shellRoot, floorW + 0.45, WALL_H, 0.42, wallColor, 0, WALL_H / 2, backZ, {
      receive: true,
      cast: false
    });
    box(shellRoot, 0.42, WALL_H, leftWallDepth, wallColor, leftX, WALL_H / 2, leftWallZ, {
      receive: true,
      cast: false
    });

    buildWallDetails(floorW, floorD, backZ, leftX);
    rebuildWallPickProxies(floorW, floorD, backZ, leftX);

    // Bollards around the apron corners.
    [-1, 1].forEach((sx) => {
      const bollard = new THREE.Group();
      bollard.position.set(sx * (floorW / 2 - 0.38), 0, floorD / 2 - 0.32);
      shellRoot.add(bollard);
      cylinder(bollard, 0.11, 0.14, 0.75, 6, 0xe7b34b, 0, 0.38, 0);
      box(bollard, 0.23, 0.09, 0.23, 0x283331, 0, 0.79, 0);
    });

    // Floor label along the near apron.
    const label = makeFloorDecal("OZM LLC  /  NJ DYNAMIC SANDBOX", "NJ仓 · 1 CELL = 1.6M");
    if (label) {
      label.position.set(-floorW / 2 + 5.0, 0.055, floorD / 2 - 0.65);
    }
  }

  function getFloorDecalMaterial(main, sub) {
    const key = main + "|" + sub;
    if (!FLOOR_DECAL_MATERIALS.has(key)) {
      const texture = canvasTexture(768, 128, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = "rgba(247,233,205,0.4)";
        ctx.font = '600 41px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(main, 6, 56);
        ctx.font = "22px " + TAG_FONT;
        ctx.globalAlpha = 0.7;
        ctx.fillText(sub, 9, 96);
      });
      FLOOR_DECAL_MATERIALS.set(key, new THREE.MeshBasicMaterial({
        map: texture, transparent: true, opacity: 0.6, depthWrite: false
      }));
    }
    return FLOOR_DECAL_MATERIALS.get(key);
  }

  function makeFloorDecal(main, sub) {
    const mesh = plane(shellRoot, 5.8, 0.96, getFloorDecalMaterial(main, sub), 0, 0.04, 0, -Math.PI / 2, 0);
    mesh.renderOrder = 2;
    return mesh;
  }

  function buildHangingLights() {
    clearRoot(fxRoot);
    const { w, d } = gridWorldSize();
    const count = w > 24 ? 4 : 3;
    lampLights.length = 0;
    // Keep the invisible illumination rig for the warehouse lighting, but no
    // cables, shades or bulbs are rendered in the scene.
    for (let i = 0; i < count; i += 1) {
      const x = -w / 2 + (i + 1) * (w / (count + 1));
      const z = i % 2 === 0 ? -d * 0.18 : d * 0.25;
      const light = new THREE.PointLight(0xffc27a, 0.48, 13, 2);
      light.position.set(x, 5.0, z);
      fxRoot.add(light);
      lampLights.push({ light, base: light.intensity, phase: i * 1.6 });
    }
    buildDust();
  }

  let lampLights = [];
  let dustField = null;

  function buildDust() {
    if (dustField) {
      fxRoot.remove(dustField);
      dustField.geometry.dispose();
      dustField = null;
    }
    const count = 90;
    const positions = new Float32Array(count * 3);
    const { w, d } = gridWorldSize();
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * w;
      positions[i * 3 + 1] = 0.5 + Math.random() * 4.4;
      positions[i * 3 + 2] = (Math.random() - 0.5) * d;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffd9a2,
      size: 0.05,
      transparent: true,
      opacity: 0.3,
      sizeAttenuation: true,
      depthWrite: false
    });
    dustField = new THREE.Points(geo, mat);
    dustField.userData.base = positions.slice();
    fxRoot.add(dustField);
  }

  // -------------------------------------------------------------------------
  // Object models
  // -------------------------------------------------------------------------

  function addChair(group, x, z, color, backColor, withArms) {
    const seat = material(color, { roughness: 0.8 });
    const frame = material(0x354846, { roughness: 0.66, metalness: 0.18 });
    box(group, 0.42, 0.065, 0.4, color, x, 0.47, z, { material: seat });
    box(group, 0.4, 0.42, 0.055, backColor || color, x, 0.72, z + 0.19, { material: seat });
    box(group, 0.055, 0.44, 0.055, 0x354846, x, 0.25, z, { material: frame });
    box(group, 0.34, 0.035, 0.34, 0x354846, x, 0.055, z, { material: frame, cast: false });
    [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]].forEach(([dx, dz]) => {
      cylinder(group, 0.028, 0.028, 0.07, 6, 0x192525, x + dx, 0.045, z + dz);
    });
    if (withArms) {
      [-1, 1].forEach((side) => {
        box(group, 0.045, 0.035, 0.28, backColor || color, x + side * 0.235, 0.64, z + 0.03, { material: frame, cast: false });
        box(group, 0.045, 0.22, 0.045, backColor || color, x + side * 0.235, 0.54, z - 0.09, { material: frame, cast: false });
      });
    }
  }

  function getDeskScreenMaterial(color) {
    const key = "desk-screen:" + color;
    if (!MATERIAL_CACHE.has(key)) {
      const accent = new THREE.Color(color).getStyle();
      const tex = canvasTexture(384, 240, (ctx, w, h) => {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, "#102a2d");
        grad.addColorStop(1, "#0a1b1e");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "rgba(125, 232, 189, 0.12)";
        ctx.fillRect(0, 0, w, 28);
        ctx.fillStyle = accent;
        ctx.fillRect(16, 10, 8, 8);
        ctx.fillStyle = "#d9e9df";
        ctx.font = '700 13px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("OZM LLC WMS", 33, 21);
        ctx.fillStyle = "rgba(179, 213, 205, 0.5)";
        ctx.font = '11px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("OZM LLC / NJ", w - 128, 20);
        ctx.fillStyle = "rgba(255, 255, 255, 0.055)";
        ctx.fillRect(18, 43, 104, h - 62);
        ctx.fillStyle = "rgba(125, 232, 189, 0.66)";
        ctx.fillRect(28, 55, 58, 3);
        ctx.fillStyle = "rgba(214, 232, 224, 0.55)";
        [76, 93, 110, 127, 144, 161, 178].forEach((y, i) => {
          ctx.fillRect(28, y, i % 2 ? 72 : 54, 2);
        });
        ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
        ctx.fillRect(136, 43, 230, 118);
        ctx.strokeStyle = "rgba(125, 232, 189, 0.22)";
        ctx.lineWidth = 1;
        for (let y = 70; y < 158; y += 22) {
          ctx.beginPath(); ctx.moveTo(148, y); ctx.lineTo(354, y); ctx.stroke();
        }
        ctx.strokeStyle = accent;
        ctx.lineWidth = 3;
        ctx.beginPath();
        [[148, 142], [181, 126], [214, 133], [247, 100], [280, 110], [314, 81], [354, 90]].forEach(([px, py], i) => {
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.fillStyle = "rgba(255, 255, 255, 0.09)";
        ctx.fillRect(136, 173, 230, 50);
        ctx.fillStyle = accent;
        ctx.font = '700 12px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("TODAY  1,284 UNITS", 148, 192);
        ctx.fillStyle = "rgba(216, 236, 225, 0.55)";
        ctx.font = '10px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("ORDERS  /  WAVES  /  CUTOFF 18:00", 148, 210);
        ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
        ctx.fillRect(16, h - 12, w - 32, 2);
      });
      MATERIAL_CACHE.set(key, new THREE.MeshBasicMaterial({ map: tex }));
    }
    return MATERIAL_CACHE.get(key);
  }

  function getKeyboardTopMaterial() {
    const key = "desk-keyboard";
    if (!MATERIAL_CACHE.has(key)) {
      const tex = canvasTexture(384, 144, (ctx, w, h) => {
        ctx.fillStyle = "#1d2c2f";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#304346";
        ctx.fillRect(12, 12, w - 24, h - 24);
        ctx.fillStyle = "#1b2b2e";
        const keys = [[28, 14], [46, 14], [64, 14], [82, 14], [100, 14], [118, 14], [136, 14], [154, 14], [172, 14], [190, 14], [208, 14], [226, 14], [244, 14], [262, 14], [280, 14], [298, 14], [316, 14], [334, 14], [352, 14]];
        keys.forEach(([x, y], i) => {
          ctx.fillRect(x, y, i === keys.length - 1 ? 14 : 12, 9);
          ctx.fillRect(x, y + 13, i === keys.length - 1 ? 14 : 12, 9);
          ctx.fillRect(x, y + 26, i === keys.length - 1 ? 14 : 12, 9);
          ctx.fillRect(x, y + 39, i === keys.length - 1 ? 14 : 12, 9);
        });
        ctx.fillStyle = "#8fa9a0";
        ctx.fillRect(28, 61, 196, 4);
        ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
        ctx.fillRect(28, 70, 312, 1);
      });
      MATERIAL_CACHE.set(key, new THREE.MeshBasicMaterial({ map: tex }));
    }
    return MATERIAL_CACHE.get(key);
  }

  function getPaperTopMaterial() {
    const key = "desk-paper";
    if (!MATERIAL_CACHE.has(key)) {
      const tex = canvasTexture(256, 180, (ctx, w, h) => {
        ctx.fillStyle = "#f3ead8";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#34423d";
        ctx.fillRect(16, 16, 96, 4);
        ctx.fillStyle = "#80918a";
        for (let y = 30; y < h - 28; y += 10) ctx.fillRect(16, y, 150 + ((y * 7) % 38), 2);
        ctx.fillStyle = "#2f3f3a";
        for (let i = 0; i < 22; i += 1) ctx.fillRect(178 + i * 3, 24, i % 4 ? 1 : 2, 56);
        ctx.strokeStyle = "rgba(83, 68, 49, 0.24)";
        ctx.strokeRect(8, 8, w - 16, h - 16);
        ctx.fillStyle = "#b05343";
        ctx.fillRect(16, h - 27, 44, 4);
      });
      MATERIAL_CACHE.set(key, new THREE.MeshBasicMaterial({ map: tex }));
    }
    return MATERIAL_CACHE.get(key);
  }

  function addMonitor(group, x, z, width, screenColor) {
    const shell = material(0x1f3033, { roughness: 0.6, metalness: 0.12 });
    box(group, 0.1, 0.24, 0.1, 0x25383a, x, 0.91, z + 0.12, { material: shell });
    box(group, 0.28, 0.035, 0.2, 0x25383a, x, 0.806, z + 0.12, { material: shell, cast: false });
    box(group, width, 0.32, 0.045, 0x17272a, x, 1.09, z, { material: shell });
    plane(group, width - 0.045, 0.24, getDeskScreenMaterial(screenColor || 0x70cdbd), x, 1.09, z + 0.027, 0, 0);
  }

  function addDeskPrinter(group, x, z) {
    box(group, 0.5, 0.2, 0.42, 0xd9d7cb, x, 0.9, z, { material: material(0xcfcabb, { roughness: 0.7 }) });
    box(group, 0.42, 0.035, 0.35, 0x253638, x, 1.01, z, { material: material(0x253638, { roughness: 0.68 }) });
    box(group, 0.3, 0.012, 0.24, 0xf0ead8, x, 0.824, z + 0.13, { cast: false });
    box(group, 0.13, 0.04, 0.09, 0x7d9d93, x + 0.14, 1.06, z - 0.08, { cast: false });
  }

  function addDeskLamp(group, x, z) {
    const metal = material(0x506563, { roughness: 0.55, metalness: 0.2 });
    box(group, 0.18, 0.035, 0.18, 0x526b66, x, 0.82, z, { material: metal, cast: false });
    box(group, 0.04, 0.42, 0.04, 0x526b66, x, 1.03, z, { material: metal });
    const arm = new THREE.Group();
    arm.position.set(x, 1.23, z);
    arm.rotation.z = 0.5;
    group.add(arm);
    box(arm, 0.045, 0.35, 0.045, 0x526b66, 0.12, 0, 0, { material: metal });
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.19, 0.13, 10, 1, true),
      material(0xe7b34b, { roughness: 0.6 })
    );
    shade.position.set(0.27, 0.12, 0);
    shade.rotation.z = -0.35;
    shade.castShadow = true;
    arm.add(shade);
  }

  function addPlate(group, x, z, y) {
    const base = y === undefined ? 0.752 : y;
    cylinder(group, 0.22, 0.22, 0.018, 20, 0xb9c5ba, x, base, z);
    cylinder(group, 0.16, 0.16, 0.012, 20, 0xf7f2e7, x, base + 0.014, z);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.2, 0.009, 5, 24),
      material(0x70877d, { roughness: 0.52 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, base + 0.011, z);
    rim.castShadow = true;
    group.add(rim);
  }

  function addBurger(group, x, z) {
    cylinder(group, 0.16, 0.16, 0.045, 12, 0xdb9a4f, x, 0.787, z);
    cylinder(group, 0.165, 0.165, 0.03, 12, 0x7c4c2a, x, 0.824, z);
    cylinder(group, 0.17, 0.17, 0.012, 12, 0x6f9a54, x, 0.844, z);
    cylinder(group, 0.155, 0.155, 0.022, 12, 0xe9c34f, x, 0.858, z);
    const bun = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
      material(0xe2a455, { roughness: 0.8 })
    );
    bun.position.set(x, 0.875, z);
    bun.scale.y = 0.55;
    bun.castShadow = true;
    group.add(bun);
    [[-0.05, 0.02], [0.04, -0.03], [0.01, 0.06]].forEach(([dx, dz]) => {
      box(group, 0.025, 0.006, 0.018, 0xf4d77e, x + dx, 0.9, z + dz, { cast: false });
    });
  }

  function addPizzaSlice(group, x, z) {
    cylinder(group, 0.25, 0.25, 0.035, 3, 0xd9a243, x, 0.769, z);
    cylinder(group, 0.2, 0.2, 0.014, 3, 0xc9573e, x, 0.792, z);
    [[-0.05, 0.02], [0.06, 0.01], [0.01, -0.07]].forEach(([dx, dz]) => {
      cylinder(group, 0.03, 0.03, 0.012, 8, 0xa83c2f, x + dx, 0.803, z + dz);
    });
  }

  function addDrink(group, x, z, color, y) {
    const base = y === undefined ? 0.81 : y;
    cylinder(group, 0.07, 0.058, 0.16, 10, 0xe6e0cd, x, base, z);
    cylinder(group, 0.06, 0.052, 0.1, 10, color || 0x5a9c8d, x, base + 0.032, z);
    box(group, 0.018, 0.18, 0.018, 0xc9614b, x + 0.025, base + 0.11, z, { cast: false });
  }

  function addFruitBowl(group, x, z) {
    cylinder(group, 0.21, 0.15, 0.08, 14, 0x55796d, x, 0.78, z);
    [[-0.07, 0.01, 0xd8a743], [0.06, 0.02, 0xb64e3f], [0.01, -0.06, 0x7fa85b]].forEach(([dx, dz, color]) => {
      const fruit = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 0), material(color, { roughness: 0.72, flatShading: true }));
      fruit.position.set(x + dx, 0.84, z + dz);
      fruit.castShadow = true;
      group.add(fruit);
    });
  }

  function addDeskPlant(group, x, z) {
    box(group, 0.17, 0.18, 0.17, 0xbd8b5e, x, 0.89, z);
    cylinder(group, 0.1, 0.13, 0.1, 6, 0x5f7d5a, x, 1.01, z);
    cylinder(group, 0.035, 0.05, 0.28, 5, 0x5c805e, x - 0.03, 1.17, z);
    cylinder(group, 0.03, 0.045, 0.22, 5, 0x6f8e64, x + 0.08, 1.1, z + 0.02, 0, 0.35);
  }

  function getOfficeScreenMaterial(color) {
    if (!OFFICE_SCREEN_MATERIALS.has(color)) {
      OFFICE_SCREEN_MATERIALS.set(color, new THREE.MeshBasicMaterial({ color }));
    }
    return OFFICE_SCREEN_MATERIALS.get(color);
  }

  function buildOfficeDeskObject(obj) {
    const widthCells = furnitureWidthCells(obj);
    const width = widthCells * CELL - 0.24;
    const cells = objectFootprint(obj);
    const centers = cells.map((cell) => cellCenter(cell.col, cell.row));
    const cx = centers.reduce((sum, point) => sum + point.x, 0) / centers.length;
    const cz = centers.reduce((sum, point) => sum + point.z, 0) / centers.length;
    const group = new THREE.Group();
    group.position.set(cx, 0.018, cz);
    group.rotation.y = normaliseRotation(obj.rotation);
    contactShadow(group, width + 0.35, 1.55, 0.42);

    const variant = obj.variant || "office-medium";
    const wood = material(variant === "office-small" ? 0xc5b293 : 0xa77b51, { roughness: 0.87 });
    const dark = material(0x263638, { roughness: 0.75 });
    const steel = material(0x506360, { roughness: 0.62, metalness: 0.18 });
    const screenColor = variant === "office-large" ? 0x6fcaba : 0x73c7b7;

    box(group, width, 0.075, 0.82, 0xb68a56, 0, 0.78, 0, { material: wood });
    box(group, width - 0.3, 0.4, 0.055, 0x3a4c49, 0, 0.55, -0.36, { material: dark });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      box(group, 0.075, 0.74, 0.075, 0x52635e, sx * (width / 2 - 0.15), 0.37, sz * 0.3, { material: steel });
    });
    addChair(group, widthCells > 1 ? -width * 0.18 : 0, 0.58, 0x4f6c64, 0x3b5551, true);

    // Under-desk drawer pedestal, cable drop and a soft front edge trim keep the
    // workstation from reading as a bare tabletop.
    if (widthCells > 1) {
      const pedestalX = width / 2 - 0.42;
      box(group, 0.58, 0.58, 0.55, 0x334846, pedestalX, 0.31, 0.1, { material: dark });
      [0.12, 0.3, 0.48].forEach((y) => {
        box(group, 0.48, 0.17, 0.018, 0x48605b, pedestalX, y, 0.382, { material: steel, cast: false });
        box(group, 0.16, 0.018, 0.025, 0xb68a56, pedestalX, y + 0.055, 0.398, { material: wood, cast: false });
      });
      box(group, 0.18, 0.018, 0.08, 0x17282a, -width / 2 + 0.8, 0.61, 0.36, { cast: false });
      box(group, 0.025, 0.46, 0.025, 0x17282a, -width / 2 + 0.8, 0.38, 0.36, { cast: false });
    }
    box(group, width - 0.04, 0.018, 0.025, 0x6f5234, 0, 0.738, 0.418, { material: wood, cast: false });

    if (variant === "office-small") {
      // Laptop, papers, pen cup and mug.
      box(group, 0.44, 0.02, 0.32, 0x273a3d, 0, 0.84, 0.02, { material: dark });
      box(group, 0.44, 0.3, 0.025, 0x1f3033, 0, 0.99, -0.12, { material: dark });
      plane(group, 0.37, 0.23, getOfficeScreenMaterial(screenColor), 0, 0.99, -0.105, 0, 0);
      box(group, 0.3, 0.02, 0.22, 0xede3cb, 0.34, 0.82, 0.14, { cast: false });
      plane(group, 0.27, 0.19, getPaperTopMaterial(), 0.34, 0.8345, 0.14, -Math.PI / 2, 0);
      addDrink(group, 0.4, -0.16, 0xa65e4e, 0.9);
      cylinder(group, 0.05, 0.05, 0.16, 8, 0x483f33, -0.36, 0.9, -0.08);
    } else {
      const monitorXs = variant === "office-large" ? [-0.72, 0.12] : [-0.34];
      monitorXs.forEach((x, index) => addMonitor(group, x, -0.18, variant === "office-large" ? 0.74 : 0.8, index === 1 ? 0x8fd8c7 : screenColor));
      box(group, variant === "office-large" ? 0.9 : 0.72, 0.025, 0.24, 0xded8c4, -0.2, 0.82, 0.16, { cast: false });
      plane(group, variant === "office-large" ? 0.82 : 0.66, 0.2, getKeyboardTopMaterial(), -0.2, 0.836, 0.16, -Math.PI / 2, 0);
      box(group, 0.09, 0.035, 0.13, 0xc6b48d, 0.28, 0.832, 0.18, { cast: false });
      addDeskPrinter(group, width / 2 - 0.5, -0.15);
      if (variant === "office-large") {
        box(group, 0.5, 0.22, 0.34, 0x354846, 0.0, 0.9, 0.3, { material: dark });
        box(group, 0.36, 0.015, 0.22, 0xe9e0c7, 0.0, 0.8, 0.26, { cast: false });
      }
      addDeskLamp(group, -width / 2 + 0.26, -0.2);
      addDeskPlant(group, width / 2 - 0.22, 0.3);
      addDrink(group, width / 2 - 0.92, 0.2, 0x9a5f50, 0.9);
      box(group, 0.3, 0.02, 0.22, 0xe9dfc7, -width / 2 + 0.46, 0.82, 0.28, { cast: false });
      plane(group, 0.27, 0.19, getPaperTopMaterial(), -width / 2 + 0.46, 0.8355, 0.28, -Math.PI / 2, 0);
      box(group, 0.11, 0.12, 0.06, 0x25383a, width / 2 - 0.05, 0.86, 0.02, { cast: false });
    }
    return group;
  }

  function getScanDeskScreenMaterial() {
    if (!SCAN_DESK_SCREEN_MATERIAL) {
      SCAN_DESK_SCREEN_MATERIAL = new THREE.MeshBasicMaterial({ color: 0x62cabb });
    }
    return SCAN_DESK_SCREEN_MATERIAL;
  }

  function getScanDeskRedStripMaterial() {
    if (!SCAN_DESK_RED_STRIP_MATERIAL) {
      SCAN_DESK_RED_STRIP_MATERIAL = new THREE.MeshBasicMaterial({ color: 0xff5a49, transparent: true, opacity: 0.36, depthWrite: false });
    }
    return SCAN_DESK_RED_STRIP_MATERIAL;
  }

  function getScanDeskSignMaterial() {
    if (!SCAN_DESK_SIGN_MATERIAL) {
      const signTex = canvasTexture(768, 96, (ctx, w, h) => {
        ctx.fillStyle = "#0d2226";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#e6bd63";
        ctx.fillRect(0, 0, w, 7);
        ctx.fillRect(0, h - 7, w, 7);
        ctx.fillStyle = "#e8d9b8";
        ctx.font = '700 31px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("SCAN", 26, 40);
        ctx.fillStyle = "#e7b34b";
        ctx.font = '700 23px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("→", 146, 40);
        ctx.fillStyle = "#e8d9b8";
        ctx.font = '700 31px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("PACK", 215, 40);
        ctx.fillStyle = "#e7b34b";
        ctx.font = '700 23px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("→", 345, 40);
        ctx.fillStyle = "#9de5c8";
        ctx.font = '700 31px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("LABEL", 414, 40);
        ctx.fillStyle = "#86a9a4";
        ctx.font = "23px " + TAG_FONT;
        ctx.fillText("扫描 / 打包 / 贴单 操作平台", 610, 68);
        ctx.fillStyle = "#e7b34b";
        ctx.fillRect(620, 27, 6, 6);
        ctx.fillRect(633, 27, 6, 6);
        ctx.fillRect(646, 27, 6, 6);
      });
      SCAN_DESK_SIGN_MATERIAL = new THREE.MeshBasicMaterial({ map: signTex });
    }
    return SCAN_DESK_SIGN_MATERIAL;
  }

  function getScanDeskLabelMaterial() {
    if (!SCAN_DESK_LABEL_MATERIAL) {
      const tex = canvasTexture(256, 80, (ctx, w, h) => {
        ctx.fillStyle = "#13272a"; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#ff8d72"; ctx.font = '700 23px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'; ctx.fillText("LASER", 13, 32);
        ctx.fillStyle = "#81b6aa"; ctx.font = "16px " + TAG_FONT; ctx.fillText("激光扫描", 14, 58);
      });
      SCAN_DESK_LABEL_MATERIAL = new THREE.MeshBasicMaterial({ map: tex });
    }
    return SCAN_DESK_LABEL_MATERIAL;
  }

  function getScanDeskPrinterLabelMaterial() {
    if (!SCAN_DESK_PRINTER_LABEL_MATERIAL) {
      const tex = canvasTexture(256, 80, (ctx, w, h) => {
        ctx.fillStyle = "#0e2528"; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#9de5c8"; ctx.font = '700 22px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'; ctx.fillText("LABEL", 12, 30);
        ctx.fillStyle = "#86a9a4"; ctx.font = "15px " + TAG_FONT; ctx.fillText("贴单打印机", 13, 55);
      });
      SCAN_DESK_PRINTER_LABEL_MATERIAL = new THREE.MeshBasicMaterial({ map: tex });
    }
    return SCAN_DESK_PRINTER_LABEL_MATERIAL;
  }

  function buildDeskObject(obj) {
    if ((obj.variant || "scan") !== "scan") return buildOfficeDeskObject(obj);
    const group = new THREE.Group();
    const cells = objectFootprint(obj);
    const centers = cells.map((cell) => cellCenter(cell.col, cell.row));
    const cx = centers.reduce((sum, p) => sum + p.x, 0) / Math.max(1, centers.length);
    const cz = centers.reduce((sum, p) => sum + p.z, 0) / Math.max(1, centers.length);
    group.position.set(cx, 0.018, cz);
    group.rotation.y = normaliseRotation(obj.rotation);
    contactShadow(group, 3.05, 1.55, 0.46);

    const wood = material(0xa77b51, { roughness: 0.88 });
    const dark = material(0x263536, { roughness: 0.78 });
    const steel = material(0x526662, { roughness: 0.62, metalness: 0.22 });
    const mint = material(0x68c6b1, { roughness: 0.58, emissive: 0x1e5d50, emissiveIntensity: 0.12 });
    const yellow = material(0xe7b34b, { roughness: 0.66 });
    const screen = getScanDeskScreenMaterial();
    const redLaser = new THREE.MeshBasicMaterial({ color: 0xff5a49, transparent: true, opacity: 0.72, side: THREE.DoubleSide });

    // Workbench: two pallet positions long, shallow enough to stay in one cell.
    box(group, 2.88, 0.09, 1.16, 0xa77b51, 0, 0.82, 0, { material: wood });
    box(group, 2.9, 0.05, 1.18, 0x1d2c2d, 0, 0.76, 0, { material: dark, cast: false });
    [[-1.27, -0.45], [1.27, -0.45], [-1.27, 0.45], [1.27, 0.45], [-0.35, 0.45], [0.55, 0.45]].forEach(([x, z]) => {
      box(group, 0.075, 0.76, 0.075, 0x536360, x, 0.38, z, { material: steel });
    });
    box(group, 2.55, 0.055, 0.06, 0x3f5553, 0, 0.22, 0.43, { material: steel, cast: false });
    box(group, 2.55, 0.055, 0.06, 0x3f5553, 0, 0.22, -0.43, { material: steel, cast: false });
    // Front control / identification strip.
    box(group, 2.25, 0.24, 0.035, 0x122a2c, 0, 0.64, 0.596, { cast: false });
    const signPlate = plane(group, 2.22, 0.28, getScanDeskSignMaterial(), 0, 0.63, 0.616, 0, 0);
    signPlate.userData.noPick = true;

    // Laser scanning station on the left.
    const scanX = -0.98;
    box(group, 0.95, 0.045, 0.7, 0x0e1a1d, scanX, 0.895, 0, { material: dark, cast: false });
    for (let i = 0; i < 5; i += 1) {
      box(group, 0.08, 0.018, 0.68, 0x546665, scanX - 0.38 + i * 0.19, 0.922, 0, { material: steel, cast: false });
    }
    [-1, 1].forEach((side) => {
      box(group, 0.07, 0.9, 0.07, 0x3b5b58, scanX, 1.36, side * 0.56, { material: steel });
    });
    box(group, 0.1, 0.12, 1.2, 0x1f3434, scanX, 1.82, 0, { material: dark });
    box(group, 0.5, 0.14, 0.76, 0x223537, scanX, 1.68, 0, { material: dark });
    box(group, 0.43, 0.045, 0.62, 0xff5a49, scanX, 1.58, 0, {
      material: getScanDeskRedStripMaterial(),
      cast: false
    });
    const beam = plane(group, 0.9, 0.58, redLaser, scanX, 1.555, 0, -Math.PI / 2, 0);
    beam.material.depthWrite = false;
    beam.userData.noPick = true;
    // Scanner status head and labels.
    box(group, 0.16, 0.16, 0.16, 0xff5a49, scanX + 0.2, 1.79, 0.38, { cast: false });
    const scanLabel = plane(group, 0.52, 0.16, getScanDeskLabelMaterial(), scanX, 1.95, 0.6, 0, 0);
    scanLabel.userData.noPick = true;

    // Packing station: carton, tape dispenser, protective-wrap roll.
    box(group, 0.48, 0.25, 0.4, 0xb8875c, -0.08, 1.0, 0.03, { outline: true, outlineColor: 0x3a2b1d, outlineOpacity: 0.3 });
    box(group, 0.44, 0.02, 0.12, 0xebd8b5, -0.08, 1.135, 0.03, { cast: false });
    box(group, 0.44, 0.08, 0.035, 0xa97548, -0.08, 1.06, 0.24, { cast: false });
    // Tape roll on a stand.
    box(group, 0.06, 0.52, 0.06, 0x586966, 0.24, 1.12, -0.38, { material: steel });
    const tapeRoll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.12, 12, 1, true),
      material(0xe7b34b, { roughness: 0.55, emissive: 0x4b320c, emissiveIntensity: 0.1 })
    );
    tapeRoll.rotation.x = Math.PI / 2;
    tapeRoll.position.set(0.24, 1.28, -0.38);
    tapeRoll.castShadow = true;
    group.add(tapeRoll);
    const wrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.45, 10, 1, true),
      material(0x77a78e, { roughness: 0.7 })
    );
    wrap.rotation.z = Math.PI / 2;
    wrap.position.set(0.34, 1.02, 0.38);
    wrap.castShadow = true;
    group.add(wrap);
    // Small packing arm.
    box(group, 0.07, 0.38, 0.07, 0x405553, 0.48, 1.1, 0.3, { material: steel });
    box(group, 0.36, 0.05, 0.1, 0xe7b34b, 0.33, 1.3, 0.3, { material: yellow });

    // Label printer.
    box(group, 0.42, 0.3, 0.38, 0x3f6d69, 0.8, 1.02, -0.31, { material: mint });
    box(group, 0.34, 0.06, 0.31, 0x1b3032, 0.8, 1.19, -0.31, { material: dark });
    box(group, 0.22, 0.012, 0.17, 0xf1e3c5, 0.8, 0.87, -0.06, { cast: false });
    box(group, 0.22, 0.09, 0.03, 0xe7b34b, 0.8, 1.22, -0.14, { cast: false });
    box(group, 0.07, 0.07, 0.04, 0x85e3b6, 1.0, 1.08, -0.5, { cast: false });
    const printerLabel = plane(group, 0.38, 0.13, getScanDeskPrinterLabelMaterial(), 0.8, 1.3, -0.1, 0, 0);
    printerLabel.userData.noPick = true;

    // Computer, keyboard, PC tower.
    box(group, 0.11, 0.32, 0.12, 0x223638, 1.22, 1.02, -0.27, { material: dark });
    box(group, 0.1, 0.08, 0.25, 0x223638, 1.22, 1.2, -0.22, { material: dark });
    box(group, 0.5, 0.34, 0.055, 0x1b292c, 1.22, 1.4, -0.22, { material: dark });
    plane(group, 0.42, 0.26, screen, 1.22, 1.4, -0.19, 0, 0);
    box(group, 0.36, 0.025, 0.15, 0xded2b5, 1.22, 0.87, 0.05, { cast: false });
    box(group, 0.07, 0.04, 0.09, 0xc2a16a, 1.43, 0.87, 0.12, { cast: false });
    box(group, 0.28, 0.5, 0.3, 0x2b4141, 1.23, 0.31, 0.42, { material: dark });
    for (let i = 0; i < 4; i += 1) {
      box(group, 0.24, 0.012, 0.012, 0x6d8a83, 1.23, 0.17 + i * 0.08, 0.58, { cast: false });
    }
    // A tucked stool for the operator (stays inside the two-cell footprint).
    box(group, 0.3, 0.055, 0.3, 0x4d6e65, 0.42, 0.47, 0.5);
    box(group, 0.06, 0.44, 0.06, 0x293d3f, 0.42, 0.23, 0.5);
    box(group, 0.36, 0.035, 0.35, 0x263638, 0.42, 0.04, 0.5, { cast: false });
    return group;
  }

  function buildJackObject(obj) {
    const group = new THREE.Group();
    const center = cellCenter(obj.col, obj.row);
    group.position.set(center.x, 0.018, center.z);
    group.rotation.y = normaliseRotation(obj.rotation);
    contactShadow(group, 1.35, 1.35, 0.4);

    const yellow = material(0xf0bb4e, { roughness: 0.72 });
    const dark = material(0x263436, { roughness: 0.78 });
    const steel = material(0x647271, { roughness: 0.58, metalness: 0.25 });
    // Two forks.
    box(group, 0.13, 0.065, 1.06, 0xf0bb4e, -0.22, 0.17, 0.06, { material: yellow });
    box(group, 0.13, 0.065, 1.06, 0xf0bb4e, 0.22, 0.17, 0.06, { material: yellow });
    box(group, 0.55, 0.07, 0.22, 0xf0bb4e, 0, 0.18, -0.5, { material: yellow });
    box(group, 0.55, 0.08, 0.72, 0x313d3c, 0, 0.13, -0.22, { material: dark });
    // Pump body and wheels.
    box(group, 0.34, 0.32, 0.28, 0x354342, 0, 0.38, -0.52, { material: dark });
    cylinder(group, 0.15, 0.15, 0.09, 8, 0x151f20, -0.24, 0.2, -0.68, Math.PI / 2, 0);
    cylinder(group, 0.15, 0.15, 0.09, 8, 0x151f20, 0.24, 0.2, -0.68, Math.PI / 2, 0);
    cylinder(group, 0.11, 0.11, 0.08, 8, 0x222e2f, -0.22, 0.12, 0.48, Math.PI / 2, 0);
    cylinder(group, 0.11, 0.11, 0.08, 8, 0x222e2f, 0.22, 0.12, 0.48, Math.PI / 2, 0);
    // Handle (slightly angled).
    const handle = new THREE.Group();
    handle.position.set(0, 0.36, -0.57);
    handle.rotation.x = -0.24;
    group.add(handle);
    box(handle, 0.06, 1.2, 0.06, 0x76817a, 0, 0.58, 0, { material: steel });
    box(handle, 0.43, 0.06, 0.15, 0xe0b14a, 0, 1.18, 0.02, { material: yellow });
    box(group, 0.24, 0.18, 0.18, 0x1f2b2d, 0, 0.32, -0.72, { material: dark });
    return group;
  }

  function buildRestTableObject(obj) {
    const variant = obj.variant || "rest-small";
    const isLunch = variant.indexOf("lunch") === 0;
    const widthCells = furnitureWidthCells(obj);
    const width = widthCells * CELL - 0.24;
    const cells = objectFootprint(obj);
    const centers = cells.map((cell) => cellCenter(cell.col, cell.row));
    const cx = centers.reduce((sum, point) => sum + point.x, 0) / centers.length;
    const cz = centers.reduce((sum, point) => sum + point.z, 0) / centers.length;
    const group = new THREE.Group();
    group.position.set(cx, 0.018, cz);
    group.rotation.y = normaliseRotation(obj.rotation);
    contactShadow(group, width + 0.3, 1.5, 0.4);

    const topMat = material(isLunch ? 0xc39b62 : 0xb68a56, { roughness: 0.84 });
    const legMat = material(0x485654, { roughness: 0.7, metalness: 0.12 });
    box(group, width, 0.075, 0.82, 0xb68a56, 0, 0.69, 0, { material: topMat });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      box(group, 0.065, 0.66, 0.065, 0x485654, sx * (width / 2 - 0.12), 0.34, sz * 0.3, { material: legMat });
    });

    // Lower magazine shelf and a small basket add depth under the table.
    box(group, width * 0.72, 0.05, 0.5, 0x987047, 0, 0.27, 0, { material: topMat });
    box(group, width * 0.62, 0.025, 0.42, 0x5b4b39, 0, 0.305, 0, { material: legMat, cast: false });
    if (!isLunch) {
      box(group, width * 0.2, 0.08, 0.3, 0x8b7150, 0.25, 0.35, 0, { material: topMat });
      box(group, 0.16, 0.12, 0.18, 0x8f6a4a, 0.08, 0.376, 0.04, { material: topMat });
    }

    if (isLunch) {
      // Two seats, a warm tray, two meals, pizza, fruit and drinks.
      const seatXs = widthCells > 1 ? [-0.43, 0.43] : [0];
      seatXs.forEach((x) => addChair(group, x, 0.61, 0x627f70, 0x466459));
      // Runner, place mats, cutlery and a wooden pizza board.
      box(group, width * 0.78, 0.006, 0.32, 0x9b5a48, 0, 0.732, 0.02, { cast: false });
      box(group, 0.42, 0.005, 0.3, 0x446a64, -width * 0.24, 0.738, 0.08, { cast: false });
      box(group, 0.46, 0.012, 0.34, 0xa97849, width * 0.2, 0.742, -0.04, { cast: false });
      // Cutlery to the left of the burger plate and beside the pizza board.
      box(group, 0.018, 0.012, 0.25, 0xc9d0c6, -width * 0.24 - 0.3, 0.742, 0.05, { cast: false });
      box(group, 0.07, 0.012, 0.1, 0xc9d0c6, -width * 0.24 - 0.3, 0.742, 0.265, { cast: false });
      box(group, 0.018, 0.012, 0.24, 0xc9d0c6, width * 0.2 + 0.3, 0.742, -0.06, { cast: false });
      box(group, 0.06, 0.012, 0.1, 0xc9d0c6, width * 0.2 + 0.3, 0.742, -0.245, { cast: false });
      box(group, 0.22, 0.012, 0.16, 0xd9c8ad, 0.03, 0.746, 0.2, { cast: false });
      addPlate(group, -width * 0.24, 0.08);
      addBurger(group, -width * 0.24, 0.08);
      addPizzaSlice(group, width * 0.2, -0.04);
      addDrink(group, width * 0.4, 0.28, 0xb94f43);
      addDrink(group, -width * 0.39, 0.28, 0x4d8b7c);
      if (widthCells > 1) addFruitBowl(group, 0.02, 0.29);
      box(group, 0.2, 0.055, 0.14, 0xe8dfc8, width * 0.5 - 0.24, 0.755, -0.3, { cast: false });
      box(group, 0.05, 0.09, 0.05, 0xb9483d, -width * 0.47, 0.77, -0.28, { cast: false });
      box(group, 0.05, 0.09, 0.05, 0x8f9f56, -width * 0.4, 0.77, -0.28, { cast: false });
    } else {
      [-width * 0.29, width * 0.29].forEach((x) => addChair(group, x, 0.58, 0x637f70, 0x4d6658));
      addDrink(group, -0.28, 0.08, 0x6d927e);
      addDrink(group, 0.23, -0.1, 0xa26852);
      box(group, 0.3, 0.025, 0.22, 0xe5dcc5, 0.38, 0.746, 0.18, { rotationY: -0.2, cast: false });
      box(group, 0.22, 0.02, 0.16, 0xb95646, 0.39, 0.762, 0.19, { rotationY: -0.2, cast: false });
      if (widthCells > 1) {
        box(group, 0.15, 0.15, 0.15, 0xbb8a5c, width * 0.31, 0.805, -0.27);
        cylinder(group, 0.1, 0.13, 0.09, 6, 0x5e7c5a, width * 0.31, 0.925, -0.27);
        cylinder(group, 0.035, 0.05, 0.24, 5, 0x5f805d, width * 0.31, 1.045, -0.27);
      }
      box(group, 0.18, 0.035, 0.15, 0x7c927c, -0.48, 0.747, -0.2, { cast: false });
      cylinder(group, 0.12, 0.16, 0.1, 6, 0x9c6d4a, -0.48, 0.795, -0.2);
      cylinder(group, 0.09, 0.09, 0.012, 14, 0xd6c7aa, 0.05, 0.735, 0.22);
    }
    return group;
  }
  function getShelfBoxLabelMaterial() {
    if (!TEXTURES.tab.shelfBox) {
      const tex = canvasTexture(256, 128, (ctx, w, h) => {
        ctx.fillStyle = "#c18b58";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "rgba(60,38,22,0.16)";
        ctx.fillRect(0, 0, 8, h);
        ctx.fillRect(0, h - 8, w, 8);
        ctx.fillStyle = "#f0e2c5";
        ctx.fillRect(16, 18, 132, 92);
        ctx.fillStyle = "#3d3023";
        ctx.font = '700 23px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("SINGLE", 25, 47);
        ctx.fillStyle = "#76583c";
        ctx.font = "15px " + TAG_FONT;
        ctx.fillText("单箱 / 01", 25, 72);
        ctx.fillStyle = "#3d3023";
        for (let i = 0; i < 14; i += 1) {
          ctx.fillRect(27 + i * 7, 82, i % 3 === 0 ? 4 : 2, 16);
        }
        ctx.fillStyle = "#3d3023";
        for (let i = 0; i < 12; i += 1) {
          ctx.fillRect(166 + i * 7, 22, i % 2 === 0 ? 4 : 2, 42);
        }
        ctx.fillStyle = "#76583c";
        ctx.fillRect(166, 72, 70, 2);
        ctx.fillStyle = "rgba(255,255,255,0.1)";
        ctx.fillRect(0, 0, w, 4);
      });
      TEXTURES.tab.shelfBox = new THREE.MeshBasicMaterial({ map: tex });
    }
    return TEXTURES.tab.shelfBox;
  }

  function getShelfBoxMaterialSet(color, side) {
    const key = "shelf-box:" + color + ":" + side;
    if (!MATERIAL_CACHE.has(key)) {
      const body = material(color, { roughness: 0.92 });
      const label = getShelfBoxLabelMaterial();
      const mats = [body, body, body, body, body, body];
      mats[side === 1 ? 4 : 5] = label; // outward face (+Z front / -Z back)
      MATERIAL_CACHE.set(key, mats);
    }
    return MATERIAL_CACHE.get(key);
  }

  function getContainerSignMaterial() {
    if (!MATERIAL_CACHE.has("container-sign")) {
      const tex = canvasTexture(768, 176, (ctx, w, h) => {
        ctx.fillStyle = "#173238";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#d9a94f";
        ctx.fillRect(0, 0, w, 8);
        ctx.fillRect(0, h - 8, w, 8);
        ctx.fillStyle = "#e8e1cf";
        ctx.font = '700 54px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("HALF CUT", 28, 70);
        ctx.fillStyle = "#94c9c0";
        ctx.font = '700 21px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("UNLOADING IN PROGRESS", 30, 107);
        ctx.fillStyle = "rgba(255,255,255,0.18)";
        ctx.fillRect(30, 123, 420, 2);
        ctx.fillStyle = "#d9a94f";
        ctx.font = '700 18px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("DPT · HC-01", 30, 152);
        ctx.fillStyle = "#e8e1cf";
        ctx.font = '700 17px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("MAX 28,000 KG", 560, 152);
        ctx.strokeStyle = "#d9a94f";
        ctx.lineWidth = 3;
        ctx.strokeRect(8, 8, w - 16, h - 16);
      });
      MATERIAL_CACHE.set("container-sign", new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    }
    return MATERIAL_CACHE.get("container-sign");
  }

  function getContainerCargoLabel() {
    if (!MATERIAL_CACHE.has("container-cargo-label")) {
      const tex = canvasTexture(256, 128, (ctx, w, h) => {
        ctx.fillStyle = "#f3e8d1";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "rgba(75,55,34,0.4)";
        ctx.lineWidth = 2;
        ctx.strokeRect(5, 5, w - 10, h - 10);
        ctx.fillStyle = "#493725";
        ctx.font = '700 20px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("OZM LLC / CARGO", 14, 32);
        ctx.fillStyle = "#8a7151";
        ctx.font = '15px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("HANDLE WITH CARE", 14, 54);
        for (let i = 0; i < 18; i += 1) ctx.fillRect(14 + i * 4, 76, i % 3 ? 1 : 2, 30);
        ctx.fillStyle = "#b24b3f";
        ctx.fillRect(172, 18, 64, 8);
      });
      MATERIAL_CACHE.set("container-cargo-label", new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    }
    return MATERIAL_CACHE.get("container-cargo-label");
  }


  const CABINET_PLATE_CACHE = {};
  function cabinetPlateMaterial(type) {
    if (CABINET_PLATE_CACHE[type]) return CABINET_PLATE_CACHE[type];
    const isFire = type === "fire";
    const tex = canvasTexture(512, 160, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = isFire ? "#f4efe2" : "#101c20";
      if (ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(4, 4, w - 8, h - 8, 12);
        ctx.fill();
      } else {
        ctx.fillRect(4, 4, w - 8, h - 8);
      }
      ctx.strokeStyle = isFire ? "#b53b2d" : "#e5b84e";
      ctx.lineWidth = 7;
      if (ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(4, 4, w - 8, h - 8, 12);
        ctx.stroke();
      } else {
        ctx.strokeRect(4, 4, w - 8, h - 8);
      }
      if (isFire) {
        ctx.fillStyle = "#b53b2d";
        ctx.fillRect(24, 30, 42, 100);
        ctx.fillRect(5, 59, 80, 42);
      } else {
        ctx.fillStyle = "#e5b84e";
        ctx.beginPath();
        ctx.moveTo(60, 22);
        ctx.lineTo(28, 83);
        ctx.lineTo(52, 83);
        ctx.lineTo(41, 138);
        ctx.lineTo(78, 69);
        ctx.lineTo(53, 69);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = isFire ? "#7c261f" : "#f4eedf";
      ctx.font = '700 42px "PingFang SC", "Microsoft YaHei", "SF Pro Display", sans-serif';
      ctx.fillText(isFire ? "消防立柜" : "配电立柜", 108, 66);
      ctx.fillStyle = isFire ? "#a94a3d" : "#9bc2b5";
      ctx.font = '600 23px "SF Pro Display", "Segoe UI", sans-serif';
      ctx.fillText(isFire ? "FIRE EQUIPMENT" : "ELECTRICAL CABINET", 108, 108);
      ctx.fillStyle = isFire ? "#b53b2d" : "#e5b84e";
      ctx.fillRect(108, 122, 210, 3);
    });
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false });
    CABINET_PLATE_CACHE[type] = mat;
    return mat;
  }

  function buildCabinetObject(obj) {
    const group = new THREE.Group();
    const cells = objectFootprint(obj);
    const centers = cells.map((cell) => cellCenter(cell.col, cell.row));
    const cx = centers.reduce((sum, p) => sum + p.x, 0) / Math.max(1, centers.length);
    const cz = centers.reduce((sum, p) => sum + p.z, 0) / Math.max(1, centers.length);
    group.position.set(cx, 0.018, cz);
    group.rotation.y = normaliseRotation(obj.rotation);
    const isFire = obj.variant === "fire";
    const widthWorld = 2 * CELL;
    const depthWorld = 4 * CELL;
    contactShadow(group, widthWorld * 1.04, depthWorld * 0.98, 0.46);

    const body = material(isFire ? 0x8f2d24 : 0x39474b, { roughness: 0.72, metalness: 0.16 });
    const frame = material(isFire ? 0xb64031 : 0x56686b, { roughness: 0.62, metalness: 0.24 });
    const dark = material(0x162326, { roughness: 0.78, metalness: 0.1 });
    const steel = material(0x6f7e7d, { roughness: 0.5, metalness: 0.35 });
    if (!CABINET_GLASS_MATERIAL) {
      CABINET_GLASS_MATERIAL = new THREE.MeshBasicMaterial({ color: 0x8ac7cf, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
    }
    if (!CABINET_AMBER_LIGHT_MATERIAL) {
      CABINET_AMBER_LIGHT_MATERIAL = new THREE.MeshBasicMaterial({ color: 0xffc54d, toneMapped: false });
    }
    if (!CABINET_RED_LIGHT_MATERIAL) {
      CABINET_RED_LIGHT_MATERIAL = new THREE.MeshBasicMaterial({ color: 0xff6253, toneMapped: false });
    }
    const glass = CABINET_GLASS_MATERIAL;
    const greenLight = basicMaterial(0x66e4a6, { toneMapped: false });
    const amberLight = CABINET_AMBER_LIGHT_MATERIAL;
    const redLight = CABINET_RED_LIGHT_MATERIAL;

    // Four 1.6m-wide modules along the 4-cell depth. Doors face local +X.
    const moduleZ = [-2.4, -0.8, 0.8, 2.4];
    moduleZ.forEach((mz, index) => {
      if (isFire) {
        // Open red carcass with a glass front so the fire equipment inside is visible.
        box(group, 0.09, 2.14, 1.46, 0x5f211c, -1.24, 1.17, mz, { material: body, outline: true, outlineColor: 0x28100d, outlineOpacity: 0.28 });
        [-0.7, 0.7].forEach((dz) => {
          box(group, 1.65, 2.14, 0.08, 0x5f211c, -0.42, 1.17, mz + dz, { material: body, cast: false });
        });
        box(group, 1.65, 0.08, 1.46, 0x421711, -0.42, 0.12, mz, { material: dark, cast: false });
        box(group, 1.65, 0.08, 1.46, 0x421711, -0.42, 2.12, mz, { material: dark, cast: false });
        box(group, 1.58, 1.9, 0.045, 0x2b100d, -1.15, 1.15, mz, { material: dark, cast: false });
        box(group, 0.075, 0.11, 1.48, 0xc9503d, 0.44, 2.19, mz, { material: frame, cast: false });
        box(group, 0.075, 0.11, 1.48, 0xb64031, 0.44, 0.2, mz, { material: frame, cast: false });
        [-0.66, 0.66].forEach((dz) => {
          box(group, 0.075, 2.0, 0.065, 0xb64031, 0.44, 1.18, mz + dz, { material: frame, cast: false });
        });
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.27, 1.86), glass);
        pane.rotation.y = Math.PI / 2;
        pane.position.set(0.48, 1.2, mz);
        group.add(pane);
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.31), cabinetPlateMaterial("fire"));
        plate.rotation.y = Math.PI / 2;
        plate.position.set(0.49, 1.88, mz - 0.02);
        group.add(plate);
        // Extinguisher and hose reel visible behind the glass.
        cylinder(group, 0.11, 0.13, 0.62, 12, 0xb62e24, 0.04, 0.65, mz + (index % 2 ? -0.25 : 0.32), 0, 0, { material: material(0xb62e24, { roughness: 0.48, metalness: 0.15 }) });
        cylinder(group, 0.045, 0.045, 0.24, 8, 0x263536, 0.04, 1.03, mz + (index % 2 ? -0.25 : 0.32), 0, 0, { material: dark });
        cylinder(group, 0.29, 0.29, 0.13, 14, 0x7d2b22, 0.04, 1.38, mz + 0.12, 0, Math.PI / 2, { material: material(0x7d2b22, { roughness: 0.6, metalness: 0.22 }) });
        cylinder(group, 0.09, 0.09, 0.18, 10, 0x2e3e40, 0.04, 1.38, mz + 0.12, 0, Math.PI / 2, { material: steel });
        box(group, 0.06, 0.06, 1.14, 0x2a3a3b, 0.37, 1.18, mz, { material: steel, cast: false });
      } else {
        // Electrical cabinet: louvered steel doors, indicator lights and cable tray.
        box(group, 1.95, 2.12, 1.46, 0x39484b, -0.3, 1.16, mz, { material: body, outline: true, outlineColor: 0x182527, outlineOpacity: 0.34 });
        box(group, 0.065, 2.02, 1.37, 0x66787a, 0.7, 1.16, mz, { material: frame, cast: false });
        box(group, 0.08, 0.1, 1.46, 0x27383a, 0.71, 2.18, mz, { material: dark, cast: false });
        box(group, 0.08, 0.08, 1.46, 0x1d2d30, 0.71, 0.17, mz, { material: dark, cast: false });
        for (let vent = 0; vent < 5; vent += 1) {
          box(group, 0.035, 0.026, 0.9, 0x2b3b3e, 0.745, 0.58 + vent * 0.075, mz + 0.12, { material: dark, cast: false });
        }
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.28), cabinetPlateMaterial("electrical"));
        plate.rotation.y = Math.PI / 2;
        plate.position.set(0.742, 1.8, mz - 0.05);
        group.add(plate);
        cylinder(group, 0.035, 0.035, 0.34, 8, 0x27383a, 0.765, 1.03, mz + 0.54, 0, 0, { material: steel });
        const lightX = 0.746;
        const lightZ = mz + 0.47;
        [greenLight, amberLight, redLight].forEach((mat, li) => {
          const light = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), mat);
          light.position.set(lightX, 1.54 - li * 0.08, lightZ);
          group.add(light);
        });
      }
      // Base plinth and top frame per module.
      box(group, 1.7, 0.12, 1.42, 0x192a2d, -0.35, 0.085, mz, { material: dark, cast: false });
      box(group, 1.8, 0.055, 1.5, isFire ? 0x8e2e24 : 0x2b3b3e, -0.32, 2.24, mz, { material: frame, cast: false });
    });

    // End caps make the four modules read as one freestanding cabinet bank.
    [-3.26, 3.26].forEach((z) => {
      box(group, 2.25, 2.3, 0.08, isFire ? 0x77251e : 0x2d3d40, -0.3, 1.18, z, { material: body, cast: false });
    });
    if (isFire) {
      box(group, 0.15, 2.24, 6.4, 0x9c3328, -1.36, 1.2, 0, { material: body, cast: false });
      box(group, 0.1, 0.08, 6.45, 0xf1d8c8, 0.52, 2.33, 0, { material: material(0xf1d8c8, { roughness: 0.7 }), cast: false });
    } else {
      // Cable tray and hangers above the electrical bank.
      box(group, 1.7, 0.12, 6.0, 0x2b3b3d, -0.35, 2.42, 0, { material: dark, cast: true });
      box(group, 0.12, 0.06, 5.7, 0x677674, -0.35, 2.49, 0, { material: steel, cast: false });
      [-2.2, 0, 2.2].forEach((z) => {
        box(group, 0.08, 0.2, 0.08, 0x566867, -0.75, 2.3, z, { material: steel, cast: false });
        box(group, 0.08, 0.2, 0.08, 0x566867, 0.05, 2.3, z, { material: steel, cast: false });
      });
    }
    return group;
  }

  function newModelGroup(obj) {
    const group = new THREE.Group();
    const dims = newModelDimensions(obj);
    const cells = newModelFootprint(obj);
    const centers = cells.map((cell) => cellCenter(cell.col, cell.row));
    const center = centers.reduce((sum, point) => ({ x: sum.x + point.x, z: sum.z + point.z }), { x: 0, z: 0 });
    const count = Math.max(1, centers.length);
    group.position.set(center.x / count, 0.026, center.z / count);
    group.rotation.y = Number(obj.rotation) || 0;
    return { group, width: dims.width, depth: dims.depth };
  }

  function newAssetLabelMaterial(key, width, height, draw) {
    if (!NEW_ASSET_LABEL_MATERIALS.has(key)) {
      const tex = canvasTexture(width, height, draw);
      NEW_ASSET_LABEL_MATERIALS.set(key, new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        toneMapped: false,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      }));
    }
    return NEW_ASSET_LABEL_MATERIALS.get(key);
  }

  function gaylordLabelMaterial(theme) {
    const info = GAYLORD_THEMES[normalizeGaylordTheme(theme)];
    return newAssetLabelMaterial("gaylord:" + info.key, 1024, 512, (ctx, w, h) => {
      ctx.fillStyle = info.bg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = info.accent;
      ctx.fillRect(0, 0, w, 28);
      ctx.fillRect(0, h - 28, w, 28);
      ctx.fillStyle = info.accent2;
      ctx.fillRect(36, 70, 12, 330);
      // Only the carrier wordmark. Fit by font size; never horizontally stretch.
      let fontSize = Math.min(300, Math.floor(h * 0.68));
      const fontFor = (size) => '800 ' + size + 'px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.font = fontFor(fontSize);
      while (fontSize > 44 && ctx.measureText(info.short).width > w - 110) {
        fontSize -= 2;
        ctx.font = fontFor(fontSize);
      }
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = info.ink;
      ctx.fillText(info.short, w / 2 + 24, h / 2 + 10);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    });
  }

  function buildStretchWrapperObject(obj) {
    const { group } = newModelGroup(obj);
    const steel = material(0x354f55, { roughness: 0.42, metalness: 0.5 });
    const dark = material(0x14272b, { roughness: 0.5, metalness: 0.25 });
    const cyan = basicMaterial(0x65f1db, { transparent: true, opacity: 0.72 });
    const amber = basicMaterial(0xf0b94f, { transparent: true, opacity: 0.9 });
    // Machine deck and a bright safety ring.
    box(group, 3.18, 0.16, 3.18, 0x1a3034, 0, 0.08, 0, { material: dark, cast: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.045, 8, 32), cyan);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.17;
    ring.renderOrder = 3;
    group.add(ring);
    const turntable = new THREE.Group();
    turntable.position.y = 0.2;
    group.add(turntable);
    cylinder(turntable, 1.16, 1.16, 0.1, 28, 0x4f6967, 0, 0.05, 0, 0, 0, { material: steel });
    const load = new THREE.Group();
    load.position.y = 0.11;
    turntable.add(load);
    box(load, 1.55, 0.12, 1.55, 0x9a7047, 0, 0.06, 0, { material: material(0x9a7047, { roughness: 0.9 }) });
    for (let i = 0; i < 3; i += 1) {
      const y = 0.18 + i * 0.4;
      box(load, 1.32, 0.34, 1.3, i % 2 ? 0xc99a63 : 0xb98552, 0, y, 0, { material: material(i % 2 ? 0xc99a63 : 0xb98552, { roughness: 0.92 }) });
      box(load, 0.06, 0.35, 1.34, 0xe7d7b1, 0, y, 0, { material: material(0xe7d7b1, { roughness: 0.75 }), cast: false });
    }
    // A translucent film sleeve, animated by the carriage height.
    const filmSheet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.92, 0.92, 1.65, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xc9fff2, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false })
    );
    filmSheet.position.y = 1.05;
    turntable.add(filmSheet);

    // Mast, lifting film carriage and roll.
    box(group, 0.16, 2.75, 0.16, 0x314b4e, -1.34, 1.48, -1.25, { material: steel });
    box(group, 0.52, 0.18, 0.52, 0x20383b, -1.34, 2.86, -1.25, { material: dark });
    const carriage = new THREE.Group();
    carriage.position.set(-1.34, 0.65, -1.25);
    group.add(carriage);
    box(carriage, 0.42, 0.34, 0.5, 0xe7b34b, 0, 0, 0, { material: material(0xe7b34b, { roughness: 0.52 }) });
    const filmRoll = new THREE.Group();
    filmRoll.position.set(-0.22, 0, 0.1);
    carriage.add(filmRoll);
    cylinder(filmRoll, 0.22, 0.22, 0.28, 16, 0xd9e8df, 0, 0.15, 0, 0, Math.PI / 2, { material: material(0xd9e8df, { roughness: 0.45 }), cast: false });
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.4), basicMaterial(0x7fffe4, { transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }));
    beam.position.set(0.9, 1.25, 0);
    beam.rotation.y = Math.PI / 2;
    group.add(beam);
    // Control pedestal and status light.
    box(group, 0.62, 0.9, 0.46, 0x263d40, 1.18, 0.55, 1.18, { material: dark });
    box(group, 0.34, 0.2, 0.04, 0x76ffdf, 1.18, 0.92, 1.42, { material: cyan, cast: false });
    box(group, 0.34, 0.07, 0.04, 0xffcf5c, 1.18, 0.78, 1.42, { material: amber, cast: false });
    group.userData.newAssetAnimation = { type: "stretchWrapper", turntable, carriage, filmRoll, filmSheet };
    return group;
  }

  function newAssetScreenMaterial(key, draw) {
    if (!NEW_ASSET_SCREEN_MATERIALS.has(key)) {
      const tex = canvasTexture(512, 256, draw);
      NEW_ASSET_SCREEN_MATERIALS.set(key, new THREE.MeshBasicMaterial({
        map: tex,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      }));
    }
    return NEW_ASSET_SCREEN_MATERIALS.get(key);
  }

  function roomScreenMaterial(kind) {
    return newAssetScreenMaterial("room:" + kind, (ctx, w, h) => {
      ctx.fillStyle = "#071b22";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(91,232,213,0.14)";
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y < h; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      if (kind === "map") {
        ctx.strokeStyle = "#61f4d7";
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let x = 18; x < w - 18; x += 18) {
          const y = 142 + Math.sin(x * 0.065) * 30 + Math.sin(x * 0.17) * 12;
          if (x === 18) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = "#ffc857";
        for (let i = 0; i < 5; i += 1) ctx.fillRect(36 + i * 92, 58 + (i % 2) * 24, 8, 8);
      } else if (kind === "bars") {
        ctx.fillStyle = "#4c9b9d";
        for (let i = 0; i < 7; i += 1) ctx.fillRect(32 + i * 62, 210 - (i % 4) * 24 - 38, 34, (i % 4) * 24 + 38);
        ctx.fillStyle = "#ffc857";
        ctx.fillRect(32, 26, 176, 6);
      } else {
        ctx.fillStyle = "#12383f";
        ctx.fillRect(28, 42, 134, 82);
        ctx.fillRect(182, 42, 134, 82);
        ctx.fillRect(336, 42, 146, 82);
        ctx.fillStyle = "#61f4d7";
        ctx.fillRect(36, 128, 118, 3);
        ctx.fillRect(190, 128, 118, 3);
        ctx.fillRect(344, 128, 130, 3);
      }
      ctx.fillStyle = "#d9f2e9";
      ctx.font = '700 17px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(kind === "map" ? "LIVE FLOOR MAP" : kind === "bars" ? "THROUGHPUT / 24H" : "CAMERA ARRAY", 18, 230);
    });
  }

  function addRoomScreen(group, materialRef, width, height, x, y, z, rotationY) {
    box(group, width + 0.08, height + 0.08, 0.055, 0x0a2028, x, y, z, { cast: false });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), materialRef);
    face.position.set(x, y, z + (rotationY ? -0.033 : 0.033));
    face.rotation.y = rotationY || 0;
    face.castShadow = false;
    face.receiveShadow = false;
    group.add(face);
  }

  function buildMonitorRoomObject(obj) {
    const { group } = newModelGroup(obj);
    if (!MONITOR_ROOM_GLASS_MATERIAL) {
      MONITOR_ROOM_GLASS_MATERIAL = new THREE.MeshPhysicalMaterial({ color: 0x6ccbd5, transparent: true, opacity: 0.16, roughness: 0.08, metalness: 0.15, side: THREE.DoubleSide, depthWrite: false });
    }
    const glass = MONITOR_ROOM_GLASS_MATERIAL;
    const frame = material(0x1d424b, { roughness: 0.42, metalness: 0.5 });
    const dark = material(0x0b1c22, { roughness: 0.56, metalness: 0.25 });
    const steel = material(0x445f63, { roughness: 0.4, metalness: 0.55 });
    const cyan = basicMaterial(0x5ef4de, { transparent: true, opacity: 0.64 });
    const blue = basicMaterial(0x4f89ff, { transparent: true, opacity: 0.48 });
    const screenMap = roomScreenMaterial("map");
    const screenBars = roomScreenMaterial("bars");
    const screenCam = roomScreenMaterial("camera");
    const half = 3.0;
    const h = 3.2;
    box(group, 6.25, 0.16, 6.25, 0x182d32, 0, 0.08, 0, { material: dark, cast: false });
    // Raised technical floor tiles.
    for (let x = -2; x <= 2; x += 1) {
      for (let z = -2; z <= 2; z += 1) {
        box(group, 1.02, 0.035, 1.02, 0x203c44, x, 0.19, z, { material: steel, cast: false });
        box(group, 0.9, 0.008, 0.9, 0x2a5058, x, 0.212, z, { material: frame, cast: false });
      }
    }
    // Glass enclosure with a clean tech frame.
    [[-half, -half], [half, -half], [-half, half], [half, half]].forEach(([x, z]) => {
      box(group, 0.12, h, 0.12, 0x4b7378, x, h / 2, z, { material: frame, cast: false });
    });
    [[0, -half, 6.0, 0.08], [0, half, 6.0, 0.08], [-half, 0, 0.08, 6.0], [half, 0, 0.08, 6.0]].forEach(([x, z, w, d]) => {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.2, d), glass);
      panel.position.set(x, h / 2, z);
      panel.castShadow = false;
      panel.receiveShadow = false;
      group.add(panel);
    });
    // Metal base rails make the glass wall read as a room, not a floating cube.
    [[0, -half + 0.02, 6.0, 0.1, 0.32], [0, half - 0.02, 6.0, 0.1, 0.32], [-half + 0.02, 0, 0.1, 6.0, 0.32], [half - 0.02, 0, 0.1, 6.0, 0.32]].forEach(([x, z, w, d, y]) => {
      box(group, w, y, d, 0x355b62, x, 0.2 + y / 2, z, { material: frame, cast: false });
    });
    // Cyan floor rails and ceiling light bars.
    [-2.55, 2.55].forEach((z) => box(group, 5.25, 0.025, 0.07, 0x65f4dd, 0, 0.23, z, { material: cyan, cast: false }));
    [-2.55, 2.55].forEach((x) => box(group, 0.07, 0.6, 5.25, 0x65f4dd, x, h - 0.32, 0, { material: cyan, cast: false }));
    // Video wall.
    box(group, 5.7, 1.5, 0.12, 0x0b1a20, 0, 2.32, -2.94, { material: dark, cast: false });
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        addRoomScreen(group, col === 1 ? screenBars : (col === 2 ? screenCam : screenMap), 1.48, 0.56, -1.65 + col * 1.65, 2.72 - row * 0.62, -2.86, 0);
      }
    }
    // Server racks with illuminated faceplates.
    for (let i = 0; i < 3; i += 1) {
      const x = -1.75 + i * 1.75;
      box(group, 1.05, 1.7, 0.72, 0x152d34, x, 1.03, -2.22, { material: dark });
      box(group, 0.92, 1.5, 0.04, 0x203f49, x, 1.03, -1.83, { material: frame, cast: false });
      for (let j = 0; j < 7; j += 1) {
        box(group, 0.78, 0.045, 0.03, 0x2e5960, x, 0.4 + j * 0.18, -1.79, { material: steel, cast: false });
        box(group, 0.055, 0.025, 0.03, j % 2 ? 0x57f0dc : 0xffc95b, x + 0.29, 0.4 + j * 0.18, -1.77, { material: j % 2 ? cyan : basicMaterial(0xffc95b, { transparent: true, opacity: 0.9 }), cast: false });
      }
      box(group, 0.88, 0.08, 0.03, 0x4f89ff, x, 1.9, -1.8, { material: blue, cast: false });
    }
    // Operator console with three live screens.
    box(group, 3.4, 0.12, 0.76, 0x2c4b53, 0, 0.92, 1.85, { material: steel });
    box(group, 3.4, 0.58, 0.06, 0x122a32, 0, 1.28, 2.17, { material: dark });
    addRoomScreen(group, screenMap, 0.94, 0.48, -0.98, 1.34, 1.35, Math.PI);
    addRoomScreen(group, screenBars, 0.94, 0.48, 0, 1.34, 1.35, Math.PI);
    addRoomScreen(group, screenCam, 0.94, 0.48, 0.98, 1.34, 1.35, Math.PI);
    // Cable tray and status sign.
    box(group, 4.8, 0.08, 0.16, 0x3f6468, 0, h - 0.58, -1.4, { material: frame, cast: false });
    const sign = newAssetLabelMaterial("monitor-room", 512, 128, (ctx, w, h) => {
      ctx.fillStyle = "rgba(6,20,24,0.94)";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#65f4dd";
      ctx.fillRect(0, 0, 12, h);
      ctx.fillStyle = "#f1f7ed";
      ctx.font = '800 40px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText("NOC / MONITOR ROOM", 30, 60);
      ctx.fillStyle = "#8fb9b6";
      ctx.font = '500 20px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText("OZM · GLASS ENCLOSURE", 32, 96);
    });
    const label = plane(group, 3.0, 0.62, sign, 0, 2.82, 3.02, 0, 0);
    label.rotation.y = Math.PI;
    label.userData.noPick = true;
    return group;
  }

  function buildSeedWallObject(obj) {
    const { group } = newModelGroup(obj);
    const post = material(0x27484b, { roughness: 0.5, metalness: 0.42 });
    const beam = material(0x3d6568, { roughness: 0.44, metalness: 0.38 });
    const shelf = material(0x8f6b42, { roughness: 0.78, metalness: 0.04 });
    const edge = material(0xc5964e, { roughness: 0.58, metalness: 0.12 });
    const cavity = material(0x0e1d20, { roughness: 0.94 });
    const cyan = basicMaterial(0x75e6ce, { transparent: true, opacity: 0.58 });
    const length = 6.0;
    const halfDepth = length / 2;
    // Rack feet and four pairs of uprights: this is an open double-sided
    // shelving frame, not a solid wall.
    [-2.7, 2.7].forEach((zOff) => {
      box(group, 1.08, 0.1, 0.22, 0x1c3438, 0, 0.07, zOff, { material: post, cast: false });
    });
    const zPosts = [-3.0, -1.5, 0, 1.5, 3.0];
    zPosts.forEach((z) => {
      [-0.47, 0.47].forEach((x) => box(group, 0.075, 2.42, 0.075, 0x27484b, x, 1.28, z, { material: post }));
      box(group, 0.12, 0.06, 0.12, 0xc5964e, 0, 2.48, z, { material: edge, cast: false });
    });
    // Five open shelf levels on both faces.
    const levels = [0.38, 0.83, 1.28, 1.73, 2.18];
    levels.forEach((y, levelIndex) => {
      [-1, 1].forEach((side) => {
        box(group, 0.58, 0.06, length, 0x6d5035, side * 0.25, y, 0, { material: shelf, cast: false });
        box(group, 0.06, 0.08, length, 0x3d6568, side * 0.54, y + 0.06, 0, { material: beam, cast: false });
        // Four open cubby bays per level/side.
        for (let bay = 0; bay < 4; bay += 1) {
          const z = -2.25 + bay * 1.5;
          box(group, 0.07, 0.5, 0.05, 0x8f6b42, side * 0.26, y + 0.28, z, { material: shelf, cast: false });
          box(group, 0.035, 0.38, 1.3, 0x081618, side * 0.02, y + 0.25, z, { material: cavity, cast: false });
          if (levelIndex === 0) box(group, 0.32, 0.025, 1.25, 0x1b3538, side * 0.28, y + 0.04, z, { material: cavity, cast: false });
          // Small amber bin lip makes each empty sorting cell readable.
          box(group, 0.07, 0.035, 1.28, 0xc5964e, side * 0.55, y + 0.1, z, { material: edge, cast: false });
        }
      });
    });
    // Central divider and top rail.
    box(group, 0.035, 2.36, length, 0x1d373a, 0, 1.25, 0, { material: post, cast: false });
    box(group, 1.02, 0.08, length, 0x294548, 0, 2.48, 0, { material: beam, cast: false });
    box(group, 0.03, 0.035, 5.7, 0x75e6ce, 0, 2.42, 0, { material: cyan, cast: false });
    // Identification header on both ends.
    const sign = newAssetLabelMaterial("seed-wall", 512, 128, (ctx, w, h) => {
      ctx.fillStyle = "rgba(12,24,26,0.95)";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#e7b34b";
      ctx.fillRect(0, 0, 10, h);
      ctx.fillStyle = "#f3ead8";
      ctx.font = '800 38px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText("PUT WALL  /  SORT", 28, 58);
      ctx.fillStyle = "#83b6aa";
      ctx.font = '500 20px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText("二次分拣 · 双侧开放格", 30, 94);
    });
    const board = plane(group, 1.8, 0.45, sign, 0, 2.23, halfDepth + 0.06, 0, 0);
    board.rotation.y = Math.PI;
    board.userData.noPick = true;
    return group;
  }

  function buildConsumablePalletGroup(type, cellGroup) {
    const info = CONSUMABLE_OPTIONS[normalizeConsumableType(type)];
    const wood = material(0x9a7047, { roughness: 0.9 });
    const dark = material(0x5b3f29, { roughness: 0.9 });
    const body = material(new THREE.Color(info.body).getHex(), { roughness: 0.82 });
    const detail = material(new THREE.Color(info.detail).getHex(), { roughness: 0.55 });
    const accent = material(new THREE.Color(info.accent).getHex(), { roughness: 0.58 });
    if (!CONSUMABLE_WRAP_MATERIAL) {
      CONSUMABLE_WRAP_MATERIAL = new THREE.MeshBasicMaterial({ color: 0xd5eee7, transparent: true, opacity: 0.075, depthWrite: false, side: THREE.DoubleSide });
    }
    const wrap = CONSUMABLE_WRAP_MATERIAL;
    // Proper pallet base with stringers and deck boards.
    for (let i = 0; i < 3; i += 1) {
      box(cellGroup, 0.18, 0.14, 1.12, 0x5b3f29, -0.43 + i * 0.43, 0.07, 0, { material: dark, cast: false });
    }
    for (let i = 0; i < 5; i += 1) {
      box(cellGroup, 1.14, 0.055, 0.15, 0x9a7047, 0, 0.16, -0.46 + i * 0.23, { material: wood, cast: false });
    }
    if (info.key === "tape") {
      for (let level = 0; level < 5; level += 1) {
        for (let i = 0; i < 3; i += 1) {
          for (let j = 0; j < 2; j += 1) {
            const y = 0.31 + level * 0.3;
            cylinder(cellGroup, 0.145, 0.145, 0.25, 16, new THREE.Color(info.body).getHex(), -0.3 + i * 0.3, y, -0.2 + j * 0.4, 0, 0, { material: body });
            cylinder(cellGroup, 0.088, 0.088, 0.255, 14, new THREE.Color(info.detail).getHex(), -0.3 + i * 0.3, y + 0.002, -0.2 + j * 0.4, 0, 0, { material: detail, cast: false });
          }
        }
      }
    } else if (info.key === "bag") {
      // Flat-packed courier mailers: soft stacked packs with white label strips.
      for (let level = 0; level < 5; level += 1) {
        for (let i = 0; i < 3; i += 1) {
          for (let j = 0; j < 2; j += 1) {
            const y = 0.28 + level * 0.27 + j * 0.035;
            box(cellGroup, 0.32, 0.055, 0.4, new THREE.Color(info.body).getHex(), -0.3 + i * 0.3, y, -0.2 + j * 0.4, {
              material: body,
              rotationY: (i - 1) * 0.06 + (level % 2 ? 0.03 : -0.03)
            });
            box(cellGroup, 0.2, 0.012, 0.12, new THREE.Color(info.detail).getHex(), -0.3 + i * 0.3 + 0.02, y + 0.034, -0.2 + j * 0.4 + 0.08, { material: detail, cast: false });
          }
        }
      }
    } else {
      for (let level = 0; level < 5; level += 1) {
        for (let i = 0; i < 3; i += 1) {
          for (let j = 0; j < 2; j += 1) {
            const h = 0.25;
            const y = 0.27 + level * 0.3 + h / 2;
            box(cellGroup, 0.32, h, 0.4, new THREE.Color(info.body).getHex(), -0.3 + i * 0.3, y, -0.2 + j * 0.4, { material: body });
            box(cellGroup, 0.25, 0.018, 0.26, new THREE.Color(info.detail).getHex(), -0.3 + i * 0.3, y + h / 2 + 0.01, -0.2 + j * 0.4, { material: detail, cast: false });
            if ((i + j + level) % 3 === 0) {
              box(cellGroup, 0.25, 0.04, 0.02, new THREE.Color(info.accent).getHex(), -0.3 + i * 0.3, y - 0.04, 0.205 + j * 0.4, { material: accent, cast: false });
            }
          }
        }
      }
    }
    // Vertical wrap straps and a soft translucent shrink sleeve.
    [-0.43, 0.43].forEach((z) => box(cellGroup, 1.04, 1.16, 0.025, 0xd5eee7, 0, 0.79, z, { material: wrap, cast: false }));
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.3, 1.02), wrap);
    sleeve.position.y = 0.85;
    sleeve.renderOrder = 3;
    cellGroup.add(sleeve);
    // No text labels on the consumable model; only the type's color band.
    box(cellGroup, 0.72, 0.035, 0.025, new THREE.Color(info.accent).getHex(), 0, 1.47, 0.51, { material: accent, cast: false });
  }

  function buildGaylordPalletGroup(theme, cellGroup, seed) {
    const info = GAYLORD_THEMES[normalizeGaylordTheme(theme)];
    const wood = material(0x9a7047, { roughness: 0.9 });
    const dark = material(0x3d2c1d, { roughness: 0.85 });
    const body = material(new THREE.Color(info.body).getHex(), { roughness: 0.68 });
    const accent = material(new THREE.Color(info.accent).getHex(), { roughness: 0.44, metalness: 0.18 });
    const accent2 = material(new THREE.Color(info.accent2).getHex(), { roughness: 0.58 });
    const bodyH = 1.9;
    box(cellGroup, 1.18, 0.13, 1.18, 0x9a7047, 0, 0.075, 0, { material: wood });
    [-0.48, 0.48].forEach((z) => box(cellGroup, 1.13, 0.075, 0.14, 0x5b3f29, 0, 0.17, z, { material: dark, cast: false }));
    box(cellGroup, 1.13, bodyH, 1.13, new THREE.Color(info.body).getHex(), 0, 0.2 + bodyH / 2, 0, { material: body });
    const topY = 2.1;
    // Open top rim; the load is visible above the tall Gaylord body. Offsets
    // keep the rim, interior floor and labels from sharing depth planes.
    box(cellGroup, 1.16, 0.07, 0.12, new THREE.Color(info.accent).getHex(), 0, topY + 0.055, 0.52, { material: accent, cast: false });
    box(cellGroup, 1.16, 0.07, 0.12, new THREE.Color(info.accent).getHex(), 0, topY + 0.055, -0.52, { material: accent, cast: false });
    box(cellGroup, 0.12, 0.07, 1.16, new THREE.Color(info.accent).getHex(), 0.52, topY + 0.055, 0, { material: accent, cast: false });
    box(cellGroup, 0.12, 0.07, 1.16, new THREE.Color(info.accent).getHex(), -0.52, topY + 0.055, 0, { material: accent, cast: false });
    box(cellGroup, 1.0, 0.02, 1.0, 0x183034, 0, topY - 0.035, 0, { material: dark, cast: false });
    // Deterministic per-cell randomness keeps every Gaylord varied but stable.
    let rnd = (Number(seed) >>> 0) || 0x1a2b3c4d;
    const rand = () => {
      rnd = (rnd * 1664525 + 1013904223) >>> 0;
      return rnd / 4294967296;
    };
    const cargoColors = [0xb98552, 0xc99a63, 0x8f6b45, 0xd4a474, 0xe4d8bd, 0x9c704b];
    const count = 8 + Math.floor(rand() * 4);
    for (let i = 0; i < count; i += 1) {
      const px = (rand() - 0.5) * 0.64;
      const pz = (rand() - 0.5) * 0.64;
      const pw = 0.22 + rand() * 0.3;
      const pd = 0.2 + rand() * 0.3;
      const ph = 0.1 + rand() * 0.18;
      const color = rand() < 0.15 ? info.accent : cargoColors[Math.floor(rand() * cargoColors.length)];
      if (rand() < 0.18) {
        const radius = 0.09 + rand() * 0.07;
        cylinder(cellGroup, radius, radius, ph, 10, color, px, topY + ph / 2, pz, 0, 0, {
          material: material(color, { roughness: 0.78 }),
          cast: false
        });
      } else {
        box(cellGroup, pw, ph, pd, color, px, topY + ph / 2, pz, {
          material: material(color, { roughness: 0.92 }),
          rotationY: (rand() - 0.5) * 0.7,
          cast: false
        });
        if (rand() < 0.45) {
          box(cellGroup, pw * 0.55, 0.012, pd * 0.45, 0xf2e7d1, px + 0.02, topY + ph + 0.008, pz, { cast: false });
        }
      }
    }
    const label = gaylordLabelMaterial(info.key);
    [-1, 1].forEach((side) => {
      const face = plane(cellGroup, 1.04, 0.52, label, side * 0.59, 1.28, 0, 0, 0);
      face.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      face.userData.noPick = true;
    });
    const front = plane(cellGroup, 1.04, 0.52, label, 0, 1.28, 0.59, 0, 0);
    front.userData.noPick = true;
    const back = plane(cellGroup, 1.04, 0.52, label, 0, 1.28, -0.59, 0, 0);
    back.rotation.y = Math.PI;
    back.userData.noPick = true;
    box(cellGroup, 0.62, 0.045, 0.045, new THREE.Color(info.accent2).getHex(), 0, 0.62, 0.58, { material: accent2, cast: false });
  }

  function buildNewPalletModel(obj) {
    const { group, width, depth } = newModelGroup(obj);
    const type = obj.kind === "consumable" ? normalizeConsumableType(obj.variant) : normalizeGaylordTheme(obj.variant);
    for (let i = 0; i < width; i += 1) {
      for (let j = 0; j < depth; j += 1) {
        const cellGroup = new THREE.Group();
        cellGroup.position.set((i - (width - 1) / 2) * CELL, 0, (j - (depth - 1) / 2) * CELL);
        if (obj.kind === "consumable") buildConsumablePalletGroup(type, cellGroup);
        else buildGaylordPalletGroup(type, cellGroup, hashString(obj.id + "|" + i + "|" + j + "|" + type));
        group.add(cellGroup);
      }
    }
    return group;
  }

  function getPantryMarbleMaterial() {
    if (!PANTRY_MARBLE_MATERIAL) {
      const tex = canvasTexture(512, 512, (ctx, w, h) => {
        const bg = ctx.createLinearGradient(0, 0, w, h);
        bg.addColorStop(0, "#f3efe6");
        bg.addColorStop(0.5, "#e7e1d4");
        bg.addColorStop(1, "#f8f4eb");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "rgba(123,126,121,0.16)";
        for (let i = 0; i < 14; i += 1) {
          ctx.lineWidth = 0.7 + (i % 3) * 0.5;
          ctx.beginPath();
          const y = (i / 14) * h + 12;
          ctx.moveTo(0, y);
          ctx.bezierCurveTo(w * 0.3, y - 30, w * 0.67, y + 38, w, y - 12);
          ctx.stroke();
        }
        ctx.strokeStyle = "rgba(189,164,126,0.18)";
        for (let i = 0; i < 5; i += 1) {
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          const x = (i / 5) * w + 20;
          ctx.moveTo(x, 0);
          ctx.bezierCurveTo(x + 26, h * 0.3, x - 22, h * 0.72, x + 18, h);
          ctx.stroke();
        }
      });
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      PANTRY_MARBLE_MATERIAL = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.34, metalness: 0.04 });
    }
    return PANTRY_MARBLE_MATERIAL;
  }

  function buildPantryCounterObject(obj) {
    const { group } = newModelGroup(obj);
    const walnut = material(0x3e291e, { roughness: 0.74, metalness: 0.04 });
    const walnutLight = material(0x654a34, { roughness: 0.68, metalness: 0.05 });
    const stone = getPantryMarbleMaterial();
    const stoneDark = material(0xbfb7a7, { roughness: 0.44, metalness: 0.04 });
    const brass = material(0xb89454, { roughness: 0.3, metalness: 0.64 });
    const steel = material(0x8a9692, { roughness: 0.28, metalness: 0.62 });
    const black = material(0x152326, { roughness: 0.52, metalness: 0.18 });
    const glass = basicMaterial(0x8ac7cf, { transparent: true, opacity: 0.24, depthWrite: false });
    const warm = basicMaterial(0xffd49a, { transparent: true, opacity: 0.78 });
    const blue = basicMaterial(0x67d4e9, { transparent: true, opacity: 0.62 });
    const length = 12.3;
    const width = 1.36;
    const counterY = 0.94;
    contactShadow(group, width + 0.35, length + 0.35, 0.4);
    // Cabinet carcass, toe kick and eight double-sided cabinet bays.
    box(group, width, 0.1, length, 0x101d1f, 0, 0.06, 0, { material: black, cast: false });
    box(group, width - 0.12, 0.78, length - 0.16, 0x3e291e, 0, 0.51, 0, { material: walnut, cast: false });
    for (let i = 0; i < 8; i += 1) {
      const z = -5.45 + i * 1.56;
      [-1, 1].forEach((side) => {
        const x = side * (width / 2 - 0.065);
        box(group, 0.045, 0.68, 1.4, 0x5c402c, x, 0.52, z, { material: walnutLight, cast: false });
        box(group, 0.028, 0.56, 1.24, 0x452f21, side * (width / 2 - 0.038), 0.52, z, { material: walnut, cast: false });
        box(group, 0.06, 0.035, 0.34, 0xc49b55, side * (width / 2 - 0.01), 0.58, z + 0.38, { material: brass, cast: false });
      });
    }
    // Marble worktop and brass edge.
    box(group, width + 0.12, 0.04, length + 0.12, 0xb8b0a0, 0, counterY - 0.02, 0, { material: stoneDark, cast: false });
    box(group, width + 0.18, 0.055, length + 0.2, 0xffffff, 0, counterY + 0.01, 0, { material: stone, cast: false });
    box(group, width + 0.22, 0.028, 0.07, 0xc49b55, 0, counterY + 0.055, length / 2 + 0.06, { material: brass, cast: false });
    box(group, width + 0.22, 0.028, 0.07, 0xc49b55, 0, counterY + 0.055, -length / 2 - 0.06, { material: brass, cast: false });
    box(group, 0.06, 0.028, length + 0.2, 0xc49b55, width / 2 + 0.08, counterY + 0.055, 0, { material: brass, cast: false });
    box(group, 0.06, 0.028, length + 0.2, 0xc49b55, -width / 2 - 0.08, counterY + 0.055, 0, { material: brass, cast: false });
    [-1, 1].forEach((side) => box(group, 0.05, 0.9, length + 0.18, 0xb8b0a0, side * (width / 2 + 0.04), 0.47, 0, { material: stoneDark, cast: false }));

    // Tall beverage rack at the left end: open shelves full of cans and bottles.
    const rackX = 0;
    const rackZ = -5.25;
    box(group, 1.34, 0.08, 0.62, 0x2c3e3d, rackX, 0.2, rackZ, { material: steel, cast: false });
    [-0.6, 0.6].forEach((x) => box(group, 0.055, 2.0, 0.055, 0xc49b55, rackX + x, 1.1, rackZ, { material: brass }));
    [0.42, 0.88, 1.34, 1.8].forEach((y, level) => {
      box(group, 1.24, 0.04, 0.56, 0x8d6945, rackX, y, rackZ, { material: walnutLight, cast: false });
      for (let i = 0; i < 7; i += 1) {
        const x = -0.5 + i * 0.17;
        if ((i + level) % 3 === 0) {
          cylinder(group, 0.055, 0.055, 0.2, 8, 0x8fd7e5, rackX + x, y + 0.13, rackZ + 0.03, 0, 0, { material: blue, cast: false });
        } else {
          cylinder(group, 0.048, 0.05, 0.17, 8, i % 2 ? 0xb74335 : 0xd7a646, rackX + x, y + 0.11, rackZ + 0.03, 0, 0, { material: material(i % 2 ? 0xb74335 : 0xd7a646, { roughness: 0.5, metalness: 0.2 }), cast: false });
          box(group, 0.05, 0.015, 0.05, 0xd9d3c1, rackX + x, y + 0.2, rackZ + 0.03, { cast: false });
        }
      }
    });
    // Tall glass-door refrigerator at the right end.
    const fridgeZ = 5.22;
    box(group, 1.28, 2.0, 0.78, 0x24383b, 0, 1.15, fridgeZ, { material: black });
    box(group, 1.16, 1.86, 0.02, 0x18383e, 0, 1.15, fridgeZ + 0.41, { material: glass, cast: false });
    box(group, 1.08, 0.035, 0.05, 0xc49b55, 0, 1.18, fridgeZ + 0.44, { material: brass, cast: false });
    [0.55, 0.95, 1.35, 1.75].forEach((y) => {
      box(group, 1.02, 0.025, 0.62, 0x778b84, 0, y, fridgeZ + 0.08, { material: steel, cast: false });
      for (let i = 0; i < 5; i += 1) cylinder(group, 0.045, 0.045, 0.15, 8, i % 2 ? 0x405f58 : 0x9c5e3c, -0.36 + i * 0.18, y + 0.09, fridgeZ + 0.08, 0, 0, { material: steel, cast: false });
    });
    box(group, 1.1, 0.045, 0.05, 0xffd49a, 0, 2.04, fridgeZ + 0.33, { material: warm, cast: false });

    // Water dispenser, coffee station and disposable tableware rack.
    box(group, 0.58, 0.98, 0.5, 0x5f6e69, -0.32, counterY + 0.51, -3.65, { material: steel });
    cylinder(group, 0.17, 0.14, 0.24, 12, 0x8bd9e5, -0.32, counterY + 1.08, -3.65, 0, 0, { material: blue });
    box(group, 0.12, 0.12, 0.03, 0x263638, -0.15, counterY + 0.56, -3.38, { material: black, cast: false });
    box(group, 0.12, 0.12, 0.03, 0xd9d3c1, -0.15, counterY + 0.36, -3.38, { material: steel, cast: false });

    // Commercial coffee machine with two groups, steam wand and cup warmer.
    box(group, 0.74, 0.6, 0.68, 0x1d2b2e, -0.18, counterY + 0.36, -2.12, { material: black });
    box(group, 0.62, 0.08, 0.58, 0xc49b55, -0.18, counterY + 0.7, -2.12, { material: brass, cast: false });
    [-0.18, 0.18].forEach((x) => {
      cylinder(group, 0.055, 0.055, 0.2, 10, 0x9ba8a2, x - 0.18, counterY + 0.35, -1.8, 0, 0, { material: steel });
      box(group, 0.13, 0.045, 0.2, 0x6e4c34, x - 0.18, counterY + 0.21, -1.8, { material: walnutLight, cast: false });
    });
    cylinder(group, 0.02, 0.02, 0.26, 6, 0xc49b55, 0.2, counterY + 0.42, -1.8, 0, 0, { material: brass, cast: false });
    box(group, 0.4, 0.3, 0.34, 0x273537, 0.35, counterY + 0.19, -2.48, { material: black });
    cylinder(group, 0.1, 0.1, 0.16, 10, 0xd8d2c1, 0.35, counterY + 0.38, -2.48, 0, 0, { material: stone });

    // Disposable tableware organizer: cups, lids, napkins, cutlery.
    box(group, 0.9, 0.06, 0.54, 0x684b34, -0.2, counterY + 0.09, -0.65, { material: walnutLight, cast: false });
    [-0.35, 0, 0.35].forEach((x) => {
      box(group, 0.02, 0.38, 0.48, 0xc49b55, x - 0.2, counterY + 0.27, -0.65, { material: brass, cast: false });
    });
    for (let i = 0; i < 3; i += 1) {
      for (let j = 0; j < 3; j += 1) {
        cylinder(group, 0.055, 0.055, 0.1, 8, 0xeee9dc, -0.44 + j * 0.24, counterY + 0.17 + i * 0.03, -0.65 + i * 0.12, 0, 0, { material: stone, cast: false });
      }
      box(group, 0.24, 0.1, 0.4, 0xe5dfd1, 0.1, counterY + 0.17, -0.65, { material: stone, cast: false });
    }
    box(group, 0.4, 0.18, 0.35, 0x53615d, 0.28, counterY + 0.2, -0.65, { material: steel });

    // Microwave and built-in oven.
    box(group, 0.9, 0.44, 0.56, 0x1d292c, -0.2, counterY + 0.3, 0.72, { material: black });
    box(group, 0.63, 0.27, 0.022, 0x061416, -0.32, counterY + 0.3, 1.0, { material: glass, cast: false });
    box(group, 0.15, 0.045, 0.025, 0xc49b55, 0.2, counterY + 0.3, 1.0, { material: brass, cast: false });
    // Oven is built into the right cabinet face.
    box(group, 0.035, 0.5, 0.78, 0x293739, width / 2 + 0.005, 0.55, 1.85, { material: black });
    box(group, 0.015, 0.3, 0.66, 0x071517, width / 2 + 0.025, 0.55, 1.85, { material: glass, cast: false });
    box(group, 0.035, 0.025, 0.58, 0xc49b55, width / 2 + 0.03, 0.72, 1.85, { material: brass, cast: false });

    // Sink and bridge faucet.
    box(group, 0.94, 0.028, 1.2, 0x5e6e6d, 0, counterY + 0.075, 2.72, { material: steel, cast: false });
    box(group, 0.8, 0.018, 1.02, 0x213637, 0, counterY + 0.088, 2.72, { material: black, cast: false });
    cylinder(group, 0.035, 0.035, 0.56, 10, 0xc49b55, 0, counterY + 0.34, 3.48, 0, 0, { material: brass });
    const faucetArc = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.028, 8, 20, Math.PI), brass);
    faucetArc.rotation.x = Math.PI / 2;
    faucetArc.rotation.z = Math.PI / 2;
    faucetArc.position.set(0, counterY + 0.53, 3.39);
    group.add(faucetArc);

    // Can/bottle beverage organizer near the sink.
    box(group, 0.74, 0.06, 1.3, 0x293b3b, 0.3, counterY + 0.1, 4.1, { material: steel, cast: false });
    for (let row = 0; row < 3; row += 1) {
      for (let i = 0; i < 4; i += 1) {
        cylinder(group, 0.05, 0.05, 0.17, 8, i % 2 ? 0xa94739 : 0x5a8a9b, 0.03 + i * 0.16, counterY + 0.22, 3.62 + row * 0.34, 0, 0, { material: steel, cast: false });
      }
    }
    // Three warm pendants.
    [-3.9, 0, 3.9].forEach((z) => {
      cylinder(group, 0.012, 0.012, 0.72, 6, 0xc49b55, 0, 1.34, z, 0, 0, { material: brass, cast: false });
      cylinder(group, 0.09, 0.24, 0.22, 14, 0x3b2c25, 0, 1.74, z, 0, 0, { material: walnut, cast: false });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), warm);
      bulb.position.set(0, 1.61, z);
      group.add(bulb);
    });
    return group;
  }

  function buildContainerObject(obj) {
    const widthCells = containerWidthCells(obj);
    const depthCells = containerDepthCells(obj);
    const length = widthCells * CELL - 0.18;
    const depth = depthCells * CELL - 0.36;
    const height = 2.55;
    const cells = objectFootprint(obj);
    const centers = cells.map((cell) => cellCenter(cell.col, cell.row));
    const cx = centers.reduce((sum, point) => sum + point.x, 0) / Math.max(1, centers.length);
    const cz = centers.reduce((sum, point) => sum + point.z, 0) / Math.max(1, centers.length);
    const group = new THREE.Group();
    group.position.set(cx, 0.018, cz);
    group.rotation.y = normaliseRotation(obj.rotation);
    contactShadow(group, length + 0.45, depth + 0.32, 0.45);

    const shell = material(0x35636a, { roughness: 0.72, metalness: 0.16 });
    const shellDark = material(0x254b50, { roughness: 0.76, metalness: 0.14 });
    const trim = material(0xd8a044, { roughness: 0.58, metalness: 0.08 });
    const deck = material(0x293d3e, { roughness: 0.82, metalness: 0.12 });
    const interior = material(0x6e8377, { roughness: 0.86 });
    if (!CONTAINER_GLASS_MATERIAL) {
      CONTAINER_GLASS_MATERIAL = new THREE.MeshStandardMaterial({
        color: 0xb8dce0,
        transparent: true,
        opacity: 0.16,
        roughness: 0.08,
        metalness: 0.1,
        side: THREE.DoubleSide,
        depthWrite: false
      });
    }
    const glass = CONTAINER_GLASS_MATERIAL;
    const labelMat = getContainerCargoLabel();

    // Skids and deck.
    [-0.38, 0, 0.38].forEach((z) => {
      box(group, length, 0.075, 0.16, 0x263a3b, 0, 0.05, z * depth, { material: shellDark });
    });
    box(group, length - 0.1, 0.11, depth - 0.06, 0x293d3e, 0, 0.14, 0, { material: deck });
    // Interior ribbed floor strips.
    for (let i = 0; i < 8; i += 1) {
      box(group, length - 0.28, 0.012, 0.07, 0x5d7b72, 0, 0.202, -depth / 2 + 0.3 + i * (depth - 0.6) / 7, {
        material: interior,
        cast: false
      });
    }

    // Closed end and side walls, stopping at the cut/open end.
    box(group, 0.09, height, depth, 0x2c555b, -length / 2, height / 2 + 0.12, 0, { material: shell });
    [-1, 1].forEach((side) => {
      box(group, length, height, 0.09, 0x35636a, 0, height / 2 + 0.12, side * depth / 2, { material: shell });
      // Corrugated ribs read clearly from the side.
      for (let i = 0; i < Math.floor(length / 0.34); i += 1) {
        const x = -length / 2 + 0.18 + i * 0.34;
        box(group, 0.035, height - 0.12, 0.035, 0x274c51, x, height / 2 + 0.12, side * (depth / 2 + 0.055), {
          material: shellDark,
          cast: false
        });
      }
      box(group, length, 0.11, 0.055, 0x1f4146, 0, 0.22, side * (depth / 2 + 0.055), { material: shellDark, cast: false });
      box(group, length, 0.13, 0.06, 0x1f4146, 0, height + 0.12, side * (depth / 2 + 0.055), { material: shellDark, cast: false });
    });

    // Cut-end frame and safety rails.
    [-1, 1].forEach((side) => {
      box(group, 0.14, height + 0.05, 0.14, 0x24474b, length / 2, height / 2 + 0.12, side * (depth / 2 - 0.02), { material: trim });
      box(group, 0.14, 0.1, depth, 0x24474b, length / 2, 0.24, 0, { material: shellDark });
    });
    box(group, 0.14, 0.1, depth, 0x24474b, length / 2, height + 0.12, 0, { material: shellDark });
    box(group, 0.2, 0.18, 0.2, 0xd8a044, length / 2 - 0.03, 0.3, depth / 2 - 0.18, { material: trim, cast: false });
    box(group, 0.2, 0.18, 0.2, 0xd8a044, length / 2 - 0.03, 0.3, -depth / 2 + 0.18, { material: trim, cast: false });

    // Transparent top with exposed frame bows.
    box(group, length, 0.055, 0.075, 0x24474b, 0, height + 0.16, depth / 2, { material: shellDark });
    box(group, length, 0.055, 0.075, 0x24474b, 0, height + 0.16, -depth / 2, { material: shellDark });
    [0, 1, 2, 3].forEach((i) => {
      const x = -length / 2 + 0.24 + i * (length - 0.48) / 3;
      box(group, 0.055, 0.045, depth - 0.08, 0x385b5c, x, height + 0.16, 0, { material: shellDark, cast: false });
    });
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(length - 0.18, depth - 0.16), glass);
    roof.rotation.x = -Math.PI / 2;
    roof.position.set(0, height + 0.135, 0);
    roof.renderOrder = 3;
    group.add(roof);

    // Interior cargo: palletised cartons, a wooden crate and two drums.
    const cargoFloor = 0.22;
    const palletX = -length * 0.22;
    box(group, 1.0, 0.065, 0.9, 0x7d5737, palletX, cargoFloor + 0.03, -depth * 0.12, { material: material(0x9a7047, { roughness: 0.9 }) });
    for (let i = 0; i < 4; i += 1) {
      box(group, 0.92, 0.045, 0.075, 0x5e4028, palletX, cargoFloor + 0.075, -depth * 0.12 - 0.36 + i * 0.24, { cast: false });
    }
    const cartonSpecs = [
      [palletX - 0.27, cargoFloor + 0.36, -depth * 0.25, 0.46, 0.52, 0.48, 0xb88a5d],
      [palletX + 0.27, cargoFloor + 0.36, -depth * 0.25, 0.46, 0.52, 0.48, 0xc69868],
      [palletX - 0.27, cargoFloor + 0.86, -depth * 0.25, 0.46, 0.46, 0.48, 0xc69763],
      [palletX + 0.27, cargoFloor + 0.86, -depth * 0.25, 0.46, 0.46, 0.48, 0xb78253]
    ];
    cartonSpecs.forEach(([x, y, z, w, h, d, color], index) => {
      box(group, w, h, d, color, x, y, z, { material: material(color, { roughness: 0.94 }) });
      if (index < 2) {
        plane(group, Math.min(0.34, w - 0.08), Math.min(0.2, h - 0.1), labelMat, x, y, z + d / 2 + 0.003, 0, 0);
      } else {
        box(group, w * 0.72, 0.012, 0.07, 0xd8c29a, x, y - h / 2 + 0.08, z + d / 2 + 0.008, { cast: false });
      }
    });

    // Wooden crate on the right, with exposed slats.
    const crateX = length * 0.24;
    const crateZ = -depth * 0.18;
    box(group, 1.06, 0.82, 0.82, 0x8f6845, crateX, cargoFloor + 0.43, crateZ, { material: material(0x8f6845, { roughness: 0.92 }) });
    [-0.32, 0, 0.32].forEach((x) => {
      box(group, 0.055, 0.84, 0.86, 0x5d422c, crateX + x, cargoFloor + 0.43, crateZ, { cast: false });
    });
    box(group, 0.34, 0.2, 0.02, 0xe5d6b9, crateX, cargoFloor + 0.7, crateZ + 0.416, { cast: false });

    // Two separated steel drums and a stack of smaller blue cartons near the opening.
    [-length * 0.32, -length * 0.12].forEach((x, index) => {
      cylinder(group, 0.28, 0.28, 0.76, 12, index ? 0x6b8f9e : 0x8d5c4c, x, cargoFloor + 0.4, depth * 0.24);
      cylinder(group, 0.255, 0.255, 0.02, 12, 0x2d4447, x, cargoFloor + 0.775, depth * 0.24);
    });
    const frontX = length / 2 - 0.68;
    [[frontX - 0.35, 0.3, 0.46], [frontX + 0.35, 0.42, 0.42]].forEach(([x, z, h], index) => {
      box(group, 0.6, h, 0.52, index ? 0x6f9aa2 : 0xb78b5e, x, cargoFloor + h / 2, z, { material: material(index ? 0x6f9aa2 : 0xb78b5e, { roughness: 0.9 }) });
      box(group, 0.26, 0.012, 0.03, 0xe7d5b6, x, cargoFloor + h - 0.08, z + 0.27, { cast: false });
    });

    // A small pallet jack at the opening sells the "unloading" moment.
    const jackX = length / 2 - 0.3;
    const jackZ = -depth * 0.28;
    box(group, 0.09, 0.04, 0.75, 0xe2b649, jackX, cargoFloor + 0.08, jackZ, { material: trim, cast: false });
    box(group, 0.33, 0.055, 0.2, 0x2a3c3d, jackX, cargoFloor + 0.13, jackZ - 0.32, { material: shellDark, cast: false });
    box(group, 0.06, 0.7, 0.06, 0x66736d, jackX, cargoFloor + 0.5, jackZ - 0.42, { material: shellDark, cast: false });
    box(group, 0.35, 0.04, 0.08, 0xe2b649, jackX, cargoFloor + 0.86, jackZ - 0.42, { material: trim, cast: false });

    // Cut-end safety trim and side identification plates.
    box(group, 0.05, 0.045, depth - 0.24, 0xd8a044, length / 2 - 0.02, height + 0.03, 0, { material: trim, cast: false });
    const signGeo = new THREE.PlaneGeometry(2.55, 0.58);
    const signA = new THREE.Mesh(signGeo, getContainerSignMaterial());
    signA.position.set(-0.2, 1.58, depth / 2 + 0.052);
    group.add(signA);
    const signB = new THREE.Mesh(signGeo, getContainerSignMaterial());
    signB.position.set(-0.2, 1.58, -depth / 2 - 0.052);
    signB.rotation.y = Math.PI;
    group.add(signB);

    return group;
  }

  function buildSmallShelfObject(obj) {
    const group = new THREE.Group();
    const lengthWorld = obj.length * CELL;
    const centerCol = obj.orient === "v" ? obj.col : obj.col + (obj.length - 1) / 2;
    const centerRow = obj.orient === "v" ? obj.row + (obj.length - 1) / 2 : obj.row;
    const center = cellCenter(centerCol, centerRow);
    group.position.set(center.x, 0.018, center.z);
    group.rotation.y = obj.orient === "v" ? Math.PI / 2 : 0;
    contactShadow(group, lengthWorld + 0.15, CELL * 0.95, 0.4);

    const frame = material(0x224a73, { roughness: 0.72, metalness: 0.14 });
    const shelf = material(0xa65f24, { roughness: 0.82, metalness: 0.03 });
    const accent = material(0xb56a26, { roughness: 0.7, metalness: 0.04 });
    const levelYs = [0.15, 0.6, 1.05, 1.5];
    const topY = 2.0;
    const depth = CELL * 0.82;
    // Four corner posts.
    [-lengthWorld / 2 + 0.07, lengthWorld / 2 - 0.07].forEach((x) => {
      [-depth / 2, depth / 2].forEach((z) => {
        box(group, 0.085, topY, 0.085, 0x224a73, x, topY / 2, z, { material: frame });
      });
    });
    // Intermediate uprights at cell divisions.
    for (let i = 1; i < obj.length; i += 1) {
      const x = -lengthWorld / 2 + i * CELL;
      [-1, 1].forEach((side) => {
        box(group, 0.055, topY, 0.055, 0x224a73, x, topY / 2, side * depth / 2, { material: frame });
      });
    }
    levelYs.forEach((levelY) => {
      box(group, lengthWorld - 0.04, 0.06, depth, 0xa65f24, 0, levelY, 0, { material: shelf });
      box(group, lengthWorld - 0.1, 0.035, 0.055, 0xb56a26, 0, levelY + 0.036, depth / 2 + 0.03, { material: accent, cast: false });
      box(group, lengthWorld - 0.1, 0.035, 0.055, 0xb56a26, 0, levelY + 0.036, -depth / 2 - 0.03, { material: accent, cast: false });
    });
    // Open top so the four levels and single-box goods remain readable from
    // the plan/editor view as well as from the side.

    // Each 1-cell bay has 16 independently editable single-box positions:
    // four levels x two sides x two boxes side by side.
    if (!Array.isArray(obj.slots)) refreshObjectSlots(obj);
    const boxColors = [0xb8875c, 0xc69b6b, 0xae7c4e, 0xd0a273];
    const bw = 0.57;
    const pairGap = 0.055;
    const boxD = 0.46;
    const shelfMatrix = new THREE.Matrix4().makeRotationY(group.rotation.y);
    shelfMatrix.setPosition(group.position.x, group.position.y, group.position.z);
    (obj.slots || []).forEach((slot) => {
      if (!shelfSlotOccupied(slot)) return;
      // A vertical shelf is rotated +90 degrees: local +X becomes the high row.
      // Reverse the local bay slot so bay 0 stays at the top row, matching the
      // floor-cell mapping and the unit panel.
      const localBay = obj.orient === "v" ? obj.length - 1 - slot.bay : slot.bay;
      const bayX = -lengthWorld / 2 + CELL * (localBay + 0.5);
      const x = bayX + (slot.column === 0 ? -1 : 1) * (bw / 2 + pairGap / 2);
      const z = slot.side * 0.37;
      const yBase = levelYs[slot.level] + 0.05;
      const bh = clamp(Number(slot.height) || 0.26, SHELF_SLOT_HEIGHT.min, SHELF_SLOT_HEIGHT.max);
      const seed = hashString(slot.id);
      const color = boxColors[seed % boxColors.length];
      const key = color + ":" + slot.side;
      if (!shelfBoxBatches.has(key)) shelfBoxBatches.set(key, { color, side: slot.side, matrices: [] });
      const local = new THREE.Matrix4().compose(
        new THREE.Vector3(x, yBase + bh / 2, z),
        new THREE.Quaternion(),
        new THREE.Vector3(bw, bh, boxD)
      );
      shelfBoxBatches.get(key).matrices.push(shelfMatrix.clone().multiply(local));
    });

    // Per-bay invisible proxies. In operation view each 1×1 shelf bay is one
    // selectable unit; in the editor the same proxy still selects the shelf.
    const proxyGeometry = new THREE.BoxGeometry(CELL * 0.98, topY, depth * 0.99);
    const proxyMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    for (let bay = 0; bay < obj.length; bay += 1) {
      const proxy = new THREE.Mesh(proxyGeometry, proxyMaterial);
      const localBay = obj.orient === "v" ? obj.length - 1 - bay : bay;
      proxy.position.set(-lengthWorld / 2 + CELL * (localBay + 0.5), topY / 2, 0);
      proxy.visible = false;
      proxy.castShadow = false;
      proxy.receiveShadow = false;
      proxy.userData.shelfProxy = true;
      proxy.userData.shelfId = obj.id;
      proxy.userData.shelfBay = bay;
      group.add(proxy);
    }
    return group;
  }

  function getBigRackPlateMaterial(widthCells) {
    const key = widthCells === 1 ? 1 : 2;
    if (!BIG_RACK_PLATE_MATERIALS.has(key)) {
      const plateTex = canvasTexture(256, 96, (ctx, w, h) => {
        ctx.fillStyle = "#13272a";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#c99e4c";
        ctx.lineWidth = 3;
        ctx.strokeRect(3, 3, w - 6, h - 6);
        ctx.fillStyle = "#e8d5a8";
        ctx.font = '700 22px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("BIG RACK", 15, 34);
        ctx.fillStyle = "#89b5ad";
        ctx.font = "17px " + TAG_FONT;
        ctx.fillText(key === 1 ? "单面双层 · 宽1托 · 总高5m" : "双面双层 · 层高2.5m · 总高5m", 16, 61);
        ctx.fillStyle = "#c99e4c";
        ctx.font = '11px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText("OZM RACK · LIVE LOCATION READ", 16, 81);
      });
      BIG_RACK_PLATE_MATERIALS.set(key, new THREE.MeshBasicMaterial({ map: plateTex }));
    }
    return BIG_RACK_PLATE_MATERIALS.get(key);
  }

  function getRackSideLogoMaterial(texture) {
    if (!texture) return null;
    if (!RACK_SIDE_LOGO_MATERIALS.has(texture.uuid)) {
      RACK_SIDE_LOGO_MATERIALS.set(texture.uuid, new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
    }
    return RACK_SIDE_LOGO_MATERIALS.get(texture.uuid);
  }

  function buildBigRackObject(obj) {
    const group = new THREE.Group();
    const lengthWorld = obj.length * CELL;
    const widthCells = rackWidthCells(obj);
    const depth = CELL * widthCells;
    const lineCoord = (index, count) => -((count * CELL) / 2) + index * CELL;
    if (obj.orient === "h") {
      group.position.set(
        lineCoord(obj.start, layout.cols) + lengthWorld / 2,
        0.018,
        lineCoord(obj.line, layout.rows) + (widthCells === 1 ? CELL / 2 : 0)
      );
    } else {
      group.position.set(
        lineCoord(obj.line, layout.cols) + (widthCells === 1 ? CELL / 2 : 0),
        0.018,
        lineCoord(obj.start, layout.rows) + lengthWorld / 2
      );
      group.rotation.y = Math.PI / 2;
    }

    const frame = material(0x224a73, { roughness: 0.7, metalness: 0.16 });
    const beam = material(0xb56a26, { roughness: 0.66, metalness: 0.06 });
    const cap = material(0xffd06b, { roughness: 0.55, emissive: 0x4b320c, emissiveIntensity: 0.15 });
    const deck = material(0x5c5444, { roughness: 0.86 });
    const levelHeight = 2.5;
    const height = levelHeight * 2;
    const deckY = levelHeight;
    const deckThickness = 0.1;
    const postZ = depth / 2 - 0.08;
    const postSize = 0.09;

    // Minimum structural module is 1 × 2 cells. Four corner uprights serve
    // one 1×2 module; neighbouring modules share the end frame. Uprights are
    // therefore placed every two cells, never at every single bay or on the
    // centre line of a double-sided rack.
    const postXs = [];
    for (let i = 0; i < obj.length; i += 2) postXs.push(i);
    postXs.push(obj.length);
    const postRows = [-postZ, postZ];
    postXs.forEach((bayIndex) => {
      const x = -lengthWorld / 2 + bayIndex * CELL;
      postRows.forEach((z) => {
        box(group, postSize, height, postSize, 0x224a73, x, height / 2, z, { material: frame });
        box(group, 0.12, 0.06, 0.12, 0xffd06b, x, height - 0.012, z, { material: cap, cast: false });
        box(group, 0.17, 0.08, 0.17, 0x223537, x, 0.04, z, { cast: false });
      });
    });

    // Full upper deck spans both pallet rows. There is deliberately no lower
    // deck/beam and no top beam.
    box(group, lengthWorld - 0.06, deckThickness, depth - 0.12, 0x5c5444, 0, deckY, 0, {
      material: deck,
      receive: true
    });
    box(group, lengthWorld, 0.12, 0.08, 0xb56a26, 0, deckY - 0.055, -postZ + 0.03, { material: beam, cast: false });
    box(group, lengthWorld, 0.12, 0.08, 0xb56a26, 0, deckY - 0.055, postZ - 0.03, { material: beam, cast: false });
    // A central spine is only meaningful on a two-deep double-sided rack.
    if (widthCells === 2) box(group, lengthWorld - 0.1, 0.1, 0.1, 0x2d4443, 0, deckY - 0.07, 0, { cast: false });

    // Rack plate on the front face of the upper deck.
    const plate = plane(group, 1.5, 0.56, getBigRackPlateMaterial(widthCells), lengthWorld / 2 - 0.82, deckY + 0.55, postZ + 0.07, 0, 0);
    plate.userData.noPick = true;

    // Dark OZM identity panels on both upper-level end faces of a two-deep
    // rack. Width is the clear span between the two corner posts; the top edge
    // is level with the rack top. The sign texture and logo mark keep their
    // native aspect ratio (no stretching).
    if (widthCells === 2) {
      const logoTex = getRackSideLogoTexture();
      const signW = depth - 0.25;
      const signH = levelHeight;
      const signY = deckY + signH / 2;
      [-1, 1].forEach((side) => {
        const x = side * (lengthWorld / 2 + 0.035);
        box(group, 0.07, signH, signW, 0x071b20, x, signY, 0, { material: material(0x071b20, { roughness: 0.8 }), cast: false });
        if (!logoTex) return;
        const signMat = getRackSideLogoMaterial(logoTex);
        // Face both the outside and inside of the mounted panel so a blank
        // backing board is never visible when looking along the rack.
        [-0.072, 0.072].forEach((offset) => {
          const face = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), signMat);
          face.rotation.y = (side > 0 ? 1 : -1) * (offset > 0 ? Math.PI / 2 : -Math.PI / 2);
          face.position.set(x + side * offset, signY, 0);
          face.userData.noPick = true;
          group.add(face);
        });
      });
    }
    return group;
  }

  function shouldUseInstancedCargo() {
    let layers = 0;
    for (let i = 0; i < layout.objects.length; i += 1) {
      const obj = layout.objects[i];
      if (obj.kind !== "cargo") continue;
      layers += obj.layers.length;
      if (layers > 120) return true;
    }
    return false;
  }

  function cargoLayerBase(cargo, layerIndex) {
    const offset = layerOffset(cargo, layerIndex);
    if (cargo.rackId) {
      const rack = getRackForCargo(cargo);
      const slot = getRackSlotForCargo(cargo);
      const placement = rack && slot ? rackSlotWorldPlacement(rack, slot) : null;
      if (placement) {
        return {
          x: placement.x,
          y: placement.y + offset,
          z: placement.z,
          rotation: placement.rotation,
          onRack: true
        };
      }
    }
    const center = cellCenter(cargo.col, cargo.row);
    return {
      x: center.x,
      y: 0.018 + offset,
      z: center.z,
      rotation: normaliseRotation(cargo.rotation),
      onRack: false
    };
  }

  function clearInstancedCargoVisuals() {
    if (cargoInstanceRoot) {
      cargoRoot.remove(cargoInstanceRoot);
      cargoInstanceRoot.traverse((node) => {
        if (node.geometry) node.geometry.dispose();
      });
      cargoInstanceRoot = null;
    }
    cargoPickProxies.forEach((proxy) => {
      proxy.matrixAutoUpdate = true;
      proxy.matrixWorld.identity();
    });
    cargoPickProxies = [];
    cargoInteractive = cargoInteractive.filter((obj) => !obj.userData.cargoProxy);
    editorPickables = editorPickables.filter((obj) => !obj.userData.cargoProxy);
  }

  function renderShelfBoxInstances() {
    if (!shelfBoxBatches.size) return;
    shelfBoxInstanceRoot = new THREE.Group();
    shelfBoxInstanceRoot.name = "shelf-box-instances";
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    shelfBoxBatches.forEach((batch) => {
      if (!batch.matrices.length) return;
      const mesh = new THREE.InstancedMesh(
        geometry,
        getShelfBoxMaterialSet(batch.color, batch.side),
        batch.matrices.length
      );
      batch.matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      shelfBoxInstanceRoot.add(mesh);
    });
    objectRoot.add(shelfBoxInstanceRoot);
  }

  function renderInstancedCargo() {
    cargoRenderMode = "instanced";
    cargoInstanceRoot = new THREE.Group();
    cargoInstanceRoot.name = "cargo-instances";
    cargoRoot.add(cargoInstanceRoot);

    if (!cargoProxyGeometry) {
      cargoProxyGeometry = new THREE.BoxGeometry(1, 1, 1);
      cargoProxyMaterial = new THREE.MeshBasicMaterial({ visible: false });
    }
    const dummy = new THREE.Object3D();
    const boxW = 0.54;
    const gap = 0.025;
    const offsets = [
      [-boxW / 2 - gap / 2, -boxW / 2 - gap / 2],
      [boxW / 2 + gap / 2, -boxW / 2 - gap / 2],
      [-boxW / 2 - gap / 2, boxW / 2 + gap / 2],
      [boxW / 2 + gap / 2, boxW / 2 + gap / 2]
    ];
    const cartonBatches = new Map();
    const palletFootMatrices = [];
    const palletSlatMatrices = [];
    const strapMatrices = [];
    const tabMatricesByType = new Map();
    const shadowMatrices = [];

    layout.objects.forEach((cargo) => {
      if (cargo.kind !== "cargo" || !cargo.layers.length) return;
      cargo.layers.forEach((layer, layerIndex) => {
        const base = cargoLayerBase(cargo, layerIndex);
        const tiers = palletTierCount(layer.height);
        const tierHeight = layer.height / tiers;
        const boxH = Math.max(0.12, tierHeight - 0.012);
        const variant = hashString(layer.id) % 3;
        const cargoType = cargoVariantFor(cargo, layer);
        const batchKey = layer.height.toFixed(2) + "|" + cargoType + ":" + variant + "|" + tiers;
        let batch = cartonBatches.get(batchKey);
        if (!batch) {
          batch = { type: cargoType, skin: variant, tiers, boxH, matrices: [] };
          cartonBatches.set(batchKey, batch);
        }
        const cos = Math.cos(base.rotation);
        const sin = Math.sin(base.rotation);
        for (let tier = 0; tier < tiers; tier += 1) {
          const tierY = base.y + 0.21 + tier * tierHeight + boxH / 2;
          offsets.forEach(([ox, oz]) => {
            dummy.position.set(
              base.x + ox * cos + oz * sin,
              tierY,
              base.z - ox * sin + oz * cos
            );
            dummy.rotation.set(0, base.rotation, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            batch.matrices.push(dummy.matrix.clone());
          });
        }
        const pushPart = (target, lx, ly, lz, sx, sy, sz) => {
          dummy.position.set(
            base.x + lx * cos + lz * sin,
            base.y + ly,
            base.z - lx * sin + lz * cos
          );
          dummy.rotation.set(0, base.rotation, 0);
          dummy.scale.set(sx, sy, sz);
          dummy.updateMatrix();
          target.push(dummy.matrix.clone());
        };

        // Three blocks, five deck slats and side runners replace the former
        // flat slab so the instanced pallet reads as a real wooden pallet.
        [-0.48, 0, 0.48].forEach((lx) => pushPart(palletFootMatrices, lx, 0.045, 0, 0.16, 0.09, PALLET_W));
        for (let i = 0; i < 5; i += 1) {
          pushPart(palletSlatMatrices, 0, 0.135, -0.5 + i * 0.25, PALLET_W, 0.055, 0.18);
        }
        [-0.56, 0.56].forEach((lz) => pushPart(palletFootMatrices, 0, 0.066, lz, PALLET_W, 0.04, 0.065));

        // Vertical strapping plus the crossed top tape. The second top strip is
        // lifted 1.2 mm so the two coplanar faces cannot flicker.
        const strapH = Math.max(0.18, layer.height - 0.02);
        const strapY = 0.21 + strapH / 2;
        [-0.56, 0.56].forEach((lz) => pushPart(strapMatrices, 0, strapY, lz, 0.052, strapH, 0.018));
        [-0.56, 0.56].forEach((lx) => pushPart(strapMatrices, lx, strapY, 0, 0.018, strapH, 0.052));
        pushPart(strapMatrices, 0, 0.21 + layer.height + 0.006, 0, 0.075, 0.012, 1.06);
        pushPart(strapMatrices, 0, 0.21 + layer.height + 0.010, 0, 1.06, 0.012, 0.075);

        if (!tabMatricesByType.has(cargoType)) tabMatricesByType.set(cargoType, []);
        dummy.position.set(
          base.x + 0.28 * cos + 0.665 * sin,
          base.y + 0.21 + layer.height * 0.24,
          base.z - 0.28 * sin + 0.665 * cos
        );
        dummy.rotation.set(0, base.rotation, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tabMatricesByType.get(cargoType).push(dummy.matrix.clone());

        if (layerIndex === 0) {
          dummy.position.set(base.x, base.y + 0.014, base.z);
          dummy.rotation.set(-Math.PI / 2, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          shadowMatrices.push(dummy.matrix.clone());
        }

        // A simple invisible proxy per layer makes picking cheap; the
        // detailed model is only built for the drag ghost and default-size
        // warehouse views.
        const proxy = new THREE.Mesh(cargoProxyGeometry, cargoProxyMaterial);
        const proxyHeight = 0.21 + layer.height;
        proxy.position.set(base.x, base.y + 0.012 + proxyHeight / 2, base.z);
        proxy.rotation.y = base.rotation;
        proxy.scale.set(PALLET_W, proxyHeight, PALLET_W);
        proxy.updateMatrix();
        proxy.matrixAutoUpdate = false;
        proxy.matrixWorld.copy(proxy.matrix);
        proxy.userData = {
          cargoId: cargo.id,
          layerId: layer.id,
          layerIndex,
          objectId: cargo.id,
          objectKind: "cargo",
          cargoProxy: true
        };
        cargoPickProxies.push(proxy);
        cargoInteractive.push(proxy);
        editorPickables.push(proxy);
      });
    });

    cartonBatches.forEach((batch) => {
      if (!batch.matrices.length) return;
      const geometry = new THREE.BoxGeometry(boxW, batch.boxH, boxW);
      const mesh = new THREE.InstancedMesh(geometry, cargoMaterials(batch.type, batch.skin), batch.matrices.length);
      batch.matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      cargoInstanceRoot.add(mesh);
    });

    const addInstancedBoxes = (matrices, mat) => {
      if (!matrices.length) return;
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
      matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      cargoInstanceRoot.add(mesh);
    };
    addInstancedBoxes(palletFootMatrices, MATERIAL_CACHE.get("pallet-dark") || material(0x5f3f28));
    addInstancedBoxes(palletSlatMatrices, getPalletSlatMaterial());
    addInstancedBoxes(strapMatrices, material(0xe2d3ad, { roughness: 0.84 }));

    tabMatricesByType.forEach((matrices, type) => {
      if (!matrices.length) return;
      const geo = new THREE.PlaneGeometry(0.42, 0.14);
      const mesh = new THREE.InstancedMesh(geo, getCargoTabMaterial(type), matrices.length);
      matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
      cargoInstanceRoot.add(mesh);
    });

    if (shadowMatrices.length && TEXTURES.contact) {
      const shadowGeo = new THREE.PlaneGeometry(PALLET_W + 0.34, PALLET_W + 0.34);
      if (!INSTANCED_CARGO_SHADOW_MATERIAL) {
        INSTANCED_CARGO_SHADOW_MATERIAL = new THREE.MeshBasicMaterial({
          map: TEXTURES.contact,
          transparent: true,
          opacity: 0.46,
          depthWrite: false
        });
      }
      const shadowMat = INSTANCED_CARGO_SHADOW_MATERIAL;
      const shadowMesh = new THREE.InstancedMesh(shadowGeo, shadowMat, shadowMatrices.length);
      shadowMatrices.forEach((matrix, i) => shadowMesh.setMatrixAt(i, matrix));
      shadowMesh.instanceMatrix.needsUpdate = true;
      shadowMesh.renderOrder = 1;
      shadowMesh.frustumCulled = false;
      cargoInstanceRoot.add(shadowMesh);
    }
  }

  function refreshInstancedCargo() {
    clearInstancedCargoVisuals();
    if (shouldUseInstancedCargo()) {
      renderInstancedCargo();
      return;
    }
    cargoRenderMode = "detailed";
    renderAllObjects();
  }

  function createCargoGroup(cargo, options) {
    const opts = options || {};
    const group = new THREE.Group();
    const center = cellCenter(cargo.col, cargo.row);
    group.position.set(center.x, 0.018, center.z);
    group.rotation.y = normaliseRotation(cargo.rotation);
    let y = 0;
    cargo.layers.forEach((layer, index) => {
      const layerGroup = makeCargoLayerVisual(layer, index === 0, cargoVariantFor(cargo, layer));
      layerGroup.position.y = y;
      layerGroup.userData.layerId = layer.id;
      layerGroup.userData.layerIndex = index;
      layerGroup.userData.cargoId = cargo.id;
      layerGroup.traverse((obj) => {
        if (obj.isMesh || obj.isLineSegments) {
          obj.userData.cargoId = cargo.id;
          obj.userData.layerId = layer.id;
          obj.userData.layerIndex = index;
          obj.userData.objectId = cargo.id;
          obj.userData.objectKind = "cargo";
          if (obj.isLineSegments) obj.userData.noPick = true;
        }
      });
      group.add(layerGroup);
      y += layerUnitHeight(layer);
    });
    group.userData.cargoId = cargo.id;
    group.userData.objectId = cargo.id;
    group.userData.objectKind = "cargo";
    group.userData.layerCount = cargo.layers.length;
    return group;
  }

  function renderAllObjects() {
    markShadowDirty();
    clearRoot(objectRoot);
    clearRoot(cargoRoot);
    allObjectGroups.clear();
    cargoGroups.clear();
    cargoInteractive = [];
    editorPickables = [];
    cargoPickProxies = [];
    cargoInstanceRoot = null;
    shelfBoxBatches = new Map();
    shelfBoxInstanceRoot = null;
    cargoRenderMode = shouldUseInstancedCargo() ? "instanced" : "detailed";

    // Racks must exist before rack-mounted cargo is positioned in their local
    // slot coordinates, so build all non-cargo objects first.
    layout.objects.forEach((obj) => {
      if (obj.kind === "cargo") return;
      let group = null;
      if (obj.kind === "desk") group = buildDeskObject(obj);
      else if (obj.kind === "jack") group = buildJackObject(obj);
      else if (obj.kind === "restTable") group = buildRestTableObject(obj);
      else if (obj.kind === "stretchWrapper") group = buildStretchWrapperObject(obj);
      else if (obj.kind === "monitorRoom") group = buildMonitorRoomObject(obj);
      else if (obj.kind === "seedWall") group = buildSeedWallObject(obj);
      else if (obj.kind === "pantryCounter") group = buildPantryCounterObject(obj);
      else if (obj.kind === "consumable" || obj.kind === "gaylord") group = buildNewPalletModel(obj);
      else if (obj.kind === "container") group = buildContainerObject(obj);
      else if (obj.kind === "cabinet") group = buildCabinetObject(obj);
      else if (obj.kind === "smallShelf") group = buildSmallShelfObject(obj);
      else if (obj.kind === "bigRack") group = buildBigRackObject(obj);
      else if (obj.kind === "brand") group = buildBrandObject(obj);
      if (!group) return;
      group.userData.objectId = obj.id;
      group.userData.objectKind = obj.kind;
      if (obj.kind !== "stretchWrapper") mergeStaticGroupMeshes(group);
      group.traverse((node) => {
        if (node.isMesh || node.isLineSegments) {
          node.userData.objectId = obj.id;
          node.userData.objectKind = obj.kind;
          if (node.isLineSegments) node.userData.noPick = true;
        }
        if (node.isMesh && !node.userData.noPick) editorPickables.push(node);
      });
      objectRoot.add(group);
      allObjectGroups.set(obj.id, group);
    });

    renderShelfBoxInstances();

    if (cargoRenderMode === "instanced") {
      renderInstancedCargo();
      fitShadowCameraToContent();
      flushUnusedMergedGeometries();
      return;
    }

    layout.objects.forEach((obj) => {
      if (obj.kind !== "cargo" || !obj.layers.length) return;
      const group = createCargoGroup(obj);
      if (obj.rackId) {
        const rack = getRackForCargo(obj);
        const slot = getRackSlotForCargo(obj);
        const placement = rack && slot ? rackSlotWorldPlacement(rack, slot) : null;
        if (!placement) return;
        group.position.set(placement.x, placement.y, placement.z);
        group.rotation.y = placement.rotation;
      }
      cargoRoot.add(group);
      cargoGroups.set(obj.id, group);
      group.traverse((node) => {
        if (node.isMesh && !node.userData.noPick) {
          cargoInteractive.push(node);
          editorPickables.push(node);
        }
      });
      allObjectGroups.set(obj.id, group);
    });
    fitShadowCameraToContent();
    flushUnusedMergedGeometries();
  }

  // Convenience for targeted cargo rebuilds during selection/height edits.
  function rebuildCargo(cargoId) {
    if (cargoRenderMode === "instanced") {
      refreshInstancedCargo();
      return;
    }
    const cargo = getCargo(cargoId);
    const old = cargoGroups.get(cargoId);
    if (old) {
      cargoRoot.remove(old);
      old.traverse((node) => {
        if (node.geometry) node.geometry.dispose();
      });
      cargoGroups.delete(cargoId);
    }
    cargoInteractive = cargoInteractive.filter((mesh) => mesh.userData.cargoId !== cargoId);
    editorPickables = editorPickables.filter((mesh) => mesh.userData.cargoId !== cargoId);
    if (!cargo || !cargo.layers.length) return;
    const group = createCargoGroup(cargo);
    cargoRoot.add(group);
    cargoGroups.set(cargoId, group);
    group.traverse((node) => {
      if (node.isMesh && !node.userData.noPick) {
        cargoInteractive.push(node);
        editorPickables.push(node);
      }
    });
    allObjectGroups.set(cargoId, group);
  }

  // -------------------------------------------------------------------------
  // Selection visuals
  // -------------------------------------------------------------------------
  let operationTagCanvas = null;
  let operationTagTexture = null;
  let operationTagSprite = null;
  let opMarkerRoot = null;
  let editorMarkerRoot = null;
  let editorGhostRoot = null;
  let binTagRoot = null;
  let binTagSprite = null;
  let hoverMarker = null;
  let editorSelectionVisible = false;

  function setupMarkerRoots() {
    opMarkerRoot = new THREE.Group();
    editorMarkerRoot = new THREE.Group();
    editorGhostRoot = new THREE.Group();
    binTagRoot = new THREE.Group();
    binTagRoot.visible = false;
    markerRoot.add(opMarkerRoot, editorMarkerRoot, editorGhostRoot, binTagRoot);
    editorMarkerRoot.visible = false;
  }

  function lineBoxGeometry(width, height, depth) {
    const x = width / 2;
    const z = depth / 2;
    const points = [
      [-x, 0, -z], [x, 0, -z], [x, 0, -z], [x, 0, z],
      [x, 0, z], [-x, 0, z], [-x, 0, z], [-x, 0, -z],
      [-x, height, -z], [x, height, -z], [x, height, -z], [x, height, z],
      [x, height, z], [-x, height, z], [-x, height, z], [-x, height, -z],
      [-x, 0, -z], [-x, height, -z], [x, 0, -z], [x, height, -z],
      [x, 0, -z], [x, height, -z], [x, 0, z], [x, height, z],
      [-x, 0, z], [-x, height, z], [-x, 0, z], [-x, height, z]
    ].flat();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    return geo;
  }

  function createOperationTag() {
    if (!operationTagSprite) {
      operationTagCanvas = document.createElement("canvas");
      operationTagCanvas.width = 640;
      operationTagCanvas.height = 180;
      operationTagTexture = new THREE.CanvasTexture(operationTagCanvas);
      operationTagTexture.magFilter = THREE.LinearFilter;
      operationTagTexture.minFilter = THREE.LinearMipmapLinearFilter;
      operationTagTexture.generateMipmaps = true;
      operationTagTexture.encoding = THREE.sRGBEncoding;
      operationTagSprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: operationTagTexture,
        transparent: true,
        depthTest: false,
        depthWrite: false
      }));
      operationTagSprite.center.set(0.5, 0);
      operationTagSprite.scale.set(4.5, 1.27, 1);
      operationTagSprite.renderOrder = 30;
    }
    return operationTagSprite;
  }

  function fitTagText(ctx, text, maxWidth) {
    let value = String(text || "");
    if (ctx.measureText(value).width <= maxWidth) return value;
    while (value.length > 2 && ctx.measureText(value + "…").width > maxWidth) {
      value = value.slice(0, -1);
    }
    return value + "…";
  }

  function updateOperationTag(cargo) {
    createOperationTag();
    const entries = cargoSkuLocations(cargo);
    const w = 320;
    const rowH = 52;
    const h = Math.max(62, entries.length * rowH + 8);
    operationTagCanvas.width = w * 2;
    operationTagCanvas.height = h * 2;
    const ctx = operationTagCanvas.getContext("2d");
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = "rgba(5,15,18,0.95)";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#ffc857";
    ctx.fillRect(0, 0, w, 4);
    ctx.fillRect(0, h - 4, w, 4);
    ctx.fillRect(0, 0, 4, h);
    ctx.fillRect(w - 4, 0, 4, h);
    ctx.clearRect(0, 0, 10, 10);
    ctx.clearRect(w - 10, 0, 10, 10);
    entries.forEach((entry, index) => {
      const y = 8 + index * rowH;
      if (index > 0) {
        ctx.fillStyle = "rgba(255, 200, 87, 0.16)";
        ctx.fillRect(14, y - 4, w - 28, 1);
      }
      ctx.fillStyle = "#f3ead9";
      ctx.font = '700 23px ' + TAG_FONT;
      ctx.textBaseline = "middle";
      ctx.fillText(fitTagText(ctx, entry.sku, w - 32), 16, y + 17);
      ctx.fillStyle = "#9fe2ca";
      ctx.font = '600 13px ' + TAG_FONT;
      ctx.fillText(fitTagText(ctx, entry.location || "", w - 32), 16, y + 39);
    });
    operationTagTexture.needsUpdate = true;
    operationTagSprite.userData.tagAspect = h / w;
    updateOperationTagScale();
    return operationTagSprite;
  }

  function updateOperationTagScale() {
    if (!operationTagSprite || !operationTagSprite.parent || !renderer) return;
    const viewportH = Math.max(1, renderer.domElement.clientHeight || window.innerHeight);
    const frustumH = Math.max(1, camera.top - camera.bottom);
    const worldPerPixel = frustumH / (Math.max(0.25, camera.zoom || 1) * viewportH);
    const responsive = window.innerWidth <= 860 ? 0.78 : 1;
    const width = 280 * responsive * worldPerPixel;
    const aspect = operationTagSprite.userData.tagAspect || (1.27 / 4.5);
    operationTagSprite.scale.set(width, width * aspect, 1);
  }

  function updateOperationMarkers() {
    if (!opMarkerRoot) return;
    clearRoot(opMarkerRoot);
    const shelfUnit = getSelectedShelfUnit();
    const cargo = getSelectedCargo();
    const layer = getSelectedLayer();
    opMarkerRoot.visible = mode === "operation" && (!!shelfUnit || (!!cargo && !!layer));
    if (mode !== "operation") return;

    if (shelfUnit) {
      const cell = shelfBayCell(shelfUnit.shelf, shelfUnit.bay);
      if (!cell) return;
      const center = cellCenter(cell.col, cell.row);
      const fill = new THREE.Mesh(
        new THREE.PlaneGeometry(CELL * 0.92, CELL * 0.92),
        new THREE.MeshBasicMaterial({ color: 0x7de8bd, transparent: true, opacity: 0.10, depthWrite: false, side: THREE.DoubleSide })
      );
      fill.rotation.x = -Math.PI / 2;
      fill.position.set(center.x, 0.052, center.z);
      fill.renderOrder = 5;
      opMarkerRoot.add(fill);
      const outline = new THREE.LineSegments(
        lineBoxGeometry(CELL * 0.92, 1.98, CELL * 0.92),
        new THREE.LineBasicMaterial({ color: 0x8ff2c9, transparent: true, opacity: 0.88, depthTest: false, depthWrite: false })
      );
      outline.position.set(center.x, 0.025, center.z);
      outline.renderOrder = 26;
      opMarkerRoot.add(outline);
      return;
    }

    if (!cargo || !layer) return;
    const idx = cargo.layers.findIndex((entry) => entry.id === layer.id);
    const rack = getRackForCargo(cargo);
    const rackSlot = getRackSlotForCargo(cargo);
    const rackPlacement = rack && rackSlot ? rackSlotWorldPlacement(rack, rackSlot) : null;
    const center = rackPlacement ? { x: rackPlacement.x, z: rackPlacement.z } : cellCenter(cargo.col, cargo.row);
    const rackBaseY = rackPlacement ? rackPlacement.y : 0.018;
    const baseY = layerOffset(cargo, Math.max(0, idx)) + rackBaseY;
    // Match the wireframe to the actual visible load. Detailed pallets start
    // at the contact-shadow skin; instanced LOD pallets use a pallet base whose
    // bottom is at zero and a top carton row inset by 0.012 m. Keeping these
    // two modes separate prevents the selection box floating above the pallet
    // in either rendering path.
    const instancedCargo = cargoRenderMode === "instanced";
    const markerLift = instancedCargo ? 0 : 0.012;
    const height = instancedCargo
      ? 0.21 + layer.height + 0.016
      : 0.21 + layer.height + 0.004;

    // Footprint brackets.
    const half = CELL * 0.47;
    const bracket = CELL * 0.25;
    const floorPoints = [];
    [
      [-half, -half, 1, 1], [half, -half, -1, 1],
      [-half, half, 1, -1], [half, half, -1, -1]
    ].forEach(([x, z, sx, sz]) => {
      floorPoints.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x + sx * bracket, 0, z));
      floorPoints.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, 0, z + sz * bracket));
    });
    const floorGeo = new THREE.BufferGeometry().setFromPoints(floorPoints);
    const floorLine = new THREE.LineSegments(floorGeo, new THREE.LineBasicMaterial({ color: 0xffd26b, transparent: true, opacity: 0.82, depthWrite: false }));
    floorLine.position.set(center.x, rackBaseY + 0.017, center.z);
    floorLine.renderOrder = 4;
    opMarkerRoot.add(floorLine);
    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(CELL * 0.92, CELL * 0.92),
      new THREE.MeshBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0.055, depthWrite: false, side: THREE.DoubleSide })
    );
    fill.rotation.x = -Math.PI / 2;
    fill.position.set(center.x, rackBaseY + 0.016, center.z);
    fill.renderOrder = 3;
    opMarkerRoot.add(fill);

    // Bright wire box around the selected layer. Depth testing stays off so a
    // buried middle layer is still identifiable when the user clicks it.
    const boxGeo = lineBoxGeometry(PALLET_W + 0.12, height, PALLET_W + 0.12);
    const layerLine = new THREE.LineSegments(boxGeo, new THREE.LineBasicMaterial({
      color: 0xffd36b,
      transparent: true,
      opacity: 0.86,
      depthTest: false,
      depthWrite: false
    }));
    layerLine.position.set(center.x, baseY + markerLift, center.z);
    layerLine.renderOrder = 28;
    opMarkerRoot.add(layerLine);

    const tag = updateOperationTag(cargo, layer, Math.max(0, idx));
    tag.position.set(center.x, rackBaseY + cargoHeight(cargo) + 0.9, center.z);
    opMarkerRoot.add(tag);
  }

  function updateHoverMarker() {
    if (!hoverMarker) {
      hoverMarker = new THREE.Group();
      const points = [];
      const half = CELL * 0.47;
      const len = CELL * 0.2;
      [
        [-half, -half, 1, 1], [half, -half, -1, 1],
        [-half, half, 1, -1], [half, half, -1, -1]
      ].forEach(([x, z, sx, sz]) => {
        points.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x + sx * len, 0, z));
        points.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, 0, z + sz * len));
      });
      const geo = new THREE.BufferGeometry().setFromPoints(points);
      const line = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x83e8bd, transparent: true, opacity: 0.7, depthWrite: false }));
      hoverMarker.add(line);
      hoverMarker.visible = false;
      hoverMarker.renderOrder = 4;
      markerRoot.add(hoverMarker);
    }
    if (mode !== "operation" || !Number.isInteger(hoverState.col) || !Number.isInteger(hoverState.row)) {
      hoverMarker.visible = false;
      return;
    }
    if (hoverState.kind === "cargo" && hoverState.cargoId === selected.cargoId) {
      hoverMarker.visible = false;
      return;
    }
    let center = cellCenter(hoverState.col, hoverState.row);
    let markerY = 0.04;
    if (hoverState.kind === "cargo" && hoverState.cargoId) {
      const cargo = getCargo(hoverState.cargoId);
      const rack = getRackForCargo(cargo);
      const slot = getRackSlotForCargo(cargo);
      const placement = rack && slot ? rackSlotWorldPlacement(rack, slot) : null;
      if (placement) {
        center = { x: placement.x, z: placement.z };
        markerY = placement.y + 0.02;
      }
    }
    hoverMarker.position.set(center.x, markerY, center.z);
    hoverMarker.visible = true;
  }

  function setOperationMarkersVisible(visible) {
    if (opMarkerRoot) opMarkerRoot.visible = visible;
    if (hoverMarker) hoverMarker.visible = false;
  }

  function applyRenderModeStyle() {
    const editing = mode === "editor";
    if (sunlight) sunlight.castShadow = !editing;
    markShadowDirty();
    if (gridOverlay) {
      gridOverlay.visible = editing;
      gridOverlay.material.color.setHex(editing ? 0xc8ffe7 : 0x98f3cc);
      gridOverlay.material.opacity = editing ? 0.66 : 0.24;
    }
    if (editorMarkerRoot) editorMarkerRoot.visible = editing;
    if (dom.actorsToggleBtn) dom.actorsToggleBtn.hidden = editing;
    if (actorsRoot) actorsRoot.visible = !editing && actorsEnabled;
  }

  // -------------------------------------------------------------------------
  // Camera & animation
  // -------------------------------------------------------------------------
  function setCameraPreset(name) {
    cameraState.preset = name;
    if (name === "plan") {
      cameraState.targetAz = Math.PI / 2;
      cameraState.targetEl = 1.42;
      cameraState.targetZoom = 1;
    } else {
      cameraState.targetAz = 0.74;
      cameraState.targetEl = 0.61;
      cameraState.targetZoom = 1;
    }
    cameraState.target.set(0, 1.0, 0);
    updateCameraButtons();
  }

  function updateCameraButtons() {
    if (!dom.viewIsoBtn) return;
    dom.viewIsoBtn.classList.toggle("is-active", cameraState.preset === "iso");
    dom.viewTopBtn.classList.toggle("is-active", cameraState.preset === "plan");
  }

  function markCameraCustom() {
    cameraState.preset = "custom";
    updateCameraButtons();
  }

  function zoomCamera(factor) {
    cameraState.targetZoom = clamp(cameraState.targetZoom * factor, 0.45, 12);
  }

  function activeMobilePanel() {
    if (mode === "operation") return opPanelCollapsed ? null : dom.opUnifiedPane;
    if (document.body.classList.contains("editor-props-open")) return dom.editorRightPane;
    return dom.editorLeftPane;
  }

  function updateCameraViewportOffset() {
    let shift = 0;
    const shiftBreakpoint = mode === "editor" ? 1080 : 860;
    if (window.innerWidth <= shiftBreakpoint && dom.topbar) {
      const panel = activeMobilePanel();
      if (panel && !panel.hidden) {
        const rect = panel.getBoundingClientRect();
        if (rect.height > 0) {
          const topEdge = dom.topbar.getBoundingClientRect().bottom;
          const desiredCenter = (topEdge + Math.min(rect.top, window.innerHeight)) / 2;
          shift = Math.max(0, window.innerHeight / 2 - desiredCenter);
        }
      }
    }
    cameraState.viewShiftPx = shift;
  }

  function applyCameraScreenShift() {
    const shift = cameraState.viewShiftPx || 0;
    if (!shift) return;
    const pixels = Math.max(1, window.innerHeight);
    const worldPerPixel = cameraState.baseHeight / Math.max(0.01, camera.zoom) / pixels;
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion).normalize();
    camera.position.addScaledVector(up, -shift * worldPerPixel);
  }

  function fitEditorSafeView() {
    if (mode !== "editor" || window.innerWidth > 1080) return;
    const panel = activeMobilePanel();
    if (!panel || panel.hidden) return;
    const rect = panel.getBoundingClientRect();
    if (!rect.height) return;
    updateCameraViewportOffset();
    const topEdge = dom.topbar ? dom.topbar.getBoundingClientRect().bottom : 0;
    const safeWidth = Math.max(160, window.innerWidth - 24);
    const safeHeight = Math.max(120, rect.top - topEdge - 24);

    // Project the editable floor at zoom 1, then choose a zoom that fits the
    // unobstructed area above the sheet.
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    const { w, d } = gridWorldSize();
    const corners = [
      [-w / 2, 0, -d / 2], [w / 2, 0, -d / 2],
      [-w / 2, 0, d / 2], [w / 2, 0, d / 2]
    ];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    corners.forEach(([x, y, z]) => {
      const point = new THREE.Vector3(x, y, z).project(camera);
      const sx = (point.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-point.y * 0.5 + 0.5) * window.innerHeight;
      minX = Math.min(minX, sx);
      maxX = Math.max(maxX, sx);
      minY = Math.min(minY, sy);
      maxY = Math.max(maxY, sy);
    });
    const extentX = Math.max(1, maxX - minX);
    const extentY = Math.max(1, maxY - minY);
    const fittedZoom = clamp(0.95 * Math.min(safeWidth / extentX, safeHeight / extentY), 0.3, 1.55);
    camera.zoom = fittedZoom;
    camera.updateProjectionMatrix();
    cameraState.zoom = fittedZoom;
    cameraState.targetZoom = fittedZoom;
    updateCameraViewportOffset();
    updateCameraImmediate();
  }

  function updateCameraImmediate() {
    if (!camera) return;
    const dist = CAMERA_DISTANCE;
    const cosEl = Math.cos(cameraState.el);
    camera.position.set(
      cameraState.current.x + dist * cosEl * Math.cos(cameraState.az),
      cameraState.current.y + dist * Math.sin(cameraState.el),
      cameraState.current.z + dist * cosEl * Math.sin(cameraState.az)
    );
    camera.lookAt(cameraState.current);
    camera.zoom = cameraState.zoom;
    camera.updateProjectionMatrix();
    applyCameraScreenShift();
  }

  function updateCamera(dt) {
    const damping = 1 - Math.exp(-Math.min(dt, 0.08) * 8.5);
    cameraState.az += (cameraState.targetAz - cameraState.az) * damping;
    cameraState.el += (cameraState.targetEl - cameraState.el) * damping;
    cameraState.zoom += (cameraState.targetZoom - cameraState.zoom) * damping;
    cameraState.current.lerp(cameraState.target, damping);
    const dist = CAMERA_DISTANCE;
    const cosEl = Math.cos(cameraState.el);
    camera.position.set(
      cameraState.current.x + dist * cosEl * Math.cos(cameraState.az),
      cameraState.current.y + dist * Math.sin(cameraState.el),
      cameraState.current.z + dist * cosEl * Math.sin(cameraState.az)
    );
    camera.lookAt(cameraState.current);
    if (Math.abs(camera.zoom - cameraState.zoom) > 0.0001) {
      camera.zoom = cameraState.zoom;
      camera.updateProjectionMatrix();
    }
    updateFloorTagScales();
    updateOperationTagScale();
    updateBinTagScale();
    applyCameraScreenShift();
    const t = performance.now() * 0.001;
    if (hoverMarker && hoverMarker.visible) {
      hoverMarker.children[0].material.opacity = 0.5 + Math.sin(t * 3.2) * 0.16;
    }
    if (opMarkerRoot && opMarkerRoot.visible) {
      opMarkerRoot.children.forEach((child) => {
        if (child.isLineSegments && child.material.depthTest === false) {
          child.material.opacity = 0.72 + Math.sin(t * 2.2) * 0.13;
        }
      });
    }
  }

  function onResize() {
    if (!renderer) return;
    resizeRenderer();
    updateCameraViewportOffset();
    if (mode === "editor") fitEditorSafeView();
  }

  function updateNewAssetAnimations(elapsed, dt) {
    allObjectGroups.forEach((group) => {
      const anim = group.userData && group.userData.newAssetAnimation;
      if (!anim || anim.type !== "stretchWrapper") return;
      if (anim.turntable) anim.turntable.rotation.y = elapsed * 0.85;
      const lift = 0.55 + (Math.sin(elapsed * 1.25) * 0.5 + 0.5) * 1.35;
      if (anim.carriage) anim.carriage.position.y = lift;
      if (anim.filmRoll) anim.filmRoll.rotation.z = elapsed * 1.8;
      if (anim.filmSheet) {
        anim.filmSheet.scale.y = 0.72 + (Math.sin(elapsed * 1.25) * 0.5 + 0.5) * 0.28;
        anim.filmSheet.material.opacity = 0.075 + (Math.sin(elapsed * 2.4) * 0.5 + 0.5) * 0.07;
      }
    });
  }

  function animate(elapsed, dt) {
    lampLights.forEach((lamp) => {
      const flicker = 0.95 + Math.sin(elapsed * 1.1 + lamp.phase) * 0.04;
      lamp.light.intensity = lamp.base * flicker;
    });
    if (dustField) {
      const positions = dustField.geometry.attributes.position.array;
      const base = dustField.userData.base;
      for (let i = 0; i < positions.length; i += 3) {
        positions[i] = base[i] + Math.sin(elapsed * 0.12 + i) * 0.22;
        positions[i + 1] = base[i + 1] + Math.sin(elapsed * 0.08 + i * 0.8) * 0.22;
        positions[i + 2] = base[i + 2] + Math.cos(elapsed * 0.11 + i) * 0.18;
      }
      dustField.geometry.attributes.position.needsUpdate = true;
    }
    if (operationTagSprite && operationTagSprite.parent) {
      operationTagSprite.position.y = cargoHeight(getSelectedCargo() || { layers: [] }) + 0.9 + Math.sin(elapsed * 2.2) * 0.03;
    }
    updateActors(elapsed, dt);
    updateNewAssetAnimations(elapsed, dt);
    updateOperationSearchVisuals(elapsed, performance.now());
  }

  function renderLoop() {
    const dt = Math.min(clock.getDelta(), 0.1);
    updateCamera(dt);
    animate(clock.elapsedTime, dt);
    renderer.render(scene, camera);
    requestAnimationFrame(renderLoop);
  }

  // -------------------------------------------------------------------------
  // Operation UI
  // -------------------------------------------------------------------------
  let minimapTransform = null;

  function drawCargoThumb(canvas) {
    const ctx = canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    const w = canvas.width / 2;
    const h = canvas.height / 2;
    const cx = Math.round(w / 2);
    const baseY = h - 6;
    const halfW = 17;
    const halfD = 7;
    const sideH = 6;
    ctx.fillStyle = "rgba(0,0,0,0.26)";
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 2, 22, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // pallet
    ctx.fillStyle = "#c08b56";
    ctx.beginPath();
    ctx.moveTo(cx, baseY - 2 - halfD);
    ctx.lineTo(cx + halfW + 2, baseY - 2);
    ctx.lineTo(cx, baseY - 2 + halfD);
    ctx.lineTo(cx - halfW - 2, baseY - 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#79502f";
    ctx.beginPath();
    ctx.moveTo(cx - halfW - 2, baseY - 2);
    ctx.lineTo(cx, baseY - 2 + halfD);
    ctx.lineTo(cx, baseY - 2 + halfD + 5);
    ctx.lineTo(cx - halfW - 2, baseY + 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#8c5f3d";
    ctx.beginPath();
    ctx.moveTo(cx, baseY - 2 + halfD);
    ctx.lineTo(cx + halfW + 2, baseY - 2);
    ctx.lineTo(cx + halfW + 2, baseY + 3);
    ctx.lineTo(cx, baseY - 2 + halfD + 5);
    ctx.closePath();
    ctx.fill();
    // two carton tiers
    for (let tier = 0; tier < 2; tier += 1) {
      const y = baseY - 11 - tier * 13;
      const top = [
        [cx, y - halfD], [cx + halfW, y], [cx, y + halfD], [cx - halfW, y]
      ];
      const left = [[cx - halfW, y], [cx, y + halfD], [cx, y + halfD + sideH], [cx - halfW, y + sideH]];
      const right = [[cx, y + halfD], [cx + halfW, y], [cx + halfW, y + sideH], [cx, y + halfD + sideH]];
      [top, left, right].forEach((poly, i) => {
        ctx.beginPath();
        ctx.moveTo(poly[0][0], poly[0][1]);
        for (let p = 1; p < poly.length; p += 1) ctx.lineTo(poly[p][0], poly[p][1]);
        ctx.closePath();
        ctx.fillStyle = i === 0 ? (tier === 0 ? "#d8a167" : "#e0aa70") : i === 1 ? "#a66e3d" : "#c38a52";
        ctx.fill();
        ctx.strokeStyle = "#38271b";
        ctx.lineWidth = 1;
        ctx.stroke();
      });
      ctx.fillStyle = "#ebd6ae";
      ctx.fillRect(cx + 7, y + 2, 8, 5);
      ctx.fillStyle = "#7a4c2b";
      ctx.fillRect(cx + 8, y + 4, 5, 1);
    }
  }

  function buildCargoCards() {
    if (!dom.cargoTypeList) return;
    dom.cargoTypeList.innerHTML =
      '<div class="cargo-card is-active" style="--cargo-color:#c58c56" aria-label="标准托盘货物">' +
        '<canvas class="cargo-thumb" width="128" height="90" aria-hidden="true"></canvas>' +
        '<span class="cargo-info">' +
          '<span class="cargo-name">标准纸箱<em>STD</em></span>' +
          '<span class="cargo-meta">KRAFT CARTON · 标准托盘</span>' +
          '<span class="cargo-height">0.45–1.80 M · 4 档</span>' +
        '</span>' +
        '<span class="cargo-check" aria-hidden="true">OK</span>' +
      '</div>';
    drawCargoThumb($(".cargo-thumb", dom.cargoTypeList));
  }

  function buildFloorLegend() {
    if (!dom.floorLegend) return;
    dom.floorLegend.className = "map-legend map-legend--floors";
    dom.floorLegend.innerHTML = FLOOR_ORDER.map((key) => {
      const def = FLOOR_DEFS[key];
      return '<span><i class="legend-floor" style="background:' + def.map + '"></i>' + def.label + "</span>";
    }).join("");
  }

  function buildPresetTags() {
    if (!dom.tagPresets) return;
    dom.tagPresets.innerHTML = PRESET_TAGS.map((tag) =>
      '<button class="tag-preset" type="button" data-tag="' + tag.name + '" data-tone="' + tag.tone + '">' +
      tag.name + "</button>"
    ).join("");
  }

  function updateTopStats() {
    const used = occupiedCellCount();
    const total = layout.cols * layout.rows;
    const free = Math.max(0, total - used);
    dom.statPallets.textContent = pad(totalPallets(), 2);
    dom.statCargo.textContent = pad(cargoCount(), 2);
    dom.statFree.textContent = pad(free, 2);
    dom.slotUsed.textContent = pad(used, 2);
    dom.slotTotal.textContent = total;
    dom.gridSizeText.textContent = layout.cols + " × " + layout.rows + " 格";
    const pctExact = total ? (used / total) * 100 : 0;
    const pctText = pctExact > 0 && pctExact < 1 ? "<1%" : Math.round(pctExact) + "%";
    dom.capacityFill.style.width = Math.max(pctExact, 0.35) + "%";
    dom.capacityText.textContent = pctText + " 已占用";
  }

  function ensureSelectedLayer() {
    const cargo = getSelectedCargo();
    if (!cargo) {
      selected = { cargoId: null, layerId: null };
      return;
    }
    if (!cargo.layers.some((layer) => layer.id === selected.layerId)) {
      selected.layerId = cargo.layers[cargo.layers.length - 1].id;
    }
  }

  function tagTone(name) {
    return TAG_TONES[name] || "custom";
  }

  function renderTagUI(layer) {
    if (!dom.tagList) return;
    const tags = layer ? layer.tags : [];
    dom.tagCount.textContent = tags.length + " TAGS";
    if (!tags.length) {
      dom.tagList.innerHTML = '<span class="tag-empty">暂无属性 · 在库区编辑中维护</span>';
    } else {
      dom.tagList.innerHTML = tags.map((tag, index) =>
        '<span class="tag-chip" data-tone="' + tagTone(tag) + '">' +
          "<span>" + escapeHtml(tag) + "</span>" +
          '<button class="tag-remove" type="button" data-remove-tag-index="' + index + '" aria-label="移除标签">×</button>' +
        "</span>"
      ).join("");
    }
    $$(".tag-preset", dom.tagPresets).forEach((button) => {
      const active = tags.includes(button.dataset.tag);
      button.classList.toggle("is-added", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function shelfBayCell(shelf, bay) {
    if (!shelf || shelf.kind !== "smallShelf") return null;
    const index = Number(bay);
    if (!Number.isInteger(index) || index < 0 || index >= shelf.length) return null;
    return shelfSlotBayCell(shelf, { bay: index });
  }

  function getSelectedShelfUnit() {
    if (!selectedShelfUnit) return null;
    const shelf = getObject(selectedShelfUnit.shelfId);
    if (!shelf || shelf.kind !== "smallShelf") return null;
    const bay = Number(selectedShelfUnit.bay);
    if (!Number.isInteger(bay) || bay < 0 || bay >= shelf.length) return null;
    return { shelf, bay };
  }

  function selectShelfUnit(shelfId, bay) {
    const shelf = getObject(shelfId);
    if (!shelf || shelf.kind !== "smallShelf") return;
    const index = Number(bay);
    if (!Number.isInteger(index) || index < 0 || index >= shelf.length) return;
    selectedShelfUnit = { shelfId, bay: index };
    selected = { cargoId: null, layerId: null };
    lastOperationSelection = { cargoId: null, layerId: null };
    renderOperationUI();
    if (mode === "operation") setOperationTab();
    hideHover();
  }

  function renderShelfUnitInspector(shelf, bay) {
    const cell = shelfBayCell(shelf, bay);
    if (!cell) {
      selectedShelfUnit = null;
      return false;
    }
    const slots = smallShelfSlotsInLocationOrder(shelf, bay);
    const codes = floorBinCodesAt(cell.col, cell.row);
    dom.emptyState.hidden = true;
    dom.selectedState.hidden = true;
    dom.shelfUnitState.hidden = false;
    dom.opInspectorEyebrow.textContent = "SHELF UNIT / 小货架单元";
    dom.opInspectorTitle.textContent = "货架单元";
    dom.inspectorSideTag.textContent = "READ ONLY";
    dom.shelfUnitId.textContent = shelf.id;
    dom.shelfUnitBay.textContent = "第 " + String(bay + 1).padStart(2, "0") + " / " + shelf.length + " 段";
    dom.shelfUnitTitle.textContent = "1×1 小货架单元";
    const cells = [];
    for (let index = 0; index < 16; index += 1) {
      const slot = slots[index] || null;
      const sku = slot && shelfSlotOccupied(slot)
        ? String(slot.itemLabel || slot.itemKey || "").trim()
        : "";
      const storedCode = slot && slot.autoLocation;
      const code = (storedCode && codes.includes(storedCode)) ? storedCode : (codes[index] || "");
      const classes = ["shelf-unit-cell"];
      classes.push(sku ? "is-occupied" : "is-empty");
      if (!code) classes.push("is-unbound");
      cells.push(
        '<div class="' + classes.join(" ") + '" title="' + escapeHtml(code ? code + (sku ? " · " + sku : " · 空") : "未绑定库位") + '">' +
          '<span class="shelf-unit-cell-code">' + escapeHtml(code) + "</span>" +
          '<strong class="shelf-unit-cell-sku">' + escapeHtml(sku) + "</strong>" +
        "</div>"
      );
    }
    dom.shelfUnitGrid.innerHTML = cells.join("");
    return true;
  }

  function renderCargoSkuInspector(cargo) {
    const entries = cargoSkuLocations(cargo);
    dom.emptyState.hidden = true;
    dom.shelfUnitState.hidden = true;
    dom.selectedState.hidden = true;
    dom.cargoSkuState.hidden = false;
    dom.opInspectorEyebrow.textContent = "SKU & LOCATION / 货物";
    dom.opInspectorTitle.textContent = "SKU 与库位";
    dom.inspectorSideTag.textContent = "READ ONLY";
    dom.cargoSkuList.innerHTML = entries.map((entry) => {
      const spec = entry.spec;
      const long = String(entry.sku).length >= 10 ? " is-long" : "";
      const dims = spec?.dims?.map(value => Number(value.toFixed(1)));
      const weight = spec?.weight;
      const dimsClass = dims && dims.join("×").length > 12 ? " is-long-spec" : "";
      const dimsHtml = dims ? '<b>' + dims[0] + '</b>×' + dims[1] + '×' + dims[2] : '—';
      const specHtml = '<div class="sku-ticket-spec">' +
        '<div class="sku-spec-row">' +
          '<span class="sku-spec-key">尺寸</span><span class="sku-spec-unit">mm</span>' +
          '<span class="sku-spec-value' + dimsClass + '">' + dimsHtml + '</span>' +
        '</div>' +
        '<div class="sku-spec-row">' +
          '<span class="sku-spec-key">重量</span><span class="sku-spec-unit">kg</span>' +
          '<span class="sku-spec-value"><b>' + (weight == null ? '—' : Number(weight.toFixed(3))) + '</b></span>' +
        '</div></div>';
      return '<div class="sku-ticket has-spec">' +
        '<div class="sku-ticket-main">' +
          '<div class="sku-ticket-sku' + long + '">' + escapeHtml(entry.sku) + '</div>' +
          '<div class="sku-ticket-loc">' + escapeHtml(entry.location || "") + '</div>' +
        '</div>' + specHtml +
      '</div>';
    }).join("");
  }

  function renderOperationInspector() {
    const shelfUnit = getSelectedShelfUnit();
    if (shelfUnit) {
      dom.cargoSkuState.hidden = true;
      if (!renderShelfUnitInspector(shelfUnit.shelf, shelfUnit.bay)) {
        selectedShelfUnit = null;
      } else {
        updateOperationMarkers();
        setOperationMarkersVisible(true);
        return;
      }
    }
    selectedShelfUnit = null;
    dom.shelfUnitState.hidden = true;
    dom.cargoSkuState.hidden = true;
    ensureSelectedLayer();
    const cargo = getSelectedCargo();
    if (!cargo) {
      dom.emptyState.hidden = false;
      dom.selectedState.hidden = true;
      dom.opInspectorEyebrow.textContent = "CARGO INSPECTOR";
      dom.opInspectorTitle.textContent = "货物详情";
      dom.inspectorSideTag.textContent = "NO SELECTION";
      updateOperationMarkers();
      setOperationMarkersVisible(false);
      return;
    }
    renderCargoSkuInspector(cargo);
    updateOperationMarkers();
    setOperationMarkersVisible(true);
    return;
    const layer = getSelectedLayer() || cargo.layers[cargo.layers.length - 1];
    const index = cargo.layers.findIndex((entry) => entry.id === layer.id);
    dom.emptyState.hidden = true;
    dom.selectedState.hidden = false;
    dom.inspectorSideTag.textContent = "LAYER " + (index + 1) + "/" + cargo.layers.length;
    dom.selCargoId.textContent = cargo.id;
    dom.selLayerId.textContent = layer.id + " / LAYER " + pad(index + 1, 2);
    const cargoType = CARGO_VARIANTS[cargoVariantFor(cargo, layer)];
    const mergedLabels = cargoItemLabels(cargo);
    if (mergedLabels.length) {
      dom.selTypeName.textContent = mergedLabels.length > 1 ? "合并托盘 · " + mergedLabels.join(" / ") : mergedLabels[0];
      dom.selTypeEn.textContent = "AUTO LOAD · " + mergedLabels.length + " 个货物项";
    } else {
      dom.selTypeName.textContent = cargoType.key === "standard" ? "标准纸箱" : cargoType.label + "托盘";
      dom.selTypeEn.textContent = cargoType.short;
    }
    dom.selSwatch.className = "cargo-swatch cargo-swatch--" + cargoType.swatch;
    const cargoBinLabel = cargoLocationLabel(cargo);
    dom.selLocation.textContent = cargoBinLabel;
    dom.selLocation.hidden = !cargoBinLabel;
    if (dom.autoCargoItems) {
      const mergedLines = cargoItemLines(cargo);
      dom.autoCargoItems.hidden = !mergedLines.length;
      dom.autoCargoItems.innerHTML = mergedLines.map((line) =>
        '<span class="auto-cargo-chip"><strong>' + escapeHtml(line.label) + '</strong><small>' + escapeHtml(line.kind === "special" ? "特殊货物" : "普通 SKU") + (line.qty ? " · " + line.qty + "托" : "") + '</small></span>'
      ).join("");
    }
    dom.selHeight.innerHTML = formatHeight(layer.height) + "<small>m</small>";
    dom.selLevels.innerHTML = cargo.layers.length + "<small>托</small>";
    dom.selWeight.innerHTML = formatKg(cargoWeight(cargo)) + "<small>kg</small>";
    dom.heightValue.textContent = formatHeight(layer.height) + " m";
    if (dom.heightPresetGrid) {
      $$(".pallet-preset", dom.heightPresetGrid).forEach((button) => {
        const active = Math.abs(Number(button.dataset.palletHeight) - layer.height) < 0.001;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", active ? "true" : "false");
      });
    }
    dom.addLayerBtn.disabled = !!cargo.rackId || cargo.layers.length >= MAX_LAYERS;
    dom.addLayerBtn.title = cargo.rackId ? "货架一个托盘位只放一托；拖到地面后可叠放" : "";
    dom.layerLimit.textContent = cargo.layers.length + " / " + MAX_LAYERS;
    dom.removeLayerBtn.disabled = cargo.layers.length === 0;
    renderTagUI(layer);

    const sorted = cargo.layers.map((entry, i) => ({ entry, i })).slice().reverse();
    dom.layerList.innerHTML = sorted.map(({ entry, i }) => {
      const selectedRow = entry.id === layer.id;
      const isTop = i === cargo.layers.length - 1;
      return '<div class="layer-row' + (isTop ? " is-top" : "") + (selectedRow ? " is-active" : "") + '" data-layer-id="' + entry.id + '">' +
        '<span class="layer-index">' + (isTop ? "TOP" : "L" + (i + 1)) + "</span>" +
        '<span class="layer-color" style="background:' + (selectedRow ? "#ffc857" : "#c58c56") + '"></span>' +
        '<div class="layer-copy"><strong>第 ' + (i + 1) + " 层 · " + formatHeight(entry.height) + "m</strong>" +
        "<small>" + entry.id + " · " + entry.tags.length + " 个标签</small></div>" +
        '<span class="layer-height">' + layerWeight(entry) + "kg</span>" +
        '<button class="layer-remove" type="button" data-remove-layer="' + i + '" aria-label="移除第 ' + (i + 1) + ' 层">×</button>' +
      "</div>";
    }).join("");

    updateOperationMarkers();
    setOperationMarkersVisible(true);
  }

  function setOperationTab() {
    activeOperationTab = "cargo";
    if (dom.opLeftPane) dom.opLeftPane.classList.remove("is-active");
    if (dom.opInspector) dom.opInspector.classList.add("is-active");
    if (dom.operationTabBar) {
      $$(".op-unified-tab", dom.operationTabBar).forEach((button) => {
        const active = button.dataset.opTab === "cargo";
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-selected", String(active));
      });
    }
    if (dom.opUnifiedPane) {
      dom.opUnifiedPane.classList.remove("is-replenish");
      dom.opUnifiedPane.classList.add("is-cargo");
    }
    updateCameraViewportOffset();
  }

  function setOpPanelCollapsed(collapsed, persist) {
    opPanelCollapsed = !!collapsed;
    if (dom.opUnifiedPane) dom.opUnifiedPane.hidden = opPanelCollapsed;
    if (dom.opPanelLauncher) dom.opPanelLauncher.hidden = !opPanelCollapsed;
    if (persist) {
      try {
        sessionMemory.setItem(OP_PANEL_KEY, opPanelCollapsed ? "1" : "0");
      } catch (error) {
        // Keep the state for this session when storage is unavailable.
      }
    }
    updateCameraViewportOffset();
  }

  function toggleOpPanel() {
    setOpPanelCollapsed(!opPanelCollapsed, true);
  }

  const OP_SEARCH_LIMIT = 80;
  const OP_SEARCH_RING_LIMIT = 180;
  const OP_SEARCH_TAG_WIDTH_PX = 170;
  const OP_SEARCH_TAG_ASPECT = 80 / 256;
  const OP_SEARCH_COLORS = [
    { css: "#64ffdc", hex: 0x64ffdc },
    { css: "#ffd75c", hex: 0xffd75c },
    { css: "#65d9ff", hex: 0x65d9ff },
    { css: "#ff926f", hex: 0xff926f },
    { css: "#d59cff", hex: 0xd59cff },
    { css: "#eaf46f", hex: 0xeaf46f },
    { css: "#ff9dd2", hex: 0xff9dd2 },
    { css: "#8affea", hex: 0x8affea }
  ];
  let opSearchRingGeometry = null;
  let opSearchState = {
    query: "",
    results: [],
    totalMatches: 0,
    sourceLabel: "",
    selected: new Set(),
    fiberEnabled: true,
    collapsed: false,
    dom: null,
    root: null,
    fiberCanvas: null,
    fiberContext: null,
    rings: [],
    tags: [],
    fiberPaths: [],
    lastFiberUpdate: 0,
    inputTimer: 0
  };

  function operationSearchCellsFor(location, providedCells) {
    if (Array.isArray(providedCells) && providedCells.length) {
      return providedCells.filter((cell) => Number.isInteger(cell.col) && Number.isInteger(cell.row));
    }
    return location ? floorBinCellsForCode(location) : [];
  }

  function operationSearchRows() {
    const data = inventoryDataset();
    if (data && Array.isArray(data.rows) && data.rows.length) {
      return {
        rows: data.rows.map((row) => ({
          sku: row.sku,
          customer: row.customer,
          customerCode: row.customerCode,
          location: row.location,
          total: row.total,
          cells: null
        })),
        sourceLabel: "库存数据"
      };
    }
    const rows = [];
    layout.objects.forEach((obj) => {
      if (obj.kind !== "cargo") return;
      const lines = cargoItemLines(obj);
      if (!lines.length) return;
      const cargoCell = cargoLocationCell(obj);
      const cargoCodes = cargoCell ? floorBinCodesAt(cargoCell.col, cargoCell.row) : [];
      const fallbackLocation = String(obj.autoBin || "").trim() ||
        (cargoCell && cargoCodes.length ? cargoCodes[0] : "") ||
        (cargoCell ? "CELL " + (cargoCell.col + 1) + "-" + (cargoCell.row + 1) : "");
      const fallbackCells = cargoCell ? [cargoCell] : [];
      lines.forEach((line) => {
        const sku = String(line.sku || line.label || "").trim();
        if (!sku || sku === "未登记 SKU") return;
        let location = String(line.location || line.binCode || line.bin || "").trim();
        let cells = fallbackCells;
        if (location) {
          const bound = floorBinCellsForCode(location);
          if (bound.length) cells = bound;
        } else {
          location = fallbackLocation;
        }
        rows.push({
          sku,
          customer: line.customer || "",
          customerCode: line.customerCode || "",
          location,
          total: Number(line.stockQty) || 1,
          cells
        });
      });
    });
    return { rows, sourceLabel: rows.length ? "当前货物" : "暂无数据" };
  }

  function operationSearchScore(entry, query) {
    const sku = entry.sku.toLowerCase();
    const code = entry.customerCode.toLowerCase();
    const customer = entry.customer.toLowerCase();
    let score = 8;
    if (sku === query || code === query) score = 0;
    else if (sku.startsWith(query) || code.startsWith(query)) score = 1;
    else if (sku.includes(query)) score = 2;
    else if (code.includes(query)) score = 3;
    else if (customer.includes(query)) score = 4;
    return score;
  }

  function buildOperationSearchResults(rawQuery) {
    const query = String(rawQuery || "").trim().toLowerCase();
    if (!query) return { items: [], total: 0, sourceLabel: opSearchState.sourceLabel || "暂无数据" };
    const source = operationSearchRows();
    const tokens = query.split(/\s+/).filter(Boolean);
    const grouped = new Map();
    source.rows.forEach((row) => {
      const sku = String(row.sku || "").trim();
      if (!sku) return;
      const customerCode = String(row.customerCode || "").trim();
      const customer = String(row.customer || "").trim();
      const location = normalizeBinCode(row.location || "");
      const cells = operationSearchCellsFor(location, row.cells);
      const haystack = [sku, customerCode, customer, location].join(" ").toLowerCase();
      if (tokens.length && !tokens.every((token) => haystack.includes(token))) return;
      const key = sku.toUpperCase() + "|" + customerCode.toUpperCase();
      let entry = grouped.get(key);
      if (!entry) {
        entry = {
          key,
          sku,
          customer,
          customerCode,
          locations: new Map(),
          totalStock: 0,
          score: operationSearchScore({ sku, customerCode, customer }, query)
        };
        grouped.set(key, entry);
      }
      const stock = Math.max(0, Number(row.total) || 0);
      entry.totalStock += stock;
      if (location || cells.length) {
        const locationCode = location || "CELL " + (cells[0].col + 1) + "-" + (cells[0].row + 1);
        let loc = entry.locations.get(locationCode);
        if (!loc) {
          loc = { code: locationCode, cells: [] };
          entry.locations.set(locationCode, loc);
        }
        cells.forEach((cell) => {
          if (!loc.cells.some((item) => item.col === cell.col && item.row === cell.row)) {
            loc.cells.push({ col: cell.col, row: cell.row });
          }
        });
        // Stock is aggregated on the result; location chips only need cells.
      }
    });
    const all = [...grouped.values()].map((entry) => ({
      ...entry,
      locations: [...entry.locations.values()]
    }));
    all.sort((a, b) => (a.score - b.score) || (b.totalStock - a.totalStock) || a.sku.localeCompare(b.sku));
    return {
      items: all.slice(0, OP_SEARCH_LIMIT),
      total: all.length,
      sourceLabel: source.sourceLabel
    };
  }

  function opSearchColorStyle(index) {
    const color = OP_SEARCH_COLORS[index % OP_SEARCH_COLORS.length].css;
    return ' style="--search-color:' + color + '"';
  }

  function opSearchResultLocationsHtml(entry, index) {
    if (!entry.locations.length) {
      return '<span class="op-search-location is-unbound">未匹配库位</span>';
    }
    const max = 4;
    const chips = entry.locations.slice(0, max).map((loc) => {
      const bound = loc.cells.length > 0;
      const count = loc.cells.length > 1 ? " ×" + loc.cells.length : "";
      return '<button type="button" class="op-search-location' + (bound ? "" : " is-unbound") +
        '" data-search-code="' + escapeHtml(loc.code) + '" data-search-result="' + index + '"' +
        (bound ? "" : " disabled") + ' title="' + escapeHtml(bound ? "定位到 " + loc.code : "库位未绑定") + '">' +
        escapeHtml(loc.code) + count + "</button>";
    }).join("");
    const extra = entry.locations.length > max
      ? '<span class="op-search-location is-unbound">+' + (entry.locations.length - max) + " 个库位</span>"
      : "";
    return chips + extra;
  }

  function renderOperationSearchResults() {
    if (!opSearchState.dom) return;
    const dom = opSearchState.dom;
    const query = opSearchState.query;
    const items = opSearchState.results;
    const selectedCount = opSearchState.selected.size;
    const selectedResults = items.filter((item) => opSearchState.selected.has(item.key));
    const prevScroll = dom.list.scrollTop;
    dom.clear.hidden = !query;
    if (!query) {
      dom.status.innerHTML = "输入 SKU 或客户代码，支持模糊匹配。";
      dom.list.hidden = true;
      dom.list.innerHTML = "";
      dom.footer.hidden = true;
      return;
    }
    const shown = items.length;
    const more = opSearchState.totalMatches > shown ? " · 显示前 " + shown + " 条" : "";
    if (!shown) {
      dom.status.innerHTML = "没有匹配结果" + (opSearchState.sourceLabel === "暂无数据" ? " · 请先加载库存数据" : "") + "。";
    } else {
      dom.status.innerHTML = "<strong>" + shown + "</strong> 条结果 · " + escapeHtml(opSearchState.sourceLabel) + more +
        (selectedCount ? " · 已选 <strong>" + selectedCount + "</strong>" : "");
    }
    dom.list.hidden = !shown;
    dom.footer.hidden = !selectedCount;
    if (!shown) {
      dom.list.innerHTML = '<div class="op-search-list-empty"><strong>没有找到匹配库位</strong>' +
        (opSearchState.sourceLabel === "暂无数据" ? "请先在数据文件中导入库存 Excel。" : "换个 SKU 片段或客户代码试试。") + "</div>";
      return;
    }
    dom.list.innerHTML = items.map((entry, index) => {
      const checked = opSearchState.selected.has(entry.key) ? " checked" : "";
      const active = checked ? " is-selected" : "";
      const customer = entry.customerCode || entry.customer || "未标客户";
      const customerTitle = entry.customerCode && entry.customer ? entry.customerCode + " · " + entry.customer : customer;
      return '<div class="op-search-result' + active + '" data-search-row="' + index + '"' + opSearchColorStyle(index) + '>' +
        '<label class="op-search-result-check" title="选择后高亮库位">' +
        '<input type="checkbox" data-search-check="' + index + '" aria-label="选择 ' + escapeHtml(entry.sku) + '"' + checked + ">" +
        "</label>" +
        '<div class="op-search-result-main" data-search-focus="' + index + '" role="button" tabindex="0">' +
        '<span class="op-search-result-top"><strong class="op-search-result-sku">' + escapeHtml(entry.sku) + "</strong>" +
        '<span class="op-search-result-customer" title="' + escapeHtml(customerTitle) + '">' + escapeHtml(customer) + "</span></span>" +
        '<span class="op-search-result-meta"><span>库存 ' + escapeHtml(String(entry.totalStock || 0)) + "</span>" +
        "<span>" + entry.locations.length + " 个库位</span></span>" +
        '<span class="op-search-result-locations">' + opSearchResultLocationsHtml(entry, index) + "</span>" +
        "</div></div>";
    }).join("");
    dom.list.scrollTop = prevScroll;
    dom.selectedLabel.textContent = "已选 " + selectedCount + " 项" + (selectedResults.length ? " · " + selectedResults.slice(0, 2).map((item) => item.sku).join(" / ") + (selectedResults.length > 2 ? " …" : "") : "");
    dom.fiberHint.textContent = !opSearchState.fiberEnabled
      ? "光纤已关闭，仅显示库位光环与浮标"
      : selectedCount
        ? selectedCount + " 个 SKU · 实线库位光纤已连接"
        : "勾选结果后显示实线库位光纤";
    dom.fiberToggle.checked = opSearchState.fiberEnabled;
  }

  function clearOperationSearchHighlights() {
    const state = opSearchState;
    if (!state || !state.root) return;
    state.rings.forEach((item) => {
      if (item.material) item.material.dispose();
    });
    state.tags.forEach((record) => {
      const sprite = record.sprite;
      if (sprite && sprite.material) {
        if (sprite.material.map) sprite.material.map.dispose();
        sprite.material.dispose();
      }
      if (record.stem) {
        if (record.stem.geometry) record.stem.geometry.dispose();
        if (record.stem.material) record.stem.material.dispose();
      }
      if (record.head) {
        if (record.head.geometry) record.head.geometry.dispose();
        if (record.head.material) record.head.material.dispose();
      }
    });
    while (state.root.children.length) state.root.remove(state.root.children[0]);
    state.root.visible = false;
    state.rings = [];
    state.tags = [];
    state.fiberPaths = [];
    if (state.fiberCanvas) {
      if (state.fiberContext) {
        state.fiberContext.setTransform(1, 0, 0, 1, 0, 0);
        state.fiberContext.clearRect(0, 0, state.fiberCanvas.width, state.fiberCanvas.height);
      }
      state.fiberCanvas.style.display = "none";
    }
  }

  function operationSearchLocationAnchor(location) {
    if (!location || !location.cells || !location.cells.length) return null;
    const centers = location.cells.map((cell) => cellCenter(cell.col, cell.row));
    const anchor = centers.reduce((sum, point) => ({ x: sum.x + point.x, z: sum.z + point.z }), { x: 0, z: 0 });
    return { x: anchor.x / centers.length, z: anchor.z / centers.length };
  }

  function operationSearchTagTexture(entry, location) {
    return canvasTexture(256, 80, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(5, 15, 18, 0.95)";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#ffc857";
      ctx.fillRect(0, 0, w, 3);
      ctx.fillRect(0, h - 3, w, 3);
      ctx.fillRect(0, 0, 3, h);
      ctx.fillRect(w - 3, 0, 3, h);
      // Same 36px/20px font as before; only the tag card is smaller.
      ctx.fillStyle = "#f3ead9";
      ctx.font = '700 36px ' + TAG_FONT;
      ctx.fillText(fitTagText(ctx, entry.sku, w - 22), 11, 44);
      ctx.fillStyle = "#9fe2ca";
      ctx.font = '600 20px ' + TAG_FONT;
      ctx.fillText(fitTagText(ctx, location ? location.code : "未绑定库位", w - 22), 11, 69);
    });
  }

  function updateOperationSearchTagScales() {
    if (!renderer || !opSearchState.tags.length) return;
    const viewportH = Math.max(1, renderer.domElement.clientHeight || window.innerHeight);
    const frustumH = Math.max(1, camera.top - camera.bottom);
    const worldPerPixel = frustumH / (Math.max(0.25, camera.zoom || 1) * viewportH);
    const responsive = window.innerWidth <= 860 ? 0.72 : 1;
    const width = OP_SEARCH_TAG_WIDTH_PX * responsive * worldPerPixel;
    opSearchState.tags.forEach((record) => {
      const sprite = record.sprite;
      const aspect = sprite.userData.tagAspect || OP_SEARCH_TAG_ASPECT;
      sprite.scale.set(width, width * aspect, 1);
      // Directly above the location; its 3D pointer follows the floor-tag arrow style.
      sprite.position.set(record.anchor.x, 10, record.anchor.z);
    });
  }

  function rebuildOperationSearchHighlights() {
    clearOperationSearchHighlights();
    if (!opSearchState.root || mode !== "operation") return;
    const selected = opSearchState.results.filter((entry) => opSearchState.selected.has(entry.key));
    if (!selected.length) return;
    if (!opSearchRingGeometry) opSearchRingGeometry = new THREE.RingGeometry(0.45, 0.68, 32);
    const seenCells = new Set();
    selected.forEach((entry) => {
      const resultIndex = opSearchState.results.indexOf(entry);
      const color = OP_SEARCH_COLORS[resultIndex % OP_SEARCH_COLORS.length];
      let tagAnchor = null;
      let tagLocation = null;
      entry.locations.forEach((location) => {
        const anchor = operationSearchLocationAnchor(location);
        if (anchor && !tagAnchor) {
          tagAnchor = anchor;
          tagLocation = location;
        }
        location.cells.forEach((cell) => {
          const key = cellKey(cell.col, cell.row);
          if (seenCells.has(key)) return;
          seenCells.add(key);
          if (seenCells.size > OP_SEARCH_RING_LIMIT) return;
          const center = cellCenter(cell.col, cell.row);
          const mat = new THREE.MeshBasicMaterial({
            color: color.hex,
            transparent: true,
            opacity: 0.52,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending
          });
          const ring = new THREE.Mesh(opSearchRingGeometry, mat);
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(center.x, 0.06, center.z);
          ring.renderOrder = 6;
          opSearchState.root.add(ring);
          opSearchState.rings.push({
            mesh: ring,
            material: mat,
            phase: (resultIndex * 0.17 + cell.col * 0.07 + cell.row * 0.11) % 1
          });
        });
      });
      if (tagAnchor) {
        const tex = operationSearchTagTexture(entry, tagLocation);
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
          map: tex,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          toneMapped: false
        }));
        sprite.center.set(0.5, 0);
        sprite.userData.tagAspect = OP_SEARCH_TAG_ASPECT;
        sprite.scale.set(2.4, 2.4 * OP_SEARCH_TAG_ASPECT, 1);
        sprite.position.set(tagAnchor.x, 10, tagAnchor.z);
        sprite.renderOrder = 30;
        opSearchState.root.add(sprite);
        const stemMat = new THREE.MeshBasicMaterial({
          color: color.hex,
          depthTest: false,
          depthWrite: false,
          transparent: true,
          opacity: 0.94
        });
        const stem = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1, 0.16), stemMat);
        stem.scale.y = 9.6;
        stem.position.set(tagAnchor.x, 5.2, tagAnchor.z);
        stem.renderOrder = 29;
        opSearchState.root.add(stem);
        const headMat = new THREE.MeshBasicMaterial({
          color: color.hex,
          depthTest: false,
          depthWrite: false,
          transparent: true,
          opacity: 0.98
        });
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 12), headMat);
        head.rotation.z = Math.PI;
        head.position.set(tagAnchor.x, 0.27, tagAnchor.z);
        head.renderOrder = 29;
        opSearchState.root.add(head);
        opSearchState.tags.push({
          sprite,
          stem,
          head,
          anchor: { x: tagAnchor.x, z: tagAnchor.z }
        });
      }
    });
    opSearchState.root.visible = true;
    updateOperationSearchTagScales();
    rebuildOperationSearchFibers();
  }

  function searchFiberControls(startX, startY, endX, endY) {
    const dx = endX - startX;
    const distance = Math.abs(dx);
    const drop = Math.max(58, Math.min(165, 70 + distance * 0.075));
    const lift = Math.max(52, Math.min(145, 58 + Math.abs(endY - startY) * 0.1));
    return {
      c1x: startX - Math.max(34, Math.min(180, distance * 0.26)),
      c1y: Math.min(startY, endY - drop) - lift,
      c2x: endX,
      c2y: endY - drop
    };
  }

  function resizeOperationSearchCanvas() {
    const canvas = opSearchState.fiberCanvas;
    if (!canvas) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    return { width, height, dpr };
  }

  function rebuildOperationSearchFibers() {
    const state = opSearchState;
    if (!state.fiberCanvas) return;
    state.fiberPaths = [];
    const selected = state.results.filter((entry) => state.selected.has(entry.key));
    const canShow = state.fiberEnabled && selected.length > 0 && mode === "operation";
    if (!canShow) {
      state.fiberCanvas.style.display = "none";
      return;
    }
    selected.forEach((entry) => {
      const resultIndex = state.results.indexOf(entry);
      entry.locations.forEach((location) => {
        const anchor = operationSearchLocationAnchor(location);
        if (!anchor) return;
        state.fiberPaths.push({
          resultIndex,
          anchor,
          color: OP_SEARCH_COLORS[resultIndex % OP_SEARCH_COLORS.length].css,
          phase: (resultIndex * 0.19 + location.cells.length * 0.07) % 1
        });
      });
    });
    state.fiberCanvas.style.display = state.fiberPaths.length ? "block" : "none";
  }

  function updateOperationSearchFibers(now) {
    const state = opSearchState;
    if (!state.fiberCanvas || !state.fiberContext || !state.fiberPaths.length || mode !== "operation") return;
    if (now - state.lastFiberUpdate < 32) return;
    state.lastFiberUpdate = now;
    const dims = resizeOperationSearchCanvas();
    if (!dims) return;
    const ctx = state.fiberContext;
    const { width, height, dpr } = dims;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const listRect = state.dom.list.getBoundingClientRect();
    const dockRect = state.dom.dock.getBoundingClientRect();
    const rowRects = new Map();
    const getRowRect = (index) => {
      if (rowRects.has(index)) return rowRects.get(index);
      const row = state.dom.list.querySelector('[data-search-row="' + index + '"]');
      const rect = row ? row.getBoundingClientRect() : null;
      rowRects.set(index, rect);
      return rect;
    };
    state.fiberPaths.forEach((item) => {
      let startX = dockRect.left - 4;
      let startY = dockRect.top + 48;
      const rect = getRowRect(item.resultIndex);
      if (rect) {
        if (rect.bottom < dockRect.top || rect.top > dockRect.bottom) return;
        startX = rect.left - 2;
        startY = rect.top + Math.min(18, rect.height / 2);
      } else if (listRect.height === 0) {
        return;
      }
      const point = new THREE.Vector3(item.anchor.x, 0.08, item.anchor.z).project(camera);
      if (point.z < -1 || point.z > 1) return;
      const endX = (point.x * 0.5 + 0.5) * width;
      const endY = (-point.y * 0.5 + 0.5) * height;
      if (endX < -40 || endX > width + 40 || endY < -40 || endY > height + 40) return;
      const c = searchFiberControls(startX, startY, endX, endY);
      const path = new Path2D();
      path.moveTo(startX, startY);
      path.bezierCurveTo(c.c1x, c.c1y, c.c2x, c.c2y, endX, endY);
      // Broad glow, saturated core, white-hot center. Canvas compositing keeps
      // this much cheaper than many SVG nodes with CSS filters.
      ctx.globalAlpha = 0.18;
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 22;
      ctx.stroke(path);
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 10;
      ctx.stroke(path);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 4.2;
      ctx.stroke(path);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.stroke(path);
      // Bright impact point and expanding ring.
      ctx.globalAlpha = 1;
      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.arc(endX, endY, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      const hit = (now * 0.0018 + item.phase) % 1;
      ctx.globalAlpha = 0.72 * (1 - hit);
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(endX, endY, 6 + hit * 16, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function updateOperationSearchVisuals(elapsed, now) {
    const state = opSearchState;
    if (state.root && state.root.visible) {
      state.rings.forEach((item) => {
        const progress = (elapsed * 1.35 + item.phase) % 1;
        item.mesh.scale.setScalar(1 + progress * 0.32);
        item.material.opacity = 0.62 * (1 - progress);
      });
      updateOperationSearchTagScales();
    }
    updateOperationSearchFibers(now || performance.now());
  }

  function setOperationSearchMode(editing) {
    if (!opSearchState.root) return;
    opSearchState.root.visible = !editing && opSearchState.selected.size > 0;
    if (opSearchState.fiberCanvas) {
      opSearchState.fiberCanvas.style.display = !editing && opSearchState.fiberPaths.length ? "block" : "none";
    }
  }

  function operationSearchPrimaryLocation(entry) {
    return entry && entry.locations ? entry.locations.find((location) => location.cells && location.cells.length) || null : null;
  }

  function ensureOperationSearchTagVisible(entry) {
    if (!entry || !camera || !dom.opUnifiedPane) return;
    const location = operationSearchPrimaryLocation(entry);
    if (!location) return;
    const anchor = operationSearchLocationAnchor(location);
    if (!anchor) return;
    camera.updateMatrixWorld(true);
    const projected = new THREE.Vector3(anchor.x, 10, anchor.z).project(camera);
    const screenX = (projected.x * 0.5 + 0.5) * window.innerWidth;
    const panelRect = !dom.opUnifiedPane.hidden ? dom.opUnifiedPane.getBoundingClientRect() : null;
    const safeLeft = Math.max(16, panelRect && panelRect.width ? panelRect.right + 14 : 16);
    const dockRect = opSearchState.dom.dock.getBoundingClientRect();
    const safeRight = Math.min(window.innerWidth - 16, dockRect.left - 14);
    const halfWidth = OP_SEARCH_TAG_WIDTH_PX / 2;
    if (screenX >= safeLeft + halfWidth && screenX <= safeRight - halfWidth) return;
    const index = opSearchState.results.indexOf(entry);
    if (index >= 0) focusOperationSearchLocation(index, location.code);
  }

  function setOperationSearchSelection(index, checked) {
    const entry = opSearchState.results[index];
    if (!entry) return;
    if (checked) opSearchState.selected.add(entry.key);
    else opSearchState.selected.delete(entry.key);
    renderOperationSearchResults();
    rebuildOperationSearchHighlights();
    if (checked) ensureOperationSearchTagVisible(entry);
  }

  function clearOperationSearchSelection() {
    opSearchState.selected.clear();
    clearOperationSearchHighlights();
    renderOperationSearchResults();
  }

  function focusOperationSearchCells(cells, label) {
    if (!cells || !cells.length) {
      showToast("该结果没有已绑定的库位。", "warning", "!");
      return;
    }
    const centers = cells.map((cell) => cellCenter(cell.col, cell.row));
    const avg = centers.reduce((sum, point) => ({ x: sum.x + point.x, z: sum.z + point.z }), { x: 0, z: 0 });
    avg.x /= centers.length;
    avg.z /= centers.length;
    const span = centers.reduce((max, point) => Math.max(max, Math.abs(point.x - avg.x), Math.abs(point.z - avg.z)), 0);
    cameraState.target.x = avg.x;
    cameraState.target.z = avg.z;
    cameraState.targetZoom = clamp(span > 3 ? 2.35 : 4.15, 0.8, 6.5);
    markCameraCustom();
    updateCameraButtons();
    if (label) showToast("定位到 " + label + "。", "success", "⌖");
  }

  function focusOperationSearchResult(index) {
    const entry = opSearchState.results[index];
    if (!entry) return;
    const cells = [];
    entry.locations.forEach((location) => location.cells.forEach((cell) => cells.push(cell)));
    focusOperationSearchCells(cells, entry.sku);
  }

  function focusOperationSearchLocation(resultIndex, code) {
    const entry = opSearchState.results[resultIndex];
    if (!entry) return;
    const location = entry.locations.find((item) => item.code === code);
    if (location) focusOperationSearchCells(location.cells, code);
  }

  function runOperationSearch(query, preserveSelection) {
    opSearchState.query = String(query || "").trim();
    if (!opSearchState.query) {
      opSearchState.results = [];
      opSearchState.totalMatches = 0;
      if (!preserveSelection) opSearchState.selected.clear();
      clearOperationSearchHighlights();
      renderOperationSearchResults();
      return;
    }
    const found = buildOperationSearchResults(opSearchState.query);
    opSearchState.results = found.items;
    opSearchState.totalMatches = found.total;
    opSearchState.sourceLabel = found.sourceLabel;
    if (!preserveSelection) opSearchState.selected.clear();
    const valid = new Set(opSearchState.results.map((entry) => entry.key));
    opSearchState.selected.forEach((key) => { if (!valid.has(key)) opSearchState.selected.delete(key); });
    renderOperationSearchResults();
    rebuildOperationSearchHighlights();
  }

  function resetOperationSearch() {
    window.clearTimeout(opSearchState.inputTimer);
    clearOperationSearchSelection();
    opSearchState.query = "";
    opSearchState.results = [];
    opSearchState.totalMatches = 0;
    if (opSearchState.dom) {
      opSearchState.dom.input.value = "";
      opSearchState.dom.clear.hidden = true;
    }
    renderOperationSearchResults();
  }

  function setupOperationSearch() {
    const dock = document.getElementById("opSearchDock");
    const fiberCanvas = document.getElementById("opSearchFiberLayer");
    if (!dock || !fiberCanvas) return;
    opSearchState.dom = {
      dock,
      input: document.getElementById("opSearchInput"),
      clear: document.getElementById("opSearchClearBtn"),
      status: document.getElementById("opSearchStatus"),
      list: document.getElementById("opSearchList"),
      footer: document.getElementById("opSearchFooter"),
      selectedLabel: document.getElementById("opSearchSelectedLabel"),
      fiberHint: document.getElementById("opSearchFiberHint"),
      fiberToggle: document.getElementById("opSearchFiberToggle"),
      clearSelection: document.getElementById("opSearchClearSelectionBtn"),
      collapse: document.getElementById("opSearchCollapseBtn"),
      body: document.getElementById("opSearchBody")
    };
    opSearchState.fiberCanvas = fiberCanvas;
    opSearchState.fiberContext = fiberCanvas.getContext("2d");
    resizeOperationSearchCanvas();
    opSearchState.root = new THREE.Group();
    opSearchState.root.name = "operation-search-highlights";
    scene.add(opSearchState.root);
    opSearchState.root.visible = false;
    const dom = opSearchState.dom;
    dom.input.addEventListener("input", () => {
      window.clearTimeout(opSearchState.inputTimer);
      opSearchState.inputTimer = window.setTimeout(() => runOperationSearch(dom.input.value), 140);
      dom.clear.hidden = !dom.input.value;
    });
    dom.input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        resetOperationSearch();
        dom.input.blur();
      }
    });
    dom.clear.addEventListener("click", resetOperationSearch);
    dom.clearSelection.addEventListener("click", clearOperationSearchSelection);
    dom.fiberToggle.addEventListener("change", () => {
      opSearchState.fiberEnabled = dom.fiberToggle.checked;
      renderOperationSearchResults();
      rebuildOperationSearchHighlights();
    });
    dom.collapse.addEventListener("click", () => {
      opSearchState.collapsed = !opSearchState.collapsed;
      dom.dock.classList.toggle("is-collapsed", opSearchState.collapsed);
      dom.collapse.innerHTML = '<span aria-hidden="true">' + (opSearchState.collapsed ? "+" : "−") + "</span>";
      dom.collapse.setAttribute("aria-label", opSearchState.collapsed ? "展开搜索面板" : "收起搜索面板");
    });
    dom.list.addEventListener("change", (event) => {
      const checkbox = event.target.closest("[data-search-check]");
      if (!checkbox) return;
      setOperationSearchSelection(Number(checkbox.dataset.searchCheck), checkbox.checked);
    });
    dom.list.addEventListener("click", (event) => {
      const location = event.target.closest("[data-search-code]");
      if (location && !location.disabled) {
        event.preventDefault();
        event.stopPropagation();
        focusOperationSearchLocation(Number(location.dataset.searchResult), location.dataset.searchCode);
        return;
      }
      const focus = event.target.closest("[data-search-focus]");
      if (focus) {
        event.preventDefault();
        focusOperationSearchResult(Number(focus.dataset.searchFocus));
      }
    });
    renderOperationSearchResults();
    setOperationSearchMode(mode === "editor");
  }

  function renderOperationUI() {
    updateTopStats();
    renderOperationInspector();
    drawMinimap();
    updateHoverMarker();
    updateCameraViewportOffset();
  }

  function selectCargo(cargoId, layerId, silent) {
    const cargo = getCargo(cargoId);
    if (!cargo || !cargo.layers.length) return;
    selectedShelfUnit = null;
    selected.cargoId = cargoId;
    selected.layerId = cargo.layers.some((layer) => layer.id === layerId) ? layerId : cargo.layers[cargo.layers.length - 1].id;
    lastOperationSelection = { ...selected };
    renderOperationUI();
    if (mode === "operation") setOperationTab();
    if (!silent) hideHover();
  }

  function deselectCargo() {
    selectedShelfUnit = null;
    selected = { cargoId: null, layerId: null };
    lastOperationSelection = { cargoId: null, layerId: null };
    renderOperationUI();
  }

  function requireEditorForMutation() {
    if (mode === "editor") return true;
    showToast("请进入库区编辑后修改。", "warning", "!");
    return false;
  }

  function setSelectedLayerHeight(value) {
    if (!requireEditorForMutation()) return;
    const layer = getSelectedLayer();
    const cargo = getSelectedCargo();
    if (!layer || !cargo) return;
    const next = snapPalletHeight(value);
    if (next === layer.height) return;
    layer.height = next;
    rebuildCargo(cargo.id);
    renderOperationUI();
    saveState(true);
    showToast("第 " + (cargo.layers.findIndex((entry) => entry.id === layer.id) + 1) + " 层高度调整为 " + formatHeight(next) + "m。", "success", "↕");
  }

  function addLayerToCargo() {
    if (!requireEditorForMutation()) return;
    const cargo = getSelectedCargo();
    if (!cargo) return;
    if (cargo.rackId) {
      showToast("货架一个托盘位只放一托，请先拖到地面再叠放。", "warning", "!");
      return;
    }
    if (cargo.layers.length >= MAX_LAYERS) {
      showToast("单格最多叠放 3 托。", "warning", "!");
      return;
    }
    const layer = makeLayer(1.3, [], cargoVariantFor(cargo, cargo.layers[cargo.layers.length - 1]));
    cargo.layers.push(layer);
    selected.layerId = layer.id;
    lastOperationSelection = { ...selected };
    rebuildCargo(cargo.id);
    renderOperationUI();
    saveState(true);
    showToast("已在顶层加入标准托盘。", "success", "↑");
  }

  function removeSelectedLayer() {
    if (!requireEditorForMutation()) return;
    const cargo = getSelectedCargo();
    const layer = getSelectedLayer();
    if (!cargo || !layer) return;
    const index = cargo.layers.findIndex((entry) => entry.id === layer.id);
    cargo.layers.splice(index, 1);
    if (!cargo.layers.length) {
      removeCargoObject(cargo.id, true);
      showToast("最后一层已移除，整叠货物已清空。", "success", "−");
      return;
    }
    selected.layerId = cargo.layers[Math.min(index, cargo.layers.length - 1)].id;
    lastOperationSelection = { ...selected };
    rebuildCargo(cargo.id);
    renderOperationUI();
    saveState(true);
    showToast("已移除第 " + (index + 1) + " 层托盘。", "success", "−");
  }

  function removeLayerByIndex(cargoId, index) {
    if (!requireEditorForMutation()) return;
    const cargo = getCargo(cargoId);
    if (!cargo) return;
    if (index < 0 || index >= cargo.layers.length) return;
    const layer = cargo.layers[index];
    cargo.layers.splice(index, 1);
    if (!cargo.layers.length) {
      removeCargoObject(cargoId, true);
      showToast("最后一层已移除，整叠货物已清空。", "success", "−");
      return;
    }
    selected.cargoId = cargo.id;
    selected.layerId = cargo.layers[Math.min(index, cargo.layers.length - 1)].id;
    lastOperationSelection = { ...selected };
    rebuildCargo(cargo.id);
    renderOperationUI();
    saveState(true);
    showToast("已移除 " + layer.id + "。", "success", "−");
  }

  function removeCargoObject(cargoId, fromLayerRemoval) {
    if (!requireEditorForMutation()) return;
    const index = layout.objects.findIndex((obj) => obj.id === cargoId);
    if (index < 0) return;
    layout.objects.splice(index, 1);
    if (selected.cargoId === cargoId) selected = { cargoId: null, layerId: null };
    if (lastOperationSelection.cargoId === cargoId) lastOperationSelection = { cargoId: null, layerId: null };
    renderAllObjects();
    renderOperationUI();
    saveState(true);
    if (!fromLayerRemoval) showToast("整叠货物已移除。", "success", "×");
  }

  function addPalletToGrid() {
    if (!requireEditorForMutation()) return;
    const cell = findFreeCell(["operation", "concrete", "throughput"]);
    if (!cell) {
      showToast("当前仓库没有可用仓位，请先在库区编辑中扩展格子。", "warning", "!");
      return;
    }
    const cargo = makeCargoObject(cell.col, cell.row, [makeLayer(1.3, [])], 0);
    layout.objects.push(cargo);
    selected = { cargoId: cargo.id, layerId: cargo.layers[0].id };
    lastOperationSelection = { ...selected };
    renderAllObjects();
    renderOperationUI();
    saveState(true);
    showToast("标准托盘已投放。", "success", "+");
  }

  function addLayerTagToSelected(value) {
    if (!requireEditorForMutation()) return;
    const layer = getSelectedLayer();
    if (!layer) return;
    const tag = String(value || "").trim().slice(0, 12);
    if (!tag) return;
    if (layer.tags.includes(tag)) {
      showToast("标签「" + tag + "」已存在。", "warning", "!");
      return;
    }
    if (layer.tags.length >= MAX_TAGS) {
      showToast("单个托盘最多添加 " + MAX_TAGS + " 个标签。", "warning", "!");
      return;
    }
    layer.tags.push(tag);
    saveState(true);
    renderOperationUI();
    showToast("已添加属性标签「" + tag + "」。", "success", "+");
  }

  function removeLayerTag(tag) {
    const layer = getSelectedLayer();
    if (!layer) return;
    layer.tags = layer.tags.filter((entry) => entry !== tag);
    saveState(true);
    renderOperationUI();
    showToast("已移除标签「" + tag + "」。", "success", "×");
  }

  function togglePresetTag(tag) {
    const layer = getSelectedLayer();
    if (!layer) return;
    if (layer.tags.includes(tag)) {
      removeLayerTag(tag);
    } else {
      addLayerTagToSelected(tag);
    }
  }

  function getMinimapMetrics() {
    const canvas = dom.minimap;
    const ratio = 2;
    const cw = canvas.width / ratio;
    const ch = canvas.height / ratio;
    const pad = 18;
    const scale = Math.min((cw - pad * 2) / layout.cols, (ch - pad * 2 - 10) / layout.rows);
    return {
      ctx: canvas.getContext("2d"),
      ratio,
      cw,
      ch,
      scale,
      ox: (cw - layout.cols * scale) / 2,
      oy: (ch - layout.rows * scale) / 2 + 4
    };
  }

  function drawMinimap() {
    if (!dom.minimap) return;
    const map = getMinimapMetrics();
    const { ctx, cw, ch, scale, ox, oy, ratio } = map;
    minimapTransform = { scale, ox, oy, cw, ch };
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = "#07151b";
    ctx.fillRect(0, 0, cw, ch);

    // Floor cells.
    for (let row = 0; row < layout.rows; row += 1) {
      for (let col = 0; col < layout.cols; col += 1) {
        ctx.fillStyle = FLOOR_DEFS[floorAt(col, row)].map;
        ctx.fillRect(ox + col * scale, oy + row * scale, scale, scale);
      }
    }

    // Grid.
    ctx.strokeStyle = "rgba(194,225,216,0.14)";
    ctx.lineWidth = 1;
    for (let c = 0; c <= layout.cols; c += 1) {
      ctx.beginPath();
      ctx.moveTo(ox + c * scale, oy);
      ctx.lineTo(ox + c * scale, oy + layout.rows * scale);
      ctx.stroke();
    }
    for (let r = 0; r <= layout.rows; r += 1) {
      ctx.beginPath();
      ctx.moveTo(ox, oy + r * scale);
      ctx.lineTo(ox + layout.cols * scale, oy + r * scale);
      ctx.stroke();
    }

    // Objects.
    layout.objects.forEach((obj) => {
      if (obj.kind === "bigRack") {
        objectFootprint(obj).forEach((cell) => {
          ctx.fillStyle = "rgba(219,158,66,0.33)";
          ctx.fillRect(ox + cell.col * scale + 1, oy + cell.row * scale + 1, scale - 2, scale - 2);
          ctx.strokeStyle = "rgba(235,190,98,0.6)";
          ctx.lineWidth = 1;
          ctx.strokeRect(ox + cell.col * scale + 1.5, oy + cell.row * scale + 1.5, scale - 3, scale - 3);
        });
        return;
      }
      if (obj.kind === "smallShelf") {
        const cells = objectFootprint(obj);
        ctx.fillStyle = "rgba(126,217,181,0.5)";
        ctx.strokeStyle = "#92ecc9";
        ctx.lineWidth = 1;
        cells.forEach((cell) => {
          ctx.fillRect(ox + cell.col * scale + 1, oy + cell.row * scale + 1, scale - 2, scale - 2);
          ctx.strokeRect(ox + cell.col * scale + 1, oy + cell.row * scale + 1, scale - 2, scale - 2);
        });
        return;
      }
      if (obj.kind === "cargo") {
        if (!obj.layers.length) return;
        const current = selected.cargoId === obj.id;
        ctx.fillStyle = current ? "#ffd36b" : "#d39a5b";
        ctx.fillRect(ox + obj.col * scale + 2, oy + obj.row * scale + 2, scale - 4, scale - 4);
        ctx.strokeStyle = "rgba(34,27,18,0.72)";
        ctx.lineWidth = 1;
        ctx.strokeRect(ox + obj.col * scale + 2.5, oy + obj.row * scale + 2.5, scale - 5, scale - 5);
        for (let i = 0; i < obj.layers.length; i += 1) {
          ctx.fillStyle = "rgba(36,30,21,0.65)";
          ctx.fillRect(ox + obj.col * scale + scale - 5 - i * 2, oy + obj.row * scale + scale - 5, 1, 2);
        }
        return;
      }
      // Furniture (the scan/pack desk spans two cells).
      ctx.fillStyle = obj.kind === "desk" ? "#78acc0" : obj.kind === "jack" ? "#e4b947" : obj.kind === "container" ? "#4f8790" : obj.kind === "cabinet" ? "#d07868" : "#9db27e";
      objectFootprint(obj).forEach((cell) => {
        ctx.fillRect(ox + cell.col * scale + 3, oy + cell.row * scale + 3, scale - 6, scale - 6);
      });
    });

    if (selected.cargoId) {
      const cargo = getCargo(selected.cargoId);
      if (cargo) {
        ctx.strokeStyle = "#ffe6a1";
        ctx.lineWidth = 2;
        ctx.strokeRect(ox + cargo.col * scale + 1, oy + cargo.row * scale + 1, scale - 2, scale - 2);
      }
    }

    // Border + compass.
    ctx.strokeStyle = "#496965";
    ctx.lineWidth = 1;
    ctx.strokeRect(ox - 3, oy - 3, layout.cols * scale + 6, layout.rows * scale + 6);
    ctx.fillStyle = "rgba(223,236,227,0.55)";
    ctx.font = '7.5px "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("GRID " + layout.cols + "×" + layout.rows, 8, ch - 7);
    ctx.fillText("N", cw - 14, 13);
    ctx.beginPath();
    ctx.moveTo(cw - 11, 18);
    ctx.lineTo(cw - 11, 26);
    ctx.moveTo(cw - 11, 18);
    ctx.lineTo(cw - 14, 22);
    ctx.moveTo(cw - 11, 18);
    ctx.lineTo(cw - 8, 22);
    ctx.stroke();
  }

  function onMinimapClick(event) {
    if (!minimapTransform) return;
    const rect = dom.minimap.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * minimapTransform.cw;
    const py = ((event.clientY - rect.top) / rect.height) * minimapTransform.ch;
    const col = Math.floor((px - minimapTransform.ox) / minimapTransform.scale);
    const row = Math.floor((py - minimapTransform.oy) / minimapTransform.scale);
    if (!inBounds(col, row)) return;
    const cargo = layout.objects.find((obj) => obj.kind === "cargo" && obj.layers.length && objectFootprint(obj).some((c) => c.col === col && c.row === row));
    if (cargo) {
      selectCargo(cargo.id, cargo.layers[cargo.layers.length - 1].id);
      const center = cellCenter(col, row);
      cameraState.target.x = center.x;
      cameraState.target.z = center.z;
      cameraState.current.x = center.x;
      cameraState.current.z = center.z;
    } else {
      showToast("此处没有货物。可在库区编辑中调整布局。", "warning", "·");
    }
  }

  function showToast(text, tone, icon) {
    if (!dom.toast) return;
    dom.toast.classList.remove("is-visible", "is-warning", "is-error");
    dom.toast.classList.add(tone === "warning" ? "is-warning" : tone === "error" ? "is-error" : "is-success");
    dom.toastIcon.textContent = icon || (tone === "warning" ? "!" : tone === "error" ? "×" : "OK");
    dom.toastText.textContent = text;
    void dom.toast.offsetWidth;
    dom.toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.remove("is-visible"), 2600);
  }

  // -------------------------------------------------------------------------
  // Picking, hover and operation drag
  // -------------------------------------------------------------------------
  function setRayFromClient(clientX, clientY) {
    const rect = dom.scene.getBoundingClientRect();
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
  }

  function pickCargoAt(clientX, clientY) {
    if (!cargoInteractive.length) return null;
    setRayFromClient(clientX, clientY);
    const hits = raycaster.intersectObjects(cargoInteractive, false);
    for (let i = 0; i < hits.length; i += 1) {
      const data = hits[i].object.userData;
      if (!data.cargoId) continue;
      const cargo = getCargo(data.cargoId);
      if (!cargo) continue;
      const layer = cargo.layers.find((entry) => entry.id === data.layerId);
      if (layer) return { cargo, layer, point: hits[i].point };
    }
    return null;
  }

  function pickOperationAt(clientX, clientY) {
    if (!editorPickables.length) return null;
    setRayFromClient(clientX, clientY);
    const hits = raycaster.intersectObjects(editorPickables, false);
    for (let i = 0; i < hits.length; i += 1) {
      const data = hits[i].object.userData;
      const object = data.objectId ? getObject(data.objectId) : null;
      if (!object) continue;
      if (object.kind === "smallShelf") {
        const bay = Number(data.shelfBay);
        if (Number.isInteger(bay) && bay >= 0 && bay < object.length) {
          return { kind: "shelfUnit", shelf: object, bay, point: hits[i].point };
        }
        return null;
      }
      // Big racks and wall-brand elements are not grabbable in operations.
      if (object.kind === "bigRack" || object.kind === "brand") return null;
      if (object.kind === "cargo") {
        const layer = object.layers.find((entry) => entry.id === data.layerId);
        if (layer) return { kind: "cargo", cargo: object, layer, point: hits[i].point };
        return null;
      }
      if (object.kind === "desk" || object.kind === "jack" || object.kind === "restTable" || object.kind === "container" || object.kind === "cabinet") {
        return { kind: "furniture", object, point: hits[i].point };
      }
      return null;
    }
    return null;
  }

  function pickEditorObjectAt(clientX, clientY) {
    if (!editorPickables.length) return null;
    setRayFromClient(clientX, clientY);
    const hits = raycaster.intersectObjects(editorPickables, false);
    for (let i = 0; i < hits.length; i += 1) {
      const objectId = hits[i].object.userData.objectId;
      if (!objectId) continue;
      const object = getObject(objectId);
      if (object) return object;
    }
    return null;
  }

  function hideHover() {
    if (!dom.hoverCard) return;
    dom.hoverCard.hidden = true;
    dom.scene.classList.remove("is-hovering");
    hoverState = { kind: null, cargoId: null, layerId: null, objectId: null, col: null, row: null };
    if (hoverMarker) hoverMarker.visible = false;
  }

  function updateHover(clientX, clientY) {
    if (mode !== "operation") {
      hideHover();
      return;
    }
    const hit = pickOperationAt(clientX, clientY);
    if (!hit) {
      hideHover();
      return;
    }
    if (hit.kind === "shelfUnit" || hit.kind === "cargo") {
      hideHover();
      return;
    }
    if (hit.kind === "cargo") {
      const index = hit.cargo.layers.findIndex((entry) => entry.id === hit.layer.id);
      hoverState = { kind: "cargo", cargoId: hit.cargo.id, layerId: hit.layer.id, objectId: hit.cargo.id, col: hit.cargo.col, row: hit.cargo.row };
      const allTags = hit.layer.tags;
      const tags = allTags.length
        ? allTags.slice(0, 3).join(" · ") + (allTags.length > 3 ? " +" + (allTags.length - 3) : "")
        : "未标记";
      dom.hoverType.textContent = cargoVariantLabel(hit.cargo, hit.layer) + " · L" + (index + 1);
      const hoverBinLabel = cargoLocationLabel(hit.cargo);
      const hoverItems = cargoItemLabels(hit.cargo);
      dom.hoverName.textContent = hit.cargo.id + (hoverBinLabel ? " · " + hoverBinLabel : "") + (hoverItems.length ? " · " + hoverItems.join(" / ") : "");
      dom.hoverMeta.textContent = hit.cargo.layers.length + " 托 · " + formatHeight(hit.layer.height) + "m · " + tags;
    } else {
      const object = hit.object;
      const def = OBJECT_DEFS[object.kind] || { label: "设施", short: "FURNITURE" };
      hoverState = { kind: "furniture", cargoId: null, layerId: null, objectId: object.id, col: object.col, row: object.row };
      dom.hoverType.textContent = def.label;
      dom.hoverName.textContent = object.id;
      dom.hoverMeta.textContent = "可拖动移位 · " + def.short;
    }
    dom.hoverCard.hidden = false;
    const cardW = 198;
    let left = clientX + 16;
    let top = clientY + 12;
    if (left + cardW > window.innerWidth - 10) left = clientX - cardW - 8;
    if (top + 96 > window.innerHeight - 10) top = clientY - 98;
    dom.hoverCard.style.left = Math.max(8, left) + "px";
    dom.hoverCard.style.top = Math.max(8, top) + "px";
    dom.scene.classList.add("is-hovering");
    updateHoverMarker();
  }

  let cargoDragMarker = null;

  let rackDropMarker = null;

  function hideRackDropMarker() {
    if (rackDropMarker) rackDropMarker.visible = false;
  }

  function cleanupCargoDrag() {
    if (dragState && dragState.temp) {
      dragRoot.remove(dragState.temp);
      dragState.temp.traverse((node) => { if (node.geometry) node.geometry.dispose(); });
    }
    dragState = null;
    if (cargoDragMarker) cargoDragMarker.visible = false;
    hideRackDropMarker();
    dom.dragHud.hidden = true;
    document.body.classList.remove("is-dragging");
    dom.scene.classList.remove("is-grabbing-pallet");
    pointer.mode = null;
  }

  function restoreCargoDragSnapshot() {
    if (!dragState) return;
    const cargo = getCargo(dragState.cargoId);
    if (cargo) {
      cargo.layers = dragState.fullLayers;
      if (dragState.fromRack) {
        cargo.rackId = dragState.originRackId;
        cargo.rackSlotId = dragState.originRackSlotId;
        cargo.col = dragState.origin.col;
        cargo.row = dragState.origin.row;
      }
    }
    const selectedLayerId = dragState.sourceLayers[dragState.sourceLayers.length - 1].id;
    cleanupCargoDrag();
    renderAllObjects();
    selected = { cargoId: cargo ? cargo.id : null, layerId: selectedLayerId };
    if (!getSelectedCargo()) selected = { cargoId: null, layerId: null };
    renderOperationUI();
  }

  function cancelCargoDrag() {
    if (!dragState) return;
    restoreCargoDragSnapshot();
    showToast("已取消移动。", "warning", "↩");
  }

  function cleanupFurnitureDrag() {
    if (cargoDragMarker) cargoDragMarker.visible = false;
    furnitureDrag = null;
    dom.dragHud.hidden = true;
    document.body.classList.remove("is-dragging");
    dom.scene.classList.remove("is-grabbing-pallet");
    pointer.mode = null;
  }

  function cancelFurnitureDrag() {
    if (!furnitureDrag) return;
    furnitureDrag.group.position.set(furnitureDrag.startX, furnitureDrag.startY, furnitureDrag.startZ);
    cleanupFurnitureDrag();
    renderOperationUI();
    showToast("已取消移动。", "warning", "↩");
  }

  // -------------------------------------------------------------------------
  // Pointer management (shared by operation and editor)
  // -------------------------------------------------------------------------
  function setPanMode(active) {
    panMode = !!active;
    dom.scene.classList.toggle("is-pan-mode", panMode);
    document.body.classList.toggle("is-pan-mode", panMode);
    if (dom.panModeBtn) {
      dom.panModeBtn.classList.toggle("is-active", panMode);
      dom.panModeBtn.setAttribute("aria-pressed", panMode ? "true" : "false");
    }
    if (panMode) {
      hideHover();
      if (mode === "editor") hideEditorGhost();
      showToast("平移模式：拖动画面移动视角，再点一次退出。", "success", "✥");
    }
  }

  function togglePanMode() {
    setPanMode(!panMode);
  }

  function startPan() {
    markCameraCustom();
    dom.scene.classList.add("is-panning");
  }

  function updatePan(dx, dy) {
    if (!camera || !dx && !dy) return;
    const ppw = cameraState.baseHeight / Math.max(0.01, cameraState.zoom) / Math.max(1, window.innerHeight);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    let rightX = right.x;
    let rightZ = right.z;
    const rightLen = Math.hypot(rightX, rightZ);
    if (rightLen > 0.0001) {
      rightX /= rightLen;
      rightZ /= rightLen;
    }
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const groundUp = new THREE.Vector2(up.x, up.z);
    const upLen = groundUp.length();
    if (upLen > 0.0001) groundUp.multiplyScalar(1 / upLen);
    const shiftX = -dx * ppw * rightX + (upLen > 0.0001 ? (dy * ppw / upLen) * groundUp.x : 0);
    const shiftZ = -dx * ppw * rightZ + (upLen > 0.0001 ? (dy * ppw / upLen) * groundUp.y : 0);
    const halfW = layout.cols * CELL / 2 + 10;
    const halfD = layout.rows * CELL / 2 + 10;
    const nx = clamp(cameraState.target.x + shiftX, -halfW, halfW);
    const nz = clamp(cameraState.target.z + shiftZ, -halfD, halfD);
    cameraState.target.x = nx;
    cameraState.target.z = nz;
    cameraState.current.x = nx;
    cameraState.current.z = nz;
  }

  function startOrbit(clientX, clientY) {
    pointer.orbitStart = {
      x: clientX,
      y: clientY,
      az: cameraState.targetAz,
      el: cameraState.targetEl
    };
    markCameraCustom();
    dom.scene.classList.add("is-rotating");
  }

  function updateOrbit(clientX, clientY) {
    if (!pointer.orbitStart) return;
    const dx = clientX - pointer.orbitStart.x;
    const dy = clientY - pointer.orbitStart.y;
    cameraState.targetAz = clamp(pointer.orbitStart.az - dx * 0.0052, 0.3, 2.84);
    cameraState.targetEl = clamp(pointer.orbitStart.el - dy * 0.0045, 0.3, 1.47);
  }

  function onPointerDown(event) {
    if (event.button === 2 || event.button === 1) {
      event.preventDefault();
      pointer.down = true;
      pointer.button = event.button;
      pointer.startX = event.clientX;
      pointer.startY = event.clientY;
      pointer.lastX = event.clientX;
      pointer.lastY = event.clientY;
      pointer.moved = false;
      pointer.pointerId = event.pointerId;
      if (event.button === 1 || (event.button === 2 && event.shiftKey)) {
        pointer.mode = "pan";
        startPan();
      } else {
        pointer.mode = "orbit";
        startOrbit(event.clientX, event.clientY);
      }
      dom.scene.setPointerCapture?.(event.pointerId);
      return;
    }
    if (event.button !== 0) return;
    if (panMode) {
      event.preventDefault();
      pointer.down = true;
      pointer.button = 0;
      pointer.startX = event.clientX;
      pointer.startY = event.clientY;
      pointer.lastX = event.clientX;
      pointer.lastY = event.clientY;
      pointer.moved = false;
      pointer.pointerId = event.pointerId;
      pointer.mode = "pan";
      startPan();
      dom.scene.setPointerCapture?.(event.pointerId);
      return;
    }
    pointer.down = true;
    pointer.button = 0;
    pointer.startX = event.clientX;
    pointer.startY = event.clientY;
    pointer.lastX = event.clientX;
    pointer.lastY = event.clientY;
    pointer.moved = false;
    pointer.pointerId = event.pointerId;
    dom.scene.setPointerCapture?.(event.pointerId);

    if (mode === "editor") {
      handleEditorPointerDown(event);
      return;
    }

    hideHover();
    const hit = pickOperationAt(event.clientX, event.clientY);
    // The operation view is read-only. A click still selects cargo for
    // inspection, while any drag rotates the camera.
    pointer.operationHitCargo = false;
    if (hit && hit.kind === "cargo") {
      selectCargo(hit.cargo.id, hit.layer.id, true);
      pointer.operationHitCargo = true;
    } else if (hit && hit.kind === "shelfUnit") {
      selectShelfUnit(hit.shelf.id, hit.bay);
      pointer.operationHitCargo = true;
    }
    pointer.mode = "orbit-pending";
    startOrbit(event.clientX, event.clientY);
    event.preventDefault();
  }

  function onPointerMove(event) {
    if (!pointer.down) {
      if (panMode) return;
      if (mode === "operation") updateHover(event.clientX, event.clientY);
      else handleEditorHover(event);
      return;
    }
    const dx = event.clientX - pointer.lastX;
    const dy = event.clientY - pointer.lastY;
    pointer.lastX = event.clientX;
    pointer.lastY = event.clientY;
    const totalDx = event.clientX - pointer.startX;
    const totalDy = event.clientY - pointer.startY;
    const distance = Math.hypot(totalDx, totalDy);

    if (pointer.mode === "pan") {
      updatePan(dx, dy);
      event.preventDefault();
      return;
    }

    if (mode === "editor") {
      if (pointer.button === 0) handleEditorPointerMove(event, distance);
      if (pointer.mode === "orbit") updateOrbit(event.clientX, event.clientY);
      return;
    }

    if (pointer.mode === "orbit" || pointer.mode === "orbit-pending") {
      if (distance > 4) {
        pointer.mode = "orbit";
        updateOrbit(event.clientX, event.clientY);
      }
    }
    event.preventDefault();
  }

  function onPointerUp(event) {
    if (!pointer.down) return;
    if (mode === "operation") {
      if (pointer.mode === "orbit-pending") {
        const distance = Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY);
        if (distance <= 4 && !pointer.operationHitCargo) deselectCargo();
      }
    } else if (pointer.button === 0) {
      handleEditorPointerUp(event);
    }
    clearPointerState();
    if (event.pointerId !== undefined) {
      try {
        if (dom.scene.hasPointerCapture(event.pointerId)) dom.scene.releasePointerCapture(event.pointerId);
      } catch (error) {
        // ignore
      }
    }
    if (mode === "operation" && !pointer.down) updateHover(event.clientX, event.clientY);
  }

  function onPointerCancel() {
    if (dragState) cancelCargoDrag();
    if (furnitureDrag) cancelFurnitureDrag();
    if (mode === "editor") cancelEditorGesture();
    if (pointer.mode === "orbit-pending" && !pointer.operationHitCargo) deselectCargo();
    clearPointerState();
    dom.scene.classList.remove("is-rotating");
  }

  function clearPointerState() {
    pointer.down = false;
    pointer.mode = null;
    pointer.moved = false;
    pointer.pointerId = null;
    pointer.orbitStart = null;
    pointer.operationHitCargo = false;
    dom.scene.classList.remove("is-rotating", "is-panning");
  }

  function onWheel(event) {
    event.preventDefault();
    cameraState.targetZoom = clamp(cameraState.targetZoom * Math.exp(-event.deltaY * 0.0011), 0.45, 12);
    hideHover();
  }

  function onDoubleClick(event) {
    if (mode === "operation") {
      const hit = pickCargoAt(event.clientX, event.clientY);
      if (hit) return;
    }
    setCameraPreset(mode === "editor" ? "plan" : "iso");
    showToast("视角已复位。", "success", "◎");
  }

  // -------------------------------------------------------------------------
  // Editor UI & model actions
  // -------------------------------------------------------------------------
  const OBJECT_ICONS = {
    cargo: '<svg viewBox="0 0 32 32"><rect x="7" y="19" width="18" height="4" fill="#8b5f3b"/><rect x="8" y="12" width="16" height="8" fill="#c58c56"/><rect x="11" y="6" width="13" height="7" fill="#d6a068"/><rect x="8" y="14" width="16" height="1" fill="#eddaae"/><rect x="14" y="12" width="4" height="8" fill="#eedbb4"/><rect x="17" y="8" width="4" height="1" fill="#5f3c23"/></svg>',
    bigRack: '<svg viewBox="0 0 32 32"><rect x="6" y="5" width="3" height="24" fill="#224a73"/><rect x="23" y="5" width="3" height="24" fill="#2b5c8b"/><rect x="16" y="5" width="2" height="24" fill="#1b3d60"/><rect x="8" y="15" width="16" height="3" fill="#b56a26"/><rect x="8" y="24" width="16" height="2" fill="#6b4c2a"/><rect x="6" y="3" width="3" height="2" fill="#ffd06b"/><rect x="23" y="3" width="3" height="2" fill="#ffd06b"/></svg>',
    smallShelf: '<svg viewBox="0 0 32 32"><rect x="6" y="4" width="2" height="25" fill="#224a73"/><rect x="24" y="4" width="2" height="25" fill="#2b5c8b"/><rect x="8" y="8" width="16" height="2" fill="#b56a26"/><rect x="8" y="15" width="16" height="2" fill="#b56a26"/><rect x="8" y="22" width="16" height="2" fill="#b56a26"/><rect x="8" y="28" width="16" height="2" fill="#b56a26"/><rect x="11" y="4" width="5" height="4" fill="#c08b56"/><rect x="17" y="11" width="5" height="4" fill="#d4a26e"/><rect x="10" y="18" width="5" height="4" fill="#b4814f"/></svg>',
    desk: '<svg viewBox="0 0 32 32"><rect x="3" y="19" width="26" height="3" fill="#b68a56"/><rect x="5" y="22" width="2" height="7" fill="#3e5553"/><rect x="25" y="22" width="2" height="7" fill="#3e5553"/><rect x="15" y="22" width="1" height="6" fill="#3e5553"/><rect x="7" y="8" width="5" height="10" fill="#253c3c"/><rect x="8" y="9" width="3" height="7" fill="#ff6b52"/><rect x="13" y="12" width="7" height="6" fill="#c18b58"/><rect x="21" y="11" width="5" height="7" fill="#5fb49e"/><rect x="22" y="12" width="3" height="3" fill="#d6f3d7"/><rect x="14" y="5" width="7" height="6" fill="#1d2b2e"/><rect x="15" y="6" width="5" height="4" fill="#69c7b8"/><rect x="13" y="17" width="6" height="2" fill="#e4d8bc"/></svg>',
    cabinet: '<svg viewBox="0 0 32 32"><rect x="5" y="4" width="9" height="24" fill="#596b6d"/><rect x="18" y="4" width="9" height="24" fill="#a33a2d"/><rect x="7" y="7" width="5" height="8" fill="#849697"/><rect x="20" y="7" width="5" height="8" fill="#e6d7c5"/><path d="M21 9h3M22.5 8v4" stroke="#b53b2d" stroke-width="1"/><rect x="7" y="18" width="5" height="6" fill="#2e3e40"/><rect x="20" y="18" width="5" height="6" fill="#7c2b23"/><rect x="9" y="27" width="1" height="2" fill="#2a3537"/><rect x="22" y="27" width="1" height="2" fill="#2a3537"/></svg>',
    jack: '<svg viewBox="0 0 32 32"><rect x="7" y="24" width="18" height="3" fill="#e8b84b"/><rect x="8" y="21" width="4" height="4" fill="#313e3d"/><rect x="12" y="14" width="3" height="10" fill="#e8b84b"/><rect x="15" y="10" width="13" height="3" fill="#7a8580" transform="rotate(36 15 10)"/><rect x="20" y="4" width="11" height="3" fill="#e8b84b" transform="rotate(36 20 4)"/><rect x="7" y="19" width="7" height="3" fill="#323f3e"/></svg>',
    container: '<svg viewBox="0 0 32 32"><rect x="3" y="9" width="26" height="15" rx="1" fill="#35636a"/><rect x="5" y="12" width="22" height="10" fill="#24474b"/><path d="M7 12v10M10 12v10M13 12v10M16 12v10M19 12v10M22 12v10M25 12v10" stroke="#4f7f86" stroke-width="1"/><rect x="25" y="10" width="4" height="13" fill="#d8a044"/><path d="M4 9h21" stroke="#b9d9d4" stroke-width="1"/></svg>',
    restTable: '<svg viewBox="0 0 32 32"><rect x="7" y="14" width="18" height="3" fill="#b98e5a"/><rect x="15" y="17" width="2" height="9" fill="#5d6862"/><rect x="5" y="23" width="6" height="3" fill="#789273"/><rect x="21" y="23" width="6" height="3" fill="#718a6f"/><rect x="6" y="19" width="2" height="4" fill="#53645b"/><rect x="24" y="19" width="2" height="4" fill="#53645b"/></svg>'
  };

  function buildEditorPalettes() {
    renderAssetLibrary();
  }

  function renderAssetLibrary() {
    if (!dom.assetCategoryBar || !dom.objectPalette) return;
    if (!ASSET_CATEGORIES.some((cat) => cat.key === editorState.assetCategory)) {
      editorState.assetCategory = ASSET_CATEGORIES[0].key;
    }
    dom.assetCategoryBar.innerHTML = ASSET_CATEGORIES.map((cat) => {
      const active = cat.key === editorState.assetCategory;
      return '<button class="asset-category-btn' + (active ? " is-active" : "") + '" type="button" data-asset-category="' + cat.key + '">' +
        '<span class="asset-category-icon" aria-hidden="true">' + cat.icon + "</span>" +
        '<span class="asset-category-copy"><strong>' + cat.label + "</strong><small>" + cat.short + "</small></span>" +
        "</button>";
    }).join("");
    if (editorState.assetCategory === "floor") {
      dom.objectPalette.innerHTML = FLOOR_ORDER.map((key) => {
        const def = FLOOR_DEFS[key];
        const active = editorState.tool === "paint" && editorState.floorType === key;
        const meta = def.colored ? "SOLID COLOUR FLOOR" : "ZONE FINISH";
        return '<button class="object-btn asset-btn floor-asset-btn' + (active ? " is-active" : "") + '" type="button" data-floor-type="' + key + '" style="--asset-accent:' + def.map + '">' +
          '<span class="floor-asset-swatch" style="--floor:' + def.map + ';--floor-accent:' + def.accent + '" aria-hidden="true"></span>' +
          '<span class="object-copy"><strong>' + def.label + "</strong><small>" + def.short + "</small>" +
          '<span class="asset-meta">' + meta + "</span></span>" +
          "</button>";
      }).join("");
      return;
    }
    const assets = ASSET_LIBRARY.filter((asset) => asset.category === editorState.assetCategory);
    dom.objectPalette.innerHTML = assets.map((asset) => {
      const variant = asset.variant && CARGO_VARIANTS[asset.variant];
      const accent = variant ? variant.side : (asset.color || OBJECT_DEFS[asset.kind].color);
      const badge = variant ? variant.code : asset.kind === "container" ? "OPEN TOP" : (asset.width ? asset.width + "×" + (asset.depth || 1) : "");
      const icon = asset.category === "cargo" && variant
        ? '<span class="asset-box-mark" style="--box:' + accent + '">' + asset.icon + "</span>"
        : (OBJECT_ICONS[asset.kind] || '<span class="asset-box-mark">' + (asset.icon || "•") + "</span>");
      const active = editorState.tool === "place" && editorState.assetKey === asset.key;
      return '<button class="object-btn asset-btn' + (active ? " is-active" : "") + '" type="button" data-asset-key="' + asset.key + '" style="--asset-accent:' + accent + '">' +
        '<span class="object-icon asset-icon" aria-hidden="true">' + icon + "</span>" +
        '<span class="object-copy"><strong>' + asset.label + "</strong><small>" + asset.short + "</small>" +
        '<span class="asset-meta">' + asset.footprint + (badge ? " · " + badge : "") + "</span></span>" +
        "</button>";
    }).join("");
  }

  function binSelectedCells() {
    return Array.from(binEditState.selected).map((key) => {
      const [col, row] = key.split(":").map(Number);
      return { col, row };
    }).filter((cell) => inBounds(cell.col, cell.row));
  }

  let binCodedTexture = null;
  function getBinCodedTexture() {
    if (binCodedTexture) return binCodedTexture;
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, size, size);
    // Strong cyan fill plus a bright perimeter so bound cells remain obvious
    // even on saturated colored floor zones.
    ctx.fillStyle = "rgba(38, 226, 202, 0.32)";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(150, 255, 236, 0.52)";
    ctx.lineWidth = 2;
    for (let i = -size; i < size * 2; i += 16) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(116, 255, 231, 1)";
    ctx.lineWidth = 9;
    ctx.strokeRect(4.5, 4.5, size - 9, size - 9);
    ctx.strokeStyle = "rgba(6, 71, 69, 0.95)";
    ctx.lineWidth = 3;
    ctx.strokeRect(12, 12, size - 24, size - 24);
    // Small centre diamond reads as a location pin from both top and 3D.
    ctx.fillStyle = "rgba(218, 255, 246, 0.78)";
    ctx.beginPath();
    ctx.moveTo(size / 2, size / 2 - 11);
    ctx.lineTo(size / 2 + 11, size / 2);
    ctx.lineTo(size / 2, size / 2 + 11);
    ctx.lineTo(size / 2 - 11, size / 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(5, 69, 65, 0.9)";
    ctx.lineWidth = 2;
    ctx.stroke();
    binCodedTexture = new THREE.CanvasTexture(canvas);
    binCodedTexture.magFilter = THREE.LinearFilter;
    binCodedTexture.minFilter = THREE.LinearMipmapLinearFilter;
    binCodedTexture.encoding = THREE.sRGBEncoding;
    return binCodedTexture;
  }

  function renderBinSelection() {
    if (!editorMarkerRoot) return;
    clearRoot(editorMarkerRoot);
    if (editorState.tool !== "bin") return;
    // Every coded floor cell gets a cool tint, while the current selection is
    // rendered in amber on top. One InstancedMesh keeps large bin maps cheap.
    const codedCells = [];
    const bins = layout.floorBins && typeof layout.floorBins === "object" ? layout.floorBins : {};
    Object.keys(bins).forEach((key) => {
      if (!Array.isArray(bins[key]) || !bins[key].length) return;
      const [col, row] = key.split(":").map(Number);
      if (Number.isInteger(col) && Number.isInteger(row) && inBounds(col, row)) codedCells.push({ col, row });
    });
    if (codedCells.length) {
      const geometry = new THREE.PlaneGeometry(CELL * 0.94, CELL * 0.94);
      geometry.rotateX(-Math.PI / 2);
      const codedMesh = new THREE.InstancedMesh(
        geometry,
        new THREE.MeshBasicMaterial({ map: getBinCodedTexture(), transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false }),
        codedCells.length
      );
      const matrix = new THREE.Matrix4();
      codedCells.forEach((cell, index) => {
        const center = cellCenter(cell.col, cell.row);
        matrix.makeTranslation(center.x, 0.056, center.z);
        codedMesh.setMatrixAt(index, matrix);
      });
      codedMesh.instanceMatrix.needsUpdate = true;
      codedMesh.renderOrder = 6;
      editorMarkerRoot.add(codedMesh);
    }
    const selected = binSelectedCells();
    selected.forEach((cell) => {
      const center = cellCenter(cell.col, cell.row);
      const fill = new THREE.Mesh(
        new THREE.PlaneGeometry(CELL * 0.92, CELL * 0.92),
        new THREE.MeshBasicMaterial({ color: 0xffa726, transparent: true, opacity: 0.58, side: THREE.DoubleSide, depthTest: false, depthWrite: false })
      );
      fill.rotation.x = -Math.PI / 2;
      fill.position.set(center.x, 0.062, center.z);
      fill.renderOrder = 7;
      editorMarkerRoot.add(fill);
      const half = CELL * 0.46;
      const points = [
        new THREE.Vector3(-half, 0, -half), new THREE.Vector3(half, 0, -half),
        new THREE.Vector3(half, 0, -half), new THREE.Vector3(half, 0, half),
        new THREE.Vector3(half, 0, half), new THREE.Vector3(-half, 0, half),
        new THREE.Vector3(-half, 0, half), new THREE.Vector3(-half, 0, -half)
      ];
      const line = new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(points),
        new THREE.LineBasicMaterial({ color: 0xffe6a3, transparent: true, opacity: 1, depthTest: false, depthWrite: false })
      );
      line.position.set(center.x, 0.066, center.z);
      line.renderOrder = 7;
      editorMarkerRoot.add(line);
    });
  }

  function setBinObjectsHidden(hidden) {
    binEditState.hideObjects = !!hidden;
    if (dom.binHideObjects) dom.binHideObjects.checked = binEditState.hideObjects;
    if (objectRoot) objectRoot.visible = !binEditState.hideObjects;
    if (cargoRoot) cargoRoot.visible = !binEditState.hideObjects;
    markShadowDirty();
    updateFloorTagsVisibility();
  }

  function enterBinEditMode() {
    binEditState.active = true;
    editorState.tool = "bin";
    document.body.classList.add("is-bin-editing");
    binLocationState.tab = "unbound";
    binLocationState.query = "";
    binLocationState.page = 0;
    binLocationState.selected.clear();
    binEditState.selected.clear();
    binEditState.activeCode = null;
    binEditState.dragStart = null;
    binEditState.dragCurrent = null;
    binEditState.dragging = false;
    // Bin coding is floor-first: start with the clean floor view, while the
    // switch remains available to bring all objects back.
    setBinObjectsHidden(true);
    clearBinTag();
    clearEditorSelectionState();
    cancelFloorRectanglePaint();
    hideEditorGhost();
    renderBinSelection();
    setEditorActiveClasses();
    updateEditorInspector();
    renderBinLocationLibrary();
    if (window.innerWidth <= 860) setMobileEditorSheet(false);
  }

  function exitBinEditMode() {
    binEditState.active = false;
    document.body.classList.remove("is-bin-editing");
    binLocationState.selected.clear();
    if (dom.binLocationLibrary) dom.binLocationLibrary.hidden = true;
    binEditState.selected.clear();
    binEditState.activeCode = null;
    binEditState.dragStart = null;
    binEditState.dragCurrent = null;
    binEditState.dragging = false;
    setBinObjectsHidden(false);
    clearBinTag();
    if (editorState.tool === "bin") editorState.tool = "select";
    clearRoot(editorMarkerRoot);
    updateEditorInspector();
  }

  function setBinEditMode(active) {
    if (active) enterBinEditMode();
    else {
      exitBinEditMode();
      setEditorToolSelect();
    }
  }

  function binCoveredCodes(cells) {
    const counts = new Map();
    cells.forEach((cell) => {
      floorBinCodesAt(cell.col, cell.row).forEach((code) => counts.set(code, (counts.get(code) || 0) + 1));
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }

  function allBinCodeSummaries() {
    const byCode = new Map();
    const bins = floorBinsObject();
    Object.keys(bins).forEach((key) => {
      if (!Array.isArray(bins[key])) return;
      const [col, row] = key.split(":").map(Number);
      if (!Number.isInteger(col) || !Number.isInteger(row) || !inBounds(col, row)) return;
      bins[key].forEach((code) => {
        if (typeof code !== "string" || !code) return;
        if (!byCode.has(code)) byCode.set(code, []);
        byCode.get(code).push({ col, row });
      });
    });
    return [...byCode.entries()]
      .map(([code, cells]) => ({ code, cells }))
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  function binRectangleCells(start, end) {
    if (!start || !end) return [];
    const minCol = Math.min(start.col, end.col);
    const maxCol = Math.max(start.col, end.col);
    const minRow = Math.min(start.row, end.row);
    const maxRow = Math.max(start.row, end.row);
    const cells = [];
    for (let row = minRow; row <= maxRow; row += 1) {
      for (let col = minCol; col <= maxCol; col += 1) {
        if (inBounds(col, row)) cells.push({ col, row });
      }
    }
    return cells;
  }


  function boundBinCodeMap() {
    const map = new Map();
    const bins = floorBinsObject();
    Object.keys(bins).forEach((key) => {
      if (!Array.isArray(bins[key])) return;
      const [col, row] = key.split(":").map(Number);
      if (!Number.isInteger(col) || !Number.isInteger(row) || !inBounds(col, row)) return;
      bins[key].forEach((code) => {
        if (typeof code !== "string" || !code) return;
        map.set(code, (map.get(code) || 0) + 1);
      });
    });
    return map;
  }

  function orderedBoundBinCodes(boundMap) {
    const codes = currentLocationCodes();
    const rank = currentLocationRank();
    const fromDirectory = codes.filter((code) => boundMap.has(code));
    const extras = [...boundMap.keys()]
      .filter((code) => !rank.has(code))
      .sort((a, b) => a.localeCompare(b, "zh-CN"));
    return fromDirectory.concat(extras);
  }

  function orderedUnboundBinCodes(boundMap) {
    return currentLocationCodes().filter((code) => !boundMap.has(code));
  }

  function binLocationCodesForTab(tab, boundMap) {
    return tab === "bound" ? orderedBoundBinCodes(boundMap) : orderedUnboundBinCodes(boundMap);
  }

  function binLocationFilteredCodes(tab, query, boundMap) {
    const list = binLocationCodesForTab(tab, boundMap);
    const normalized = String(query || "").trim().toLowerCase();
    if (!normalized) return list;
    return list.filter((code) => code.toLowerCase().includes(normalized));
  }

  function binLocationPendingCodes() {
    const boundMap = boundBinCodeMap();
    const rank = currentLocationRank();
    return [...binLocationState.selected]
      .filter((code) => !boundMap.has(code) && rank.has(code))
      .sort((a, b) => rank.get(a) - rank.get(b));
  }

  function binLocationPageState() {
    const boundMap = boundBinCodeMap();
    const filtered = binLocationFilteredCodes(binLocationState.tab, binLocationState.query, boundMap);
    const pageCount = Math.max(1, Math.ceil(filtered.length / binLocationState.pageSize));
    binLocationState.page = Math.max(0, Math.min(binLocationState.page, pageCount - 1));
    const start = binLocationState.page * binLocationState.pageSize;
    return {
      boundMap,
      filtered,
      pageCodes: filtered.slice(start, start + binLocationState.pageSize),
      pageCount,
      pageIndex: binLocationState.page
    };
  }

  function renderBinPendingBind() {
    if (!dom.binPendingBind) return;
    const codes = binLocationPendingCodes();
    const floorCount = binSelectedCells().length;
    const show = binEditState.active && codes.length > 0;
    dom.binPendingBind.hidden = !show;
    if (dom.binPendingCountLeft) dom.binPendingCountLeft.textContent = codes.length;
    if (!show) return;
    if (dom.binPendingCountRight) dom.binPendingCountRight.textContent = codes.length;
    if (dom.binPendingList) {
      dom.binPendingList.innerHTML = codes.slice(0, 6).map((code) =>
        '<span class="bin-pending-code">' + escapeHtml(code) + "</span>"
      ).join("") + (codes.length > 6 ? '<span class="bin-pending-more">+' + (codes.length - 6) + "</span>" : "");
    }
    if (dom.binBindSelectedBtn) {
      dom.binBindSelectedBtn.disabled = !floorCount;
      dom.binBindSelectedBtn.textContent = floorCount
        ? "绑定所选库位（" + codes.length + "）"
        : "先选择地坪";
    }
    if (dom.binClearPendingBtn) dom.binClearPendingBtn.disabled = false;
  }

  function renderBinLocationLibrary() {
    if (!dom.binLocationLibrary) return;
    if (!binEditState.active) {
      dom.binLocationLibrary.hidden = true;
      return;
    }
    const view = binLocationPageState();
    const boundMap = view.boundMap;
    const boundCodes = orderedBoundBinCodes(boundMap);
    const unboundCodes = orderedUnboundBinCodes(boundMap);
    const validUnbound = new Set(unboundCodes);
    [...binLocationState.selected].forEach((code) => {
      if (!validUnbound.has(code)) binLocationState.selected.delete(code);
    });
    dom.binLocationLibrary.hidden = false;
    if (dom.binLocationTotal) dom.binLocationTotal.textContent = (boundCodes.length + unboundCodes.length).toLocaleString("zh-CN") + " 个";
    if (dom.binBoundCount) dom.binBoundCount.textContent = boundCodes.length;
    if (dom.binUnboundCount) dom.binUnboundCount.textContent = unboundCodes.length;
    $$("[data-bin-location-tab]", dom.binLocationLibrary).forEach((button) => {
      const active = button.dataset.binLocationTab === binLocationState.tab;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", active ? "true" : "false");
    });
    if (dom.binLocationSearch && dom.binLocationSearch.value !== binLocationState.query) {
      dom.binLocationSearch.value = binLocationState.query;
    }
    if (dom.binLocationSelectPageBtn) {
      dom.binLocationSelectPageBtn.hidden = binLocationState.tab !== "unbound";
      const allPageSelected = view.pageCodes.length > 0 && view.pageCodes.every((code) => binLocationState.selected.has(code));
      dom.binLocationSelectPageBtn.textContent = allPageSelected ? "取消本页" : "全选本页";
      dom.binLocationSelectPageBtn.disabled = !view.pageCodes.length;
    }
    if (dom.binLocationClearSelectedBtn) {
      dom.binLocationClearSelectedBtn.hidden = binLocationState.selected.size === 0;
    }
    if (dom.binLocationList) {
      if (!view.pageCodes.length) {
        dom.binLocationList.innerHTML = '<span class="bin-location-empty">' +
          (binLocationState.query
            ? "没有匹配「" + escapeHtml(binLocationState.query) + "」的库位。"
            : (binLocationState.tab === "bound" ? "还没有已完成绑定的库位。" : "所有库位均已完成绑定。")) +
          "</span>";
      } else {
        dom.binLocationList.innerHTML = view.pageCodes.map((code) => {
          const bound = view.boundMap.has(code);
          const selected = !bound && binLocationState.selected.has(code);
          const active = code === binEditState.activeCode;
          return '<button type="button" class="bin-location-row' +
            (selected ? " is-selected" : "") + (active ? " is-active" : "") +
            '" data-bin-location-code="' + escapeHtml(code) + '" data-bin-location-action="' +
            (bound ? "focus" : "toggle") + '" aria-pressed="' + (selected ? "true" : "false") +
            '" title="' + (bound ? "查看此库位覆盖的地坪" : "勾选此未绑定库位") + '">' +
            '<span class="bin-location-check" aria-hidden="true">' + (bound ? "✓" : (selected ? "✓" : "")) + "</span>" +
            "<code>" + escapeHtml(code) + "</code>" +
            '<span class="bin-location-meta">' + (bound ? (view.boundMap.get(code) || 1) + " 格" : "未绑定") + "</span>" +
            "</button>";
        }).join("");
      }
    }
    if (dom.binLocationPage) dom.binLocationPage.textContent = (view.pageIndex + 1) + " / " + view.pageCount;
    if (dom.binLocationPrev) dom.binLocationPrev.disabled = view.pageIndex <= 0;
    if (dom.binLocationNext) dom.binLocationNext.disabled = view.pageIndex >= view.pageCount - 1;
    if (dom.binPendingCountLeft) dom.binPendingCountLeft.textContent = binLocationState.selected.size;
    renderBinPendingBind();
  }

  function clearBinLocationSelection() {
    binLocationState.selected.clear();
    renderBinLocationLibrary();
  }

  function toggleBinLocationCode(code) {
    const boundMap = boundBinCodeMap();
    if (boundMap.has(code)) return;
    if (binLocationState.selected.has(code)) binLocationState.selected.delete(code);
    else binLocationState.selected.add(code);
    renderBinLocationLibrary();
  }

  function selectBinLocationPage() {
    const view = binLocationPageState();
    if (binLocationState.tab !== "unbound" || !view.pageCodes.length) return;
    const allPageSelected = view.pageCodes.every((code) => binLocationState.selected.has(code));
    view.pageCodes.forEach((code) => {
      if (allPageSelected) binLocationState.selected.delete(code);
      else binLocationState.selected.add(code);
    });
    renderBinLocationLibrary();
  }

  function bindSelectedLocationCodes() {
    if (!requireEditorForMutation()) return;
    const codes = binLocationPendingCodes();
    const cells = binSelectedCells();
    if (!codes.length) {
      showToast("请先在左侧勾选未绑定库位。", "warning", "!");
      return;
    }
    if (!cells.length) {
      showToast("请先选择至少一个地坪。", "warning", "!");
      return;
    }
    if (!binSelectionIsConnected(cells)) {
      showToast("同一库位覆盖的地坪必须相连，请重新选择。", "warning", "!");
      return;
    }
    const bins = floorBinsObject();
    for (let i = 0; i < cells.length; i += 1) {
      const key = cellKey(cells[i].col, cells[i].row);
      const list = Array.isArray(bins[key]) ? bins[key] : [];
      const additions = codes.filter((code) => !list.includes(code));
      if (list.length + additions.length > MAX_BIN_CODES_PER_CELL) {
        showToast("单个地坪最多绑定 " + MAX_BIN_CODES_PER_CELL + " 个库位编码。", "warning", "!");
        return;
      }
    }
    codes.forEach((code) => {
      cells.forEach((cell) => {
        const key = cellKey(cell.col, cell.row);
        const list = Array.isArray(bins[key]) ? bins[key].slice() : [];
        if (!list.includes(code)) list.push(code);
        bins[key] = list;
      });
    });
    saveState(true);
    binEditState.activeCode = codes[0];
    if (dom.binCodeInput) dom.binCodeInput.value = codes[0];
    binLocationState.selected.clear();
    renderBinSelection();
    renderBinEditor();
    renderBinLocationLibrary();
    renderSlotEditor();
    renderOperationInspector();
    showBinTag(codes[0]);
    showToast(codes.length + " 个库位已绑定到 " + cells.length + " 个地坪。", "success", "⌘");
  }

  function renderBinEditor() {
    if (!dom.binEditor) return;
    const cells = binSelectedCells();
    dom.binSelectionCount.textContent = cells.length + " 格";
    if (dom.binHideObjects) dom.binHideObjects.checked = binEditState.hideObjects;
    dom.binEditorMeta.textContent = cells.length
      ? "已选择 " + cells.length + " 个地坪；再次点击或拉选会自动替换当前选择。"
      : "单击选择一个地坪，或按住鼠标拉选多个相邻地坪；新选择会替换旧选择。";
    const allBins = allBinCodeSummaries();
    if (dom.binAllCount) dom.binAllCount.textContent = allBins.length + " 个";
    if (dom.binAllCodeList) {
      dom.binAllCodeList.innerHTML = allBins.length
        ? allBins.map(({ code, cells: codeCells }) =>
          '<button type="button" class="bin-all-code-btn' + (binEditState.activeCode === code ? " is-active" : "") + '" data-bin-focus-code="' + escapeHtml(code) + '" title="查看 ' + escapeHtml(code) + ' 覆盖的地坪">' +
          '<strong>' + escapeHtml(code) + '</strong><small>' + codeCells.length + ' 格</small></button>'
        ).join("")
        : '<span class="bin-all-empty">还没有库位编码，先选择地坪并绑定。</span>';
    }
    if (binEditState.activeCode && !allBins.some((entry) => entry.code === binEditState.activeCode)) {
      binEditState.activeCode = null;
      clearBinTag();
    }
    const codes = binCoveredCodes(cells);
    dom.binCodeList.innerHTML = codes.length
      ? codes.map(([code, count]) =>
        '<button type="button" class="bin-code-chip" data-bin-code="' + escapeHtml(code) + '"><span>' + escapeHtml(code) + '</span><strong>' + count + '</strong></button>'
      ).join("")
      : '<span class="bin-code-empty">所选地坪暂无库位编码</span>';
    if (dom.binEditHint) {
      dom.binEditHint.textContent = cells.length
        ? "在左侧勾选未绑定库位，再点右侧「绑定所选库位」；也可直接输入编码手动绑定。"
        : "先从左侧勾选库位，或直接在下方输入编码，再选择地坪。"
    }
    renderBinPendingBind();
  }

  function applyBinCode() {
    const cells = binSelectedCells();
    if (!cells.length) {
      showToast("请先点击选择至少一个地坪。", "warning", "!");
      return;
    }
    const code = normalizeBinCode(dom.binCodeInput.value);
    if (!code) {
      showToast("请输入库位编码。", "warning", "!");
      dom.binCodeInput.focus();
      return;
    }
    const existing = floorBinCellsForCode(code);
    const union = new Map();
    [...existing, ...cells].forEach((cell) => union.set(cellKey(cell.col, cell.row), { col: cell.col, row: cell.row }));
    const allCells = [...union.values()];
    if (!binSelectionIsConnected(allCells)) {
      showToast("同一库位编码必须占用相连地坪，请重新选择。", "warning", "!");
      return;
    }
    const bins = floorBinsObject();
    for (let i = 0; i < cells.length; i += 1) {
      const key = cellKey(cells[i].col, cells[i].row);
      const list = Array.isArray(bins[key]) ? bins[key].slice() : [];
      if (!list.includes(code) && list.length >= MAX_BIN_CODES_PER_CELL) {
        showToast("单个地坪最多绑定 " + MAX_BIN_CODES_PER_CELL + " 个库位编码。", "warning", "!");
        return;
      }
    }
    cells.forEach((cell) => {
      const key = cellKey(cell.col, cell.row);
      const list = Array.isArray(bins[key]) ? bins[key].slice() : [];
      if (!list.includes(code)) list.push(code);
      bins[key] = list;
    });
    saveState(true);
    binEditState.activeCode = code;
    renderBinSelection();
    renderBinEditor();
    renderBinLocationLibrary();
    renderSlotEditor();
    renderOperationInspector();
    showBinTag(code);
    showToast("库位编码 " + code + " 已绑定到 " + cells.length + " 个地坪。", "success", "⌘");
  }

  function removeBinCode() {
    const cells = binSelectedCells();
    if (!cells.length) {
      showToast("请先选择地坪。", "warning", "!");
      return;
    }
    const code = normalizeBinCode(dom.binCodeInput.value);
    const bins = floorBinsObject();
    if (code) {
      const remaining = floorBinCellsForCode(code).filter((cell) =>
        !cells.some((entry) => entry.col === cell.col && entry.row === cell.row)
      );
      if (remaining.length > 1 && !binSelectionIsConnected(remaining)) {
        showToast("移除后库位将不再相连，请调整选择。", "warning", "!");
        return;
      }
      cells.forEach((cell) => {
        const key = cellKey(cell.col, cell.row);
        if (!Array.isArray(bins[key])) return;
        bins[key] = bins[key].filter((entry) => entry !== code);
        if (!bins[key].length) delete bins[key];
      });
      showToast("已从所选地坪移除库位 " + code + "。", "success", "−");
    } else {
      cells.forEach((cell) => { delete bins[cellKey(cell.col, cell.row)]; });
      showToast("已清空所选地坪的全部库位编码。", "success", "×");
    }
    saveState(true);
    if (binEditState.activeCode && !floorBinCellsForCode(binEditState.activeCode).length) {
      binEditState.activeCode = null;
      clearBinTag();
    } else if (binEditState.activeCode) {
      showBinTag(binEditState.activeCode);
    }
    renderBinSelection();
    renderBinEditor();
    renderBinLocationLibrary();
    renderSlotEditor();
    renderOperationInspector();
  }

  function selectBinCodeCells(code) {
    const cells = floorBinCellsForCode(code);
    if (!cells.length) return;
    binEditState.selected.clear();
    cells.forEach((cell) => binEditState.selected.add(cellKey(cell.col, cell.row)));
    binEditState.activeCode = code;
    dom.binCodeInput.value = code;
    renderBinSelection();
    renderBinEditor();
    renderBinLocationLibrary();
    showBinTag(code);
  }

  function setEditorToolSelect() {
    if (binEditState.active) exitBinEditMode();
    editorState.tool = "select";
    cancelFloorRectanglePaint();
    setEditorActiveClasses();
    renderEditorUI();
  }

  function setFloorTool(floorType) {
    if (!FLOOR_DEFS[floorType]) return;
    if (binEditState.active) exitBinEditMode();
    editorState.tool = "paint";
    editorState.floorType = floorType;
    editorState.assetCategory = "floor";
    editorState.assetKey = "floor-" + floorType;
    cancelFloorRectanglePaint();
    clearEditorSelectionState();
    setEditorActiveClasses();
    updateEditorSelectionMarker();
    renderEditorUI();
    renderAssetLibrary();
  }

  function setObjectTool(objectType, asset) {
    const def = OBJECT_DEFS[objectType];
    if (!def) return;
    if (binEditState.active) exitBinEditMode();
    const chosen = asset || ASSET_LIBRARY.find((entry) => entry.kind === objectType) || null;
    editorState.tool = "place";
    editorState.objectType = objectType;
    if (chosen) {
      editorState.assetKey = chosen.key;
      editorState.assetCategory = chosen.category;
      editorState.variant = chosen.variant || defaultAssetVariant(objectType);
      editorState.assetWidth = chosen.width || chosen.defaultWidth || (objectType === "desk" ? 2 : 1);
      editorState.assetDepth = chosen.depth || chosen.defaultDepth || 1;
      if (objectType === "gaylord") editorState.gaylordTheme = chosen.theme || "cbt";
      if (objectType === "brand") {
        editorState.brandProduct = chosen.brandProduct || "lightbox";
        editorState.brandVariant = chosen.variant || (chosen.brandProduct === "poster" ? "pack" : null);
        editorState.brandSize = "1x3";
        editorState.brandPanelStyle = "standard";
        editorState.brandMount = brandProductConfig(editorState.brandProduct).defaultMount;
        if (editorState.brandMount === "wall") setCameraPreset("iso");
      }
    }
    cancelFloorRectanglePaint();
    clearEditorSelectionState();
    if (def.minLength) editorState.placeLength = def.defaultLength;
    editorState.placeOrient = "h";
    if (chosen && chosen.kind === "bigRack") editorState.placeWidth = editorState.placeWidth === 1 ? 1 : 2;
    setEditorActiveClasses();
    updateEditorSelectionMarker();
    renderEditorUI();
    renderAssetLibrary();
  }

  function setCatalogAsset(assetKey) {
    const asset = ASSET_BY_KEY[assetKey];
    if (!asset) return;
    setObjectTool(asset.kind, asset);
  }

  function setEditorActiveClasses() {
    if (dom.selectToolBtn) dom.selectToolBtn.classList.toggle("is-active", editorState.tool === "select");
    if (dom.binEditBtn) dom.binEditBtn.classList.toggle("is-active", editorState.tool === "bin");
    if (dom.floorPalette) {
      $$(".floor-btn", dom.floorPalette).forEach((button) => {
        button.classList.toggle("is-active", editorState.tool === "paint" && button.dataset.floor === editorState.floorType);
      });
    }
    $$(".floor-asset-btn", dom.objectPalette).forEach((button) => {
      button.classList.toggle("is-active", editorState.tool === "paint" && button.dataset.floorType === editorState.floorType);
    });
    $$(".asset-category-btn", dom.assetCategoryBar).forEach((button) => {
      button.classList.toggle("is-active", button.dataset.assetCategory === editorState.assetCategory);
    });
    $$(".asset-btn", dom.objectPalette).forEach((button) => {
      button.classList.toggle("is-active", editorState.tool === "place" && button.dataset.assetKey === editorState.assetKey);
    });
  }

  function currentEditorObject() {
    return selectedEditorObjectId ? getObject(selectedEditorObjectId) : null;
  }

  function editorSelectedObjects() {
    const seen = new Set();
    return editorSelectionIds
      .map((id) => getObject(id))
      .filter((obj) => obj && !seen.has(obj.id) && seen.add(obj.id));
  }

  function clearEditorSelectionState() {
    editorSelectionIds = [];
    selectedEditorObjectId = null;
    editorState.selectedObjectId = null;
    selectedEditorSlotId = null;
    editorSlotBay = 0;
  }

  function setEditorSelection(ids, primaryId) {
    const seen = new Set();
    const nextIds = [];
    (ids || []).forEach((id) => {
      if (!getObject(id) || seen.has(id)) return;
      seen.add(id);
      nextIds.push(id);
    });
    if (!nextIds.length) {
      clearEditorSelectionState();
      return;
    }
    const primary = nextIds.includes(primaryId) ? primaryId : nextIds[nextIds.length - 1];
    if (primary !== selectedEditorObjectId) {
      selectedEditorSlotId = null;
      editorSlotBay = 0;
    }
    editorSelectionIds = nextIds;
    selectedEditorObjectId = primary;
    editorState.selectedObjectId = primary;
  }

  function pruneEditorSelection() {
    const kept = editorSelectedObjects().map((obj) => obj.id);
    setEditorSelection(kept, selectedEditorObjectId);
  }

  function editorDefinition(objOrType) {
    const type = typeof objOrType === "string" ? objOrType : objOrType && objOrType.kind;
    const base = type ? OBJECT_DEFS[type] : null;
    if (!base) return null;
    if (type === "brand") {
      const product = brandProductConfig(objOrType && objOrType.brandProduct);
      const asset = typeof objOrType === "object" ? assetForObject(objOrType) : null;
      return Object.assign({}, base, {
        label: asset ? asset.label : product.label,
        short: asset ? asset.short : product.short,
        color: product.color,
        desc: product.desc,
        footprint: "1×1–1×6 · 落地/墙面/墙板",
        placement: "brand"
      });
    }
    if (typeof objOrType === "string") return base;
    const asset = assetForObject(objOrType);
    return asset
      ? Object.assign({}, base, asset, { key: type, kind: type, color: asset.color || base.color })
      : base;
  }

  function currentEditorSlot() {
    const obj = currentEditorObject();
    if (!obj || (obj.kind !== "bigRack" && obj.kind !== "smallShelf")) return null;
    return getObjectSlot(obj, selectedEditorSlotId);
  }

  function slotTitle(obj, slot) {
    if (obj.kind === "bigRack") {
      return (slot.level === 0 ? "下层" : "上层") + (obj.width === 1 ? " · 单面" : " · " + (slot.side > 0 ? "前侧" : "后侧"));
    }
    return "第" + (slot.level + 1) + "层 · " + (slot.side > 0 ? "前侧" : "后侧") + " · " + (slot.column === 0 ? "左位" : "右位");
  }

  function slotCellMarkup(obj, slot) {
    if (!slot) return "";
    const active = slot.id === selectedEditorSlotId ? " is-active" : "";
    const isRackSlot = obj.kind === "bigRack";
    const cargo = isRackSlot ? getCargoAtRackSlot(obj.id, slot.id) : null;
    const hasContent = isRackSlot ? !!cargo : shelfSlotOccupied(slot);
    const empty = hasContent ? "" : " is-empty";
    const binLabel = slotFloorBinLabel(obj, slot);
    const cargoLabels = cargo ? cargoItemLabels(cargo) : [];
    const meta = isRackSlot
      ? (cargo ? (cargoLabels.length ? cargoLabels.slice(0, 2).join("·") : cargo.id) : "空位")
      : (shelfSlotOccupied(slot) ? (slot.itemLabel || "有箱") : "空位");
    const title = (binLabel || "未绑定地坪库位") + (isRackSlot ? (cargo ? " · " + cargo.id + (cargoLabels.length ? " · " + cargoLabels.join(" / ") : "") : " · 空位") : (shelfSlotOccupied(slot) ? " · " + (slot.itemLabel || "有箱") : " · 空位"));
    return '<button type="button" class="slot-cell' + empty + active + '" data-slot-id="' + slot.id + '" title="' + escapeHtml(title) + '">' +
      "<strong>" + escapeHtml(binLabel) + "</strong><small>" + escapeHtml(meta) + "</small></button>";
  }

  function findSlotInBay(obj, bay, pred) {
    return (obj.slots || []).find((slot) => slot.bay === bay && pred(slot)) || null;
  }

  function renderSlotEditor() {
    if (!dom.slotEditor) return;
    const obj = currentEditorObject();
    if (!obj || (obj.kind !== "bigRack" && obj.kind !== "smallShelf")) {
      dom.slotEditor.hidden = true;
      return;
    }
    if (!Array.isArray(obj.slots)) refreshObjectSlots(obj);
    dom.slotEditor.hidden = false;
    const maxBay = Math.max(0, obj.length - 1);
    editorSlotBay = clamp(editorSlotBay, 0, maxBay);
    let slot = getObjectSlot(obj, selectedEditorSlotId);
    if (slot) editorSlotBay = slot.bay;
    else selectedEditorSlotId = null;

    const isRack = obj.kind === "bigRack";
    if (dom.slotEditorKicker) {
      dom.slotEditorKicker.textContent = isRack ? "RACK POSITIONS / 托盘位" : "BOX POSITIONS / 箱位";
    }
    const occupiedCount = isRack
      ? obj.slots.filter((entry) => !!getCargoAtRackSlot(obj.id, entry.id)).length
      : obj.slots.filter((entry) => shelfSlotOccupied(entry)).length;
    dom.slotSummary.textContent = isRack
      ? occupiedCount + " / " + obj.slots.length + " 已上架"
      : occupiedCount + " / " + obj.slots.length + " 有箱";
    dom.slotBayLabel.textContent = "/ " + obj.length;
    dom.slotBayInput.min = 1;
    dom.slotBayInput.max = obj.length;
    dom.slotBayInput.value = editorSlotBay + 1;
    dom.slotBayPrev.disabled = editorSlotBay <= 0;
    dom.slotBayNext.disabled = editorSlotBay >= maxBay;

    let html = "";
    if (obj.kind === "bigRack") {
      const singleDeep = obj.width === 1;
      html += '<span class="slot-axis"></span>';
      if (singleDeep) html += '<span class="slot-axis">单面 / FRONT</span>';
      else html += '<span class="slot-axis">前 / FRONT</span><span class="slot-axis">后 / BACK</span>';
      [1, 0].forEach((level) => {
        html += '<span class="slot-row-label">' + (level === 1 ? "上层" : "下层") + "</span>";
        (singleDeep ? [1] : [1, -1]).forEach((side) => {
          html += slotCellMarkup(obj, findSlotInBay(obj, editorSlotBay, (entry) => entry.level === level && entry.side === side));
        });
      });
      dom.slotMatrix.className = "slot-matrix slot-matrix--rack" + (singleDeep ? " slot-matrix--rack--single" : "");
    } else {
      html += '<span class="slot-axis"></span><span class="slot-axis">前①</span><span class="slot-axis">前②</span><span class="slot-axis">后①</span><span class="slot-axis">后②</span>';
      [3, 2, 1, 0].forEach((level) => {
        html += '<span class="slot-row-label">第' + (level + 1) + "层</span>";
        [1, -1].forEach((side) => {
          [0, 1].forEach((column) => {
            html += slotCellMarkup(obj, findSlotInBay(obj, editorSlotBay, (entry) => entry.level === level && entry.side === side && entry.column === column));
          });
        });
      });
      dom.slotMatrix.className = "slot-matrix slot-matrix--shelf";
    }
    dom.slotMatrix.innerHTML = html;

    slot = getObjectSlot(obj, selectedEditorSlotId);
    if (!slot) {
      dom.slotDetail.hidden = true;
      dom.slotEditorHint.hidden = false;
      dom.slotEditorHint.textContent = obj.kind === "bigRack"
        ? "点击托盘位查看所在地坪库位与占用状态。托盘由自动装载或库存数据生成；主页面不再直接拖动。"
        : "点击单箱位查看所在地坪库位与箱体属性。";
      return;
    }

    const palletSlot = obj.kind === "bigRack";
    const occupyingCargo = palletSlot ? getCargoAtRackSlot(obj.id, slot.id) : null;
    dom.slotDetail.hidden = false;
    dom.slotEditorHint.hidden = false;
    dom.slotDetailTitle.textContent = slotTitle(obj, slot);
    dom.slotPresenceBtn.hidden = palletSlot;
    dom.slotCodePanel.hidden = false;
    dom.slotPalletFields.hidden = palletSlot;
    const binLabel = slotFloorBinLabel(obj, slot);
    dom.slotCodeLabel.textContent = "地坪库位编码";
    dom.slotCodeInput.value = binLabel;
    dom.slotCodeInput.readOnly = true;
    dom.slotCodeInput.classList.add("is-readonly");
    const occupyingLabels = occupyingCargo ? cargoItemLabels(occupyingCargo) : [];
    dom.slotOccupancyInfo.textContent = palletSlot
      ? (occupyingCargo
        ? "已上架 " + occupyingCargo.id + " · " + occupyingCargo.layers.length + " 托" + (occupyingLabels.length ? " · " + occupyingLabels.join(" / ") : "")
        : "空位 · 可通过自动装载或库存数据填充")
      : (shelfSlotOccupied(slot) ? ("有箱" + (slot.itemLabel ? " · " + slot.itemLabel : "")) : "空位 · 当前箱位无箱");
    if (palletSlot) {
      dom.slotEditorHint.textContent = "库位编码只读自该托盘位所在单个地坪；托盘由自动装载或库存数据生成；主页面不再直接拖动。";
      return;
    }
    dom.slotEditorHint.textContent = "库位编码只读自该箱位所在单个地坪；下方可编辑箱体属性。";
    const shelfOccupied = shelfSlotOccupied(slot);
    dom.slotPresenceBtn.hidden = false;
    dom.slotPresenceBtn.textContent = shelfOccupied ? "有货" : "空位";
    dom.slotPresenceBtn.classList.toggle("is-empty", !shelfOccupied);
    dom.slotNoteInput.value = slot.note || "";
    const range = slotHeightRangeFor(obj);
    dom.slotHeightRange.min = range.min;
    dom.slotHeightRange.max = range.max;
    dom.slotHeightRange.step = range.step;
    dom.slotHeightRange.value = slot.height;
    dom.slotHeightValue.textContent = formatHeight(slot.height) + " m";
    dom.slotHeightRangeRow.hidden = false;
    dom.slotHeightPresets.hidden = true;
    if (dom.slotHeightLabel) dom.slotHeightLabel.textContent = "箱体高度 / BOX HEIGHT";
    $$(".pallet-preset", dom.slotHeightPresets).forEach((button) => {
      button.classList.remove("is-active");
      button.setAttribute("aria-pressed", "false");
    });
  }

  function selectEditorSlot(slotId) {
    const obj = currentEditorObject();
    if (!obj) return;
    const slot = getObjectSlot(obj, slotId);
    if (!slot) return;
    selectedEditorSlotId = slot.id;
    editorSlotBay = slot.bay;
    updateEditorSelectionMarker();
    renderSlotEditor();
  }

  function setEditorSlotBay(bay) {
    const obj = currentEditorObject();
    if (!obj || !obj.length) return;
    editorSlotBay = clamp(bay, 0, obj.length - 1);
    const slot = getObjectSlot(obj, selectedEditorSlotId);
    if (slot && slot.bay !== editorSlotBay) selectedEditorSlotId = null;
    updateEditorSelectionMarker();
    renderSlotEditor();
  }

  function updateSelectedSlot(mutator, rebuild) {
    const obj = currentEditorObject();
    const slot = currentEditorSlot();
    if (!obj || !slot) return;
    mutator(slot, obj);
    if (rebuild) {
      renderAllObjects();
      updateEditorSelectionMarker();
    }
    saveState(true);
    if (rebuild) renderSlotEditor();
  }

  function toggleSelectedSlotPresence() {
    const obj = currentEditorObject();
    const slot = currentEditorSlot();
    if (!slot || !obj || obj.kind === "bigRack") return;
    updateSelectedSlot((entry) => {
      entry.present = !entry.present;
    }, true);
  }

  function commitSlotNote() {
    const slot = currentEditorSlot();
    if (!slot) return;
    slot.note = dom.slotNoteInput.value.trim().slice(0, SLOT_NOTE_MAX);
    saveState(true);
  }

  function editorCargoLayerById(obj, layerId) {
    if (!obj || obj.kind !== "cargo" || !Array.isArray(obj.layers)) return null;
    return obj.layers.find((layer) => layer.id === layerId) || null;
  }

  function renderEditorCargoHeight(obj) {
    const block = dom.editorCargoHeightBlock;
    if (!block) return;
    if (!obj || obj.kind !== "cargo" || !obj.layers.length) {
      block.hidden = true;
      return;
    }
    if (editorCargoLayerCargoId !== obj.id || !editorCargoLayerById(obj, editorCargoLayerId)) {
      editorCargoLayerCargoId = obj.id;
      const preferred = lastOperationSelection.cargoId === obj.id && editorCargoLayerById(obj, lastOperationSelection.layerId)
        ? lastOperationSelection.layerId
        : obj.layers[obj.layers.length - 1].id;
      editorCargoLayerId = preferred;
    }
    const layer = editorCargoLayerById(obj, editorCargoLayerId) || obj.layers[obj.layers.length - 1];
    const layerIndex = obj.layers.findIndex((entry) => entry.id === layer.id);
    dom.editorCargoHeightId.textContent = obj.id + " · L" + (layerIndex + 1);
    dom.editorCargoLayerTabs.innerHTML = obj.layers.map((entry, index) =>
      '<button type="button" class="editor-layer-tab' + (entry.id === layer.id ? " is-active" : "") + '" data-editor-layer-id="' + entry.id + '">' +
        "L" + (index + 1) + " · " + formatHeight(entry.height) + "m" +
      "</button>"
    ).join("");
    $$("[data-editor-pallet-height]", dom.editorCargoHeightPresets).forEach((button) => {
      button.classList.toggle("is-active", Math.abs(Number(button.dataset.editorPalletHeight) - layer.height) < 0.001);
    });
    block.hidden = false;
  }

  function setEditorCargoLayerHeight(value) {
    if (!requireEditorForMutation()) return;
    const obj = currentEditorObject();
    if (!obj || obj.kind !== "cargo") return;
    const layer = editorCargoLayerById(obj, editorCargoLayerId);
    if (!layer) return;
    const next = snapPalletHeight(value);
    if (Math.abs(next - layer.height) < 0.001) return;
    layer.height = next;
    rebuildCargo(obj.id);
    saveState(true);
    updateEditorSelectionMarker();
    renderEditorCargoHeight(obj);
    const layerIndex = obj.layers.findIndex((entry) => entry.id === layer.id);
    showToast("第 " + (layerIndex + 1) + " 层高度设为 " + formatHeight(next) + "m。", "success", "↕");
  }

  function selectEditorCargoLayer(layerId) {
    const obj = currentEditorObject();
    if (!obj || obj.kind !== "cargo" || !editorCargoLayerById(obj, layerId)) return;
    editorCargoLayerCargoId = obj.id;
    editorCargoLayerId = layerId;
    renderEditorCargoHeight(obj);
  }

  function updateEditorInspector() {
    if (!dom.editorProps) return;
    renderSlotEditor();
    if (binEditState.active || editorState.tool === "bin") {
      dom.editorIdle.hidden = true;
      dom.editorProps.hidden = true;
      if (dom.binEditor) dom.binEditor.hidden = false;
      if (dom.editorCargoHeightBlock) dom.editorCargoHeightBlock.hidden = true;
      dom.editorSideTag.textContent = "BIN";
      dom.editorDeleteBtn.hidden = true;
      renderBinEditor();
      return;
    }
    if (dom.binEditor) dom.binEditor.hidden = true;
    if (dom.brandSetupRow) dom.brandSetupRow.hidden = true;
    if (dom.editRackWidthRow) dom.editRackWidthRow.hidden = true;
    if (dom.editFootprintRow) dom.editFootprintRow.hidden = true;
    if (dom.newAssetOptionsRow) dom.newAssetOptionsRow.hidden = true;
    if (dom.editorCargoHeightBlock) dom.editorCargoHeightBlock.hidden = true;
    const obj = currentEditorObject();
    if (obj) {
      dom.editorIdle.hidden = true;
      dom.editorProps.hidden = false;
      const selection = editorSelectedObjects();
      if (selection.length > 1) {
        const counts = new Map();
        selection.forEach((entry) => {
          const def = editorDefinition(entry);
          const label = def ? def.label : "物体";
          counts.set(label, (counts.get(label) || 0) + 1);
        });
        dom.editorSideTag.textContent = "MULTI";
        dom.editorPropSwatch.style.background = "linear-gradient(135deg, #ffca62, #8ee4bd)";
        dom.editorPropEyebrow.textContent = "MULTI SELECTION / 多选";
        dom.editorPropTitle.textContent = "已选 " + selection.length + " 个物体";
        dom.editorPropMeta.textContent = [...counts.entries()].map(([label, count]) => label + " × " + count).join(" · ");
        dom.editLengthRow.hidden = true;
        dom.editOrientRow.hidden = true;
        dom.editRotateRow.hidden = true;
        dom.editRackWidthRow.hidden = true;
        dom.brandSetupRow.hidden = true;
        dom.editFootprintRow.hidden = true;
        dom.newAssetOptionsRow.hidden = true;
        dom.slotEditor.hidden = true;
        if (dom.editorCargoHeightBlock) dom.editorCargoHeightBlock.hidden = true;
        dom.editorDeleteBtn.hidden = false;
        dom.editorDeleteBtn.textContent = "删除所选";
        dom.editorObjectInfo.hidden = false;
        dom.editorObjectInfo.innerHTML = "按住 <strong>⌘ / Ctrl</strong> 点击物体继续增减选择。<br>松开修饰键点击空白处，可回到单选。";
        dom.editorPropHint.textContent = "⌘ / Ctrl + C 复制 · ⌘ / Ctrl + V 粘贴";
        return;
      }
      dom.editorDeleteBtn.textContent = "删除此物体";
      const def = editorDefinition(obj);
      dom.editorSideTag.textContent = "SELECTED";
      dom.editorPropSwatch.style.background = def.color;
      dom.editorPropEyebrow.textContent = "SELECTED OBJECT / " + def.short;
      dom.editorPropTitle.textContent = def.label + " · " + obj.id;
      const metaBits = [];
      if (obj.kind === "cargo") {
        metaBits.push(cargoVariantLabel(obj, obj.layers[obj.layers.length - 1]));
        const cargoLabels = cargoItemLabels(obj);
        if (cargoLabels.length) metaBits.push("货物项 " + cargoLabels.join(" / "));
        metaBits.push("货物层数 " + obj.layers.length);
        if (obj.layers.length) metaBits.push("顶层 " + formatHeight(obj.layers[obj.layers.length - 1].height) + "m");
        const cargoBinLabel = cargoLocationLabel(obj);
        if (cargoBinLabel) metaBits.push("库位 " + cargoBinLabel);
      } else if (obj.kind === "bigRack") {
        const rackWidth = rackWidthCells(obj);
        metaBits.push("尺寸 " + obj.length + " × " + rackWidth + " 格 · 层高 2.5m");
        metaBits.push(rackWidth === 1 ? "单面取货 · 1 托深" : "双面取货 · 2 托深");
      } else if (obj.kind === "smallShelf") {
        metaBits.push("尺寸 " + obj.length + " × 1 格 · 高 2.0m · 4 层");
      } else if (obj.kind === "desk") {
        metaBits.push("尺寸 " + furnitureWidthCells(obj) + " × 1 格 · 高 2.0m · 可移动");
      } else if (obj.kind === "restTable") {
        metaBits.push("尺寸 " + furnitureWidthCells(obj) + " × 1 格 · 休息/用餐家具");
      } else if (obj.kind === "container") {
        metaBits.push("尺寸 " + containerWidthCells(obj) + " × " + containerDepthCells(obj) + " 格 · 半截开口 · 透明顶");
      } else if (obj.kind === "cabinet") {
        metaBits.push("尺寸 2 × 4 格 · 高 2.4m · " + (obj.variant === "fire" ? "消防立柜" : "电气立柜"));
      } else if (isNewModelKind(obj.kind)) {
        const dims = newModelDimensions(obj);
        if (obj.kind === "stretchWrapper") metaBits.push("尺寸 2 × 2 格 · 高 3.0m · 自动缠膜");
        else if (obj.kind === "monitorRoom") metaBits.push("尺寸 4 × 4 格 · 高 3.2m · 玻璃机房");
        else if (obj.kind === "seedWall") metaBits.push("尺寸 1 × 4 格 · 高 2.4m · 双面播种");
        else if (obj.kind === "pantryCounter") metaBits.push("尺寸 1 × 8 格 · 高 1.2m · 豪华茶水间岛台");
        else if (obj.kind === "consumable") metaBits.push("尺寸 " + dims.width + " × " + dims.depth + " 格 · 高 1.5m · " + CONSUMABLE_OPTIONS[normalizeConsumableType(obj.variant)].label);
        else metaBits.push("尺寸 " + dims.width + " × " + dims.depth + " 格 · 高 2.4m · " + GAYLORD_THEMES[normalizeGaylordTheme(obj.variant)].short);
      } else if (obj.kind === "brand") {
        const product = brandProductConfig(obj.brandProduct);
        metaBits.push(product.label);
        metaBits.push("尺寸 " + BRAND_SIZE_LABELS[obj.size]);
        metaBits.push(obj.panelStyle === "board" ? "无支架墙板" : obj.mount === "wall" ? "墙面安装" : "落地安装");
      }
      dom.editorPropMeta.textContent = metaBits.join(" · ");
      const flexible = obj.kind === "bigRack" || obj.kind === "smallShelf";
      dom.editLengthRow.hidden = !flexible;
      dom.editOrientRow.hidden = !flexible;
      dom.editRotateRow.hidden = obj.kind === "bigRack" || obj.kind === "smallShelf" || (obj.kind === "cargo" && !!obj.rackId) || (obj.kind === "brand" && obj.mount === "wall") || (OBJECT_DEFS[obj.kind] && OBJECT_DEFS[obj.kind].rotatable === false);
      dom.editorDeleteBtn.hidden = false;
      if (obj.kind === "bigRack") {
        const rackWidth = rackWidthCells(obj);
        dom.editRackWidthRow.hidden = false;
        dom.editRackWidthValue.textContent = rackWidth + " 托";
        dom.rackWidth1Btn.classList.toggle("is-active", rackWidth === 1);
        dom.rackWidth2Btn.classList.toggle("is-active", rackWidth === 2);
        dom.editRackWidthHint.textContent = rackWidth === 1
          ? "当前单面 1 托深，占 1 格；改为 2 托会新增背面空托盘位。"
          : "当前双面 2 托深，占 2 格；改为 1 托只保留正面托盘位。";
      }
      if (flexible) {
        const min = def.minLength;
        const max = def.maxLength;
        dom.editLengthValue.textContent = (obj.length * CELL).toFixed(1) + "m";
        dom.lengthInput.min = min;
        dom.lengthInput.max = max;
        dom.lengthInput.value = obj.length;
        dom.editLengthHint.textContent = "范围 " + min + "–" + max + " 格；可直接输入，修改后自动检测占用；新增格位默认空置。";
        dom.orientHBtn.classList.toggle("is-active", obj.orient === "h");
        dom.orientVBtn.classList.toggle("is-active", obj.orient === "v");
        dom.orientHBtn.textContent = "横向 ↔";
        dom.orientVBtn.textContent = "纵向 ↕";
      }
      if (obj.kind === "cargo" && obj.rackId) {
        dom.editorObjectInfo.hidden = false;
        const storedBin = cargoLocationLabel(obj);
        dom.editorObjectInfo.innerHTML = (storedBin ? "所在地坪库位 <strong>" + escapeHtml(storedBin) + "</strong><br>" : "所在地坪暂无库位编码。<br>") + "该托盘属于货架库存；主页面只读，可在下方调整层高。";
        dom.editorPropHint.textContent = "可在此查看或删除；下方可调整该托盘层高。";
      } else if (obj.kind === "cargo") {
        dom.editorObjectInfo.hidden = false;
        dom.editorObjectInfo.innerHTML = "层数 <strong>" + obj.layers.length + " / 3</strong> · 标签 <strong>" +
          obj.layers.reduce((sum, layer) => sum + layer.tags.length, 0) + "</strong><br>可在下方选择层并设置固定层高；主页面只读。";
        dom.editorPropHint.textContent = "拖动可整体移动；下方 L1/L2/L3 切换要调整的托盘层。";
      } else if (obj.kind === "bigRack") {
        const rackWidth = rackWidthCells(obj);
        dom.editorObjectInfo.hidden = false;
        dom.editorObjectInfo.innerHTML = rackWidth === 1
          ? "每层净高 <strong>2.5m</strong> · 总高 <strong>5m</strong> · <strong>单面双层</strong> · 1 格深度<br>货架不再生成库区码、货架号或托盘位编号；下方格位矩阵只读取每个位置所在地坪的库位编码。"
          : "每层净高 <strong>2.5m</strong> · 总高 <strong>5m</strong> · <strong>双面双层</strong> · 2 格深度<br>第一层无底梁，第二层无顶；货架不再生成任何位置编码，下方格位矩阵只读取各自所在地坪的库位编码。";
        dom.editorPropHint.textContent = "拖动货架可沿格线移动；可在上方调整长度、宽度和朝向。库位编码在「库位编码」工具中统一维护。";
      } else if (obj.kind === "smallShelf") {
        dom.editorObjectInfo.hidden = false;
        dom.editorObjectInfo.innerHTML = "高度 <strong>2.0m</strong> · <strong>4 层</strong> · 宽度为 1 个托盘<br>每单元 16 个单箱位；不再生成箱位编码。每个箱位读取其所在单个地坪的库位编码，没有则留空。";
        dom.editorPropHint.textContent = "拖动货架可移动锚点格；库位编码在「库位编码」工具中统一维护。";
      } else if (obj.kind === "desk") {
        dom.editorObjectInfo.hidden = false;
        dom.editorObjectInfo.innerHTML = "占 <strong>" + furnitureWidthCells(obj) + " × 1 格</strong> · 可移动办公/操作家具<br>" + def.desc;
        dom.editorPropHint.textContent = "拖动可整体移动；旋转后会检查所有占用格。主页面只读。";
      } else if (obj.kind === "restTable") {
        dom.editorObjectInfo.hidden = false;
        dom.editorObjectInfo.innerHTML = "占 <strong>" + furnitureWidthCells(obj) + " × 1 格</strong> · 休息/用餐家具<br>" + def.desc;
        dom.editorPropHint.textContent = "拖动可整体移动；旋转后会检查所有占用格。适合放在休息区。";
      } else if (obj.kind === "container") {
        dom.editorObjectInfo.hidden = false;
        dom.editorObjectInfo.innerHTML = "占 <strong>" + containerWidthCells(obj) + " × " + containerDepthCells(obj) + " 格</strong> · 半截开口 · 透明顶棚<br>开口在模型正面；放在库区边界后旋转，让开口朝向库内即可表现卸货。";
        dom.editorPropHint.textContent = "拖动可整体移动；旋转会检查 3×2 占地。可直接放在贴墙边界。";
      } else if (obj.kind === "cabinet") {
        dom.editorObjectInfo.hidden = false;
        dom.editorObjectInfo.innerHTML = "占 <strong>2 × 4 格</strong> · 高 <strong>2.4m</strong> · " + (obj.variant === "fire" ? "消防立柜组" : "电气立柜组") + "<br>四组柜体沿长边排列；旋转后占地变为 4 × 2。";
        dom.editorPropHint.textContent = "拖动可整体移动；旋转会检查 2×4 / 4×2 占地。";
      } else if (isNewModelKind(obj.kind)) {
        dom.editorObjectInfo.hidden = false;
        if (obj.kind === "stretchWrapper") dom.editorObjectInfo.innerHTML = "占 <strong>2 × 2 格</strong> · 高 <strong>3.0m</strong> · 自动转台不断旋转，膜架上下走膜。<br>这是仓库设施模型，不进入货物库存。";
        else if (obj.kind === "monitorRoom") dom.editorObjectInfo.innerHTML = "占 <strong>4 × 4 格</strong> · 高 <strong>3.2m</strong> · 玻璃外墙监控机房，内部含服务器机柜、监控屏与冷光灯带。<br>这是仓库设施模型，不进入货物库存。";
        else if (obj.kind === "seedWall") dom.editorObjectInfo.innerHTML = "占 <strong>1 × 4 格</strong> · 高 <strong>2.4m</strong> · 两侧均为空分拣格，适合二次分拣和复核。<br>这是仓库设施模型，不进入货物库存。";
        else if (obj.kind === "pantryCounter") dom.editorObjectInfo.innerHTML = "占 <strong>1 × 8 格</strong> · 高 <strong>1.2m</strong> · 石材台面、胡桃木柜体、咖啡机、微波炉、烤箱、饮水机、一次性餐具架、冰箱与饮料架。<br>这是仓库设施模型，不是 cargo。";
        else if (obj.kind === "consumable") dom.editorObjectInfo.innerHTML = "占 <strong>" + obj.width + " × " + obj.depth + " 格</strong> · 每格一托耗材 · 高 <strong>1.5m</strong><br>可切换胶带、面单纸、办公纸、打包袋；不是 cargo。";
        else dom.editorObjectInfo.innerHTML = "占 <strong>" + obj.width + " × " + obj.depth + " 格</strong> · 每格一托 Gaylord · 高 <strong>2.4m</strong><br>支持 8 种主题；不是 cargo。";
        dom.editorPropHint.textContent = isExpandableNewModel(obj.kind)
          ? "可在下方调整宽度和深度；每个 1×1 格各生成一件模型。"
          : (OBJECT_DEFS[obj.kind] && OBJECT_DEFS[obj.kind].rotatable !== false
            ? "这是固定尺寸设施模型；可点击上方旋转按钮调整朝向。"
            : "这是固定尺寸的仓库设施模型，不支持旋转。");
      } else if (obj.kind === "brand") {
        const product = brandProductConfig(obj.brandProduct);
        dom.editorObjectInfo.hidden = false;
        dom.editorObjectInfo.innerHTML = "OZM 品牌物料 · <strong>" + product.label + "</strong><br>尺寸 <strong>" + BRAND_SIZE_LABELS[obj.size] + "</strong> · " +
          (obj.panelStyle === "board" ? "无支架墙板，可拖动调整位置与高度" : obj.mount === "wall" ? "墙面安装，可拖动调整位置与高度" : "落地安装，可拖动或旋转") + "。<br>不占用操作逻辑；落地款占用设置的地坪格。";
        dom.editorPropHint.textContent = obj.mount === "wall"
          ? "拖动可在墙面内移动并调整高度；删除后重新放置可改成落地款。"
          : "拖动可移动；旋转会检查占地。上方可切换 1×1–1×6 尺寸。";
      } else {
        dom.editorObjectInfo.hidden = false;
        dom.editorObjectInfo.innerHTML = def.desc;
        dom.editorPropHint.textContent = "拖动可移动到其他空格；可用上方按钮旋转。";
      }
      renderEditorCargoHeight(obj);
      updateBrandSetupUI(obj);
      updateNewAssetControls(obj);
      return;
    }

    dom.editorDeleteBtn.hidden = true;
    if (editorState.tool === "paint") {
      const def = FLOOR_DEFS[editorState.floorType];
      dom.editorIdle.hidden = true;
      dom.editorProps.hidden = false;
      dom.editorSideTag.textContent = "PAINT";
      dom.editorPropSwatch.style.background = def.color;
      dom.editorPropEyebrow.textContent = "FLOOR BRUSH / 地坪画笔";
      dom.editorPropTitle.textContent = def.label + "地块";
      dom.editorPropMeta.textContent = "点击或拖动格子，将地坪属性刷成「" + def.label + "」。";
      dom.editLengthRow.hidden = true;
      dom.editOrientRow.hidden = true;
      dom.editRotateRow.hidden = true;
      dom.editorObjectInfo.hidden = false;
      dom.editorObjectInfo.innerHTML = "地坪影响库区颜色与功能分区：办公区、吞吐区、休息区、操作区、生产动线、装卸区及 A–F 彩色地坪。地坪文字以高位浮空标签显示，不占用货物空间。";
      dom.editorPropHint.textContent = "单击涂抹 1 格；按住左键拖出地坪矩形后松手，整块矩形一次性涂抹。右键拖动可旋转视角。";
      return;
    }
    if (editorState.tool === "place") {
      const def = editorDefinition({
        kind: editorState.objectType,
        variant: editorState.variant,
        width: editorState.assetWidth,
        depth: editorState.assetDepth,
        brandProduct: editorState.brandProduct,
        brandSize: editorState.brandSize,
        mount: editorState.brandMount,
        assetKey: editorState.assetKey
      });
      dom.editorIdle.hidden = true;
      dom.editorProps.hidden = false;
      dom.editorSideTag.textContent = "PLACE";
      dom.editorPropSwatch.style.background = def.color;
      dom.editorPropEyebrow.textContent = "PLACEMENT / 放置物";
      dom.editorPropTitle.textContent = def.label;
      dom.editorPropMeta.textContent = (def.footprint ? def.footprint + " · " : "") + def.desc;
      const flexible = def.placement === "edge" || def.flexible;
      dom.editLengthRow.hidden = !def.minLength;
      dom.editOrientRow.hidden = !def.minLength;
      dom.editRotateRow.hidden = true;
      if (def.minLength) {
        const length = editorState.placeLength;
        dom.editLengthValue.textContent = (length * CELL).toFixed(1) + "m";
        dom.lengthInput.min = def.minLength;
        dom.lengthInput.max = def.maxLength;
        dom.lengthInput.value = length;
        dom.editLengthHint.textContent = "范围 " + def.minLength + "–" + def.maxLength + " 格；可直接输入，放置后继续可调；新增格位默认空置。";
        dom.orientHBtn.classList.toggle("is-active", editorState.placeOrient === "h");
        dom.orientVBtn.classList.toggle("is-active", editorState.placeOrient === "v");
      }
      if (def.key === "bigRack") {
        dom.editRackWidthRow.hidden = false;
        const placeWidth = editorState.placeWidth === 1 ? 1 : 2;
        dom.editRackWidthValue.textContent = placeWidth + " 托";
        dom.rackWidth1Btn.classList.toggle("is-active", placeWidth === 1);
        dom.rackWidth2Btn.classList.toggle("is-active", placeWidth === 2);
        dom.editRackWidthHint.textContent = "1 托占 1 格深、单面；2 托占 2 格深、双面。放置后仍可切换。";
      }
      if (editorState.objectType === "brand") {
        dom.editLengthRow.hidden = true;
        dom.editOrientRow.hidden = true;
        dom.editRotateRow.hidden = true;
        dom.editRackWidthRow.hidden = true;
        dom.editorObjectInfo.hidden = false;
        dom.editorObjectInfo.innerHTML = editorState.brandMount === "wall"
          ? "吸附规则：点击<strong>墙面</strong>放置，高度随鼠标位置；不占用地坪格。"
          : "吸附规则：点击<strong>地坪</strong>放置；落地款按 1×N 规格占用格数，带底座和支撑。";
        dom.editorPropHint.textContent = "品牌物料支持 1×1–1×6 ；海报还可选无支架墙板。";
        updateBrandSetupUI(null);
        return;
      }
      if (isNewModelKind(editorState.objectType)) {
        dom.editLengthRow.hidden = true;
        dom.editOrientRow.hidden = true;
        dom.editRackWidthRow.hidden = true;
        dom.editorObjectInfo.hidden = false;
        dom.editorObjectInfo.innerHTML = editorState.objectType === "consumable"
          ? "耗材托盘模型：每个 1×1 格各放一托耗材；尺寸可扩展。"
          : editorState.objectType === "gaylord"
            ? "Gaylord 模型：每个 1×1 格各放一托大货箱；尺寸和主题可切换。"
            : "仓储设施模型：按当前固定占地放置，不占用库存货物逻辑。";
        dom.editorPropHint.textContent = isExpandableNewModel(editorState.objectType)
          ? "在右侧调整宽度、深度和型号；点击地坪连续放置。"
          : (OBJECT_DEFS[editorState.objectType] && OBJECT_DEFS[editorState.objectType].rotatable !== false
            ? "点击地坪放置；放置后可旋转调整朝向。"
            : "点击地坪放置；设施模型不支持旋转。");
        updateNewAssetControls(null);
        return;
      }
      dom.editorObjectInfo.hidden = false;
      dom.editorObjectInfo.innerHTML = def.placement === "edge"
        ? (editorState.placeWidth === 1
          ? "吸附规则：<strong>宽度1托</strong>时放在格子内，占 1 格深；背面贴格子线，单面取货。"
          : "吸附规则：<strong>宽度2托</strong>时中心线落在格子交接线上，向两侧各占 1 格，共 2 格深。")
        : (def.flexible
          ? "吸附规则：占用 1 格宽 × N 格长；模型完全位于格子范围内。"
          : editorState.objectType === "container"
            ? "吸附规则：占 3 × 2 格；开口在正面，贴边界放置后旋转使开口朝库内。"
            : (editorState.objectType === "desk" || editorState.objectType === "restTable")
              ? "吸附规则：占 " + editorState.assetWidth + " 格宽 × 1 格深；放置后可拖动或旋转，旋转时重新检查占用。"
              : "吸附规则：占用 1 个格子，放置后可以拖动移动或旋转。");
      dom.editorPropHint.textContent = "在仓库网格上连续点击即可放置；切换到选择、地坪或其他物体工具后停止。右键拖动可旋转视角。";
      return;
    }

    dom.editorIdle.hidden = false;
    dom.editorProps.hidden = true;
    dom.editorSideTag.textContent = "SELECT";
    dom.editorIdleTitle.textContent = "选择或放置物体";
    dom.editorIdleText.textContent = "左侧选择地坪属性或放置物；也可以选择“选择 / 移动”后点击仓库中的物体。";
  }

  function updateEditorToolStatus() {
    if (!dom.gridCols) return;
    if (document.activeElement !== dom.gridCols) dom.gridCols.value = layout.cols;
    if (document.activeElement !== dom.gridRows) dom.gridRows.value = layout.rows;
    dom.gridCols.max = LIMITS.maxCols;
    dom.gridRows.max = LIMITS.maxRows;
    $$(".grid-stepper button").forEach((button) => {
      const dimension = button.dataset.grid;
      const delta = Number(button.dataset.delta);
      const current = dimension === "cols" ? layout.cols : layout.rows;
      const min = dimension === "cols" ? LIMITS.minCols : LIMITS.minRows;
      const max = dimension === "cols" ? LIMITS.maxCols : LIMITS.maxRows;
      button.disabled = delta < 0 ? current <= min : current >= max;
    });
  }

  function renderEditorUI() {
    setEditorActiveClasses();
    updateEditorToolStatus();
    updateEditorInspector();
    updateEditorGhost();
    updateCameraViewportOffset();
  }

  function setMobileEditorSheet(open) {
    if (mode !== "editor") return;
    document.body.classList.toggle("editor-props-open", !!open);
    if (dom.editorPropsBtn) dom.editorPropsBtn.textContent = open ? "← 返回工具" : "属性 / 调整 →";
    updateEditorInspector();
    updateCameraViewportOffset();
    if (window.innerWidth <= 1080) fitEditorSafeView();
  }

  // Change length / orientation for the selected object or the active placement.
  function applyEditorLength(nextValue) {
    const obj = currentEditorObject();
    if (obj && (obj.kind === "bigRack" || obj.kind === "smallShelf")) {
      const def = OBJECT_DEFS[obj.kind];
      const requested = Number(nextValue);
      const next = clamp(Math.round(Number.isFinite(requested) ? requested : obj.length), def.minLength, def.maxLength);
      if (next === obj.length) {
        updateEditorInspector();
        return;
      }
      if (obj.kind === "bigRack" && next < obj.length) {
        const blocked = obj.slots.some((slot) => slot.bay >= next && !!getCargoAtRackSlot(obj.id, slot.id));
        if (blocked) {
          showToast("请先移走被裁掉货位上的托盘。", "warning", "!");
          updateEditorInspector();
          return;
        }
      }
      const candidate = clone(obj);
      candidate.length = next;
      if (candidate.kind === "bigRack") {
        candidate.start = clamp(candidate.start, 0, (candidate.orient === "v" ? layout.rows : layout.cols) - next);
      } else {
        if (candidate.orient === "h") candidate.col = clamp(candidate.col, 0, layout.cols - next);
        else candidate.row = clamp(candidate.row, 0, layout.rows - next);
      }
      if (!canPlace(candidate)) {
        showToast("长度调整后超出仓库或与现有物体冲突。", "warning", "!");
        updateEditorInspector();
        return;
      }
      obj.length = next;
      if (obj.kind === "bigRack") obj.start = candidate.start;
      else {
        obj.col = candidate.col;
        obj.row = candidate.row;
      }
      refreshObjectSlots(obj);
      if (selectedEditorSlotId && !getObjectSlot(obj, selectedEditorSlotId)) {
        selectedEditorSlotId = null;
      }
      editorSlotBay = Math.min(editorSlotBay, obj.length - 1);
      saveState(true);
      renderAllObjects();
      updateEditorSelectionMarker();
      renderEditorUI();
      showToast("货架长度调整为 " + next + " 格。", "success", "↔");
      return;
    }
    if (editorState.tool === "place") {
      const def = OBJECT_DEFS[editorState.objectType];
      if (!def.minLength) return;
      const requested = Number(nextValue);
      const next = clamp(Math.round(Number.isFinite(requested) ? requested : editorState.placeLength), def.minLength, def.maxLength);
      if (next === editorState.placeLength) {
        updateEditorInspector();
        return;
      }
      editorState.placeLength = next;
      updateEditorGhost();
      updateEditorInspector();
    }
  }

  function adjustEditorLength(delta) {
    const obj = currentEditorObject();
    if (obj && (obj.kind === "bigRack" || obj.kind === "smallShelf")) {
      applyEditorLength(obj.length + delta);
      return;
    }
    if (editorState.tool === "place") {
      applyEditorLength(editorState.placeLength + delta);
    }
  }


  function currentBrandObject() {
    const obj = currentEditorObject();
    return obj && obj.kind === "brand" ? obj : null;
  }

  function isNewModelKind(kind) {
    return ["stretchWrapper", "monitorRoom", "seedWall", "pantryCounter", "consumable", "gaylord"].includes(kind);
  }

  function isExpandableNewModel(kind) {
    return kind === "consumable" || kind === "gaylord";
  }

  function updateNewAssetControls(obj) {
    if (!dom.editFootprintRow || !dom.newAssetOptionsRow) return;
    const placing = editorState.tool === "place" ? editorState.objectType : null;
    const selected = obj && isNewModelKind(obj.kind) ? obj.kind : null;
    const kind = selected || placing;
    const expandable = isExpandableNewModel(kind);
    const themed = kind === "consumable" || kind === "gaylord";
    dom.editFootprintRow.hidden = !expandable;
    dom.newAssetOptionsRow.hidden = !themed;
    if (!expandable && !themed) return;
    const width = obj && isExpandableNewModel(obj.kind) ? obj.width : editorState.assetWidth;
    const depth = obj && isExpandableNewModel(obj.kind) ? obj.depth : editorState.assetDepth;
    if (expandable) {
      dom.editFootprintValue.textContent = width + " × " + depth + " 格";
      dom.footprintWidthInput.value = width;
      dom.footprintDepthInput.value = depth;
      dom.footprintWidthInput.min = 1;
      dom.footprintWidthInput.max = 20;
      dom.footprintDepthInput.min = 1;
      dom.footprintDepthInput.max = 20;
      dom.editFootprintHint.textContent = "每个 1×1 格各放一件；调整后自动检查占用。";
    }
    if (!themed) return;
    const isConsumable = kind === "consumable";
    const current = obj ? (isConsumable ? normalizeConsumableType(obj.variant) : normalizeGaylordTheme(obj.variant)) :
      (isConsumable ? normalizeConsumableType(editorState.variant) : normalizeGaylordTheme(editorState.gaylordTheme));
    const options = isConsumable ? CONSUMABLE_OPTIONS : GAYLORD_THEMES;
    dom.newAssetOptionsTitle.textContent = isConsumable ? "耗材类型 / CONSUMABLE TYPE" : "Gaylord 主题 / THEME";
    dom.newAssetOptionsGrid.innerHTML = Object.values(options).map((entry) =>
      '<button type="button" data-new-asset-variant="' + entry.key + '" class="' + (entry.key === current ? "is-active" : "") + '">' +
        (isConsumable ? escapeHtml(entry.label) : escapeHtml(entry.short)) + '</button>'
    ).join("");
    dom.newAssetOptionsHint.textContent = isConsumable
      ? "每个格子放一托同类型耗材；这是仓库模型，不会进入货物库存。"
      : "每个格子放一托同主题 Gaylord；CBT 使用 TikTok 黑/青/红配色。";
  }

  function setEditorFootprint(axis, nextValue) {
    const obj = currentEditorObject();
    const isSelected = obj && isExpandableNewModel(obj.kind);
    const isPlacing = editorState.tool === "place" && isExpandableNewModel(editorState.objectType);
    if (!isSelected && !isPlacing) return;
    const raw = Math.round(Number(nextValue));
    if (!Number.isFinite(raw)) return;
    const value = clamp(raw, 1, 20);
    if (isSelected) {
      const candidate = clone(obj);
      if (axis === "width") candidate.width = value;
      else candidate.depth = value;
      if (!canPlace(candidate)) {
        showToast(axis === "width" ? "宽度调整后超出仓库或与现有物体冲突。" : "深度调整后超出仓库或与现有物体冲突。", "warning", "!");
        updateEditorInspector();
        return;
      }
      if (axis === "width") obj.width = value;
      else obj.depth = value;
      saveState(true);
      renderAllObjects();
      updateEditorSelectionMarker();
      updateEditorInspector();
      return;
    }
    if (axis === "width") editorState.assetWidth = value;
    else editorState.assetDepth = value;
    updateEditorGhost();
    updateEditorInspector();
  }

  function setNewAssetVariant(value) {
    const obj = currentEditorObject();
    if (obj && obj.kind === "consumable" && CONSUMABLE_OPTIONS[value]) {
      obj.variant = value;
      saveState(true);
      renderAllObjects();
      updateEditorSelectionMarker();
      updateEditorInspector();
      return;
    }
    if (obj && obj.kind === "gaylord" && GAYLORD_THEMES[value]) {
      obj.variant = value;
      saveState(true);
      renderAllObjects();
      updateEditorSelectionMarker();
      updateEditorInspector();
      return;
    }
    if (editorState.tool !== "place") return;
    if (editorState.objectType === "consumable" && CONSUMABLE_OPTIONS[value]) {
      editorState.variant = value;
      updateEditorGhost();
      updateEditorInspector();
    } else if (editorState.objectType === "gaylord" && GAYLORD_THEMES[value]) {
      editorState.gaylordTheme = value;
      editorState.variant = value;
      updateEditorGhost();
      updateEditorInspector();
    }
  }

  function updateBrandSetupUI(obj) {
    if (!dom.brandSetupRow) return;
    const placeBrand = editorState.tool === "place" && editorState.objectType === "brand";
    const selectedBrand = obj && obj.kind === "brand";
    dom.brandSetupRow.hidden = !placeBrand && !selectedBrand;
    if (dom.brandSetupRow.hidden) return;
    const product = brandProductConfig(selectedBrand ? obj.brandProduct : editorState.brandProduct);
    const size = selectedBrand ? obj.size : editorState.brandSize;
    const mount = selectedBrand ? obj.mount : editorState.brandMount;
    const sizeConfig = brandMountConfig(product.key, size, mount);
    dom.brandSizeValue.textContent = BRAND_SIZE_LABELS[size] + " · " + sizeConfig.w.toFixed(2) + " × " + sizeConfig.h.toFixed(2) + "m";
    $$("[data-brand-size]", dom.brandSetupRow).forEach((button) => {
      button.classList.toggle("is-active", button.dataset.brandSize === size);
    });
    const boardStyle = selectedBrand ? obj.panelStyle === "board" : editorState.brandPanelStyle === "board";
    const wallMount = mount === "wall";
    dom.brandMountBlock.hidden = !!selectedBrand;
    dom.brandFloorBtn.classList.toggle("is-active", mount === "floor" && !boardStyle);
    dom.brandWallBtn.classList.toggle("is-active", wallMount);
    dom.brandFloorBtn.disabled = !product.mounts.includes("floor");
    dom.brandWallBtn.disabled = !product.mounts.includes("wall");
    if (dom.brandBoardBtn) {
      dom.brandBoardBtn.hidden = product.key !== "poster";
      dom.brandBoardBtn.classList.toggle("is-active", boardStyle);
    }
    const sizeText = BRAND_SIZE_LABELS[size] + " · " + sizeConfig.w.toFixed(2) + " × " + sizeConfig.h.toFixed(2) + "m";
    if (selectedBrand) {
      dom.brandSetupHint.textContent = "已安装：" + (boardStyle ? "无支架墙板" : wallMount ? "墙面" : "地坪") + "。尺寸 " + sizeText + "。";
    } else if (product.key === "poster" && boardStyle) {
      dom.brandSetupHint.textContent = "无支架墙板：点击地坪放置，板体直接立在格位上，不生成落地支架；尺寸 " + sizeText + "。";
    } else if (mount === "wall") {
      dom.brandSetupHint.textContent = "墙面安装：尺寸 " + sizeText + "；超高时整体等比适配墙高。点击后墙或左墙任意高度放置。";
    } else {
      dom.brandSetupHint.textContent = "点击地坪放置；尺寸 " + sizeText + "。1×1–1×6 为 1 格深 × N 格宽。";
    }
  }

  function setBrandSize(size) {
    if (!BRAND_SIZE_LABELS[size]) return;
    const obj = currentBrandObject();
    if (obj) {
      const candidate = clone(obj);
      candidate.size = size;
      if (!canPlace(candidate)) {
        showToast("该尺寸在当前安装位置放不下。", "warning", "!");
        updateEditorInspector();
        return;
      }
      obj.size = size;
      saveState(true);
      renderAllObjects();
      updateEditorSelectionMarker();
      updateEditorInspector();
      showToast("尺寸已切换为 " + BRAND_SIZE_LABELS[size] + "。", "success", "↔");
      return;
    }
    if (editorState.tool === "place" && editorState.objectType === "brand") {
      editorState.brandSize = size;
      updateEditorGhost();
      updateEditorInspector();
    }
  }

  function setBrandMount(mount) {
    if (mount !== "floor" && mount !== "wall") return;
    if (editorState.tool !== "place" || editorState.objectType !== "brand") return;
    const product = brandProductConfig(editorState.brandProduct);
    if (!product.mounts.includes(mount)) return;
    editorState.brandMount = mount;
    editorState.brandPanelStyle = "standard";
    if (mount === "wall") setCameraPreset("iso");
    updateEditorGhost();
    updateEditorInspector();
  }

  function setBrandBoardStyle() {
    if (editorState.tool !== "place" || editorState.objectType !== "brand") return;
    const product = brandProductConfig(editorState.brandProduct);
    if (product.key !== "poster") return;
    // A no-stand poster board stands on the floor; it is not a wall-mounted
    // poster. Keep it on the floor grid and remove the stand in the model.
    editorState.brandMount = "floor";
    editorState.brandPanelStyle = "board";
    updateEditorGhost();
    updateEditorInspector();
  }

  function setEditorRackWidth(width) {
    const next = width === 1 ? 1 : 2;
    const obj = currentEditorObject();
    if (obj && obj.kind === "bigRack") {
      if (rackWidthCells(obj) === next) return;
      if (next === 1) {
        const backStock = obj.slots.some((slot) => slot.side < 0 && !!getCargoAtRackSlot(obj.id, slot.id));
        if (backStock) {
          showToast("请先把背面货位上的托盘移走，再改为单面货架。", "warning", "!");
          return;
        }
      }
      const candidate = clone(obj);
      candidate.width = next;
      if (next === 2 && candidate.line < 1) candidate.line = 1;
      if (!canPlace(candidate)) {
        showToast("宽度调整后超出仓库或与现有物体冲突。", "warning", "!");
        updateEditorInspector();
        return;
      }
      obj.width = next;
      obj.line = candidate.line;
      refreshObjectSlots(obj);
      if (selectedEditorSlotId && !getObjectSlot(obj, selectedEditorSlotId)) selectedEditorSlotId = null;
      editorSlotBay = Math.min(editorSlotBay, obj.length - 1);
      saveState(true);
      renderAllObjects();
      updateEditorSelectionMarker();
      renderEditorUI();
      showToast("大货架宽度调整为 " + next + " 托（" + (next === 1 ? "单面" : "双面") + "）。", "success", "↔");
      return;
    }
    if (editorState.tool === "place" && editorState.objectType === "bigRack") {
      editorState.placeWidth = next;
      updateEditorGhost();
      updateEditorInspector();
    }
  }

  function setEditorOrientation(orient) {
    const obj = currentEditorObject();
    if (obj && (obj.kind === "bigRack" || obj.kind === "smallShelf")) {
      if (obj.orient === orient) return;
      const candidate = clone(obj);
      candidate.orient = orient;
      if (candidate.kind === "smallShelf") {
        if (orient === "h") candidate.col = clamp(candidate.col, 0, layout.cols - candidate.length);
        else candidate.row = clamp(candidate.row, 0, layout.rows - candidate.length);
      } else {
        const minLine = rackWidthCells(candidate) === 1 ? 0 : 1;
        candidate.line = clamp(candidate.line, minLine, (orient === "v" ? layout.cols : layout.rows) - 1);
        candidate.start = clamp(candidate.start, 0, (orient === "v" ? layout.rows : layout.cols) - candidate.length);
      }
      if (!canPlace(candidate)) {
        showToast("旋转后超出仓库或与现有物体冲突。", "warning", "!");
        return;
      }
      obj.orient = orient;
      if (candidate.kind === "smallShelf") {
        obj.col = candidate.col;
        obj.row = candidate.row;
      } else {
        obj.line = candidate.line;
        obj.start = candidate.start;
      }
      saveState(true);
      renderAllObjects();
      updateEditorSelectionMarker();
      renderEditorUI();
      showToast("朝向已调整。", "success", "↻");
      return;
    }
    if (editorState.tool === "place") {
      editorState.placeOrient = orient;
      updateEditorGhost();
      updateEditorInspector();
    }
  }

  function rotateEditorObject() {
    const obj = currentEditorObject();
    if (!obj) return;
    if (obj.kind === "bigRack" || obj.kind === "smallShelf" || (OBJECT_DEFS[obj.kind] && OBJECT_DEFS[obj.kind].rotatable === false)) return;
    const candidate = clone(obj);
    candidate.rotation = normaliseRotation((obj.rotation || 0) + Math.PI / 2);
    if (!canPlace(candidate)) {
      showToast("旋转后超出仓库或与其他物体冲突。", "warning", "!");
      return;
    }
    obj.rotation = candidate.rotation;
    saveState(true);
    renderAllObjects();
    updateEditorSelectionMarker();
    renderEditorUI();
  }

  function deleteEditorObject() {
    const objects = editorSelectedObjects();
    if (!objects.length) return;
    const ids = new Set(objects.map((obj) => obj.id));
    // Deleting a rack also removes its mounted cargo. This avoids leaving
    // orphaned cargo objects that point at a non-existent rack.
    let mountedCargoRemoved = 0;
    layout.objects.forEach((entry) => {
      if (entry.kind === "cargo" && entry.rackId && ids.has(entry.rackId)) {
        ids.add(entry.id);
        mountedCargoRemoved += 1;
      }
    });
    layout.objects = layout.objects.filter((entry) => !ids.has(entry.id));
    clearEditorSelectionState();
    if (selected.cargoId && ids.has(selected.cargoId)) selected = { cargoId: null, layerId: null };
    if (lastOperationSelection.cargoId && ids.has(lastOperationSelection.cargoId)) {
      lastOperationSelection = { cargoId: null, layerId: null };
    }
    saveState(true);
    renderAllObjects();
    updateEditorSelectionMarker();
    renderEditorUI();
    const removedSummary = objects.length === 1 ? objects[0].id : objects.length + " 个物体";
    showToast(
      removedSummary + " 已删除" +
        (mountedCargoRemoved ? "，同时移除货架上的 " + mountedCargoRemoved + " 托货物" : "") + "。",
      "success",
      "×"
    );
  }

  function copyEditorSelection() {
    if (mode !== "editor") return false;
    const objects = editorSelectedObjects();
    if (!objects.length) return false;
    objectClipboard = {
      objects: objects.map((obj) => JSON.parse(JSON.stringify(obj))),
      createdAt: Date.now()
    };
    showToast("已复制 " + objects.length + " 个物体，⌘/Ctrl+V 粘贴。", "success", "⧉");
    return true;
  }

  function clipboardGeometryForShift(dx, dy) {
    if (!objectClipboard || !objectClipboard.objects.length) return [];
    const sourceRacks = new Set(
      objectClipboard.objects.filter((obj) => obj.kind === "bigRack").map((obj) => obj.id)
    );
    return objectClipboard.objects.reduce((list, source) => {
      if (source.kind === "cargo" && source.rackId && sourceRacks.has(source.rackId)) return list;
      const obj = JSON.parse(JSON.stringify(source));
      if (obj.kind === "bigRack") {
        if (obj.orient === "h") {
          obj.start = source.start + dx;
          obj.line = source.line + dy;
        } else {
          obj.line = source.line + dx;
          obj.start = source.start + dy;
        }
      } else {
        obj.col = source.col + dx;
        obj.row = source.row + dy;
        if (obj.kind === "cargo") {
          obj.rackId = null;
          obj.rackSlotId = null;
        }
      }
      list.push(obj);
      return list;
    }, []);
  }

  function pasteShiftIsValid(dx, dy) {
    const candidates = clipboardGeometryForShift(dx, dy);
    if (!candidates.length) return false;
    const usedCells = new Set();
    for (let i = 0; i < candidates.length; i += 1) {
      const candidate = candidates[i];
      if (!canPlace(candidate)) return false;
      const cells = objectFootprint(candidate);
      for (let c = 0; c < cells.length; c += 1) {
        const key = cellKey(cells[c].col, cells[c].row);
        if (usedCells.has(key)) return false;
        usedCells.add(key);
      }
    }
    return true;
  }

  function findPasteShift() {
    const seen = new Set();
    const tryShift = (dx, dy) => {
      const key = dx + "," + dy;
      if (seen.has(key)) return false;
      seen.add(key);
      return pasteShiftIsValid(dx, dy);
    };
    // Stay close to the copied objects first, then fall back to a full scan.
    for (let radius = 1; radius <= 10; radius += 1) {
      const ring = [];
      for (let dx = -radius; dx <= radius; dx += 1) {
        for (let dy = -radius; dy <= radius; dy += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
          ring.push({ dx, dy });
        }
      }
      ring.sort((a, b) => {
        const aPos = a.dx >= 0 && a.dy >= 0 ? 0 : 1;
        const bPos = b.dx >= 0 && b.dy >= 0 ? 0 : 1;
        return aPos - bPos || (a.dx + a.dy) - (b.dx + b.dy) || a.dy - b.dy;
      });
      for (let i = 0; i < ring.length; i += 1) {
        if (tryShift(ring[i].dx, ring[i].dy)) return ring[i];
      }
    }
    for (let dy = 0; dy <= layout.rows; dy += 1) {
      for (let dx = 0; dx <= layout.cols; dx += 1) {
        if (tryShift(dx, dy)) return { dx, dy };
      }
    }
    return null;
  }

  function buildPastedClones(dx, dy) {
    if (!objectClipboard) return [];
    const sourceRacks = new Set(
      objectClipboard.objects.filter((obj) => obj.kind === "bigRack").map((obj) => obj.id)
    );
    const rackMap = new Map();
    const slotMap = new Map();
    const objects = [];

    // Structure objects first so rack-mounted cargo can be relinked to the
    // cloned rack's fresh slot ids.
    objectClipboard.objects.forEach((source) => {
      if (source.kind === "cargo") return;
      if (source.kind === "bigRack") {
        const newId = uid("OBJ", layout.nextObjectNo++, 3);
        const clone = { ...JSON.parse(JSON.stringify(source)), id: newId };
        if (clone.orient === "h") {
          clone.start = source.start + dx;
          clone.line = source.line + dy;
        } else {
          clone.line = source.line + dx;
          clone.start = source.start + dy;
        }
        clone.slots = makeRackSlots(newId, source.length, source.width);
        (source.slots || []).forEach((oldSlot) => {
          const newSlot = clone.slots.find((slot) =>
            slot.bay === oldSlot.bay && slot.level === oldSlot.level && slot.side === oldSlot.side
          );
          if (!newSlot) return;
          if (oldSlot.code) newSlot.code = oldSlot.code;
          slotMap.set(source.id + "|" + oldSlot.id, newSlot.id);
        });
        rackMap.set(source.id, clone);
        objects.push(clone);
        return;
      }
      if (source.kind === "smallShelf") {
        const newId = uid("OBJ", layout.nextObjectNo++, 3);
        const clone = {
          ...JSON.parse(JSON.stringify(source)),
          id: newId,
          col: source.col + dx,
          row: source.row + dy
        };
        clone.slots = makeShelfSlots(newId, source.length);
        (source.slots || []).forEach((oldSlot) => {
          const newSlot = clone.slots.find((slot) =>
            slot.bay === oldSlot.bay && slot.level === oldSlot.level &&
            slot.side === oldSlot.side && slot.column === oldSlot.column
          );
          if (!newSlot) return;
          newSlot.present = oldSlot.present !== false;
          newSlot.height = oldSlot.height;
          newSlot.note = oldSlot.note || "";
        });
        objects.push(clone);
        return;
      }
      const clone = {
        ...JSON.parse(JSON.stringify(source)),
        id: uid("OBJ", layout.nextObjectNo++, 3),
        col: source.col + dx,
        row: source.row + dy
      };
      objects.push(clone);
    });

    objectClipboard.objects.forEach((source) => {
      if (source.kind !== "cargo") return;
      const layers = (source.layers || []).map((layer) => ({
        id: uid("PLT", layout.nextPalletNo++, 4),
        height: snapPalletHeight(layer.height),
        tags: sanitizeTags(layer.tags)
      }));
      const clone = {
        ...JSON.parse(JSON.stringify(source)),
        id: uid("STK", layout.nextCargoNo++, 3),
        layers,
        rackId: null,
        rackSlotId: null
      };
      const sourceRack = source.rackId ? rackMap.get(source.rackId) : null;
      if (sourceRack && sourceRacks.has(source.rackId)) {
        const newSlotId = slotMap.get(source.rackId + "|" + source.rackSlotId);
        const newSlot = newSlotId ? getObjectSlot(sourceRack, newSlotId) : null;
        if (newSlot) {
          const cell = rackSlotBayCell(sourceRack, newSlot);
          clone.rackId = sourceRack.id;
          clone.rackSlotId = newSlot.id;
          clone.col = cell.col;
          clone.row = cell.row;
          clone.rotation = 0;
        }
      }
      if (!clone.rackId) {
        clone.col = source.col + dx;
        clone.row = source.row + dy;
        clone.rackId = null;
        clone.rackSlotId = null;
      }
      objects.push(clone);
    });
    return objects;
  }

  function pasteEditorClipboard() {
    if (mode !== "editor" || !objectClipboard || !objectClipboard.objects.length) return false;
    const shift = findPasteShift();
    if (!shift) {
      showToast("没有足够空间粘贴，请先扩大库区或移动物体。", "warning", "!");
      return true;
    }
    const clones = buildPastedClones(shift.dx, shift.dy);
    if (!clones.length) return true;
    layout.objects.push(...clones);
    setEditorSelection(clones.map((obj) => obj.id), clones[0].id);
    editorState.tool = "select";
    renderAllObjects();
    updateEditorSelectionMarker();
    renderEditorUI();
    updateTopStats();
    drawMinimap();
    saveState(true);
    showToast("已粘贴 " + clones.length + " 个物体。", "success", "⧉");
    return true;
  }

  function enterEditor() {
    if(!snapshot?.admin)return;
    if(mode!=="editor"){
      clearModelCargoState();
      rebuildEnvironment();
      const markers=worldRoot.getObjectByName("unmeasured-stock");if(markers)markers.visible=false;
      void searchDirectory("");
    }
    if (mode === "editor") return;
    if (panMode) setPanMode(false);
    mode = "editor";
    selectedShelfUnit = null;
    lastOperationSelection = { ...selected };
    hideHover();
    hideCargoDragVisuals();
    clearEditorSelectionState();
    binEditState.active = false;
    binEditState.selected.clear();
    binEditState.activeCode = null;
    binEditState.dragStart = null;
    binEditState.dragCurrent = null;
    binEditState.dragging = false;
    clearBinTag();
    setBinObjectsHidden(false);
    editorState.tool = "select";
    editorState.hover = null;
    editorState.drag = null;
    editorState.painting = false;
    document.body.classList.add("is-editing");
    document.body.classList.remove("editor-props-open");
    if (dom.editorPropsBtn) dom.editorPropsBtn.textContent = "属性 / 调整 →";
    if (dom.opLeftPane) dom.opLeftPane.hidden = true;
    dom.opInspector.hidden = true;
    dom.editorLeftPane.hidden = false;
    dom.editorRightPane.hidden = false;
    dom.modeIndicator.hidden = false;
    dom.editorToggleLabel.textContent = "保存布局";
    dom.editorToggleBtn.setAttribute("aria-label", "保存布局并返回沙盘");
    dom.opDockHelp.hidden = true;
    dom.editorDockHelp.hidden = false;
    setOperationMarkersVisible(false);
    if (editorMarkerRoot) editorMarkerRoot.visible = true;
    if (editorGhostRoot) editorGhostRoot.visible = true;
    if (gridOverlay) gridOverlay.visible = true;
    applyRenderModeStyle();
    // Preserve the exact camera position, angle and zoom across mode changes.
    updateCameraImmediate();
    setEditorActiveClasses();
    renderEditorUI();
    updateEditorSelectionMarker();
    updateCameraViewportOffset();
    showToast("已进入库区编辑。左键增删改，右键拖动旋转视角；镜头保持不变。", "success", "▦");
  }

  function exitEditor() {void saveServerLayout()}

  function hideCargoDragVisuals() {
    if (dragState) {
      restoreCargoDragSnapshot();
    }
    if (cargoDragMarker) cargoDragMarker.visible = false;
    dom.dragHud.hidden = true;
    document.body.classList.remove("is-dragging");
  }

  // -------------------------------------------------------------------------
  // Editor grid placement, ghost and selection visuals
  // -------------------------------------------------------------------------
  let editorGhost = null;

  function getGridHit(clientX, clientY) {
    setRayFromClient(clientX, clientY);
    const point = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    if (!point) return null;
    const w = layout.cols * CELL;
    const d = layout.rows * CELL;
    const fx = (point.x + w / 2) / CELL;
    const fz = (point.z + d / 2) / CELL;
    if (fx < 0 || fz < 0 || fx >= layout.cols || fz >= layout.rows) return null;
    return {
      col: Math.floor(fx),
      row: Math.floor(fz),
      fx: fx - Math.floor(fx),
      fz: fz - Math.floor(fz),
      x: point.x,
      z: point.z
    };
  }

  function edgeCoordinate(index, dimension) {
    if (dimension === "cols") return -(layout.cols * CELL) / 2 + index * CELL;
    return -(layout.rows * CELL) / 2 + index * CELL;
  }

  function rackPlacementFromHit(hit, orient, length, width) {
    const singleDeep = width === 1;
    if (orient === "h") {
      const line = singleDeep
        ? clamp(hit.row, 0, layout.rows - 1)
        : clamp(hit.row + (hit.fz > 0.5 ? 1 : 0), 1, layout.rows - 1);
      const start = clamp(Math.floor(hit.col + 0.5) - Math.floor(length / 2), 0, layout.cols - length);
      return { line, start, length, orient, width: singleDeep ? 1 : 2 };
    }
    const line = singleDeep
      ? clamp(hit.col, 0, layout.cols - 1)
      : clamp(hit.col + (hit.fx > 0.5 ? 1 : 0), 1, layout.cols - 1);
    const start = clamp(Math.floor(hit.row + 0.5) - Math.floor(length / 2), 0, layout.rows - length);
    return { line, start, length, orient, width: singleDeep ? 1 : 2 };
  }

  function shelfPlacementFromHit(hit, orient, length) {
    if (orient === "h") {
      return {
        col: clamp(hit.col, 0, layout.cols - length),
        row: clamp(hit.row, 0, layout.rows - 1),
        length,
        orient
      };
    }
    return {
      col: clamp(hit.col, 0, layout.cols - 1),
      row: clamp(hit.row, 0, layout.rows - length),
      length,
      orient
    };
  }

  function containerBoundaryPlacement(hit) {
    if (!hit || !layout) return null;
    const width = clamp(Math.round(Number(editorState.assetWidth) || 3), 2, 4);
    const depth = clamp(Math.round(Number(editorState.assetDepth) || 2), 1, 3);
    const edges = [
      { key: "left", distance: hit.col, rotation: 0, col: 0, row: clamp(hit.row, 0, layout.rows - depth) },
      { key: "right", distance: layout.cols - 1 - hit.col, rotation: Math.PI, col: layout.cols - width, row: clamp(hit.row, 0, layout.rows - depth) },
      { key: "top", distance: hit.row, rotation: -Math.PI / 2, col: clamp(hit.col, 0, layout.cols - depth), row: 0 },
      { key: "bottom", distance: layout.rows - 1 - hit.row, rotation: Math.PI / 2, col: clamp(hit.col, 0, layout.cols - depth), row: layout.rows - width }
    ];
    edges.sort((a, b) => a.distance - b.distance);
    const edge = edges[0];
    if (!edge || edge.distance > 1) return null;
    return { ...edge, width, depth };
  }

  function getWallHit(clientX, clientY) {
    if (!wallPickables.length) return null;
    setRayFromClient(clientX, clientY);
    const hits = raycaster.intersectObjects(wallPickables, false);
    if (!hits.length) return null;
    const hit = hits[0];
    const side = hit.object.userData.wallSide;
    return {
      side,
      point: hit.point.clone(),
      u: hit.point
    };
  }

  function brandWallSpace(obj) {
    const config = brandMountConfig(obj.brandProduct, obj.size, "wall");
    const { w, d } = gridWorldSize();
    const wallLength = obj.wall === "left" ? d + PADDING * 2 : w + PADDING * 2;
    const u = clamp(Number(obj.u) || 0, 0, 1);
    const along = -wallLength / 2 + u * wallLength;
    return {
      config,
      wallLength,
      along,
      y: Number(obj.y) || 2.2,
      left: along - config.w / 2,
      right: along + config.w / 2,
      bottom: (Number(obj.y) || 2.2) - config.h / 2,
      top: (Number(obj.y) || 2.2) + config.h / 2
    };
  }

  function brandWallAABB(obj) {
    const space = brandWallSpace(obj);
    return {
      wall: obj.wall === "left" ? "left" : "back",
      left: space.left,
      right: space.right,
      bottom: space.bottom,
      top: space.top
    };
  }

  function brandWallRectOverlap(a, b) {
    return a.wall === b.wall && a.left < b.right && a.right > b.left && a.bottom < b.top && a.top > b.bottom;
  }

  function canPlaceBrandWall(obj) {
    const space = brandWallSpace(obj);
    if (space.left < -space.wallLength / 2 + 0.08 || space.right > space.wallLength / 2 - 0.08) return false;
    if (space.bottom < 0.14 || space.top > WALL_H - 0.08) return false;
    const candidate = brandWallAABB(obj);
    return !layout.objects.some((other) => {
      if (other.id === obj.id || other.kind !== "brand" || other.mount !== "wall") return false;
      return brandWallRectOverlap(candidate, brandWallAABB(other));
    });
  }

  function brandCandidateForFloor(hit) {
    if (!hit) return null;
    const config = brandSizeConfig(editorState.brandProduct, editorState.brandSize);
    return {
      id: "PREVIEW",
      kind: "brand",
      brandProduct: editorState.brandProduct,
      variant: editorState.brandVariant,
      size: editorState.brandSize,
      mount: "floor",
      col: clamp(hit.col, 0, layout.cols - config.footW),
      row: clamp(hit.row, 0, layout.rows - config.footD),
      rotation: 0,
      panelStyle: brandProductConfig(editorState.brandProduct).key === "poster" ? editorState.brandPanelStyle : "standard",
      assetKey: editorState.assetKey
    };
  }

  function brandCandidateForWall(wallHit) {
    if (!wallHit) return null;
    const config = brandMountConfig(editorState.brandProduct, editorState.brandSize, "wall");
    const { w, d } = gridWorldSize();
    const floorW = w + PADDING * 2;
    const floorD = d + PADDING * 2;
    const wall = wallHit.side === "left" ? "left" : "back";
    const rawU = wall === "left" ? (wallHit.point.z + floorD / 2) / floorD : (wallHit.point.x + floorW / 2) / floorW;
    const y = clamp(wallHit.point.y, config.h / 2 + 0.2, WALL_H - config.h / 2 - 0.15);
    return {
      id: "PREVIEW",
      kind: "brand",
      brandProduct: editorState.brandProduct,
      variant: editorState.brandVariant,
      size: editorState.brandSize,
      mount: "wall",
      wall,
      u: clamp(rawU, 0, 1),
      y,
      rotation: wall === "left" ? Math.PI / 2 : 0,
      panelStyle: "standard",
      assetKey: editorState.assetKey
    };
  }

  function previewBrandObject(hit, wallHit) {
    if (editorState.brandMount === "wall") return brandCandidateForWall(wallHit);
    return brandCandidateForFloor(hit);
  }

  function previewObjectForCurrentTool(hit) {
    if (!hit || editorState.tool !== "place") return null;
    const def = OBJECT_DEFS[editorState.objectType];
    if (!def) return null;
    if (def.placement === "brand") return previewBrandObject(hit, editorState.wallHover);
    if (def.placement === "edge") {
      return { id: "PREVIEW", kind: editorState.objectType, ...rackPlacementFromHit(hit, editorState.placeOrient, editorState.placeLength, editorState.placeWidth) };
    }
    if (editorState.objectType === "smallShelf") {
      return { id: "PREVIEW", kind: "smallShelf", ...shelfPlacementFromHit(hit, editorState.placeOrient, editorState.placeLength) };
    }
    const boundary = editorState.objectType === "container" ? containerBoundaryPlacement(hit) : null;
    const newKind = ["stretchWrapper", "monitorRoom", "seedWall", "pantryCounter", "consumable", "gaylord"].includes(editorState.objectType);
    const newDims = newModelDimensions({
      kind: editorState.objectType,
      width: editorState.assetWidth,
      depth: editorState.assetDepth
    });
    const candidate = {
      id: "PREVIEW",
      kind: editorState.objectType,
      col: boundary ? boundary.col : (newKind ? clamp(hit.col, 0, layout.cols - newDims.width) : hit.col),
      row: boundary ? boundary.row : (newKind ? clamp(hit.row, 0, layout.rows - newDims.depth) : hit.row),
      rotation: boundary ? boundary.rotation : 0,
      variant: editorState.variant,
      assetKey: editorState.assetKey
    };
    if (editorState.objectType === "desk" || editorState.objectType === "restTable" || editorState.objectType === "container" || editorState.objectType === "cabinet") {
      candidate.width = editorState.assetWidth;
    }
    if (editorState.objectType === "container" || editorState.objectType === "cabinet") candidate.depth = editorState.assetDepth;
    if (newKind) {
      candidate.width = newDims.width;
      candidate.depth = newDims.depth;
      candidate.rotation = 0;
      if (editorState.objectType === "consumable") candidate.variant = normalizeConsumableType(editorState.variant);
      if (editorState.objectType === "gaylord") {
        candidate.variant = normalizeGaylordTheme(editorState.gaylordTheme);
        candidate.theme = candidate.variant;
      }
    }
    return candidate;
  }

  function moveObjectCandidate(obj, hit, wallHit) {
    if (!obj) return null;
    if (obj.kind === "brand" && obj.mount === "wall") {
      if (!wallHit) return null;
      const candidate = clone(obj);
      const config = brandSizeConfig(candidate.brandProduct, candidate.size);
      const { w, d } = gridWorldSize();
      const floorW = w + PADDING * 2;
      const floorD = d + PADDING * 2;
      candidate.wall = wallHit.side === "left" ? "left" : "back";
      candidate.u = clamp(candidate.wall === "left"
        ? (wallHit.point.z + floorD / 2) / floorD
        : (wallHit.point.x + floorW / 2) / floorW, 0, 1);
      candidate.y = clamp(wallHit.point.y, config.h / 2 + 0.2, WALL_H - config.h / 2 - 0.15);
      candidate.rotation = candidate.wall === "left" ? Math.PI / 2 : 0;
      return candidate;
    }
    if (!hit) return null;
    const candidate = clone(obj);
    if (obj.kind === "bigRack") {
      const placement = rackPlacementFromHit(hit, obj.orient, obj.length, obj.width);
      candidate.line = placement.line;
      candidate.start = placement.start;
    } else if (obj.kind === "smallShelf") {
      const placement = shelfPlacementFromHit(hit, obj.orient, obj.length);
      candidate.col = placement.col;
      candidate.row = placement.row;
    } else {
      candidate.col = hit.col;
      candidate.row = hit.row;
    }
    return candidate;
  }

  function ghostDimensions(candidate) {
    if (!candidate) return null;
    if (candidate.kind === "brand") {
      const config = brandSizeConfig(candidate.brandProduct, candidate.size);
      if (candidate.mount === "wall") {
        const metrics = brandWallMetrics(candidate);
        const wallConfig = brandMountConfig(candidate.brandProduct, candidate.size, "wall");
        return { x: metrics.x, y: metrics.y, z: metrics.z, w: wallConfig.w, d: 0.1, h: wallConfig.h, rotation: metrics.rotation, wall: true };
      }
      const center = brandFloorCenter(candidate);
      if (!center) return null;
      return {
        x: center.x,
        z: center.z,
        w: center.w,
        d: center.d,
        h: config.stand + config.h,
        rotation: candidate.rotation || 0
      };
    }
    if (candidate.kind === "bigRack") {
      const lengthWorld = candidate.length * CELL;
      const widthCells = rackWidthCells(candidate);
      const depth = CELL * widthCells;
      if (candidate.orient === "h") {
        return {
          x: edgeCoordinate(candidate.start, "cols") + lengthWorld / 2,
          z: edgeCoordinate(candidate.line, "rows") + (widthCells === 1 ? CELL / 2 : 0),
          w: lengthWorld,
          d: depth,
          h: 5.0
        };
      }
      return {
        x: edgeCoordinate(candidate.line, "cols") + (widthCells === 1 ? CELL / 2 : 0),
        z: edgeCoordinate(candidate.start, "rows") + lengthWorld / 2,
        w: depth,
        d: lengthWorld,
        h: 5.0
      };
    }
    const cells = objectFootprint(candidate);
    if (!cells.length) return null;
    const minCol = Math.min(...cells.map((c) => c.col));
    const maxCol = Math.max(...cells.map((c) => c.col));
    const minRow = Math.min(...cells.map((c) => c.row));
    const maxRow = Math.max(...cells.map((c) => c.row));
    const centerA = cellCenter(minCol, minRow);
    const centerB = cellCenter(maxCol, maxRow);
    return {
      x: (centerA.x + centerB.x) / 2,
      z: (centerA.z + centerB.z) / 2,
      w: (maxCol - minCol + 1) * CELL,
      d: (maxRow - minRow + 1) * CELL,
      h: candidate.kind === "smallShelf" ? 2.0
        : candidate.kind === "cargo" ? 1.55
        : candidate.kind === "desk" ? 2.0
        : candidate.kind === "container" ? 2.7
        : candidate.kind === "cabinet" ? 2.4
        : candidate.kind === "stretchWrapper" ? 3.0
        : candidate.kind === "monitorRoom" ? 3.2
        : candidate.kind === "seedWall" ? 2.5
        : candidate.kind === "pantryCounter" ? 1.9
        : candidate.kind === "consumable" ? 1.5
        : candidate.kind === "gaylord" ? 2.4
        : candidate.kind === "jack" ? 1.2 : 0.95
    };
  }

  function setupEditorGhost() {
    editorGhost = new THREE.Group();
    const floorFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        color: 0x7de8bd,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    floorFill.rotation.x = -Math.PI / 2;
    floorFill.position.y = 0.045;
    floorFill.name = "ghostFloor";
    editorGhost.add(floorFill);
    const borderPoints = [
      new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 0, -0.5),
      new THREE.Vector3(0.5, 0, -0.5), new THREE.Vector3(0.5, 0, 0.5),
      new THREE.Vector3(0.5, 0, 0.5), new THREE.Vector3(-0.5, 0, 0.5),
      new THREE.Vector3(-0.5, 0, 0.5), new THREE.Vector3(-0.5, 0, -0.5)
    ];
    const border = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(borderPoints),
      new THREE.LineBasicMaterial({ color: 0x9df4cb, transparent: true, opacity: 0.9, depthWrite: false })
    );
    border.position.y = 0.047;
    border.name = "ghostBorder";
    editorGhost.add(border);
    const volume = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({
        color: 0x7de8bd,
        transparent: true,
        opacity: 0.08,
        depthWrite: false
      })
    );
    volume.name = "ghostVolume";
    volume.visible = false;
    const volumeEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      new THREE.LineBasicMaterial({ color: 0x9df4cb, transparent: true, opacity: 0.62, depthWrite: false })
    );
    volume.add(volumeEdges);
    editorGhost.add(volume);
    editorGhost.visible = false;
    editorGhostRoot.add(editorGhost);
  }

  function hideEditorGhost() {
    if (editorGhost) editorGhost.visible = false;
    editorState.candidate = null;
    editorState.candidateValid = false;
  }

  function showEditorGhostForCandidate(candidate, valid, floorOnly, floorColor, stackHeight) {
    if (!editorGhost || !candidate) {
      hideEditorGhost();
      return;
    }
    const dims = ghostDimensions(candidate);
    if (!dims) {
      hideEditorGhost();
      return;
    }
    const color = valid ? 0x7de8bd : 0xff665a;
    const border = editorGhost.getObjectByName("ghostBorder");
    const fill = editorGhost.getObjectByName("ghostFloor");
    const volume = editorGhost.getObjectByName("ghostVolume");
    fill.material.color.setHex(floorColor || color);
    fill.material.opacity = floorOnly ? 0.28 : 0.16;
    border.material.color.setHex(color);
    border.material.opacity = 0.98;
    const isWallBrand = candidate.kind === "brand" && candidate.mount === "wall";
    fill.visible = !isWallBrand;
    border.visible = !isWallBrand;
    if (isWallBrand) {
      volume.visible = true;
      volume.material.color.setHex(color);
      volume.material.opacity = 0.16;
      volume.children[0].material.color.setHex(color);
      volume.children[0].material.opacity = 0.95;
      volume.scale.set(dims.w, dims.h, 0.08);
      volume.position.set(dims.x, dims.y, dims.z);
      volume.rotation.y = dims.rotation || 0;
      editorGhost.visible = true;
      editorState.candidate = candidate;
      editorState.candidateValid = valid;
      return;
    }
    volume.rotation.y = 0;
    const floorDepth = candidate.kind === "bigRack" ? Math.max(dims.d, 0.62) : dims.d;
    fill.scale.set(dims.w * 0.98, floorDepth * 0.98, 1);
    fill.position.set(dims.x, 0.045, dims.z);
    border.scale.set(dims.w * 0.98, 1, floorDepth * 0.98);
    border.position.set(dims.x, 0.047, dims.z);
    if (floorOnly) {
      volume.visible = false;
    } else {
      volume.visible = true;
      volume.material.color.setHex(color);
      volume.material.opacity = 0.13;
      volume.children[0].material.color.setHex(color);
      volume.children[0].material.opacity = 0.9;
      volume.scale.set(dims.w * 0.96, dims.h, Math.max(dims.d, 0.24));
      volume.position.set(dims.x, (stackHeight || 0) + dims.h / 2 + 0.035, dims.z);
    }
    editorGhost.visible = true;
    editorState.candidate = candidate;
    editorState.candidateValid = valid;
  }

  function updateEditorGhost() {
    if (mode !== "editor" || !editorGhost || editorState.tool === "bin") {
      hideEditorGhost();
      return;
    }
    const hit = editorState.hover;
    const wallHit = editorState.wallHover;
    if (editorState.drag && editorState.drag.active) {
      const candidate = moveObjectCandidate(editorState.drag.object, hit, wallHit);
      if (!candidate) {
        hideEditorGhost();
        return;
      }
      const valid = canPlace(candidate);
      editorState.drag.candidate = candidate;
      editorState.drag.valid = valid;
      showEditorGhostForCandidate(candidate, valid, false);
      return;
    }
    const brandWallActive = editorState.tool === "place" && editorState.objectType === "brand" && editorState.brandMount === "wall";
    if (!hit && !(brandWallActive && wallHit)) {
      hideEditorGhost();
      return;
    }
    if (editorState.tool === "paint") {
      const def = FLOOR_DEFS[editorState.floorType];
      const dims = {
        x: cellCenter(hit.col, hit.row).x,
        z: cellCenter(hit.col, hit.row).z,
        w: CELL,
        d: CELL
      };
      const marker = editorGhost;
      const fill = marker.getObjectByName("ghostFloor");
      const border = marker.getObjectByName("ghostBorder");
      const volume = marker.getObjectByName("ghostVolume");
      fill.material.color.setHex(new THREE.Color(def.color).getHex());
      fill.material.opacity = 0.34;
      fill.scale.set(CELL * 0.95, CELL * 0.95, 1);
      fill.position.set(dims.x, 0.045, dims.z);
      border.material.color.setHex(0x9df4cb);
      border.scale.set(CELL * 0.95, 1, CELL * 0.95);
      border.position.set(dims.x, 0.047, dims.z);
      volume.visible = false;
      marker.visible = true;
      editorState.candidate = null;
      editorState.candidateValid = true;
      return;
    }
    if (editorState.tool === "place") {
      const candidate = editorState.objectType === "brand"
        ? previewBrandObject(hit, wallHit)
        : previewObjectForCurrentTool(hit);
      if (!candidate) {
        hideEditorGhost();
        return;
      }
      if (candidate.kind === "cargo") {
        const state = cargoCellPlacementState(candidate.col, candidate.row);
        const stackHeight = state.occupant && state.occupant.kind === "cargo"
          ? cargoHeight(state.occupant)
          : 0;
        showEditorGhostForCandidate(candidate, state.valid, false, null, stackHeight);
      } else {
        let valid = canPlace(candidate);
        if (!valid && candidate.kind === "bigRack") {
          const plan = rackCargoAbsorptionPlan(candidate);
          if (plan && plan.valid && plan.entries.length) valid = true;
        }
        showEditorGhostForCandidate(candidate, valid, false);
      }
      return;
    }
    hideEditorGhost();
  }

  function updateEditorSelectionMarker() {
    if (!editorMarkerRoot) return;
    clearRoot(editorMarkerRoot);
    editorState.selectedObjectId = selectedEditorObjectId;
    if (mode !== "editor") return;
    const objects = editorSelectedObjects();
    if (!objects.length) return;
    const primaryColor = 0xffca62;
    const secondaryColor = 0x9df4cb;
    objects.forEach((obj) => {
      const primary = obj.id === selectedEditorObjectId;
      const color = primary ? primaryColor : secondaryColor;
      const cells = objectFootprint(obj);
      cells.forEach((cell) => {
        const center = cellCenter(cell.col, cell.row);
        const fill = new THREE.Mesh(
          new THREE.PlaneGeometry(CELL * 0.94, CELL * 0.94),
          new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: primary ? 0.12 : 0.065,
            side: THREE.DoubleSide,
            depthWrite: false
          })
        );
        fill.rotation.x = -Math.PI / 2;
        fill.position.set(center.x, 0.05, center.z);
        fill.renderOrder = 4;
        editorMarkerRoot.add(fill);
        const half = CELL * 0.47;
        const points = [
          new THREE.Vector3(-half, 0, -half), new THREE.Vector3(half, 0, -half),
          new THREE.Vector3(half, 0, -half), new THREE.Vector3(half, 0, half),
          new THREE.Vector3(half, 0, half), new THREE.Vector3(-half, 0, half),
          new THREE.Vector3(-half, 0, half), new THREE.Vector3(-half, 0, -half)
        ];
        const line = new THREE.LineSegments(
          new THREE.BufferGeometry().setFromPoints(points),
          new THREE.LineBasicMaterial({ color, transparent: true, opacity: primary ? 0.82 : 0.52, depthWrite: false })
        );
        line.position.set(center.x, 0.055, center.z);
        line.renderOrder = 4;
        editorMarkerRoot.add(line);
      });
      if (obj.kind === "bigRack") {
        const dims = ghostDimensions(obj);
        if (dims) {
          const fill = new THREE.Mesh(
            new THREE.PlaneGeometry(dims.w, Math.max(dims.d, 0.62)),
            new THREE.MeshBasicMaterial({
              color,
              transparent: true,
              opacity: primary ? 0.22 : 0.1,
              side: THREE.DoubleSide,
              depthWrite: false
            })
          );
          fill.rotation.x = -Math.PI / 2;
          fill.position.set(dims.x, 0.05, dims.z);
          fill.renderOrder = 4;
          editorMarkerRoot.add(fill);
          const line = new THREE.LineSegments(
            lineBoxGeometry(dims.w, dims.h, dims.d),
            new THREE.LineBasicMaterial({ color, transparent: true, opacity: primary ? 0.8 : 0.46, depthWrite: false })
          );
          line.position.set(dims.x, 0.04, dims.z);
          line.renderOrder = 4;
          editorMarkerRoot.add(line);
        }
      }
      if (obj.kind === "brand" && obj.mount === "wall") {
        const metrics = brandWallMetrics(obj);
        const line = new THREE.LineSegments(
          lineBoxGeometry(metrics.w + 0.12, metrics.h + 0.12, 0.12),
          new THREE.LineBasicMaterial({ color, transparent: true, opacity: primary ? 0.9 : 0.55, depthWrite: false })
        );
        line.position.set(metrics.x, metrics.y, metrics.z);
        line.rotation.y = metrics.rotation;
        line.renderOrder = 26;
        editorMarkerRoot.add(line);
      }
      if (obj.kind === "cargo" && obj.rackId) {
        const placement = rackSlotWorldPlacement(getRackForCargo(obj), getRackSlotForCargo(obj));
        if (placement) {
          const height = cargoHeight(obj);
          const line = new THREE.LineSegments(
            lineBoxGeometry(PALLET_W + 0.1, height, PALLET_W + 0.1),
            new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false })
          );
          line.position.set(placement.x, placement.y + height / 2, placement.z);
          line.renderOrder = 29;
          editorMarkerRoot.add(line);
        }
      }
    });
    if (objects.length === 1) addSelectedSlotMarker(objects[0]);
  }

  function addSelectedSlotMarker(obj) {
    if (!obj || (obj.kind !== "bigRack" && obj.kind !== "smallShelf")) return;
    const slot = getObjectSlot(obj, selectedEditorSlotId);
    if (!slot) return;
    const group = allObjectGroups.get(obj.id);
    if (!group) return;
    group.updateMatrixWorld(true);
    let localX = 0;
    let localZ = 0;
    let localY = 0;
    let width = 1.2;
    let depth = 1.2;
    let height = 1;
    if (obj.kind === "bigRack") {
      const lengthWorld = obj.length * CELL;
      localX = -lengthWorld / 2 + CELL * (slot.bay + 0.5);
      localZ = obj.width === 1 ? 0 : slot.side * CELL / 2;
      const baseY = slot.level === 0 ? 0.02 : 2.5 + 0.05 + 0.01;
      const rackCargo = getCargoAtRackSlot(obj.id, slot.id);
      height = rackCargo ? cargoHeight(rackCargo) : 2.0;
      localY = baseY + height / 2;
      width = 1.22;
      depth = 1.22;
    } else {
      const lengthWorld = obj.length * CELL;
      const bw = 0.57;
      const pairGap = 0.055;
      localX = -lengthWorld / 2 + CELL * (slot.bay + 0.5) + (slot.column === 0 ? -1 : 1) * (bw / 2 + pairGap / 2);
      localZ = slot.side * 0.37;
      height = slot.height;
      localY = [0.15, 0.6, 1.05, 1.5][slot.level] + 0.05 + height / 2;
      width = 0.59;
      depth = 0.48;
    }
    const world = group.localToWorld(new THREE.Vector3(localX, localY, localZ));
    const marker = new THREE.Group();
    marker.position.copy(world);
    marker.rotation.y = group.rotation.y;
    const line = new THREE.LineSegments(
      lineBoxGeometry(width, height, depth),
      new THREE.LineBasicMaterial({ color: 0x9df4cb, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false })
    );
    line.renderOrder = 31;
    marker.add(line);
    editorMarkerRoot.add(marker);
  }

  function clearEditorSelectionMarker() {
    if (editorMarkerRoot) clearRoot(editorMarkerRoot);
    editorState.selectedObjectId = null;
  }

  function selectEditorObject(objectId, additive) {
    const nextId = getObject(objectId) ? objectId : null;
    if (!nextId) {
      clearEditorSelectionState();
    } else if (additive) {
      const selected = new Set(editorSelectionIds);
      if (selected.has(nextId)) selected.delete(nextId);
      else selected.add(nextId);
      setEditorSelection([...selected], selected.has(nextId) ? nextId : [...selected].pop());
    } else {
      setEditorSelection([nextId], nextId);
    }
    updateEditorSelectionMarker();
    updateEditorInspector();
    setEditorActiveClasses();
  }

  function cargoCellPlacementState(col, row) {
    if (!inBounds(col, row)) return { valid: false, occupant: null, full: false };
    const occupant = occupancyMap().get(cellKey(col, row)) || null;
    if (!occupant) return { valid: true, occupant: null, full: false };
    if (occupant.kind === "cargo" && !occupant.rackId) {
      const hasRoom = occupant.layers.length < MAX_LAYERS;
      return { valid: hasRoom, occupant, full: !hasRoom };
    }
    return { valid: false, occupant, full: false };
  }

  function placeEditorCandidate(candidate) {
    if (!candidate) return false;
    const cargoPlacement = candidate.kind === "cargo";
    const cargoState = cargoPlacement
      ? cargoCellPlacementState(candidate.col, candidate.row)
      : null;
    let valid = cargoPlacement ? cargoState.valid : canPlace(candidate);
    let rackPlan = null;
    if (!valid && candidate.kind === "bigRack" && !cargoPlacement) {
      rackPlan = rackCargoAbsorptionPlan(candidate);
      if (rackPlan && rackPlan.valid && rackPlan.entries.length) valid = true;
    }
    if (!valid) {
      if (cargoPlacement && cargoState && cargoState.full) {
        showToast("此格已叠放满 3 托，不能再放置。", "warning", "!");
      } else if (rackPlan && rackPlan.reason === "stackedCargo") {
        showToast("该区域单格货物超过 2 层，请先拆分或清除后再放置货架。", "warning", "!");
      } else {
        showToast("此处不能放置：超出网格、占用或与货架冲突。", "warning", "!");
      }
      return false;
    }
    if (cargoPlacement && cargoState.occupant && cargoState.occupant.kind === "cargo") {
      const stack = cargoState.occupant;
      const layer = makeLayer(1.35, [], editorState.variant);
      stack.layers.push(layer);
      selected = { cargoId: stack.id, layerId: layer.id };
      clearEditorSelectionState();
      editorState.tool = "place";
      editorState.hover = null;
      saveState(true);
      renderAllObjects();
      updateEditorSelectionMarker();
      renderEditorUI();
      showToast("已叠加到 " + stack.id + "，共 " + stack.layers.length + " 托。", "success", "↑");
      return true;
    }
    let object = null;
    if (candidate.kind === "cargo") {
      object = makeCargoObject(candidate.col, candidate.row, [makeLayer(1.3, [], editorState.variant)], 0, editorState.variant);
      object.assetKey = editorState.assetKey;
    } else if (candidate.kind === "bigRack") {
      object = makeBigRack(candidate.line, candidate.start, candidate.length, candidate.orient, candidate.width);
      object.assetKey = "rack-big";
    } else if (candidate.kind === "smallShelf") {
      object = makeSmallShelf(candidate.col, candidate.row, candidate.length, candidate.orient);
      object.assetKey = "rack-small";
    } else if (candidate.kind === "brand") {
      object = makeBrandObject(candidate);
    } else {
      object = makeFurniture(candidate.kind, candidate.col, candidate.row, candidate.rotation || 0, {
        variant: editorState.variant,
        theme: editorState.gaylordTheme,
        width: candidate.width || editorState.assetWidth,
        depth: candidate.depth || editorState.assetDepth,
        assetKey: editorState.assetKey
      });
    }
    layout.objects.push(object);
    const absorbedPallets = object.kind === "bigRack" && rackPlan && rackPlan.valid
      ? absorbRackCargo(object, rackPlan)
      : 0;
    // Keep the placement tool armed so repeated clicks keep placing copies.
    // Clear the editor selection and hide the ghost on the occupied cell; the
    // next pointer move re-aims the preview at the next valid location.
    clearEditorSelectionState();
    editorState.tool = "place";
    editorState.hover = null;
    selected = object.kind === "cargo"
      ? { cargoId: object.id, layerId: object.layers[object.layers.length - 1].id }
      : { cargoId: null, layerId: null };
    saveState(true);
    renderAllObjects();
    updateEditorSelectionMarker();
    renderEditorUI();
    showToast(
      editorDefinition(object).label + " 已放置" +
        (absorbedPallets ? "，并把 " + absorbedPallets + " 托货物转入货架" : "") +
        "，可继续点击放置。",
      "success",
      "+"
    );
    return true;
  }

  function ensureFloorRectPreview() {
    if (floorRectPreview) return floorRectPreview;
    floorRectPreview = new THREE.Group();
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        color: 0x7de8bd,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = 0.061;
    plane.renderOrder = 6;
    floorRectPreview.add(plane);
    const points = [
      new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 0, -0.5),
      new THREE.Vector3(0.5, 0, -0.5), new THREE.Vector3(0.5, 0, 0.5),
      new THREE.Vector3(0.5, 0, 0.5), new THREE.Vector3(-0.5, 0, 0.5),
      new THREE.Vector3(-0.5, 0, 0.5), new THREE.Vector3(-0.5, 0, -0.5)
    ];
    const line = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: 0x9df4cb, transparent: true, opacity: 0.95, depthWrite: false })
    );
    line.position.y = 0.064;
    line.renderOrder = 7;
    floorRectPreview.add(line);
    floorRectPreview.visible = false;
    markerRoot.add(floorRectPreview);
    return floorRectPreview;
  }

  function showFloorRectPreview(start, end, type) {
    if (!start || !end) return;
    const minCol = Math.min(start.col, end.col);
    const maxCol = Math.max(start.col, end.col);
    const minRow = Math.min(start.row, end.row);
    const maxRow = Math.max(start.row, end.row);
    const a = cellCenter(minCol, minRow);
    const b = cellCenter(maxCol, maxRow);
    const width = (maxCol - minCol + 1) * CELL;
    const depth = (maxRow - minRow + 1) * CELL;
    const marker = ensureFloorRectPreview();
    const def = FLOOR_DEFS[type] || FLOOR_DEFS.concrete;
    const color = new THREE.Color(def.color).getHex();
    marker.position.set((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
    marker.scale.set(width, 1, depth);
    marker.children[0].material.color.setHex(color);
    marker.children[0].material.opacity = 0.34;
    marker.children[1].material.color.setHex(color);
    marker.visible = true;
  }

  function hideFloorRectPreview() {
    if (floorRectPreview) floorRectPreview.visible = false;
  }

  function applyFloorRectangle() {
    const start = editorState.paintAnchor;
    const end = editorState.paintCurrent;
    if (!start || !end) return 0;
    const minCol = clamp(Math.min(start.col, end.col), 0, layout.cols - 1);
    const maxCol = clamp(Math.max(start.col, end.col), 0, layout.cols - 1);
    const minRow = clamp(Math.min(start.row, end.row), 0, layout.rows - 1);
    const maxRow = clamp(Math.max(start.row, end.row), 0, layout.rows - 1);
    let changed = 0;
    for (let row = minRow; row <= maxRow; row += 1) {
      for (let col = minCol; col <= maxCol; col += 1) {
        const index = cellIndex(col, row);
        if (layout.floors[index] === editorState.floorType) continue;
        layout.floors[index] = editorState.floorType;
        changed += 1;
      }
    }
    return changed;
  }

  // Editor pointer behaviors ------------------------------------------------
  function handleEditorPointerDown(event) {
    if (!pointer.down) return;
    const hit = getGridHit(event.clientX, event.clientY);
    const wallHit = getWallHit(event.clientX, event.clientY);
    editorState.hover = hit;
    editorState.wallHover = wallHit;
    if (editorState.tool === "bin") {
      if (!hit) {
        pointer.mode = "editor-bin";
        return;
      }
      // A new press always starts a fresh selection. Dragging extends it into
      // one contiguous rectangle; releasing leaves that rectangle selected.
      clearBinTag();
      binEditState.activeCode = null;
      binEditState.dragStart = { col: hit.col, row: hit.row };
      binEditState.dragCurrent = { col: hit.col, row: hit.row };
      binEditState.dragging = true;
      binEditState.selected.clear();
      binEditState.selected.add(cellKey(hit.col, hit.row));
      pointer.mode = "editor-bin";
      renderBinSelection();
      updateEditorInspector();
      event.preventDefault();
      return;
    }
    if (editorState.tool === "paint") {
      if (!hit) {
        pointer.mode = "editor-idle";
        return;
      }
      pointer.mode = "editor-paint";
      editorState.painting = true;
      editorState.paintAnchor = { col: hit.col, row: hit.row };
      editorState.paintCurrent = { col: hit.col, row: hit.row };
      hideEditorGhost();
      showFloorRectPreview(editorState.paintAnchor, editorState.paintCurrent, editorState.floorType);
      event.preventDefault();
      return;
    }
    if (editorState.tool === "place") {
      const candidate = editorState.objectType === "brand"
        ? previewBrandObject(hit, wallHit)
        : (hit ? previewObjectForCurrentTool(hit) : null);
      if (candidate) {
        placeEditorCandidate(candidate);
      }
      pointer.mode = "editor-place";
      event.preventDefault();
      return;
    }
    if (!hit && !wallHit) {
      pointer.mode = "editor-idle";
      return;
    }
    const picked = pickEditorObjectAt(event.clientX, event.clientY);
    const additive = event.metaKey || event.ctrlKey;
    if (picked) {
      if (additive) {
        selectEditorObject(picked.id, true);
        editorState.drag = null;
        pointer.mode = "editor-select-idle";
      } else {
        selectEditorObject(picked.id, false);
        editorState.drag = {
          object: picked,
          startX: event.clientX,
          startY: event.clientY,
          active: false,
          candidate: null,
          valid: false
        };
        pointer.mode = "editor-object-pending";
      }
    } else if (!additive) {
      clearEditorSelectionState();
      updateEditorSelectionMarker();
      updateEditorInspector();
      pointer.mode = "editor-select-idle";
    } else {
      pointer.mode = "editor-select-idle";
    }
    updateEditorGhost();
    event.preventDefault();
  }

  function beginEditorObjectDrag() {
    if (!editorState.drag) return;
    if (editorState.drag.object.kind === "cargo" && editorState.drag.object.rackId) {
      editorState.drag = null;
      pointer.mode = "editor-select-idle";
      showToast("主页面只读；货架上的托盘由自动装载或库存数据生成。", "warning", "!");
      return;
    }
    editorState.drag.active = true;
    updateEditorSelectionMarker();
    pointer.mode = "editor-object-drag";
    dom.scene.classList.add("is-grabbing-pallet");
  }

  function updateEditorObjectDrag(hit, wallHit) {
    if (!editorState.drag || (!hit && !wallHit)) {
      hideEditorGhost();
      return;
    }
    const candidate = moveObjectCandidate(editorState.drag.object, hit, wallHit);
    if (!candidate) return;
    const valid = canPlace(candidate);
    editorState.drag.candidate = candidate;
    editorState.drag.valid = valid;
    showEditorGhostForCandidate(candidate, valid, false);
  }

  function handleEditorPointerMove(event, distance) {
    const hit = getGridHit(event.clientX, event.clientY);
    const wallHit = getWallHit(event.clientX, event.clientY);
    editorState.hover = hit;
    editorState.wallHover = wallHit;
    if (pointer.mode === "editor-bin") {
      if (hit && pointer.down && binEditState.dragging && binEditState.dragStart) {
        const end = { col: hit.col, row: hit.row };
        if (!binEditState.dragCurrent || binEditState.dragCurrent.col !== end.col || binEditState.dragCurrent.row !== end.row) {
          binEditState.dragCurrent = end;
          const cells = binRectangleCells(binEditState.dragStart, end);
          binEditState.selected = new Set(cells.map((cell) => cellKey(cell.col, cell.row)));
          renderBinSelection();
          updateEditorInspector();
        }
      }
      return;
    }
    if (pointer.mode === "editor-paint") {
      if (hit) {
        editorState.paintCurrent = { col: hit.col, row: hit.row };
        showFloorRectPreview(editorState.paintAnchor, editorState.paintCurrent, editorState.floorType);
      }
      return;
    }
    if (pointer.mode === "editor-object-pending" && editorState.drag && distance > 5) {
      beginEditorObjectDrag();
    }
    if (pointer.mode === "editor-object-drag") {
      updateEditorObjectDrag(hit, wallHit);
      return;
    }
    if (pointer.mode === "editor-place") {
      updateEditorGhost();
      return;
    }
    if (editorState.tool === "select") {
      hideEditorGhost();
    } else {
      updateEditorGhost();
    }
  }

  function handleEditorPointerUp() {
    if (pointer.mode === "editor-bin") {
      binEditState.dragging = false;
      binEditState.dragStart = null;
      binEditState.dragCurrent = null;
      pointer.mode = null;
      return;
    }
    if (pointer.mode === "editor-paint") {
      finishEditorPaint();
      pointer.mode = null;
      return;
    }
    if (pointer.mode === "editor-object-drag" && editorState.drag) {
      finishEditorObjectDrag();
      pointer.mode = null;
      return;
    }
    if (pointer.mode === "editor-object-pending") {
      pointer.mode = null;
      updateEditorGhost();
      return;
    }
    pointer.mode = null;
    if (editorState.tool === "select") hideEditorGhost();
    else updateEditorGhost();
  }

  function finishEditorPaint() {
    const changed = applyFloorRectangle();
    hideFloorRectPreview();
    editorState.paintAnchor = null;
    editorState.paintCurrent = null;
    editorState.painting = false;
    // Refresh zone labels/outer border once at the end of the stroke.
    clearFloorPaintPreview();
    rebuildFloorTexture();
    rebuildFloorZoneTags();
    if (floorPlane && floorTexture) {
      floorPlane.material.map = floorTexture;
      floorPlane.material.needsUpdate = true;
    }
    saveState(true);
    hideEditorGhost();
    updateEditorInspector();
    updateEditorToolStatus();
    drawMinimap();
    if (changed > 0) {
      showToast("已涂抹 " + changed + " 格地坪。", "success", "▦");
    }
  }

  function cancelFloorRectanglePaint() {
    hideFloorRectPreview();
    editorState.paintAnchor = null;
    editorState.paintCurrent = null;
    editorState.painting = false;
    hideEditorGhost();
  }

  function finishEditorObjectDrag() {
    const drag = editorState.drag;
    if (!drag) return;
    if (drag.active && drag.candidate && drag.valid) {
      const target = drag.candidate;
      const obj = drag.object;
      if (obj.kind === "bigRack") {
        obj.line = target.line;
        obj.start = target.start;
      } else if (obj.kind === "smallShelf") {
        obj.col = target.col;
        obj.row = target.row;
      } else if (obj.kind === "brand" && obj.mount === "wall") {
        obj.wall = target.wall;
        obj.u = target.u;
        obj.y = target.y;
        obj.rotation = target.rotation;
      } else {
        obj.col = target.col;
        obj.row = target.row;
      }
      saveState(true);
      renderAllObjects();
      updateEditorSelectionMarker();
      updateEditorInspector();
      showToast(OBJECT_DEFS[obj.kind].label + " 已移动。", "success", "→");
    } else if (drag.active) {
      showToast("移动位置无效，已恢复原位。", "warning", "!");
    }
    editorState.drag = null;
    dom.scene.classList.remove("is-grabbing-pallet");
    hideEditorGhost();
    if (editorState.tool === "select") hideEditorGhost();
  }

  function cancelEditorGesture() {
    if (pointer.mode === "editor-paint") {
      cancelFloorRectanglePaint();
    }
    editorState.drag = null;
    editorState.painting = false;
    hideEditorGhost();
    dom.scene.classList.remove("is-grabbing-pallet");
  }

  function handleEditorHover(event) {
    if (mode !== "editor" || pointer.down) return;
    editorState.hover = getGridHit(event.clientX, event.clientY);
    if (editorState.tool === "paint" || editorState.tool === "place") {
      updateEditorGhost();
    } else if (editorState.tool === "select") {
      hideEditorGhost();
    }
  }

  // -------------------------------------------------------------------------
  // Grid resizing and reset
  // -------------------------------------------------------------------------
  function layoutFitsDimensions(cols, rows) {
    return layout.objects.every((obj) => {
      if (obj.kind === "bigRack") {
        // Width-1 racks occupy only the positive side of their boundary, so a
        // rack can legally sit on line 0. Width-2 racks straddle the boundary
        // and therefore need line >= 1.
        const minLine = rackWidthCells(obj) === 1 ? 0 : 1;
        if (obj.orient === "h") {
          return obj.start + obj.length <= cols && obj.line >= minLine && obj.line < rows;
        }
        return obj.start + obj.length <= rows && obj.line >= minLine && obj.line < cols;
      }
      return objectFootprint(obj).every((cell) => cell.col < cols && cell.row < rows);
    });
  }

  function resizeGridTo(nextColsRaw, nextRowsRaw) {
    if (mode !== "editor") return;
    const nextCols = clamp(Math.round(Number(nextColsRaw) || layout.cols), LIMITS.minCols, LIMITS.maxCols);
    const nextRows = clamp(Math.round(Number(nextRowsRaw) || layout.rows), LIMITS.minRows, LIMITS.maxRows);
    if (nextCols === layout.cols && nextRows === layout.rows) {
      updateEditorToolStatus();
      return;
    }
    // Growing both dimensions cannot invalidate a currently-valid layout.
    // Only run the edge/collision guard when at least one side is reduced.
    const expandingOnly = nextCols >= layout.cols && nextRows >= layout.rows;
    if (!expandingOnly && !layoutFitsDimensions(nextCols, nextRows)) {
      showToast("调整失败：边缘仍有物体或货架，请先移动它们。", "warning", "!");
      updateEditorToolStatus();
      return;
    }
    const oldCols = layout.cols;
    const oldRows = layout.rows;
    const newFloors = Array(nextCols * nextRows).fill("concrete");
    for (let row = 0; row < Math.min(oldRows, nextRows); row += 1) {
      for (let col = 0; col < Math.min(oldCols, nextCols); col += 1) {
        newFloors[row * nextCols + col] = layout.floors[row * oldCols + col];
      }
    }
    const oldCenterX = cameraState.target.x;
    const oldCenterZ = cameraState.target.z;
    layout.cols = nextCols;
    layout.rows = nextRows;
    layout.floors = newFloors;
    if (layout.floorBins && typeof layout.floorBins === "object") {
      Object.keys(layout.floorBins).forEach((key) => {
        const [col, row] = key.split(":").map(Number);
        if (!(col >= 0 && row >= 0 && col < nextCols && row < nextRows)) delete layout.floorBins[key];
      });
    }
    editorState.hover = null;
    hideEditorGhost();
    rebuildEnvironment();
    pruneEditorSelection();
    updateEditorSelectionMarker();
    setCameraPreset("plan");
    fitSceneView(false);
    cameraState.zoom = 0.88;
    cameraState.targetZoom = 0.88;
    // Keep the current ground center if it is still inside the expanded plan.
    cameraState.target.x = clamp(oldCenterX, -layout.cols * CELL / 2, layout.cols * CELL / 2);
    cameraState.target.z = clamp(oldCenterZ, -layout.rows * CELL / 2, layout.rows * CELL / 2);
    cameraState.current.x = cameraState.target.x;
    cameraState.current.z = cameraState.target.z;
    updateCameraImmediate();
    renderEditorUI();
    updateTopStats();
    drawMinimap();
    updateCameraViewportOffset();
    fitEditorSafeView();
    saveState(true);
    showToast("网格已调整为 " + layout.cols + " × " + layout.rows + " 格。", "success", "▦");
  }

  function resizeGrid(dimension, delta) {
    resizeGridTo(
      dimension === "cols" ? layout.cols + delta : layout.cols,
      dimension === "rows" ? layout.rows + delta : layout.rows
    );
  }

  function rebuildEnvironment() {
    buildShell();
    mergeStaticGroupMeshes(shellRoot);
    buildFloor();
    buildHangingLights();
    renderAllObjects();
    updateOperationMarkers();
    updateEditorSelectionMarker();
  }

  function resetWarehouse() {
    if (mode === "editor") exitEditor();
    layout = createDefaultLayout();
    selectedShelfUnit = null;
    selected = { cargoId: null, layerId: null };
    lastOperationSelection = { cargoId: null, layerId: null };
    clearEditorSelectionState();
    binEditState.active = false;
    binEditState.selected.clear();
    binEditState.activeCode = null;
    binEditState.dragStart = null;
    binEditState.dragCurrent = null;
    binEditState.dragging = false;
    clearBinTag();
    setBinObjectsHidden(false);
    editorState.tool = "select";
    editorState.hover = null;
    editorState.drag = null;
    editorState.painting = false;
    hideEditorGhost();
    clearEditorSelectionMarker();
    rebuildEnvironment();
    rebuildActors();
    const preferred = layout.objects.find((obj) => obj.kind === "cargo" && obj.col === 4 && obj.row === 1)
      || layout.objects.find((obj) => obj.kind === "cargo");
    if (preferred) {
      selected = { cargoId: preferred.id, layerId: preferred.layers[preferred.layers.length - 1].id };
      lastOperationSelection = { ...selected };
    }
    setCameraPreset("iso");
    fitSceneView(false);
    updateCameraImmediate();
    renderOperationUI();
    saveState(true);
    showToast("仓库已恢复初始库区与货物。", "success", "↺");
  }

  function clearAllLayout() {
    const cols = layout.cols;
    const rows = layout.rows;
    layout = {
      version: 8,
      cols,
      rows,
      floors: Array(cols * rows).fill("concrete"),
      objects: [],
      floorBins: {},
      nextCargoNo: 1,
      nextPalletNo: 1,
      nextObjectNo: 1
    };
    selected = { cargoId: null, layerId: null };
    lastOperationSelection = { cargoId: null, layerId: null };
    clearEditorSelectionState();
    binEditState.active = false;
    binEditState.selected.clear();
    binEditState.activeCode = null;
    binEditState.dragStart = null;
    binEditState.dragCurrent = null;
    binEditState.dragging = false;
    clearBinTag();
    setBinObjectsHidden(false);
    editorState.tool = "select";
    editorState.hover = null;
    editorState.drag = null;
    editorState.painting = false;
    hideHover();
    hideEditorGhost();
    clearEditorSelectionMarker();
    rebuildEnvironment();
    renderEditorUI();
    updateTopStats();
    drawMinimap();
    updateCameraViewportOffset();
    saveState(true);
    showToast("库区内容已清空，保留 " + cols + " × " + rows + " 网格。", "success", "×");
  }

  function emptyWarehouseLayout() {
    const model = JSON.parse(JSON.stringify(layout));
    model.version = 8;
    model.titleZh = document.getElementById("warehouseTitleZh").textContent;
    model.titleEn = document.getElementById("warehouseTitleEn").textContent;
    model.objects = (model.objects || []).filter((obj) => obj.kind !== "cargo");
    model.nextCargoNo = 1;
    model.nextPalletNo = 1;
    model.locationCodes = currentLocationCodes().slice();
    model.objects.forEach((obj) => {
      if (obj.kind !== "smallShelf" || !Array.isArray(obj.slots)) return;
      obj.slots.forEach((slot) => {
        slot.present = false;
        slot.autoGenerated = false;
        slot.itemKey = "";
        slot.itemLabel = "";
        slot.autoLocation = "";
        slot.note = "";
      });
    });
    delete model.autoTarget;
    delete model.autoSource;
    return model;
  }

  function exportWarehouseModel() {
    saveState(false);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const model = emptyWarehouseLayout();
    const payload = {
      app: "OZM LLC",
      format: "warehouse-model",
      version: 8,
      savedAt: new Date().toISOString(),
      layout: model
    };
    try {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "OZM-NJ-model-" + stamp + ".json";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      showToast("已导出无货仓库模型（仅模型与库位绑定）。", "success", "↓");
    } catch (error) {
      showToast("模型导出失败，请检查浏览器下载权限。", "error", "!");
    }
  }

  function exportWarehousePackage() {
    const hasData = dataWorkspace.skuMaster.size || dataWorkspace.inventoryRows.length ||
      dataWorkspace.stockRows.length;
    if (!hasData) {
      showToast("当前没有已加载的数据，完整包会等于空模型。请先导入数据。", "warning", "!");
      return;
    }
    saveState(false);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const model = emptyWarehouseLayout();
    const payload = {
      app: "OZM LLC",
      format: "warehouse-package",
      version: 1,
      savedAt: new Date().toISOString(),
      layout: model,
      data: {
        locations: currentLocationCodes().slice(),
        skuMaster: [...dataWorkspace.skuMaster.values()].map((record) => ({ ...record })),
        stockRows: dataWorkspace.stockRows.map((row) => ({ ...row })),
        inventoryRows: dataWorkspace.inventoryRows.map((row) => ({ ...row })),
        files: { ...dataWorkspace.files }
      }
    };
    try {
      const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "OZM-NJ-package-" + stamp + ".json";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      const sizeMb = (blob.size / 1048576).toFixed(2);
      showToast("完整包已导出：模型 + 库位 + SKU + 备货 + 库存（" + sizeMb + " MB）。", "success", "↓");
    } catch (error) {
      showToast("完整包导出失败，请检查浏览器下载权限。", "error", "!");
    }
  }

  function clearModelCargoState() {
    layout.objects = (layout.objects || []).filter((obj) => obj.kind !== "cargo");
    layout.nextCargoNo = 1;
    layout.nextPalletNo = 1;
    layout.objects.forEach((obj) => {
      if (obj.kind !== "smallShelf" || !Array.isArray(obj.slots)) return;
      obj.slots.forEach((slot) => {
        slot.present = false;
        slot.autoGenerated = false;
        slot.itemKey = "";
        slot.itemLabel = "";
        slot.autoLocation = "";
        slot.note = "";
      });
    });
    selected = { cargoId: null, layerId: null };
    lastOperationSelection = { cargoId: null, layerId: null };
  }

  async function importWarehousePackage(parsed, file) {
    const modelRaw = parsed && parsed.layout ? parsed.layout : parsed && parsed.model;
    const validated = validateLoadedLayout(modelRaw);
    if (!validated) throw new Error("完整包中的仓库模型无效。");
    layout = validated;
    clearModelCargoState();
    const data = parsed.data && typeof parsed.data === "object" ? parsed.data : {};
    const packageLocations = Array.isArray(data.locations) ? data.locations : [];
    layout.locationCodes = (Array.isArray(validated.locationCodes) && validated.locationCodes.length
      ? validated.locationCodes
      : packageLocations).slice();
    dataWorkspace.active = true;
    dataWorkspace.modelName = file.name;
    dataWorkspace.locations = layout.locationCodes.slice();
    dataWorkspace.skuMaster = new Map();
    (Array.isArray(data.skuMaster) ? data.skuMaster : []).forEach((record) => {
      if (!record || !record.sku) return;
      const key = String(record.sku).toUpperCase() + "|" + String(record.customerCode || "").toUpperCase();
      dataWorkspace.skuMaster.set(key, record);
    });
    dataWorkspace.inventoryRows = Array.isArray(data.inventoryRows) ? data.inventoryRows.map((row) => ({ ...row })) : [];
    dataWorkspace.stockRows = Array.isArray(data.stockRows) ? data.stockRows.map((row) => ({ ...row })) : [];
    const packageName = "完整包 · " + file.name;
    dataWorkspace.files = {
      model: file.name,
      locations: layout.locationCodes.length ? packageName : null,
      skus: dataWorkspace.skuMaster.size ? packageName : null,
      stock: dataWorkspace.stockRows.length ? packageName : null,
      inventory: dataWorkspace.inventoryRows.length ? packageName : null
    };
    rebindInventoryRows();
    if (dataWorkspace.skuMaster.size) {
      const records = [...dataWorkspace.skuMaster.values()].map((record) => ({
        sku: record.sku,
        dims: Array.isArray(record.dimsMm) ? record.dimsMm : null,
        weightKg: record.weightKg
      }));
      mergeSkuSpecPayload({ records }, { source: file.name });
    }
    setInventoryVolumeHash(false);
    selected = { cargoId: null, layerId: null };
    lastOperationSelection = { cargoId: null, layerId: null };
    clearEditorSelectionState();
    binEditState.active = false;
    binEditState.selected.clear();
    binEditState.activeCode = null;
    binEditState.dragging = false;
    setBinObjectsHidden(false);
    clearBinTag();
    editorState.tool = "select";
    editorState.hover = null;
    editorState.drag = null;
    editorState.painting = false;
    hideHover();
    hideEditorGhost();
    clearEditorSelectionMarker();
    rebuildEnvironment();
    dom.gridCols.value = layout.cols;
    dom.gridRows.value = layout.rows;
    renderEditorUI();
    updateTopStats();
    drawMinimap();
    updateCameraViewportOffset();
    setCameraPreset("plan");
    fitSceneView(false);
    updateCameraImmediate();
    saveState(true);
    refreshDataFilesUI();
    if (dataWorkspace.inventoryRows.length || dataWorkspace.stockRows.length) {
      try {
        buildWarehouseSandbox();
        refreshDataFilesUI();
        if (dom.dataFilesSummary) {
          dom.dataFilesSummary.textContent = "完整包已导入并生成沙盘：库位 " + layout.locationCodes.length +
            " / SKU " + dataWorkspace.skuMaster.size + " / 备货 " + dataWorkspace.stockRows.length +
            " / 库存 " + dataWorkspace.inventoryRows.length + "。";
        }
      } catch (error) {
        if (dom.dataFilesSummary) {
          dom.dataFilesSummary.textContent = "完整包已导入，但沙盘生成失败：" + error.message;
          dom.dataFilesSummary.classList.add("is-error");
        }
      }
    }
    showToast("完整包已导入：模型和已加载数据已恢复。", "success", "↑");
  }

  async function importWarehouseModel(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed && parsed.format === "warehouse-package") {
        await importWarehousePackage(parsed, file);
        return;
      }
      const raw = parsed && parsed.layout ? parsed.layout : parsed;
      const previousLocations = currentLocationCodes().slice();
      const validated = validateLoadedLayout(raw);
      if (!validated) throw new Error("invalid model");
      layout = validated;
      clearModelCargoState();
      const hasModelLocations = Array.isArray(validated.locationCodes) && validated.locationCodes.length > 0;
      const preservedLocations = hasModelLocations
        ? validated.locationCodes.slice()
        : previousLocations;
      layout.locationCodes = preservedLocations;
      dataWorkspace.active = true;
      dataWorkspace.files = { model: file.name, locations: null, skus: null, stock: null, inventory: null };
      dataWorkspace.locations = preservedLocations.slice();
      dataWorkspace.skuMaster = new Map();
      dataWorkspace.inventoryRows = [];
      dataWorkspace.stockRows = [];
      dataWorkspace.modelName = file.name;
      setInventoryVolumeHash(false);
      selected = { cargoId: null, layerId: null };
      lastOperationSelection = { cargoId: null, layerId: null };
      clearEditorSelectionState();
      binEditState.active = false;
      binEditState.selected.clear();
      binEditState.activeCode = null;
      binEditState.dragging = false;
      setBinObjectsHidden(false);
      clearBinTag();
      editorState.tool = "select";
      editorState.hover = null;
      editorState.drag = null;
      editorState.painting = false;
      hideHover();
      hideEditorGhost();
      clearEditorSelectionMarker();
      rebuildEnvironment();
      dom.gridCols.value = layout.cols;
      dom.gridRows.value = layout.rows;
      renderEditorUI();
      updateTopStats();
      drawMinimap();
      updateCameraViewportOffset();
      setCameraPreset("plan");
      fitSceneView(false);
      updateCameraImmediate();
      saveState(true);
      refreshDataFilesUI();
      if (hasModelLocations) {
        showToast("仓库模型已载入：无货空模型，库位 " + preservedLocations.length + " 个。", "success", "↑");
      } else if (preservedLocations.length) {
        showToast("该模型不含库位目录，已沿用当前目录（" + preservedLocations.length + " 个）。", "warning", "!");
      } else {
        showToast("该模型不含库位目录，且当前库位目录为空。", "warning", "!");
      }
    } catch (error) {
      showToast("无法载入仓库模型：请选择本系统导出的模型 JSON。", "error", "!");
    }
  }

  function exportLayoutFile() {
    exportWarehouseModel();
  }

  async function importLayoutFile(file) {
    await importWarehouseModel(file);
    if (dom.importLayoutFile) dom.importLayoutFile.value = "";
  }

  function dataFileCountLabel(count, unit) {
    return count ? String(count) + " " + unit : "";
  }

  function refreshDataFilesUI() {
    if (!dom.dataFilesDialog) return;
    const modelReady = !!layout;
    const locations = currentLocationCodes();
    const skuCount = dataWorkspace.skuMaster.size;
    const stockCount = dataWorkspace.stockRows.length;
    const inventoryCount = dataWorkspace.inventoryRows.length;
    const setStatus = (id, text, ok) => {
      const node = dom[id];
      if (!node) return;
      node.textContent = text;
      node.classList.toggle("is-ok", !!ok);
      node.classList.remove("is-error");
    };
    const setError = (id, text) => {
      const node = dom[id];
      if (!node) return;
      node.textContent = text;
      node.classList.remove("is-ok");
      node.classList.add("is-error");
    };
    if (modelReady) {
      setStatus("dataModelStatus", "当前模型 · " + layout.cols + "×" + layout.rows + " 格" +
        (layout.locationCodes && layout.locationCodes.length ? " / 库位 " + layout.locationCodes.length : ""), true);
    } else {
      setError("dataModelStatus", "未导入模型");
    }
    if (locations.length) {
      const source = dataWorkspace.files.locations ? "已导入 " + dataWorkspace.files.locations : "模型内库位";
      setStatus("dataLocationsStatus", source + " · " + locations.length + " 个库位", true);
    } else {
      setStatus("dataLocationsStatus", "未导入库位", false);
    }
    if (skuCount) {
      setStatus("dataSkusStatus", (dataWorkspace.files.skus ? "已导入 " + dataWorkspace.files.skus + " · " : "") + dataFileCountLabel(skuCount, "个客户规格"), true);
    } else {
      setStatus("dataSkusStatus", "未导入 SKU", false);
    }
    if (stockCount) {
      setStatus("dataStockStatus", (dataWorkspace.files.stock ? "已导入 " + dataWorkspace.files.stock + " · " : "") + dataFileCountLabel(stockCount, "行"), true);
    } else {
      setStatus("dataStockStatus", "未导入备货", false);
    }
    if (inventoryCount) {
      setStatus("dataInventoryStatus", (dataWorkspace.files.inventory ? "已导入 " + dataWorkspace.files.inventory + " · " : "") + dataFileCountLabel(inventoryCount, "行"), true);
    } else {
      setStatus("dataInventoryStatus", "未导入库存", false);
    }
    const canBuild = !!layout;
    const loaded = [];
    const missing = [];
    if (modelReady) loaded.push("模型"); else missing.push("模型");
    if (locations.length) loaded.push("库位"); else missing.push("库位");
    if (skuCount) loaded.push("SKU"); else missing.push("SKU");
    if (stockCount) loaded.push("备货"); else missing.push("备货");
    if (inventoryCount) loaded.push("库存"); else missing.push("库存");
    if (dom.dataFilesApplyBtn) dom.dataFilesApplyBtn.disabled = !canBuild;
    if (dom.dataPackageExportBtn) {
      dom.dataPackageExportBtn.disabled = !(skuCount || stockCount || inventoryCount);
    }
    if (dom.dataFilesSummary) {
      dom.dataFilesSummary.textContent = canBuild
        ? "已加载：" + (loaded.length ? loaded.join("、") : "无") +
          (missing.length ? "；未加载：" + missing.join("、") : "") +
          "。可随时生成当前沙盘，未加载的文件会跳过。"
        : "还没有可用的仓库模型。";
      dom.dataFilesSummary.classList.toggle("is-error", !canBuild);
    }
  }

  async function importDataLocationsFile(file) {
    if (!file) return;
    try {
      const parsed = await parseDataLocationWorkbook(file);
      layout.locationCodes = parsed.codes.slice();
      dataWorkspace.active = true;
      dataWorkspace.locations = parsed.codes.slice();
      dataWorkspace.files.locations = file.name;
      locationRankCache = null;
      saveState(true);
      refreshDataFilesUI();
      if (binEditState.active) renderBinLocationLibrary();
      showToast("库位文件已导入：" + parsed.codes.length + " 个库位。", "success", "⌗");
    } catch (error) {
      showToast("库位 Excel 读取失败：" + error.message, "error", "!");
    } finally {
      dom.dataLocationsFile.value = "";
    }
  }

  async function importDataSkusFile(file) {
    if (!file) return;
    try {
      const parsed = await parseDataSkuWorkbook(file);
      dataWorkspace.active = true;
      dataWorkspace.skuMaster = parsed.master;
      dataWorkspace.files.skus = file.name;
      rebindInventoryRows();
      mergeSkuSpecPayload({ records: parsed.specRecords }, { source: file.name });
      refreshDataFilesUI();
      showToast("SKU 文件已导入：" + parsed.master.size + " 个 SKU/客户规格。", "success", "SKU");
    } catch (error) {
      showToast("SKU Excel 读取失败：" + error.message, "error", "!");
    } finally {
      dom.dataSkusFile.value = "";
    }
  }

  async function importDataInventoryFile(file) {
    if (!file) return;
    try {
      const parsed = await parseInventoryWorkbook(file);
      dataWorkspace.active = true;
      dataWorkspace.inventoryRows = parsed.rows
        .filter((row) => Number(row.stock) > 0)
        .map((row) => {
          const customer = parseCustomerIdentity(row.customer);
          return {
            sku: row.sku,
            customerCode: customer.code,
            customer: customer.name || row.customer,
            location: row.location,
            total: Number(row.stock) || 0,
            available: Number.isFinite(Number(row.available)) ? Number(row.available) : Number(row.stock) || 0,
            locked: Number(row.locked) || 0,
            masterKey: ""
          };
        });
      dataWorkspace.files.inventory = file.name;
      rebindInventoryRows();
      refreshDataFilesUI();
      showToast("库存文件已导入：" + dataWorkspace.inventoryRows.length + " 条 SKU 库位记录。", "success", "库存");
    } catch (error) {
      showToast("库存 Excel 读取失败：" + error.message, "error", "!");
    } finally {
      dom.dataInventoryFile.value = "";
    }
  }

  async function importDataStockFile(file) {
    if (!file) return;
    try {
      const parsed = await parseStockWorkbook(file);
      dataWorkspace.active = true;
      dataWorkspace.stockRows = parsed.rows;
      dataWorkspace.files.stock = file.name;
      refreshDataFilesUI();
      showToast("备货文件已导入：" + parsed.rows.length + " 行。", "success", "备货");
    } catch (error) {
      showToast("备货 Excel 读取失败：" + error.message, "error", "!");
    } finally {
      dom.dataStockFile.value = "";
    }
  }

  function buildWarehouseSandbox() {
    if (!layout) throw new Error("请先导入仓库模型。");
    const loaded = {
      locations: currentLocationCodes().length > 0,
      skus: dataWorkspace.skuMaster.size > 0,
      stock: dataWorkspace.stockRows.length > 0,
      inventory: dataWorkspace.inventoryRows.length > 0
    };
    clearAutoGeneratedLoad({ skipRender: true, skipSave: true, preserveStockUpper: false });
    setInventoryVolumeHash(false);
    let stockStats = null;
    if (loaded.stock) {
      try {
        stockStats = applyStockUpperLoad(dataWorkspace.stockRows);
      } catch (error) {
        stockStats = { error: error.message, filled: 0 };
      }
    }
    let volumeStats = null;
    let fallbackStats = null;
    if (loaded.inventory) {
      if (loaded.skus) {
        try {
          volumeStats = applyInventoryVolume({ skipHash: true });
        } catch (error) {
          volumeStats = { error: error.message };
        }
      }
    }
    saveState(true);
    renderAllObjects();
    renderOperationUI();
    updateTopStats();
    drawMinimap();
    updateEditorInspector();
    return { stockStats, volumeStats, fallbackStats, loaded };
  }

  // -------------------------------------------------------------------------
  // Event bindings
  // -------------------------------------------------------------------------
  function openDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
  }

  function bindDialogCloseButtons(dialog) {
    if (!dialog) return;
    $$("[data-close-dialog]", dialog).forEach((button) => {
      button.addEventListener("click", () => dialog.close());
    });
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
  }

  function onEditorToggle() {
    if (mode === "operation") enterEditor();
    else exitEditor();
  }

  function removeTagAtIndex(index) {
    if (!requireEditorForMutation()) return;
    const layer = getSelectedLayer();
    if (!layer || index < 0 || index >= layer.tags.length) return;
    const tag = layer.tags[index];
    layer.tags.splice(index, 1);
    saveState(true);
    renderOperationUI();
    showToast("已移除标签「" + tag + "」。", "success", "×");
  }

  function bindUI() {
    dom.editorToggleBtn.addEventListener("click", onEditorToggle);
    dom.leftEditorBtn.addEventListener("click", enterEditor);
    dom.editorDoneBtn.addEventListener("click", exitEditor);
    dom.addPalletBtn.addEventListener("click", addPalletToGrid);
    dom.mobileAddBtn.addEventListener("click", addPalletToGrid);
    dom.emptyAddBtn.addEventListener("click", addPalletToGrid);
    if (dom.heightPresetGrid) {
      dom.heightPresetGrid.addEventListener("click", (event) => {
        const button = event.target.closest("[data-pallet-height]");
        if (button) setSelectedLayerHeight(button.dataset.palletHeight);
      });
    }
    dom.addLayerBtn.addEventListener("click", addLayerToCargo);
    dom.removeLayerBtn.addEventListener("click", removeSelectedLayer);
    dom.deleteCargoBtn.addEventListener("click", () => removeCargoObject(selected.cargoId));

    dom.layerList.addEventListener("click", (event) => {
      const remove = event.target.closest("[data-remove-layer]");
      if (remove) {
        event.stopPropagation();
        removeLayerByIndex(selected.cargoId, Number(remove.dataset.removeLayer));
        return;
      }
      const row = event.target.closest("[data-layer-id]");
      if (row && selected.cargoId) {
        selectCargo(selected.cargoId, row.dataset.layerId);
      }
    });

    dom.tagList.addEventListener("click", (event) => {
      const remove = event.target.closest("[data-remove-tag-index]");
      if (!remove) return;
      removeTagAtIndex(Number(remove.dataset.removeTagIndex));
    });
    dom.tagPresets.addEventListener("click", (event) => {
      const button = event.target.closest("[data-tag]");
      if (button) togglePresetTag(button.dataset.tag);
    });
    dom.tagForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const value = dom.tagInput.value;
      if (!value.trim()) return;
      addLayerTagToSelected(value);
      dom.tagInput.value = "";
    });
    dom.minimap.addEventListener("click", onMinimapClick);
    dom.opCollapseBtn.addEventListener("click", toggleOpPanel);
    dom.opPanelLauncher.addEventListener("click", toggleOpPanel);
    if (dom.operationTabBar) {
      dom.operationTabBar.addEventListener("click", (event) => {
        const button = event.target.closest("[data-op-tab]");
        if (button) setOperationTab();
      });
    }

    dom.actorsToggleBtn.addEventListener("click", toggleDisplayMenu);
    if (dom.displayActorsToggle) {
      dom.displayActorsToggle.addEventListener("change", () => setActorsEnabled(dom.displayActorsToggle.checked));
    }
    if (dom.displayFloorTagsToggle) {
      dom.displayFloorTagsToggle.addEventListener("change", () => setFloorTagsEnabled(dom.displayFloorTagsToggle.checked));
    }
    document.addEventListener("pointerdown", (event) => {
      if (!dom.displayToggleMenu || dom.displayToggleMenu.hidden) return;
      const target = event.target;
      if (target && target.closest && (target.closest("#displayToggleMenu") || target.closest("#actorsToggleBtn"))) return;
      closeDisplayMenu();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeDisplayMenu();
    });
    dom.selectToolBtn.addEventListener("click", setEditorToolSelect);
    dom.binEditBtn.addEventListener("click", () => setBinEditMode(!binEditState.active));
    dom.binApplyBtn.addEventListener("click", applyBinCode);
    dom.binRemoveBtn.addEventListener("click", removeBinCode);
    dom.binHideObjects.addEventListener("change", () => setBinObjectsHidden(dom.binHideObjects.checked));
    dom.binClearSelectionBtn.addEventListener("click", () => {
      binEditState.selected.clear();
      binEditState.activeCode = null;
      clearBinTag();
      renderBinSelection();
      updateEditorInspector();
    });
    dom.binCodeList.addEventListener("click", (event) => {
      const chip = event.target.closest("[data-bin-code]");
      if (chip) selectBinCodeCells(chip.dataset.binCode);
    });
    if (dom.binAllCodeList) {
      dom.binAllCodeList.addEventListener("click", (event) => {
        const chip = event.target.closest("[data-bin-focus-code]");
        if (chip) selectBinCodeCells(chip.dataset.binFocusCode);
      });
    }
    if (dom.binLocationLibrary) {
      dom.binLocationLibrary.addEventListener("click", (event) => {
        const tabButton = event.target.closest("[data-bin-location-tab]");
        if (tabButton) {
          binLocationState.tab = tabButton.dataset.binLocationTab === "bound" ? "bound" : "unbound";
          binLocationState.page = 0;
          renderBinLocationLibrary();
          return;
        }
        const row = event.target.closest("[data-bin-location-code]");
        if (!row) return;
        const code = row.dataset.binLocationCode;
        if (row.dataset.binLocationAction === "focus") selectBinCodeCells(code);
        else toggleBinLocationCode(code);
      });
    }
    if (dom.binLocationSearch) {
      dom.binLocationSearch.addEventListener("input", () => {
        binLocationState.query = dom.binLocationSearch.value;
        void searchDirectory(binLocationState.query);
        binLocationState.page = 0;
        renderBinLocationLibrary();
      });
    }
    if (dom.binLocationSelectPageBtn) {
      dom.binLocationSelectPageBtn.addEventListener("click", selectBinLocationPage);
    }
    if (dom.binLocationClearSelectedBtn) {
      dom.binLocationClearSelectedBtn.addEventListener("click", clearBinLocationSelection);
    }
    if (dom.binClearPendingBtn) {
      dom.binClearPendingBtn.addEventListener("click", clearBinLocationSelection);
    }
    if (dom.binLocationPrev) {
      dom.binLocationPrev.addEventListener("click", () => {
        binLocationState.page = Math.max(0, binLocationState.page - 1);
        renderBinLocationLibrary();
      });
    }
    if (dom.binLocationNext) {
      dom.binLocationNext.addEventListener("click", () => {
        binLocationState.page += 1;
        renderBinLocationLibrary();
      });
    }
    if (dom.binBindSelectedBtn) {
      dom.binBindSelectedBtn.addEventListener("click", bindSelectedLocationCodes);
    }
    dom.binCodeInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        applyBinCode();
      }
    });
    dom.editorPropsBtn.addEventListener("click", () => setMobileEditorSheet(true));
    dom.editorToolsBtn.addEventListener("click", () => setMobileEditorSheet(false));
    if (dom.floorPalette) {
      dom.floorPalette.addEventListener("click", (event) => {
        const button = event.target.closest("[data-floor]");
        if (button) setFloorTool(button.dataset.floor);
      });
    }
    dom.assetCategoryBar.addEventListener("click", (event) => {
      const button = event.target.closest("[data-asset-category]");
      if (!button) return;
      const nextCategory = button.dataset.assetCategory;
      if (!ASSET_CATEGORIES.some((cat) => cat.key === nextCategory)) return;
      editorState.assetCategory = nextCategory;
      const activeAsset = ASSET_BY_KEY[editorState.assetKey];
      const leavingPaint = editorState.tool === "paint" && nextCategory !== "floor";
      const leavingPlace = editorState.tool === "place" && (!activeAsset || activeAsset.category !== nextCategory);
      if (leavingPaint || leavingPlace) {
        setEditorToolSelect();
      }
      renderAssetLibrary();
      setEditorActiveClasses();
    });
    dom.objectPalette.addEventListener("click", (event) => {
      const floorButton = event.target.closest("[data-floor-type]");
      if (floorButton) {
        setFloorTool(floorButton.dataset.floorType);
        return;
      }
      const button = event.target.closest("[data-asset-key]");
      if (button) setCatalogAsset(button.dataset.assetKey);
    });
    dom.slotMatrix.addEventListener("click", (event) => {
      const cell = event.target.closest("[data-slot-id]");
      if (cell) selectEditorSlot(cell.dataset.slotId);
    });
    dom.slotBayPrev.addEventListener("click", () => setEditorSlotBay(editorSlotBay - 1));
    dom.slotBayNext.addEventListener("click", () => setEditorSlotBay(editorSlotBay + 1));
    dom.slotBayInput.addEventListener("change", () => setEditorSlotBay((Number(dom.slotBayInput.value) || editorSlotBay + 1) - 1));
    dom.slotBayInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        dom.slotBayInput.blur();
      }
    });
    dom.slotPresenceBtn.addEventListener("click", toggleSelectedSlotPresence);
    if (dom.editorCargoLayerTabs) {
      dom.editorCargoLayerTabs.addEventListener("click", (event) => {
        const button = event.target.closest("[data-editor-layer-id]");
        if (button) selectEditorCargoLayer(button.dataset.editorLayerId);
      });
    }
    if (dom.editorCargoHeightPresets) {
      dom.editorCargoHeightPresets.addEventListener("click", (event) => {
        const button = event.target.closest("[data-editor-pallet-height]");
        if (button) setEditorCargoLayerHeight(Number(button.dataset.editorPalletHeight));
      });
    }
    dom.slotHeightPresets.addEventListener("click", (event) => {
      const button = event.target.closest("[data-slot-pallet-height]");
      const slot = currentEditorSlot();
      const obj = currentEditorObject();
      if (!button || !slot || !obj || obj.kind === "bigRack") return;
      slot.height = snapPalletHeight(button.dataset.slotPalletHeight);
      saveState(true);
      renderAllObjects();
      updateEditorSelectionMarker();
      renderSlotEditor();
    });
    dom.slotNoteInput.addEventListener("input", () => {
      const slot = currentEditorSlot();
      if (slot) slot.note = dom.slotNoteInput.value.trim().slice(0, SLOT_NOTE_MAX);
    });
    dom.slotNoteInput.addEventListener("change", commitSlotNote);
    dom.slotHeightRange.addEventListener("input", () => {
      const slot = currentEditorSlot();
      if (!slot) return;
      const range = slotHeightRangeFor(currentEditorObject());
      slot.height = clamp(Number(dom.slotHeightRange.value) || slot.height, range.min, range.max);
      dom.slotHeightValue.textContent = formatHeight(slot.height) + " m";
    });
    dom.slotHeightRange.addEventListener("change", () => {
      const slot = currentEditorSlot();
      if (!slot) return;
      const range = slotHeightRangeFor(currentEditorObject());
      slot.height = clamp(Number(dom.slotHeightRange.value) || slot.height, range.min, range.max);
      saveState(true);
      renderAllObjects();
      updateEditorSelectionMarker();
      renderSlotEditor();
    });
    dom.lengthMinusBtn.addEventListener("click", () => adjustEditorLength(-1));
    dom.lengthPlusBtn.addEventListener("click", () => adjustEditorLength(1));
    dom.lengthInput.addEventListener("change", () => applyEditorLength(dom.lengthInput.value));
    dom.lengthInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        dom.lengthInput.blur();
      }
    });
    dom.orientHBtn.addEventListener("click", () => setEditorOrientation("h"));
    dom.orientVBtn.addEventListener("click", () => setEditorOrientation("v"));
    dom.brandSetupRow.addEventListener("click", (event) => {
      const sizeButton = event.target.closest("[data-brand-size]");
      if (sizeButton) {
        setBrandSize(sizeButton.dataset.brandSize);
        return;
      }
      if (event.target.closest("#brandBoardBtn")) setBrandBoardStyle();
    });
    dom.brandFloorBtn.addEventListener("click", () => setBrandMount("floor"));
    dom.brandWallBtn.addEventListener("click", () => setBrandMount("wall"));
    dom.rackWidth1Btn.addEventListener("click", () => setEditorRackWidth(1));
    dom.rackWidth2Btn.addEventListener("click", () => setEditorRackWidth(2));
    dom.footprintWidthMinusBtn.addEventListener("click", () => setEditorFootprint("width", Number(dom.footprintWidthInput.value) - 1));
    dom.footprintWidthPlusBtn.addEventListener("click", () => setEditorFootprint("width", Number(dom.footprintWidthInput.value) + 1));
    dom.footprintDepthMinusBtn.addEventListener("click", () => setEditorFootprint("depth", Number(dom.footprintDepthInput.value) - 1));
    dom.footprintDepthPlusBtn.addEventListener("click", () => setEditorFootprint("depth", Number(dom.footprintDepthInput.value) + 1));
    dom.footprintWidthInput.addEventListener("change", () => setEditorFootprint("width", dom.footprintWidthInput.value));
    dom.footprintDepthInput.addEventListener("change", () => setEditorFootprint("depth", dom.footprintDepthInput.value));
    dom.newAssetOptionsGrid.addEventListener("click", (event) => {
      const button = event.target.closest("[data-new-asset-variant]");
      if (button) setNewAssetVariant(button.dataset.newAssetVariant);
    });
    dom.rotateObjBtn.addEventListener("click", rotateEditorObject);
    dom.editorDeleteBtn.addEventListener("click", deleteEditorObject);
    $$(".grid-stepper button").forEach((button) => {
      button.addEventListener("click", () => resizeGrid(button.dataset.grid, Number(button.dataset.delta)));
    });
    dom.gridCols.addEventListener("change", () => resizeGridTo(dom.gridCols.value, layout.rows));
    dom.gridRows.addEventListener("change", () => resizeGridTo(layout.cols, dom.gridRows.value));
    dom.gridCols.addEventListener("blur", () => updateEditorToolStatus());
    dom.gridRows.addEventListener("blur", () => updateEditorToolStatus());

    dom.panModeBtn.addEventListener("click", togglePanMode);
    dom.viewIsoBtn.addEventListener("click", () => {
      setCameraPreset("iso");
      updateCameraImmediate();
    });
    dom.viewTopBtn.addEventListener("click", () => {
      setCameraPreset("plan");
      updateCameraImmediate();
    });
    dom.zoomInBtn.addEventListener("click", () => zoomCamera(1.16));
    dom.zoomOutBtn.addEventListener("click", () => zoomCamera(1 / 1.16));
    dom.resetViewBtn.addEventListener("click", () => {
      setCameraPreset(mode === "editor" ? "plan" : "iso");
      fitCameraToContent({ padding: 1.18 });
      showToast("视角已复位并全览模型。", "success", "◎");
    });
    dom.fitViewBtn.addEventListener("click", () => {
      fitCameraToContent({ padding: 1.18 });
      showToast("已全览完整模型。", "success", "⤢");
    });

    dom.helpBtn.addEventListener("click", () => openDialog(dom.helpDialog));
    dom.resetBtn.addEventListener("click", () => {
      if (!requireEditorForMutation()) return;
      openDialog(dom.resetDialog);
    });
    dom.clearAllBtn.addEventListener("click", () => openDialog(dom.clearAllDialog));
    dom.exportLayoutBtn.addEventListener("click", exportLayoutFile);
    dom.importLayoutBtn.addEventListener("click", () => dom.importLayoutFile.click());
    dom.importLayoutFile.addEventListener("change", () => importLayoutFile(dom.importLayoutFile.files[0]));
    dom.dataFilesBtn.addEventListener("click", () => {
      refreshDataFilesUI();
      openDialog(dom.dataFilesDialog);
    });
    dom.dataModelImportBtn.addEventListener("click", () => dom.dataModelFile.click());
    dom.dataModelExportBtn.addEventListener("click", exportWarehouseModel);
    dom.dataPackageExportBtn.addEventListener("click", exportWarehousePackage);
    dom.dataModelFile.addEventListener("change", async () => {
      const file = dom.dataModelFile.files && dom.dataModelFile.files[0];
      if (file) await importWarehouseModel(file);
      dom.dataModelFile.value = "";
    });
    dom.dataLocationsBtn.addEventListener("click", () => dom.dataLocationsFile.click());
    dom.dataSkusBtn.addEventListener("click", () => dom.dataSkusFile.click());
    dom.dataStockBtn.addEventListener("click", () => dom.dataStockFile.click());
    dom.dataInventoryBtn.addEventListener("click", () => dom.dataInventoryFile.click());
    dom.dataLocationsFile.addEventListener("change", () => {
      const file = dom.dataLocationsFile.files && dom.dataLocationsFile.files[0];
      if (file) importDataLocationsFile(file);
    });
    dom.dataSkusFile.addEventListener("change", () => {
      const file = dom.dataSkusFile.files && dom.dataSkusFile.files[0];
      if (file) importDataSkusFile(file);
    });
    dom.dataStockFile.addEventListener("change", () => {
      const file = dom.dataStockFile.files && dom.dataStockFile.files[0];
      if (file) importDataStockFile(file);
    });
    dom.dataInventoryFile.addEventListener("change", () => {
      const file = dom.dataInventoryFile.files && dom.dataInventoryFile.files[0];
      if (file) importDataInventoryFile(file);
    });
    dom.dataFilesApplyBtn.addEventListener("click", () => {
      try {
        const result = buildWarehouseSandbox();
        const volume = result.volumeStats || null;
        const fallback = result.fallbackStats || null;
        const stock = result.stockStats || {};
        const loaded = result.loaded || {};
        refreshDataFilesUI();
        let detail = "";
        if (volume && !volume.error) {
          detail = "地坪 " + (volume.floorCargo || 0) +
            " / 大货架下层 " + (volume.rackCargo || 0) +
            " / 小货架 " + (volume.shelfBoxes || 0) +
            " 箱；总体积 " + (volume.totalVolume || 0).toFixed(2) + "m³";
        } else if (fallback) {
          detail = "未加载 SKU 或规格不足，已按库存库位生成基础托盘：地坪 " +
            (fallback.summary?.floorPallets || 0) + " / 大货架下层 " +
            (fallback.summary?.rackPallets || 0) + " / 小货架 " +
            (fallback.summary?.shelfBoxes || 0) + " 箱";
        } else if (loaded.inventory) {
          detail = "库存已加载，但没有可生成的库位或规格";
        } else if (loaded.skus || loaded.locations) {
          detail = "已加载基础数据，当前没有库存货物";
        } else {
          detail = "当前是空模型，没有货物数据";
        }
        if (loaded.stock || stock.filled) {
          detail += "；二层备货 " + (stock.filled || 0) + " 托";
        }
        if (stock.error) detail += "；二层备货未生成：" + stock.error;
        if (volume && volume.error && !fallback) detail += "；体积生成失败：" + volume.error;
        const losses = [];
        if (volume && !volume.error) {
          if (volume.unresolved > 0) losses.push("规格缺失 " + volume.unresolved + " 行");
          if (volume.overflow > 0) losses.push("容量溢出 " + Math.ceil(volume.overflow));
        }
        if (losses.length) detail += "；未落位：" + losses.join(" / ");
        dom.dataFilesSummary.textContent = "沙盘已生成：" + detail + "。";
        dom.dataFilesSummary.classList.toggle("is-error", !!stock.error);
        showToast(losses.length ? "仓库沙盘已生成，部分数据未落位。" : "仓库沙盘已生成。", "success", "◫");
      } catch (error) {
        dom.dataFilesSummary.textContent = "生成失败：" + error.message;
        dom.dataFilesSummary.classList.add("is-error");
        showToast("无法生成仓库沙盘：" + error.message, "error", "!");
      }
    });
    const setAutoLoadStatus = (message, type) => {
      if (!dom.autoLoadStatus) return;
      dom.autoLoadStatus.textContent = message;
      dom.autoLoadStatus.classList.toggle("is-success", type === "success");
      dom.autoLoadStatus.classList.toggle("is-error", type === "error");
    };
    dom.autoLoadBtn.addEventListener("click", () => {
      openDialog(dom.autoLoadDialog);
      setAutoLoadStatus("可粘贴 JSON 生成装载，或点击「读取备货」选择内库备货总表 Excel。", "");
    });
    dom.skuSpecBtn.addEventListener("click", openSkuSpecDialog);
    dom.skuSpecExcelBtn.addEventListener("click", () => dom.skuSpecExcelFile.click());
    dom.skuSpecJsonBtn.addEventListener("click", () => dom.skuSpecJsonFile.click());
    dom.skuSpecExportBtn.addEventListener("click", () => {
      downloadSkuSpecs();
      setSkuSpecStatus("已导出当前合并后的 SKU 规格 JSON。", "ok");
    });
    dom.skuSpecExcelFile.addEventListener("change", () => {
      const file = dom.skuSpecExcelFile.files && dom.skuSpecExcelFile.files[0];
      if (file) importSkuSpecExcel(file);
    });
    dom.skuSpecJsonFile.addEventListener("change", () => {
      const file = dom.skuSpecJsonFile.files && dom.skuSpecJsonFile.files[0];
      if (file) importSkuSpecJson(file);
    });
    dom.skuSpecSyncBtn.addEventListener("click", syncSkuSpecsFromDialog);
    dom.skuSpecEndpointInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        syncSkuSpecsFromDialog();
      }
    });
    dom.skuSpecResetBtn.addEventListener("click", resetSkuSpecOverrides);
    dom.autoLoadStockBtn.addEventListener("click", () => dom.autoLoadStockFile.click());
    dom.autoLoadInventoryBtn.addEventListener("click", () => dom.autoLoadInventoryFile.click());
    dom.autoLoadInventoryFile.addEventListener("change", async () => {
      const file = dom.autoLoadInventoryFile.files && dom.autoLoadInventoryFile.files[0];
      if (!file) return;
      setAutoLoadStatus("正在读取 " + file.name + " …", "");
      try {
        const result = await importInventoryExcel(file);
        const stats = result.stats;
        const summary = result.summary;
        setAutoLoadStatus(
          "库存 Excel 完成：" + stats.rows + " 行，匹配库位 " + stats.matchedLocations + " 个 / " + stats.matchedRows + " 条 SKU / " + stats.matchedCustomers + " 个客户；" +
          "地坪 " + summary.floorPallets + " 托，大货架 " + summary.rackPallets + " 托，小货架 " + summary.shelfBoxes + " 箱；" +
          "忽略未建库位 " + stats.ignoredLocations + " 个 / " + stats.ignoredRows + " 条；大货架二层保持不变。",
          "success"
        );
      } catch (error) {
        setAutoLoadStatus("库存 Excel 读取失败：" + error.message, "error");
      } finally {
        dom.autoLoadInventoryFile.value = "";
      }
    });
    dom.inventoryVolumeBtn.addEventListener("click", () => {
      setAutoLoadStatus("正在按库存生成体积 …", "");
      try {
        const stats = applyInventoryVolume();
        setAutoLoadStatus(
          "库存体积完成：匹配库位 " + stats.matchedLocations + " 个，地坪托盘 " +
          stats.floorCargo + " / 货架下层 " + stats.rackCargo + " / 小货架 " + stats.shelfBoxes +
          " 箱；未绑定 " + stats.unmatchedLocations + " 个，缺规格 " + stats.unresolved +
          " 个，溢出 " + stats.overflow.toFixed(2) + " 托，总体积 " + stats.totalVolume.toFixed(2) + "m³。", "success"
        );
        showToast(stats.saved
          ? "库存体积模型已生成，刷新后仍保留。"
          : "库存体积模型已生成；浏览器未允许本地保存，请导出备份。", stats.saved ? "success" : "warning", "◫");
      } catch (error) {
        setAutoLoadStatus("库存体积生成失败：" + error.message, "error");
      }
    });
    dom.autoLoadStockFile.addEventListener("change", async () => {
      const file = dom.autoLoadStockFile.files && dom.autoLoadStockFile.files[0];
      if (!file) return;
      setAutoLoadStatus("正在读取备货表 " + file.name + " …", "");
      try {
        const parsed = await parseStockWorkbook(file);
        const summary = applyStockUpperLoad(parsed.rows);
        if (selected.cargoId && !getCargo(selected.cargoId)) selected = { cargoId: null, layerId: null };
        if (lastOperationSelection.cargoId && !getCargo(lastOperationSelection.cargoId)) {
          lastOperationSelection = { cargoId: null, layerId: null };
        }
        saveState(true);
        renderAllObjects();
        renderOperationUI();
        updateTopStats();
        drawMinimap();
        updateEditorSelectionMarker();
        updateEditorInspector();
        const ignoredA = summary.ignoredRows.filter((code) => String(code).startsWith("A-")).length;
        const ignoredOther = summary.ignored - ignoredA;
        const ignoredText = ignoredA
          ? "A 库位未映射 " + ignoredA + " 行"
          : "忽略非库位记录 " + ignoredOther + " 行";
        const message = "备货读取完成：表内 " + parsed.rows.length + " 行，匹配大货架 " + summary.racks +
          " 组 / " + summary.prepared + " 个二层库位；装入 " + summary.filled + " 托 SKU，空库位 " +
          summary.empty + " 个，清除旧二层 " + summary.cleared + " 托；" + ignoredText + "。";
        setAutoLoadStatus(message, "success");
        showToast("备货已装入大货架二层：" + summary.filled + " 托。", "success", "▦");
      } catch (error) {
        setAutoLoadStatus("读取备货失败：" + error.message, "error");
      } finally {
        dom.autoLoadStockFile.value = "";
      }
    });
    dom.autoLoadExampleBtn.addEventListener("click", () => {
      const example = buildAutoLoadExampleData();
      if (!example) {
        setAutoLoadStatus("当前库区没有可用的地坪或货架，无法生成示例。", "error");
        return;
      }
      dom.autoLoadInput.value = example;
      setAutoLoadStatus("已填入当前库区示例：CBT、普通 SKU 与小货架箱位。", "success");
    });
    dom.autoLoadRunBtn.addEventListener("click", () => {
      let parsed;
      try {
        parsed = JSON.parse(dom.autoLoadInput.value || "");
      } catch (error) {
        setAutoLoadStatus("JSON 解析失败：" + error.message, "error");
        return;
      }
      try {
        const summary = applyAutoLoadData(parsed);
        const warningText = summary.warnings && summary.warnings.length ? "\n提示：" + summary.warnings.slice(0, 4).join("；") : "";
        setAutoLoadStatus(
          "已完成：地坪 " + summary.floorPallets + " 托（" + summary.floorCargo + " 格），大货架 " + summary.rackPallets + " 托，小货架 " + summary.shelfBoxes + " 箱，忽略 " + summary.ignored + " 件。" + warningText,
          "success"
        );
      } catch (error) {
        setAutoLoadStatus("装载失败：" + error.message, "error");
      }
    });
    dom.autoLoadClearBtn.addEventListener("click", () => {
      const result = clearAutoGeneratedLoad();
      setAutoLoadStatus("已清除自动货物：" + result.removedCargo + " 托，释放 " + result.clearedSlots + " 个小货架箱位。", "success");
    });
    bindDialogCloseButtons(dom.dataFilesDialog);
    bindDialogCloseButtons(dom.autoLoadDialog);
    bindDialogCloseButtons(dom.skuSpecDialog);
    bindDialogCloseButtons(dom.helpDialog);
    bindDialogCloseButtons(dom.resetDialog);
    bindDialogCloseButtons(dom.clearAllDialog);
    dom.confirmResetBtn.addEventListener("click", () => {
      if (dom.resetDialog.open) dom.resetDialog.close();
      resetWarehouse();
    });
    dom.confirmClearAllBtn.addEventListener("click", () => {
      if (dom.clearAllDialog.open) dom.clearAllDialog.close();
      clearAllLayout();
    });

    $$(".panel, .topbar, .bottom-dock").forEach((element) => {
      element.addEventListener("pointerenter", () => {
        hideHover();
        if (mode === "editor") hideEditorGhost();
      });
    });

    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("beforeunload", () => saveState(false));
    window.addEventListener("beforeunload", () => saveState(false));
    window.addEventListener("resize", onResize);
  }

  function onKeyDown(event) {
    const active = document.activeElement;
    if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.tagName === "SELECT" || active.isContentEditable)) return;
    if (document.querySelector("dialog[open]")) return;
    const key = event.key.toLowerCase();
    const command = event.metaKey || event.ctrlKey;
    if (mode === "editor" && command && !event.altKey && (key === "c" || key === "v")) {
      event.preventDefault();
      if (key === "c") copyEditorSelection();
      else pasteEditorClipboard();
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (key === "escape") {
      if (mode === "editor") {
        cancelEditorGesture();
        editorState.tool = "select";
        clearEditorSelectionState();
        updateEditorSelectionMarker();
        renderEditorUI();
      } else if (dragState) {
        cancelCargoDrag();
      } else {
        deselectCargo();
      }
      return;
    }
    if (key === "n") {
      event.preventDefault();
      if (mode === "operation") {
        showToast("请进入库区编辑后添加货物。", "warning", "!");
      } else {
        setObjectTool("cargo");
      }
      return;
    }
    if (key === "f") {
      event.preventDefault();
      fitCameraToContent({ padding: 1.18 });
      return;
    }
    if (key === "r") {
      event.preventDefault();
      setCameraPreset(mode === "editor" ? "plan" : "iso");
      fitCameraToContent({ padding: 1.18 });
      return;
    }
    if (key === "h") {
      event.preventDefault();
      togglePanMode();
      return;
    }
    if (key === "g") {
      event.preventDefault();
      if (gridOverlay) {
        gridOverlay.visible = !gridOverlay.visible;
        showToast(gridOverlay.visible ? "网格已显示。" : "网格已隐藏。", "success", "▦");
      }
      return;
    }
    if (key === "delete" || key === "backspace") {
      if (mode === "editor" && editorSelectionIds.length) {
        event.preventDefault();
        deleteEditorObject();
      } else if (mode === "operation" && selected.cargoId) {
        event.preventDefault();
        showToast("请进入库区编辑后修改货物。", "warning", "!");
      }
      return;
    }
    if (key === "?" || (key === "/" && event.shiftKey)) {
      event.preventDefault();
      openDialog(dom.helpDialog);
    }
  }

  function bindPointerEvents() {
    dom.scene.addEventListener("pointerdown", onPointerDown);
    dom.scene.addEventListener("pointermove", onPointerMove);
    dom.scene.addEventListener("pointerup", onPointerUp);
    dom.scene.addEventListener("pointercancel", onPointerCancel);
    dom.scene.addEventListener("pointerleave", () => {
      if (!pointer.down && mode === "operation") hideHover();
    });
    dom.scene.addEventListener("wheel", onWheel, { passive: false });
    dom.scene.addEventListener("dblclick", onDoubleClick);
    dom.scene.addEventListener("contextmenu", (event) => event.preventDefault());
  }

  function chooseInitialSelection() {
    if (selected.cargoId && getCargo(selected.cargoId)) {
      ensureSelectedLayer();
      return;
    }
    const preferred = layout.objects.find((obj) => obj.kind === "cargo" && obj.col === 4 && obj.row === 1)
      || layout.objects.find((obj) => obj.kind === "cargo" && obj.layers.length);
    if (preferred) {
      selected = { cargoId: preferred.id, layerId: preferred.layers[preferred.layers.length - 1].id };
      lastOperationSelection = { ...selected };
    }
  }

  // -------------------------------------------------------------------------
  // Boot
  // -------------------------------------------------------------------------
  function waitForFonts() {
    if (!document.fonts || !document.fonts.ready) return Promise.resolve();
    return Promise.race([
      document.fonts.ready,
      new Promise((resolve) => setTimeout(resolve, 1800))
    ]);
  }

  function hideLoader() {
    if (!dom.loader) return;
    dom.loader.classList.add("is-hidden");
    setTimeout(() => {
      if (dom.loader && dom.loader.parentNode) dom.loader.setAttribute("aria-hidden", "true");
    }, 450);
  }

  function showBootFailure(error) {
    console.error(error);
    if (!dom.loader) return;
    const box = $(".loader-box", dom.loader);
    if (box) {
      box.innerHTML =
        '<div class="loader-mark">!</div>' +
        '<div class="loader-title">SIGNAL LOST</div>' +
        '<div class="loader-sub">仓库引擎未能启动。请使用支持 WebGL 的现代浏览器打开。</div>' +
        '<div class="loader-meta" style="margin-top:22px"><span>ERROR / WEBGL</span><span>NJ</span></div>';
    }
  }

  function setModeChrome() {
    const editing = mode === "editor";
    document.body.classList.toggle("is-editing", editing);
    dom.modeIndicator.hidden = !editing;
    dom.editorLeftPane.hidden = !editing;
    dom.editorRightPane.hidden = !editing;
    if (dom.opLeftPane) dom.opLeftPane.hidden = true;
    dom.opInspector.hidden = editing;
    dom.opDockHelp.hidden = editing;
    dom.editorDockHelp.hidden = !editing;
    dom.editorToggleLabel.textContent = editing ? "保存布局" : "库区编辑";
    dom.editorToggleBtn.setAttribute("aria-label", editing ? "保存布局并返回沙盘" : "进入库区编辑");
    setCameraPreset(editing ? "plan" : "iso");
    if (editorMarkerRoot) editorMarkerRoot.visible = editing;
    if (editorGhostRoot) editorGhostRoot.visible = editing;
    applyRenderModeStyle();
    setOperationSearchMode(editing);
    closeDisplayMenu();
    updateFloorTagsVisibility();
    updateCameraViewportOffset();
  }

  let snapshot, savingLayout=false, directoryRequest=0;
  const sceneApi="/api/v1/warehouse-scene";
  async function sceneRequest(url, options) {
    const res=await fetch(url,{cache:"no-store",...options});
    const data=await res.json();
    if(!res.ok)throw Error(data.error||"服务器读取失败");
    return data;
  }
  async function searchDirectory(query) {
    if(!snapshot.admin)return;
    const ticket=++directoryRequest;
    try {
      const codes=await sceneRequest(sceneApi+"?locations="+encodeURIComponent(query));
      if(ticket!==directoryRequest)return;
      layout.locationCodes=[...new Set([...Object.values(layout.floorBins).flat(),...binLocationState.selected,...codes])];
      locationRankCache=null;
      renderBinLocationLibrary();
    }catch(e){showToast(e.message,"error","!")}
  }
  async function saveServerLayout(){
    if(!snapshot.admin||mode!=="editor"||savingLayout)return;
    savingLayout=true;
    try{
      const model=emptyWarehouseLayout();
      delete model.locationCodes;
      const result=await sceneRequest(sceneApi,{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify({revision:snapshot.revision,layout:model})});
      snapshot.revision=result.revision;
      window.location.reload();
    }catch(e){showToast(e.message,"error","!");savingLayout=false}
  }
  function useSnapshot(){
    snapshotSkuRecords.clear();
    const lengthUnits={mm:1,"毫米":1,cm:10,"厘米":10,m:1000,"米":1000,in:25.4,inch:25.4,inches:25.4,"英寸":25.4};
    const massUnits={kg:1,"千克":1,"公斤":1,g:.001,"克":.001,lb:.45359237,lbs:.45359237,"磅":.45359237,oz:.028349523125};
    // WMS exports may label either field with a unit pair such as 公制 (cm/kg).
    function scaleFor(label, units) {
      const tokens = String(label ?? "").toLowerCase().split(/[\s/／()（）]+/);
      const token = tokens.find(part => Object.hasOwn(units, part));
      return units[token] ?? NaN;
    }
    for(const s of snapshot.master){
      const scale = scaleFor(s.unit, lengthUnits);
      const weight = Number(s.weight) * scaleFor(s.weightUnit, massUnits);
      const dims=[s.length,s.width,s.height].map(v=>Number(v)*scale);
      const customer=parseCustomerIdentity(s.client);
      const customerCode=customer.code||String(s.client||"").trim().toUpperCase();
      const record={sku:s.sku,customerCode,customer:customer.name,productName:s.product,
        dimsMm:dims.every(n=>Number.isFinite(n)&&n>0)?dims:null,weightKg:Number.isFinite(weight) && weight > 0 ? weight : null};
      snapshotSkuRecords.set(skuSpecKey(s.sku),record);
      dataWorkspace.skuMaster.set(s.sku.toUpperCase()+"|"+customerCode,record);
    }
    dataWorkspace.active=true;
    dataWorkspace.inventoryRows=snapshot.inventory.map(row=>{
      const customer=parseCustomerIdentity(row.customer);
      const code=customer.code||row.customer.toUpperCase();
      return {...row,customerCode:code,masterKey:row.sku.toUpperCase()+"|"+code};
    });
    dataWorkspace.stockRows=snapshot.stock.map(row=>{
      const spec=findSkuRecord(snapshotSkuRecords, row.sku);
      return {...row,lengthMm:spec?.dimsMm?.[0],widthMm:spec?.dimsMm?.[1],heightMm:spec?.dimsMm?.[2],weightKg:spec?.weightKg};
    });
    buildWarehouseSandbox();
    const rows=dataWorkspace.inventoryRows;
    const missing=new Set(rows.filter(r=>!dataWorkspace.skuMaster.get(r.masterKey)?.dimsMm).map(r=>r.location));
    const markers=[];
    for(const [cell,codes] of Object.entries(layout.floorBins)){
      if(!codes.some(code=>missing.has(code)))continue;
      const [x,y]=cell.split(":").map(Number);markers.push(cellCenter(x,y));
    }
    if(markers.length){
      const dots=new THREE.InstancedMesh(new THREE.BoxGeometry(.45,.32,.45),new THREE.MeshLambertMaterial({color:0xffd36e}),markers.length);
      markers.forEach((v,i)=>dots.setMatrixAt(i,new THREE.Matrix4().makeTranslation(v.x,.18,v.z)));
      worldRoot.add(dots);
      dots.name="unmeasured-stock";
    }
    document.getElementById("snapshotTime").textContent=snapshot.importedAt?new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(snapshot.importedAt)):"暂无快照";

  }

  async function boot() {
    cacheDom();
    loadSkuSpecRegistry();
    installSkuSpecApi();
    installInventoryApi();
    try {
      opPanelCollapsed = sessionMemory.getItem(OP_PANEL_KEY) === "1";
    } catch (error) {
      opPanelCollapsed = false;
    }
    document.getElementById("warehouseBrandLogo").setAttribute("href", OZM_MARK_DATA);
    snapshot=await sceneRequest(sceneApi);
    for (const [key, suffix] of [["titleZh", "Zh"], ["titleEn", "En"]]) {
      const title = document.getElementById("warehouseTitle" + suffix);
      const field = document.getElementById("editTitle" + suffix);
      const fallback = title.textContent;
      field.value = snapshot.layout[key] || fallback;
      const preview = () => {
        title.textContent = field.value.trim() || fallback;
        if (suffix === "Zh") document.title = "OZM LLC · " + title.textContent;
      };
      preview();
      field.addEventListener("input", preview);
    }
    document.body.classList.toggle("can-edit",snapshot.admin);
    layout=validateLoadedLayout(snapshot.layout);
    if(!layout)throw Error("服务器布局无效");
    const screenButton=document.getElementById("sceneFullscreen");
    if(document.fullscreenEnabled){
      screenButton.hidden=false;
      screenButton.onclick=async()=>{
        try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
        catch{showToast("当前浏览器无法进入全屏模式","error","!")}
      };
      document.addEventListener("fullscreenchange",()=>{screenButton.textContent=document.fullscreenElement?"退出全屏":"全屏"});
    }
    document.getElementById("discardLayout").onclick=()=>window.location.reload();
    setLoader(6);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    setLoader(15, "BOOTING WAREHOUSE OS / 正在装载仓库");
    await waitForFonts();
    setLoader(28, "GRIDDING FLOOR PLAN / 正在铺设网格");
    await new Promise((resolve) => requestAnimationFrame(resolve));

    initThree();
    setupMarkerRoots();
    setupOperationSearch();
    setupEditorGhost();
    TEXTURES.contact = createContactShadowTexture();

    setLoader(42, "ASSEMBLING RACKS / 正在搭建货架");
    buildShell();
    mergeStaticGroupMeshes(shellRoot);
    buildFloor();
    setLoader(58, "PLACING FACILITIES / 正在摆放设施");
    buildHangingLights();
    renderAllObjects();

    buildCargoCards();
    buildFloorLegend();
    buildPresetTags();
    buildEditorPalettes();
    setOperationTab();
    setOpPanelCollapsed(opPanelCollapsed, false);
    chooseInitialSelection();
    setLoader(72, "SYNCING TAGS / 正在同步货物标签");
    renderOperationUI();
    setModeChrome();
    try {
      actorsEnabled = sessionMemory.getItem(ACTORS_KEY) !== "0";
      floorTagsEnabled = sessionMemory.getItem(FLOOR_TAGS_KEY) !== "0";
    } catch (error) {
      actorsEnabled = true;
      floorTagsEnabled = true;
    }
    updateFloorTagsVisibility();
    updateActorsToggleUI();
    updateCameraViewportOffset();
    setCameraPreset("iso");
    fitSceneView(false);
    updateCameraImmediate();
    bindUI();
    const skuSpecEndpoint = String(window.OZM_SKU_SPECS_ENDPOINT || "").trim();
    if (skuSpecEndpoint) {
      syncSkuSpecsFromUrl(skuSpecEndpoint).catch((error) => {
        console.warn("SKU 规格接口同步失败：", error);
      });
    }
    bindPointerEvents();
    updateEditorToolStatus();
    dom.gridCols.value = layout.cols;
    dom.gridRows.value = layout.rows;
    dom.editorLeftPane.hidden = true;
    dom.editorRightPane.hidden = true;
    if (dom.opLeftPane) dom.opLeftPane.hidden = true;
    dom.opInspector.hidden = false;
    dom.editorDockHelp.hidden = true;
    dom.opDockHelp.hidden = false;
    setSaveLabel("SYNCED", false);

    dataWorkspace.locations = Array.isArray(layout.locationCodes) ? layout.locationCodes.slice() : [];
    refreshDataFilesUI();

    useSnapshot();
    rebuildActors();
    setLoader(93, "FINALIZING / 正在校准画面");
    renderer.render(scene, camera);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    setLoader(100, "READY / 准备就绪");
    renderer.render(scene, camera);
    requestAnimationFrame(renderLoop);
    saveState(false);
    setTimeout(hideLoader, 260);

  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => boot().catch(showBootFailure));
  } else {
    boot().catch(showBootFailure);
  }
})();
