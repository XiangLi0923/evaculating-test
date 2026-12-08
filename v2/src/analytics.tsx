import { sessions as originalSessions, sessionMetrics, type AuctionSession } from '../../src/data/sources.ts';
import { EVIDENCE_DATE, sessions } from './evidence.ts';
import { AuctionOrderBreakdown } from './order-evidence.tsx';
import { count, decimal, money, percent } from '../../src/format.ts';
import { sumMoney } from '../../src/math.ts';
import { Card, Field, MoneyMetric, Pill, SectionHead } from '../../src/ui.tsx';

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
  const [m1, m2] = originalSessions.map(sessionMetrics);
  return <>
    <div className="page-title"><div><h1>历史拍卖分析</h1><p>比较麦稀奇两场拍卖的成交与竞价参与情况。</p></div><Pill tone="safe">合成场次示例</Pill></div>
    <div className="notice">{scope} 场次指标用于观察整体活跃度。</div>
    <div className="overview-kpis">
      <MoneyMetric label="两场成交金额" value={sumMoney(sessions.map(s => s.sales))} note="演示订单逐笔加总" />
      <div className="metric"><span>成交拍品</span><strong>{count(first.sold + second.sold)} 件</strong><small>共 {count(first.lots + second.lots)} 件拍品</small></div>
      <div className="metric"><span>成交订单</span><strong>{count(first.orders + second.orders)} 笔</strong><small>演示订单</small></div>
      <div className="metric"><span>拍品成交率</span><strong>{percent(m1.sellThrough)}</strong><small>两场成交率相同</small></div>
    </div>
    <AuctionOrderBreakdown />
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
      <p>来源为 {first.source}、{second.source}。{EVIDENCE_DATE} 整理的合成数据用于展示统计方法。</p>
      <p>单品成本分摊、最终结算、卖方费用、完整竞价时间序列和采购销售编号对应关系仍待补齐。</p>
    </details></Card>
  </>;
}
