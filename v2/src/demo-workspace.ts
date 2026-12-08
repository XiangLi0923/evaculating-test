import { emptyWorkspace, exampleBid, FORMULA_VERSION, type Workspace } from '../../src/model.ts';
import { quote } from '../../src/math.ts';

export function demoWorkspace(): Workspace {
  const workspace = emptyWorkspace();
  const sku = 'DEMO-001';
  const name = '演示模型 A';
  const comparables: Workspace['comparables'] = [460, 500, 540].map((price, i) => ({
    id: 'DEMO-SAMPLE-' + (i + 1), name: '演示模型 A · 样本 ' + (i + 1), category: '模型', model: '演示款',
    condition: '良好', completeness: '完整', certificate: '', platform: '闲鱼', date: '2026-11-2' + i,
    price, status: '已完成', source: '合成演示数据', note: '',
  }));
  const draft = { ...exampleBid(), name, sku, current: '335', manual: false, manualNote: '',
    sampleIds: comparables.map(sample => sample.id), demo: false };
  const estimate = quote(draft, comparables);
  if (!estimate.result || estimate.expected === null) throw new Error('演示算例无法计算');
  const result = estimate.result;
  return {
    ...workspace, comparables, draft,
    calculations: [{ id: 'DEMO-BID-001', time: '2026-11-24T11:45:00Z', formula: FORMULA_VERSION,
      input: draft, comparables, overrides: [], result: {
        reference: estimate.reference, expected: estimate.expected, max: result.max, rawMax: result.rawMax,
        profit: result.suggested?.profit ?? null, roi: result.suggested?.roi ?? null, next: result.next,
      } }],
    inventory: [{ sku, name, category: '模型', condition: '良好', channel: '麦稀奇', date: '2026-11-24',
      basis: 'HAMMER_ONLY', hammer: 330, buyerFee: 16.5, shipping: 10, repairs: 0, other: 0, landed: null,
      bidId: 'DEMO-BID-001', note: '合成演示数据' }],
    orders: [{ id: 'DEMO-SALE-001', sku, platform: '闲鱼', date: '2026-11-30', amount: 500, fee: 0, logistics: 15,
      aftercare: 0, refund: 0, status: '成交', note: '' }],
  };
}
