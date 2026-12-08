import type { BidInput, ComparableSale, InventoryItem, ResaleOrder, Workspace } from './model.ts';
import { skuKey } from './model.ts';

const LIMIT = 1_000_000_000;
const RATE_BASE = 1_000_000n;
const CENTS = 100;

export function inputNumber(value: string, max = LIMIT, places = 2): number | null {
  const raw = value.trim();
  if (!/^\d+(\.\d+)?$/.test(raw) || (raw.split('.')[1]?.length ?? 0) > places) return null;
  const amount = Number(raw);
  return Number.isFinite(amount) && amount <= max ? amount : null;
}

function cents(amount: number) {
  return BigInt(Math.round(amount * CENTS));
}

function rate(percent: number) {
  return BigInt(Math.round(percent * 10_000));
}

function floorRatio(numerator: bigint, denominator: bigint) {
  const quotient = numerator / denominator;
  return numerator < 0n && numerator % denominator !== 0n ? quotient - 1n : quotient;
}

export function median(values: number[]) {
  if (values.length < 3) return null;
  const sorted = values.toSorted((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function selectedSamples(input: BidInput, comparables: ComparableSale[]) {
  const ids = new Set(input.sampleIds);
  return comparables.filter(row => ids.has(row.id) && row.status === '已完成' && row.price > 0);
}

export function quote(input: BidInput, comparables: ComparableSale[]) {
  const samples = selectedSamples(input, comparables);
  const sampleMedian = median(samples.map(row => row.price));
  const reference = input.reference.trim() ? inputNumber(input.reference) : sampleMedian;
  const discount = inputNumber(input.discount, 100, 4);
  const expected = input.manual ? inputNumber(input.expected)
    : reference !== null && discount !== null ? reference * (1 - discount / 100) : null;
  const sellRate = inputNumber(input.sellRate, 100, 4);
  const sellFixed = inputNumber(input.sellFixed);
  const reserve = inputNumber(input.reserve);
  const buyRate = inputNumber(input.buyRate, 10_000, 4);
  const buyFixed = inputNumber(input.buyFixed);
  const profit = input.profitEnabled ? inputNumber(input.profit) : null;
  const roi = input.roiEnabled ? inputNumber(input.roi, 10_000, 4) : null;
  const step = input.step.trim() ? inputNumber(input.step) : null;
  const current = inputNumber(input.current);
  const increment = input.increment.trim() ? inputNumber(input.increment) : step;
  const needs = [
    expected === null || expected <= 0 ? '有效的保守预期售价' : '',
    sellRate === null ? '销售费率' : '',
    sellFixed === null ? '销售固定成本' : '',
    reserve === null ? '风险准备金' : '',
    buyRate === null ? '采购附加费率' : '',
    buyFixed === null ? '采购固定成本' : '',
    input.profitEnabled && profit === null ? '最低目标净利润' : '',
    input.roiEnabled && roi === null ? '目标投资回报率' : '',
    !input.profitEnabled && !input.roiEnabled ? '至少一个目标' : '',
    input.step.trim() && (!step || step <= 0) ? '有效的竞价加价单位' : '',
    !input.manual && input.reference.trim() && reference === null ? '有效的人工市场参考价' : '',
  ].filter(Boolean);
  const valuation = { sampleCount: samples.length, sampleMedian, reference, expected };
  if (needs.length || expected === null || sellRate === null || sellFixed === null ||
      reserve === null || buyRate === null || buyFixed === null) {
    return { ...valuation, needs, result: null };
  }

  // Exact fractions in cents decide the bidding limit, including exact step boundaries.
  // Sample-based prices may have a half-cent median before applying the discount.
  const valuationScale = input.manual ? 1n : 2n * RATE_BASE;
  const expectedNumerator = input.manual
    ? cents(expected)
    : BigInt(Math.round((reference ?? 0) * 200)) * (RATE_BASE - rate(discount ?? 0));
  const netScale = valuationScale * RATE_BASE;
  const netNumerator = expectedNumerator * (RATE_BASE - rate(sellRate))
    - (cents(sellFixed) + cents(reserve)) * netScale;
  const buyMultiplier = RATE_BASE + rate(buyRate);
  const limitProfit = profit === null ? null : {
    top: (netNumerator - (cents(buyFixed) + cents(profit)) * netScale) * RATE_BASE,
    bottom: netScale * buyMultiplier,
  };
  const roiMultiplier = RATE_BASE + rate(roi ?? 0);
  const limitRoi = roi === null ? null : {
    top: (netNumerator * RATE_BASE - cents(buyFixed) * netScale * roiMultiplier) * RATE_BASE,
    bottom: netScale * roiMultiplier * buyMultiplier,
  };
  const limit = limitProfit && limitRoi
    ? (limitProfit.top * limitRoi.bottom <= limitRoi.top * limitProfit.bottom ? limitProfit : limitRoi)
    : limitProfit ?? limitRoi!;
  const rawMax = Number(limit.top) / Number(limit.bottom) / CENTS;
  const stepCents = step === null ? 1n : cents(step);
  const allowedCents = floorRatio(limit.top, limit.bottom * stepCents) * stepCents;
  const max = Number(allowedCents) / CENTS;
  const net = Number(netNumerator) / Number(netScale) / CENTS;
  const atPrice = (price: number) => {
    const total = price * (1 + buyRate / 100) + buyFixed;
    const estimatedProfit = net - total;
    return { total, extras: total - price, profit: estimatedProfit, roi: total > 0 ? estimatedProfit / total : null };
  };
  const nextCents = current !== null && increment !== null && increment > 0 ? cents(current) + cents(increment) : null;
  const next = nextCents === null ? null : Number(nextCents) / CENTS;
  return {
    ...valuation, needs,
    result: {
      max, rawMax, net, next,
      suggested: max >= 0 ? atPrice(max) : null,
      nextEstimate: next === null ? null : atPrice(next),
      status: limit.top < 0n ? 'infeasible'
        : nextCents === null ? 'ready' : nextCents <= allowedCents ? 'safe' : 'over',
      currentOver: current !== null && cents(current) > allowedCents,
      constraint: limit === limitProfit ? '最低净利润' : '目标投资回报率',
      atPrice,
    },
  };
}

export function sumMoney(values: number[]) {
  return values.reduce((sum, value) => sum + Math.round(value * 100), 0) / 100;
}

export function landedCost(item: InventoryItem): number | null {
  if (item.basis === 'LANDED_TOTAL') return item.landed;
  if (item.basis === 'UNKNOWN') return null;
  const parts = [item.hammer, item.buyerFee, item.shipping, item.repairs, item.other];
  return parts.every((value): value is number => value !== null) ? sumMoney(parts) : null;
}

export function actualRevenue(order: ResaleOrder): number | null {
  if (order.status !== '成交') return null;
  const expenses = [order.fee, order.logistics, order.aftercare, order.refund];
  return expenses.every((value): value is number => value !== null)
    ? sumMoney([order.amount, -sumMoney(expenses)]) : null;
}

export function salePricing(cost: number, feeRate: number, fixed: number, target: number | null) {
  const retained = RATE_BASE - rate(feeRate);
  if (retained <= 0n) return null;
  const minimum = (amount: number) => Number(
    -floorRatio(-(cents(cost) + cents(fixed) + cents(amount)) * RATE_BASE, retained),
  ) / CENTS;
  return { breakEven: minimum(0), target: target === null ? null : minimum(target) };
}

export function newestOrder(orders: ResaleOrder[], sku: string) {
  const matching = orders.filter(order => skuKey(order.sku) === skuKey(sku));
  return matching.find(order => order.status === '成交')
    ?? matching.toSorted((a, b) => b.date.localeCompare(a.date)).at(0);
}

export function inventoryState(orders: ResaleOrder[], sku: string) {
  const status = newestOrder(orders, sku)?.status;
  if (status === '成交') return '已售';
  if (status === '退款') return '退款';
  if (status === '取消') return '已取消';
  return '在库';
}

export function totals(state: Workspace) {
  const sold = new Map(state.orders.filter(o => o.status === '成交').map(o => [skuKey(o.sku), o]));
  const costs: number[] = [];
  const stockCosts: number[] = [];
  const sales: number[] = [];
  const profits: number[] = [];
  let missingCost = 0;
  let missingStockCost = 0;
  let missingProfit = 0;
  let stock = 0;
  for (const item of state.inventory) {
    const cost = landedCost(item);
    if (cost === null) missingCost++;
    else costs.push(cost);
    const order = sold.get(skuKey(item.sku));
    if (!order) {
      stock++;
      if (cost === null) missingStockCost++;
      else stockCosts.push(cost);
      continue;
    }
    sales.push(order.amount);
    const net = actualRevenue(order);
    if (net === null || cost === null) missingProfit++;
    else profits.push(net - cost);
  }
  return {
    acquisition: sumMoney(costs), stockCost: sumMoney(stockCosts), sales: sumMoney(sales),
    profit: sumMoney(profits), stock, sold: sales.length, missingCost, missingStockCost, missingProfit,
  };
}

export function financeMetrics(revenue: number, landed: number, sellingExpenses: number | null = null) {
  const gross = sumMoney([revenue, -landed]);
  return {
    gross,
    grossMargin: revenue > 0 ? gross / revenue : null,
    roi: landed > 0 ? gross / landed : null,
    net: sellingExpenses === null ? null : sumMoney([gross, -sellingExpenses]),
  };
}
