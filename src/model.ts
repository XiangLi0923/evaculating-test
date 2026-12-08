export const FORMULA_VERSION = '1.0';
export const PLATFORMS = ['闲鱼', '麦稀奇', '其他'] as const;
export const CONDITIONS = ['全新', '近全新', '良好', '一般', '有瑕疵', '未知'] as const;
export type Platform = typeof PLATFORMS[number];
export type Condition = typeof CONDITIONS[number];
export type CostBasis = 'HAMMER_ONLY' | 'LANDED_TOTAL' | 'UNKNOWN';
export type OrderStatus = '成交' | '取消' | '退款';

export interface ComparableSale {
  id: string;
  name: string;
  category: string;
  model: string;
  condition: Condition;
  completeness: string;
  certificate: string;
  platform: Platform | '未知';
  date: string;
  price: number;
  status: '已完成' | '待核实' | '取消';
  source: string;
  note: string;
  financeId?: string;
}

export interface BidInput {
  name: string;
  sku: string;
  platform: Platform;
  discount: string;
  reference: string;
  manual: boolean;
  expected: string;
  manualNote: string;
  sellRate: string;
  sellFixed: string;
  reserve: string;
  buyRate: string;
  buyFixed: string;
  profitEnabled: boolean;
  profit: string;
  roiEnabled: boolean;
  roi: string;
  step: string;
  current: string;
  increment: string;
  sampleIds: string[];
  demo: boolean;
}

export interface ValuationChange {
  id: string;
  time: string;
  active: boolean;
  expected: string;
  note: string;
}

export interface BidCalculation {
  id: string;
  time: string;
  formula: string;
  input: BidInput;
  comparables: ComparableSale[];
  overrides: ValuationChange[];
  result: {
    reference: number | null;
    expected: number;
    max: number;
    rawMax: number;
    profit: number | null;
    roi: number | null;
    next: number | null;
  };
}

export interface InventoryItem {
  sku: string;
  name: string;
  category: string;
  condition: Condition;
  channel: Platform;
  date: string;
  basis: CostBasis;
  hammer: number | null;
  buyerFee: number | null;
  shipping: number | null;
  repairs: number | null;
  other: number | null;
  landed: number | null;
  bidId: string | null;
  note: string;
}

export interface ResaleOrder {
  id: string;
  sku: string;
  platform: Platform;
  date: string;
  amount: number;
  fee: number | null;
  logistics: number | null;
  aftercare: number | null;
  refund: number | null;
  status: OrderStatus;
  note: string;
}

export interface ReviewNote {
  id: string;
  conflictId: string;
  time: string;
  note: string;
}

export interface Workspace {
  inventory: InventoryItem[];
  orders: ResaleOrder[];
  calculations: BidCalculation[];
  comparables: ComparableSale[];
  reviews: ReviewNote[];
  overrides: ValuationChange[];
  draft: BidInput;
  lastBackup: string | null;
}

export function blankBid(): BidInput {
  return {
    name: '', sku: '', platform: '闲鱼', discount: '0', reference: '', manual: false,
    expected: '', manualNote: '', sellRate: '', sellFixed: '', reserve: '', buyRate: '',
    buyFixed: '', profitEnabled: true, profit: '', roiEnabled: false, roi: '', step: '',
    current: '', increment: '', sampleIds: [], demo: false,
  };
}

export function exampleBid(): BidInput {
  return {
    ...blankBid(), name: '验收测试件', manual: true, expected: '500', manualNote: '交接文件 §9 算例',
    sellRate: '0', sellFixed: '15', reserve: '20', buyRate: '5', buyFixed: '10',
    profit: '100', roiEnabled: true, roi: '20', step: '5', current: '330', demo: true,
  };
}

export function emptyWorkspace(): Workspace {
  return {
    inventory: [], orders: [], calculations: [], comparables: [], reviews: [],
    overrides: [], draft: blankBid(), lastBackup: null,
  };
}

export function skuKey(sku: string) {
  return sku.trim().normalize('NFKC').toUpperCase();
}

export function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());
}
