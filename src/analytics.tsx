import { useState } from 'react';
import { sessions, sessionMetrics, type AuctionSession } from './data/sources.ts';
import { count, decimal, money, percent } from './format.ts';
import { inputNumber, salePricing, sumMoney, totals } from './math.ts';
import type { Workspace } from './model.ts';
import { Card, Field, MoneyMetric, Pill, SectionHead } from './ui.tsx';

const scope = '平台场次统计口径。经营净收入、实际回款和商品利润以独立台账为准。';
const rawRows: [string, keyof AuctionSession, 'money' | 'count'][] = [
  ['成交金额', 'sales', 'money'], ['拍品数量', 'lots', 'count'], ['成交拍品', 'sold', 'count'],
  ['流拍拍品', 'unsold', 'count'], ['订单数', 'orders', 'count'], ['押金', 'deposit', 'money'],
  ['围观次数', 'views', 'count'], ['围观人数', 'viewers', 'count'], ['耗时（分钟）', 'minutes', 'count'],
  ['平均秒数', 'averageSeconds', 'count'], ['缴纳押金次数', 'depositPayments', 'count'],
  ['缴纳押金客户', 'depositClients', 'count'], ['出价人数', 'bidders', 'count'], ['出价次数', 'bids', 'count'],
  ['分享人数', 'sharers', 'count'], ['分享访问', 'shareVisits', 'count'],
  ['分佣订单', 'commissionOrders', 'count'], ['分佣金额', 'commission', 'money'],
];
const derivedRows = [
  ['拍品成交率', 'sellThrough', percent],
  ['平均每件拍品成交金额', 'averageLot', money],
  ['平均每笔订单金额', 'averageOrder', money],
  ['人均出价次数', 'bidsPerBidder', decimal],
  ['每件拍品平均出价次数', 'bidsPerLot', decimal],
  ['出价人数 / 围观人数', 'bidderRate', percent],
  ['围观人数 / 出价人数', 'viewersPerBidder', decimal],
] as const;

function change(a: number, b: number) {
  if (a === 0) return b === 0 ? '—' : '由 0 增至 ' + count(b);
  const fraction = (b - a) / a;
  return (fraction > 0 ? '+' : '') + percent(fraction);
}

export function AuctionAnalytics() {
  const [first, second] = sessions;
  const [m1, m2] = sessions.map(sessionMetrics);
  return <>
    <div className="page-title"><div><h1>历史拍卖分析</h1><p>比较麦稀奇两场拍卖的成交与竞价参与情况。</p></div><Pill tone="warn">演示数据</Pill></div>
    <div className="notice">{scope} 场次指标用于观察整体活跃度。</div>
    <div className="overview-kpis">
      <MoneyMetric label="两场成交金额" value={sumMoney(sessions.map(s => s.sales))} note="示例统计" />
      <div className="metric"><span>成交拍品</span><strong>{count(first.sold + second.sold)} 件</strong><small>共 {count(first.lots + second.lots)} 件拍品</small></div>
      <div className="metric"><span>成交订单</span><strong>{count(first.orders + second.orders)} 笔</strong><small>两场各 7 笔</small></div>
      <div className="metric"><span>拍品成交率</span><strong>{percent(m1.sellThrough)}</strong><small>两场成交率相同</small></div>
    </div>
    <Card className="padded">
      <SectionHead title="参与与成交对比"><div className="legend"><span><i />第一场</span><span><i />第二场</span></div></SectionHead>
      <div className="bar-charts">
        {([['成交金额', first.sales, second.sales, money], ['围观人数', first.viewers, second.viewers, count],
          ['出价人数', first.bidders, second.bidders, count], ['出价次数', first.bids, second.bids, count]] as const).map(([label, a, b, format]) =>
          <div className="bar-chart" key={label}><div className="spread"><strong>{label}</strong><small>{change(a, b)}</small></div>
            {[a, b].map((value, i) => <div className="bar-row" key={i}><div className="bar-track"><i
              className={i === 1 ? 'blue' : ''} style={{ width: 100 * value / Math.max(a, b, 1) + '%' }} /></div><span>{format(value)}</span></div>)}
          </div>)}
      </div>
    </Card>
    <Card>
      <div className="table-title"><SectionHead title="场次指标明细" description="原始指标及按成交拍品、订单和参与人数计算的指标。" /></div>
      <div className="table-scroll"><table><thead><tr><th>指标</th><th>{first.name} · {first.date}</th><th>{second.name} · {second.date}</th><th>第二场相对变化</th></tr></thead>
        <tbody>
          {derivedRows.map(([label, key, format]) => <tr key={key}><td><strong>{label}</strong></td>
            <td>{format(m1[key])}</td><td>{format(m2[key])}</td><td>{change(m1[key], m2[key])}</td></tr>)}
          {rawRows.map(([label, key, type]) => {
            const a = Number(first[key]), b = Number(second[key]), format = type === 'money' ? money : count;
            return <tr key={key}><td>{label}</td><td>{format(a)}</td><td>{format(b)}</td><td>{change(a, b)}</td></tr>;
          })}
        </tbody></table></div>
    </Card>
    <Card className="padded"><details className="mini-detail"><summary>场次数据来源与缺失字段</summary>
      <p>来源为 {first.source}、{second.source}。场次信息为合成示例。</p>
      <p>现有资料缺少单品采购成本、单品落槌价、完整竞价时间序列、竞买人身份、隐藏最高委托价、单品实际销售成本和采购销售编号对应关系。</p>
    </details></Card>
  </>;
}

export function Overview({ state, pending, showAuctions, showData, showInventory }: {
  state: Workspace; pending: number; showAuctions: () => void; showData: () => void; showInventory: () => void;
}) {
  const total = totals(state);
  return <>
    <div className="page-title"><div><h1>经营数据总览</h1><p>用采购与销售台账查看库存、成交和已实现利润。</p></div>
      <button className="button" onClick={showInventory}>查看库存台账 →</button></div>
    {pending > 0 && <details className="notice expand-notice"><summary>有 {pending} 项来源数据待核对</summary>
      <p>场次统计、财务原表和周报各自保留原始记录。</p><button className="button" onClick={showData}>前往数据核对</button></details>}
    <div className="overview-kpis">
      <MoneyMetric label="已知采购金额" value={total.acquisition} note={total.missingCost ? total.missingCost + ' 件成本待补齐' : '实际采购记录累计'} />
      <MoneyMetric label="已知库存总成本" value={total.stockCost} note={total.stock + ' 件库存' + (total.missingStockCost ? ' · ' + total.missingStockCost + ' 件成本待补齐' : '')} />
      <MoneyMetric label="已售成交总额" value={total.sales} note={total.sold + ' 件已售'} />
      <MoneyMetric label="已实现净利润" value={total.sold > total.missingProfit ? total.profit : null}
        note={total.missingProfit ? total.missingProfit + ' 件成本或销售费用待补齐' : !total.sold ? '尚无结算完毕的交易' : '已扣除采购和销售费用'} tone="green-number" />
    </div>
    <div className="dashboard-grid">
      <SaleCalculator />
      <Card className="padded">
        <SectionHead title="麦稀奇场次对比" description="2026 年 10 月与 11 月"><button className="button" onClick={showAuctions}>完整分析 →</button></SectionHead>
        <div className="history-list">{sessions.map(session => <div className="mini-card" key={session.id}>
          <div className="spread"><strong>{session.name} · {session.date}</strong><strong>{money(session.sales)}</strong></div>
          <p>成交 {session.sold} 件 · {session.orders} 笔订单 · {session.bids} 次出价</p>
        </div>)}</div>
        <p className="hint">{scope}</p>
      </Card>
    </div>
  </>;
}

function SaleCalculator() {
  const [platform, setPlatform] = useState('闲鱼');
  const [form, setForm] = useState({ cost: '', rate: '', fixed: '', target: '', price: '' });
  const cost = inputNumber(form.cost);
  const fee = inputNumber(form.rate, 100, 4);
  const fixed = inputNumber(form.fixed);
  const price = inputNumber(form.price);
  const pricing = cost !== null && fee !== null && fixed !== null ? salePricing(cost, fee, fixed, inputNumber(form.target)) : null;
  const profit = price !== null && cost !== null && fee !== null && fixed !== null ? price * (1 - fee / 100) - fixed - cost : null;
  const field = (key: keyof typeof form, label: string, unit = '¥', confirmZero = false) =>
    <Field label={label} unit={unit} confirmZero={confirmZero} value={form[key]}
      onChange={value => setForm(previous => ({ ...previous, [key]: value }))}
      invalid={Boolean(form[key] && inputNumber(form[key], key === 'rate' ? 100 : undefined, key === 'rate' ? 4 : 2) === null)} />;
  return <Card className="padded sale-calculator">
    <SectionHead title="销售定价与利润" />
    <div className="segments">{['闲鱼', '麦稀奇'].map(choice => <button key={choice} className={platform === choice ? 'selected' : ''}
      aria-pressed={platform === choice} onClick={() => { if (platform !== choice) { setPlatform(choice); setForm(s => ({ ...s, rate: '', fixed: '' })); } }}>
      {choice === '闲鱼' ? '闲鱼散卖' : '麦稀奇拍卖'}</button>)}</div>
    <div className="form-stack">
      {field('cost', '完整采购成本')}{field('rate', '销售费率', '%', true)}{field('fixed', '销售固定费用', '¥', true)}
      {field('target', '目标净利润')}{field('price', '成交价试算')}
    </div>
    {fee === 100 && <p className="warn-text">销售费率为 100%，无法反推出有效售价。</p>}
    <div className="sale-results">
      <MoneyMetric label="保本售价" value={pricing?.breakEven} />
      <MoneyMetric label="目标利润售价" value={pricing?.target} />
      <MoneyMetric label="成交净利润试算" value={profit} />
    </div>
  </Card>;
}
