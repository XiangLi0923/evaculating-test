import { CONDITIONS, emptyWorkspace, PLATFORMS, skuKey, type Workspace } from './model.ts';
import { sourceArchive } from './data/sources.ts';

export const STORAGE_KEY = 'treasure-bid-desk-v1';
export const SCHEMA_VERSION = 1;
const LIMIT = 1_000_000_000;
const ORDER_STATUSES = ['成交', '取消', '退款'];

type Fields = Record<string, unknown>;
type Check = (x: unknown) => boolean;
const obj = (x: unknown): x is Fields => x !== null && typeof x === 'object' && !Array.isArray(x);
const txt: Check = x => typeof x === 'string' && x.length <= 10_000;
const required: Check = x => txt(x) && Boolean((x as string).trim());
const boolean: Check = x => typeof x === 'boolean';
const amount: Check = x => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= LIMIT
  && Math.abs(x * 100 - Math.round(x * 100)) < 0.00002;
const real: Check = x => typeof x === 'number' && Number.isFinite(x);
const date: Check = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)
  && Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x;
const time: Check = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(x) && Number.isFinite(Date.parse(x));
const optional = (check: Check): Check => x => x === null || check(x);
const oneOf = (items: readonly string[]): Check => x => typeof x === 'string' && items.includes(x);
const list = (check: Check): Check => x => Array.isArray(x) && x.length <= 25_000 && x.every(check);
const fields = (checks: Record<string, Check>): Check => x => obj(x)
  && Object.entries(checks).every(([key, check]) => check(x[key]));
const platform = oneOf(PLATFORMS);
const condition = oneOf(CONDITIONS);
const strings = (...keys: string[]) => Object.fromEntries(keys.map(key => [key, txt]));

const comparable = fields({
  ...strings('category', 'model', 'completeness', 'certificate', 'note'),
  id: required, name: required, condition, platform: oneOf([...PLATFORMS, '未知']),
  date: x => x === '' || date(x), price: x => amount(x) && Number(x) > 0,
  status: oneOf(['已完成', '待核实', '取消']), source: required,
});

const bid = fields({
  ...strings('name', 'sku', 'discount', 'reference', 'expected', 'manualNote', 'sellRate', 'sellFixed',
    'reserve', 'buyRate', 'buyFixed', 'profit', 'roi', 'step', 'current', 'increment'),
  platform, manual: boolean, profitEnabled: boolean, roiEnabled: boolean, demo: boolean,
  sampleIds: list(required),
});

const override = fields({ id: required, time, active: boolean, ...strings('expected', 'note') });
const calculation = fields({
  id: required, time, formula: required, input: bid, comparables: list(comparable), overrides: list(override),
  result: fields({
    reference: optional(real), expected: real, max: real, rawMax: real,
    profit: optional(real), roi: optional(real), next: optional(real),
  }),
});

const item = fields({
  sku: x => required(x) && typeof x === 'string' && x.trim().length <= 80,
  name: required, category: txt, condition, channel: platform, date,
  basis: oneOf(['HAMMER_ONLY', 'LANDED_TOTAL', 'UNKNOWN']),
  hammer: optional(amount), buyerFee: optional(amount), shipping: optional(amount),
  repairs: optional(amount), other: optional(amount), landed: optional(amount),
  bidId: optional(required), note: txt,
});

const order = fields({
  id: required, sku: required, platform, date, amount,
  fee: optional(amount), logistics: optional(amount), aftercare: optional(amount), refund: optional(amount),
  status: oneOf(ORDER_STATUSES), note: txt,
});

const review = fields({ id: required, conflictId: required, time, note: required });
const checks: Record<keyof Workspace, Check> = {
  inventory: list(item), orders: list(order), calculations: list(calculation), comparables: list(comparable),
  reviews: list(review), overrides: list(override), draft: bid, lastBackup: optional(time),
};

function unique(values: string[], label: string) {
  if (new Set(values).size !== values.length) throw new Error(label + '存在重复编号。');
}

export function validateWorkspace(raw: unknown): Workspace {
  if (!obj(raw)) throw new Error('找不到有效的工作区数据。');
  const labels: Record<keyof Workspace, string> = {
    inventory: '库存台账', orders: '销售订单', calculations: '测算记录', comparables: '可比成交',
    reviews: '人工核验', overrides: '估值修改记录', draft: '测算草稿', lastBackup: '备份时间',
  };
  for (const key of Object.keys(checks) as (keyof Workspace)[]) {
    if (!checks[key](raw[key])) throw new Error(labels[key] + '的字段格式有误。');
  }
  const state = raw as unknown as Workspace;
  unique(state.inventory.map(row => skuKey(row.sku)), '库存台账');
  unique(state.orders.map(row => row.id), '销售订单');
  unique(state.calculations.map(row => row.id), '测算记录');
  unique(state.comparables.map(row => row.id), '可比成交');
  unique(state.reviews.map(row => row.id), '人工核验');
  unique(state.overrides.map(row => row.id), '估值修改记录');
  unique(state.orders.filter(row => row.status === '成交').map(row => skuKey(row.sku)), '同一藏品的成交订单');
  const skus = new Set(state.inventory.map(row => skuKey(row.sku)));
  const calculationIds = new Set(state.calculations.filter(row => !row.input.demo).map(row => row.id));
  const sampleIds = new Set(state.comparables.map(row => row.id));
  if (state.orders.some(row => !skus.has(skuKey(row.sku)))) throw new Error('销售订单关联了缺失的藏品编号。');
  if (state.inventory.some(row => row.bidId && !calculationIds.has(row.bidId))) throw new Error('库存关联了缺失的测算记录。');
  if (state.draft.sampleIds.some(id => !sampleIds.has(id))) throw new Error('草稿关联了缺失的可比成交记录。');
  if (state.orders.some(row => row.refund !== null && row.refund > row.amount)) throw new Error('退款金额超过订单成交金额。');
  return state;
}

export function readLocal(): Workspace {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw === null ? emptyWorkspace() : parseBackup(raw);
}

export function writeLocal(state: Workspace) {
  validateWorkspace(state);
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: SCHEMA_VERSION, data: state }));
}

export function backup(state: Workspace, time: string) {
  return JSON.stringify({ version: SCHEMA_VERSION, exportedAt: time, data: state, sources: sourceArchive }, null, 2);
}

export function parseBackup(raw: string) {
  let decoded: unknown;
  try { decoded = JSON.parse(raw); } catch { throw new Error('文件不是有效的 JSON。'); }
  if (!obj(decoded) || decoded.version !== SCHEMA_VERSION) throw new Error('备份格式版本不受支持，需要版本 1。');
  return validateWorkspace(decoded.data);
}

export interface ImportIssue {
  key: string;
  section: string;
  record: string;
  text: string;
  canCopy: boolean;
}

export function mergeBackup(
  current: Workspace, incoming: Workspace, choices: Record<string, 'skip' | 'copy'> = {}, takeDraft = false,
) {
  const state = structuredClone(current);
  const issues: ImportIssue[] = [];
  let added = 0;
  let duplicates = 0;
  const equivalent = (a: unknown, b: unknown): boolean => {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((value, i) => equivalent(value, b[i]));
    if (obj(a) && obj(b)) {
      const keys = Object.keys(a);
      return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && equivalent(a[key], b[key]));
    }
    return false;
  };

  function mergeRows<T>(
    key: string, section: string, local: T[], imported: T[], identify: (row: T) => string,
    rename: (row: T, id: string) => T, describe: (row: T) => string,
    blocked: (row: T) => boolean = () => false,
  ) {
    const index = new Map(local.map(row => [identify(row), row]));
    const reserved = new Set(imported.map(identify));
    const mapped = new Map<string, string>();
    for (const row of imported) {
      const id = identify(row);
      const existing = index.get(id);
      if (existing && equivalent(existing, row)) {
        duplicates++;
        continue;
      }
      const cannotAdd = blocked(row);
      if (existing || cannotAdd) {
        const issueId = key + ':' + id;
        issues.push({
          key: issueId, section, record: describe(row), canCopy: !cannotAdd,
          text: cannotAdd ? '该藏品已有一笔成交订单，请先在台账核对。' : '编号已存在，内容不同。',
        });
        if (cannotAdd || choices[issueId] !== 'copy') continue;
        let number = 2;
        let renamed = id.slice(0, 70) + '-COPY-' + number;
        while (index.has(renamed) || reserved.has(renamed)) {
          number++;
          renamed = id.slice(0, 70) + '-COPY-' + number;
        }
        mapped.set(id, renamed);
        const copy = rename(row, renamed);
        index.set(renamed, copy);
        local.push(copy);
      } else {
        index.set(id, row);
        local.push(row);
      }
      added++;
    }
    return mapped;
  }

  const comps = mergeRows('samples', '可比成交', state.comparables, incoming.comparables, x => x.id,
    (x, id) => ({ ...x, id }), x => x.name);
  const calculationMap = mergeRows('calculations', '测算记录', state.calculations, incoming.calculations, x => x.id,
    (x, id) => ({ ...x, id }), x => x.input.name || x.id);
  const skippedConflict = (collection: string, id: string, mapped: Map<string, string>) =>
    !mapped.has(id) && issues.some(issue => issue.key === collection + ':' + id);
  const inventoryMap = mergeRows('inventory', '库存台账', state.inventory,
    incoming.inventory.map(x => ({ ...x, bidId: x.bidId && !skippedConflict('calculations', x.bidId, calculationMap)
      ? calculationMap.get(x.bidId) ?? x.bidId : null })),
    x => skuKey(x.sku), (x, sku) => ({ ...x, sku }), x => x.sku + ' · ' + x.name);
  const orderRows = incoming.orders.filter(order => {
    if (!skippedConflict('inventory', skuKey(order.sku), inventoryMap)) return true;
    issues.push({ key: 'order-parent:' + order.id, section: '销售订单', record: order.sku + ' · ' + order.date,
      text: '关联的库存记录有冲突。可先将该库存记录另存为独立副本。', canCopy: false });
    return false;
  });
  mergeRows('orders', '销售订单', state.orders,
    orderRows.map(x => ({ ...x, sku: inventoryMap.get(skuKey(x.sku)) ?? x.sku })),
    x => x.id, (x, id) => ({ ...x, id }), x => x.sku + ' · ' + x.date,
    x => x.status === '成交' && state.orders.some(row => row.status === '成交' && skuKey(row.sku) === skuKey(x.sku)));
  mergeRows('reviews', '核验记录', state.reviews, incoming.reviews, x => x.id,
    (x, id) => ({ ...x, id }), x => x.conflictId);
  mergeRows('overrides', '估值修改记录', state.overrides, incoming.overrides, x => x.id,
    (x, id) => ({ ...x, id }), x => x.expected);
  if (takeDraft) {
    state.draft = {
      ...incoming.draft,
      sampleIds: incoming.draft.sampleIds.filter(id => !skippedConflict('samples', id, comps)).map(id => comps.get(id) ?? id),
      sku: skippedConflict('inventory', skuKey(incoming.draft.sku), inventoryMap)
        ? '' : inventoryMap.get(skuKey(incoming.draft.sku)) ?? incoming.draft.sku,
    };
  }
  if (incoming.lastBackup && (!state.lastBackup || incoming.lastBackup > state.lastBackup)) {
    state.lastBackup = incoming.lastBackup;
  }
  return { state: validateWorkspace(state), issues, added, duplicates };
}

export function toCsv(headings: string[], rows: (string | number | null | undefined)[][]) {
  const cell = (raw: string | number | null | undefined) => {
    const text = raw == null ? '' : String(raw);
    const safe = typeof raw === 'string' && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return '\uFEFF' + [headings, ...rows].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

export function download(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
