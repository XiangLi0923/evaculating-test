import { useState } from 'react';
import { money } from '../../src/format.ts';
import { Card, Dialog, Pill, SectionHead, SelectField } from '../../src/ui.tsx';
import { auctionTotals, EVIDENCE_DATE, evidenceFiles, history, receipts } from './evidence.ts';

export function AuctionOrderBreakdown() {
  return <Card>
    <div className="table-title"><SectionHead title="两场订单金额构成" description="逐件落槌价与订单页所列佣金、邮费加总后，与两场示例统计对齐。" /></div>
    <div className="table-scroll"><table>
      <thead><tr>{['场次', '订单', '拍品', '落槌价合计', '所列佣金', '所列邮费', '订单页金额'].map(label => <th key={label}>{label}</th>)}</tr></thead>
      <tbody>{auctionTotals.map(row => <tr key={row.id}><td>{row.name} · {row.date}</td><td>{row.orders} 笔</td>
        <td>{row.lots} 件</td><td>{money(row.hammer)}</td><td>{money(row.commission)}</td><td>{money(row.shipping)}</td><td>{money(row.amount)}</td></tr>)}</tbody>
    </table></div>
    <div className="table-title"><p className="muted">使用 {EVIDENCE_DATE} 整理的合成示例。逐单可在「数据管理」查看。</p></div>
  </Card>;
}

export function EvidenceCard({ open }: { open: () => void }) {
  return <Card className="padded">
    <SectionHead title="双平台历史订单" description="逐单查看合成记录及对应的财务样本。" />
    <div className="history-list">
      <div className="mini-card"><div className="spread"><strong>闲鱼</strong><strong>3 笔</strong></div>
        <p>三笔同类成交，可用于估价。</p></div>
      <div className="mini-card"><div className="spread"><strong>麦稀奇</strong><strong>4 笔</strong></div>
        <p>两场演示拍卖，共 7 件拍品。</p></div>
    </div>
    <div className="dialog-actions"><button className="button" onClick={open}>查看逐单核对 →</button></div>
  </Card>;
}

export function OrdersDialog({ close }: { close: () => void }) {
  const [filter, setFilter] = useState('全部');
  const selected = receipts.filter(order => filter === '全部' || order.platform === filter);
  return <Dialog title="双平台历史订单核对" onClose={close} wide>
    <div className="notice">示例订单金额对应合成财务明细，表内编号用于逐笔对照。</div>
    <div className="filters">
      <SelectField label="核对平台" value={filter} options={['全部', '闲鱼', '麦稀奇']} onChange={setFilter} />
      <Pill tone="safe">{selected.length} 笔匹配</Pill>
    </div>
    <div className="table-scroll"><table>
      <thead><tr>{['凭证及财务商品', '平台 / 场次日期', '示例状态', '拍品 / 落槌价', '所列佣金', '所列邮费', '订单页金额'].map(label => <th key={label}>{label}</th>)}</tr></thead>
      <tbody>{selected.map(order => {
        const finance = history.find(row => row.id === order.financeId)!;
        return <tr key={order.id}>
          <td><strong>{order.id} · {finance.name}</strong><small>{order.screenshot} 第 {order.screenshotRow} 笔 · 财务 {finance.sourceGroup} 组</small></td>
          <td>{order.platform}<small>{order.date ?? '成交日期未显示'}</small></td>
          <td>{order.status}</td>
          <td>{money(order.hammer)}{order.lots.map(([lot, value]) => <small key={lot}>Lot.{lot} · {money(value)}</small>)}</td>
          <td>{money(order.commission)}</td><td>{money(order.shipping)}</td><td>{money(order.amount)}</td>
        </tr>;
      })}</tbody>
    </table></div>
    <details className="mini-detail"><summary>来源文件与等级</summary>
      <ul>{Object.entries(evidenceFiles).map(([id, source]) => <li key={id}>{id} · {source.title} · {source.grade} · {source.date} 获取<br />{source.filename}</li>)}</ul>
    </details>
  </Dialog>;
}
