import { SOURCE_DATE, sessions, sourceArchive } from '../../src/data/sources.ts';
import { financeMetrics, sumMoney } from '../../src/math.ts';
export { sessions };
export const EVIDENCE_DATE = SOURCE_DATE;
export const evidenceFiles = {
  'DEMO-XY': { title: '闲鱼示例凭证', filename: '虚构订单，供演示使用', grade: '演示', date: EVIDENCE_DATE },
  'DEMO-MX': { title: '麦稀奇示例凭证', filename: '虚构订单，供演示使用', grade: '演示', date: EVIDENCE_DATE },
} as const;

type Receipt = {
  id: string; financeId: string; platform: '闲鱼' | '麦稀奇'; date: string | null;
  screenshot: keyof typeof evidenceFiles; screenshotRow: number; amount: number; status: string;
  lots: readonly (readonly [number, number])[]; hammer: number | null; commission: number | null; shipping: number | null;
};

const auctionRows = [
  [0, [[1, 120], [2, 180]], 15, 10],
  [0, [[3, 260]], 13, 10],
  [1, [[1, 230], [2, 320]], 27.5, 10],
  [1, [[3, 420], [4, 220]], 32, 10],
] as const;

export const receipts: Receipt[] = [
  ...[460, 500, 540].map((amount, i): Receipt => ({
    id: 'XY-DEMO-' + (i + 1), financeId: 'DEMO-A-' + (i + 1), platform: '闲鱼', date: '2026-11-' + (20 + i),
    screenshot: 'DEMO-XY', screenshotRow: i + 1, amount, status: '交易成功',
    lots: [], hammer: null, commission: null, shipping: null,
  })),
  ...auctionRows.map(([session, lots, commission, shipping], i): Receipt => {
    const hammer = sumMoney(lots.map(([, value]) => value));
    return {
      id: 'MX-DEMO-' + (i + 1), financeId: 'DEMO-B-' + (i + 1), platform: '麦稀奇',
      date: sessions[session].date.slice(0, 10), screenshot: 'DEMO-MX', screenshotRow: i + 1,
      amount: sumMoney([hammer, commission, shipping]), status: '已完成 · 示例结算', lots, hammer, commission, shipping,
    };
  }),
];

export const history = receipts.map((receipt, i) => {
  const landed = [340, 356.5, 410, 217, 195, 418, 518][i];
  const name = receipt.platform === '闲鱼' ? '演示模型 A · 可比成交 ' + (i + 1) : '演示拍卖组合 ' + (i - 2);
  const sourceGroup = receipt.platform === '闲鱼' ? 'A' : 'B';
  const metrics = financeMetrics(receipt.amount, landed);
  return {
    id: receipt.financeId, name, rawName: name, sourceDocument: '合成演示数据', sourcePage: sourceGroup === 'A' ? 1 : 2,
    sourceGroup, sourceRow: receipt.screenshotRow, sourcePlatformLabel: receipt.platform, platform: receipt.platform,
    platformVerified: true, condition: '未知' as const, category: receipt.platform === '闲鱼' ? '模型' : '组合',
    revenue: receipt.amount.toFixed(2), reportedCost: landed.toFixed(2), reportedGross: metrics.gross.toFixed(2),
    reportedMargin: ((metrics.grossMargin ?? 0) * 100).toFixed(2) + '%', actualRevenue: receipt.amount,
    landed, sellingExpenses: null, receipt, ...metrics,
  };
});

export const financeSummaries = ['A', 'B', 'C'].map((group, i) => {
  const rows = group === 'C' ? history : history.filter(row => row.sourceGroup === group);
  const income = sumMoney(rows.map(row => row.actualRevenue));
  const cost = sumMoney(rows.map(row => row.landed));
  const gross = sumMoney(rows.map(row => row.gross));
  return { group, page: i + 1, label: ['闲鱼', '麦稀奇', '两平台'][i], income, cost, gross,
    margin: (100 * gross / income).toFixed(2) + '%', interpretation: '演示汇总' };
});

export const auctionTotals = sessions.map(session => {
  const date = session.date.slice(0, 10);
  const orders = receipts.filter(row => row.platform === '麦稀奇' && row.date === date);
  return {
    id: session.id, name: session.name, date, orders: orders.length,
    lots: orders.reduce((count, row) => count + row.lots.length, 0),
    hammer: sumMoney(orders.map(row => row.hammer ?? 0)), commission: sumMoney(orders.map(row => row.commission ?? 0)),
    shipping: sumMoney(orders.map(row => row.shipping ?? 0)), amount: sumMoney(orders.map(row => row.amount)),
  };
});

type Source = { title: string; time: string; source: string; date: string; rows: [string, string][] };
export const conflicts: { id: string; title: string; summary: string; resolved?: boolean; left: Source; right: Source }[] = [
  {
    id: 'DEMO-SETTLEMENT', title: '演示核验：结算日期待确认',
    summary: '演示如何对照下单和结算时间，写下核验结论。',
    left: { title: '示例订单', time: '第一场', source: '合成演示数据', date: EVIDENCE_DATE, rows: [['订单页金额', '¥325.00']] },
    right: { title: '示例到账', time: '日期待确认', source: '合成演示数据', date: EVIDENCE_DATE, rows: [['到账金额', '待录入']] },
  },
];

export const sourceArchiveV2 = { ...sourceArchive, evidenceFiles, receipts, finance: history, financeSummaries, auctionTotals, conflicts };
