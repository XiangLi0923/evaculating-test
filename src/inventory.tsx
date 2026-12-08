import { useState } from 'react';
import {
  CONDITIONS, PLATFORMS, skuKey, today, type BidCalculation, type CostBasis, type InventoryItem,
  type OrderStatus, type ResaleOrder, type Workspace,
} from './model.ts';
import { actualRevenue, inputNumber, inventoryState, landedCost, newestOrder } from './math.ts';
import { clockTime, money } from './format.ts';
import { Card, Dialog, Empty, Field, Pill, SectionHead, SelectField, Submit } from './ui.tsx';
import type { Commit } from '../v2/src/samples.tsx';

const costLabels: Record<CostBasis, string> = {
  HAMMER_ONLY: '仅落槌价，另填采购附加费用', LANDED_TOTAL: '完整采购成本', UNKNOWN: '成本口径未知',
};

export function Inventory({ state, onNew, openSku, setSku, onEdit, commit }: {
  state: Workspace; onNew: () => void; openSku: string | null; setSku: (sku: string | null) => void;
  onEdit: (row: InventoryItem) => void; commit: Commit;
}) {
  const [query, setQuery] = useState('');
  const [platform, setPlatform] = useState('全部');
  const [status, setStatus] = useState('全部');
  const active = state.inventory.find(row => skuKey(row.sku) === skuKey(openSku ?? ''));
  const list = state.inventory.filter(row => {
    const order = newestOrder(state.orders, row.sku);
    const matchQuery = (row.sku + ' ' + row.name + ' ' + row.category).toLowerCase().includes(query.trim().toLowerCase());
    return matchQuery && (platform === '全部' || row.channel === platform || order?.platform === platform)
      && (status === '全部' || inventoryState(state.orders, row.sku) === status);
  });

  return <>
    <div className="page-title"><div><h1>库存与交易台账</h1><p>按藏品编号追踪采购、成交和实际利润。</p></div>
      <button className="button primary" onClick={onNew}>＋ 新增采购入库</button></div>
    <Card>
      <div className="inventory-controls"><SectionHead title="藏品清单"><span className="muted">{list.length} / {state.inventory.length} 件</span></SectionHead>
        <div className="filters">
          <Field label="搜索藏品" value={query} onChange={setQuery} placeholder="藏品编号、名称或分类" />
          <SelectField label="平台" value={platform} options={['全部', ...PLATFORMS]} onChange={setPlatform} />
          <SelectField label="状态" value={status} options={['全部', '在库', '已售', '已取消', '退款']} onChange={setStatus} />
        </div></div>
      {list.length ? <div className="table-scroll"><table><thead><tr>
        {['藏品编号', '藏品名称 / 品相', '采购渠道 / 日期', '落槌价', '采购总成本', '库存状态', '销售平台', '成交净收入', '实际利润'].map(label => <th key={label}>{label}</th>)}
      </tr></thead><tbody>{list.map(row => {
        const order = newestOrder(state.orders, row.sku);
        const itemStatus = inventoryState(state.orders, row.sku);
        const cost = landedCost(row);
        const net = order ? actualRevenue(order) : null;
        const profit = cost === null || net === null ? null : net - cost;
        const bid = state.calculations.find(b => b.id === row.bidId);
        return <tr key={row.sku} onClick={() => setSku(row.sku)}>
          <td><button className="text-button" onClick={() => setSku(row.sku)}>{row.sku}</button></td>
          <td><strong>{row.name}</strong><small>{row.category || '未分类'} · {row.condition}</small></td>
          <td>{row.channel}<small>{row.date}</small></td><td>{money(row.basis === 'HAMMER_ONLY' ? row.hammer : null)}</td>
          <td>{money(cost)}<small>{row.basis === 'LANDED_TOTAL' ? '完整成本' : cost === null ? '待补齐' : '分项合计'}</small></td>
          <td><Pill tone={itemStatus === '已售' ? 'safe' : itemStatus === '退款' ? 'danger' : 'neutral'}>{itemStatus}</Pill></td>
          <td>{order?.platform ?? '—'}</td><td>{money(net)}</td>
          <td>{money(profit)}{profit != null && bid?.result.profit != null && <small>较预估 {money(profit - bid.result.profit)}</small>}</td>
        </tr>;
      })}</tbody></table></div> : <Empty title={state.inventory.length ? '没有符合筛选条件的藏品' : '库存台账还没有记录'}
        note={state.inventory.length ? '调整关键词、平台或状态后重试。' : '录入实际采购，或从竞拍决策台带入测算。'} art={!state.inventory.length}>
        {!state.inventory.length && <button className="button primary" onClick={onNew}>新增第一件藏品</button>}
      </Empty>}
    </Card>
    {active && <ItemDetail row={active} state={state} close={() => setSku(null)} edit={() => onEdit(active)} commit={commit} />}
  </>;
}

function ItemDetail({ row, state, close, edit, commit }: {
  row: InventoryItem; state: Workspace; close: () => void; edit: () => void; commit: Commit;
}) {
  const [saleForm, setSaleForm] = useState<ResaleOrder | 'new' | null>(null);
  const orders = state.orders.filter(order => skuKey(order.sku) === skuKey(row.sku)).toSorted((a, b) => b.date.localeCompare(a.date));
  const completed = orders.find(order => order.status === '成交');
  const bid = state.calculations.find(record => record.id === row.bidId);
  const cost = landedCost(row);
  const net = completed ? actualRevenue(completed) : null;
  const profit = cost === null || net === null ? null : net - cost;
  return <Dialog title={row.sku + ' · ' + row.name} onClose={close} drawer>
    {saleForm ? <OrderForm row={row} order={saleForm === 'new' ? undefined : saleForm} commit={commit} close={() => setSaleForm(null)} />
      : <>
        <div className="spread"><Pill tone={completed ? 'safe' : 'neutral'}>{inventoryState(state.orders, row.sku)}</Pill>
          <button className="button" onClick={edit}>编辑采购信息</button></div>
        <ol className="timeline">
          <li><h3>估值测算快照</h3>{bid ? <>
            <p>{clockTime(bid.time)} · 公式 v{bid.formula}</p>
            <p>最高落槌价 {money(bid.result.max)} · 预计净利润 {money(bid.result.profit)}</p>
          </> : <p>暂无关联测算。</p>}</li>
          <li><h3>采购入库</h3><p>{row.date} · {row.channel} · {costLabels[row.basis]}</p>
            <p>采购总成本 <strong>{money(cost)}</strong></p>
            {row.basis === 'HAMMER_ONLY' && <p>落槌 {money(row.hammer)} · 佣金 {money(row.buyerFee)} · 运费 {money(row.shipping)} · 鉴定修复 {money(row.repairs)} · 其他 {money(row.other)}</p>}
            {row.note && <p>{row.note}</p>}
          </li>
          <li><h3>销售与结算</h3><p>成交净收入 {money(net)} · 实际利润 {money(profit)}</p>
            {orders.map(order => <article className="mini-card" key={order.id}>
              <div className="spread"><strong>{order.platform} · {money(order.amount)}</strong>
                <Pill tone={order.status === '成交' ? 'safe' : order.status === '退款' ? 'danger' : 'neutral'}>{order.status}</Pill></div>
              <p>{order.date} · 手续费 {money(order.fee)} · 物流包装 {money(order.logistics)}</p>
              <p>售后成本 {money(order.aftercare)} · 已退金额 {money(order.refund)}</p>
              <div className="spread"><span>{order.note}</span><button className="button" onClick={() => setSaleForm(order)}>编辑订单</button></div>
            </article>)}
            {!completed && <button className="button primary" onClick={() => setSaleForm('new')}>＋ 录入销售订单</button>}
          </li>
          {bid && <li><h3>预估与实际差额</h3>
            <p>实际利润减预估利润 <strong>{profit === null || bid.result.profit == null ? '—' : money(profit - bid.result.profit)}</strong></p>
            {completed?.note && <p>差异备注 · {completed.note}</p>}</li>}
        </ol>
      </>}
  </Dialog>;
}

function OrderForm({ row, order, commit, close }: { row: InventoryItem; order?: ResaleOrder; commit: Commit; close: () => void }) {
  const [form, setForm] = useState({
    platform: order?.platform ?? '闲鱼', date: order?.date ?? today(), status: order?.status ?? '成交',
    amount: String(order?.amount ?? ''), fee: String(order?.fee ?? ''), logistics: String(order?.logistics ?? ''),
    aftercare: String(order?.aftercare ?? ''), refund: String(order?.refund ?? ''), note: order?.note ?? '',
  });
  const [error, setError] = useState('');
  const set = (key: keyof typeof form, value: string) => setForm(prev => ({ ...prev, [key]: value }));
  const amountFields = [['amount', '成交金额'], ['fee', '销售平台手续费'], ['logistics', '物流包装成本'],
    ['aftercare', '售后成本'], ['refund', '已退金额']] as const;
  async function save() {
    const amount = inputNumber(form.amount);
    const refund = inputNumber(form.refund);
    if (amount === null || !form.date || (refund !== null && refund > amount)
      || amountFields.some(([key]) => form[key].trim() && inputNumber(form[key]) === null)) {
      setError('请填写开单日期和有效成交金额。费用须为有效金额，退款金额不能超过成交金额。');
      return;
    }
    const record: ResaleOrder = {
      id: order?.id ?? crypto.randomUUID(), sku: row.sku, platform: form.platform as ResaleOrder['platform'],
      date: form.date, status: form.status as OrderStatus, amount,
      fee: inputNumber(form.fee), logistics: inputNumber(form.logistics), aftercare: inputNumber(form.aftercare),
      refund, note: form.note.trim(),
    };
    if (await commit(s => {
      if (record.status === '成交' && s.orders.some(other => other.id !== record.id
        && skuKey(other.sku) === skuKey(record.sku) && other.status === '成交')) throw new Error('同一藏品已有成交订单。');
      return { ...s, orders: order ? s.orders.map(other => other.id === record.id ? record : other) : [...s.orders, record] };
    }, order ? '销售订单已更新' : '销售订单已保存')) close();
  }
  return <Submit submit={save}>
    <SectionHead title={order ? '编辑销售订单' : '录入销售订单'} />
    <SelectField label="销售平台" options={PLATFORMS} value={form.platform} onChange={v => set('platform', v)} />
    <Field label="开单日期" value={form.date} onChange={v => set('date', v)} type="date" />
    <SelectField label="订单状态" options={['成交', '取消', '退款']} value={form.status} onChange={v => set('status', v)} />
    {amountFields.map(([key, label]) => <Field key={key} label={label} value={form[key]} onChange={v => set(key, v)} unit="¥" confirmZero={key !== 'amount'} />)}
    <Field label="备注 / 利润差异原因" value={form.note} onChange={v => set('note', v)} />
    <p className="hint">成交单的销售端费用填齐后显示实际利润。全额退回并退货的订单使用「退款」状态。仍已成交的部分退款填写已退金额。</p>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="dialog-actions"><button type="button" className="button" onClick={close}>返回详情</button>
      <button type="submit" className="button primary">保存订单</button></div>
  </Submit>;
}

export function InventoryForm({ row, transfer, state, close, commit, after }: {
  row?: InventoryItem; transfer?: BidCalculation; state: Workspace; close: () => void; commit: Commit; after: (sku: string) => void;
}) {
  const [form, setForm] = useState({
    sku: row?.sku ?? transfer?.input.sku ?? '', name: row?.name ?? transfer?.input.name ?? '',
    category: row?.category ?? '', condition: row?.condition ?? '未知', channel: row?.channel ?? '麦稀奇',
    date: row?.date ?? today(), basis: row?.basis ?? 'HAMMER_ONLY', note: row?.note ?? '',
    hammer: String(row?.hammer ?? ''), buyerFee: String(row?.buyerFee ?? ''), shipping: String(row?.shipping ?? ''),
    repairs: String(row?.repairs ?? ''), other: String(row?.other ?? ''), landed: String(row?.landed ?? ''),
    bidId: transfer?.id ?? row?.bidId ?? '',
  });
  const [error, setError] = useState('');
  const set = (key: keyof typeof form, value: string) => setForm(prev => ({ ...prev, [key]: value }));
  const components = [['hammer', '实际落槌价'], ['buyerFee', '采购佣金'], ['shipping', '采购运费'],
    ['repairs', '鉴定和修复成本'], ['other', '其他采购费用']] as const;

  async function save() {
    const sku = skuKey(form.sku);
    const groups = form.basis === 'HAMMER_ONLY' ? components.map(([key]) => key) : form.basis === 'LANDED_TOTAL' ? ['landed'] as const : [];
    if (!sku || !form.name.trim() || !form.date || groups.some(key => form[key].trim() && inputNumber(form[key]) === null)) {
      setError('请填写藏品编号、名称和日期，已填写的费用须为有效金额。');
      return;
    }
    const fromHammer = form.basis === 'HAMMER_ONLY';
    const record: InventoryItem = {
      sku: row?.sku ?? sku, name: form.name.trim(), category: form.category.trim(),
      condition: form.condition as InventoryItem['condition'], channel: form.channel as InventoryItem['channel'], date: form.date,
      basis: form.basis as CostBasis, note: form.note.trim(), bidId: form.bidId || null,
      hammer: fromHammer ? inputNumber(form.hammer) : null, buyerFee: fromHammer ? inputNumber(form.buyerFee) : null,
      shipping: fromHammer ? inputNumber(form.shipping) : null, repairs: fromHammer ? inputNumber(form.repairs) : null,
      other: fromHammer ? inputNumber(form.other) : null, landed: form.basis === 'LANDED_TOTAL' ? inputNumber(form.landed) : null,
    };
    if (await commit(s => {
      if (!row && s.inventory.some(other => skuKey(other.sku) === sku)) throw new Error('该藏品编号已存在，请打开原记录编辑。');
      return { ...s, calculations: transfer ? [...s.calculations, transfer] : s.calculations,
        inventory: row ? s.inventory.map(other => skuKey(other.sku) === sku ? record : other) : [...s.inventory, record] };
    }, row ? '采购记录已更新' : '藏品已入库')) after(record.sku);
  }

  return <Dialog title={row ? '编辑采购入库' : '新增采购入库'} onClose={close} drawer>
    <Submit submit={save}>
      {transfer && <div className="notice">已带入测算快照，最高落槌价 {money(transfer.result.max)}。请填写实际采购信息。</div>}
      <Field label="藏品编号（SKU）" value={form.sku} onChange={v => set('sku', v)} disabled={Boolean(row)} />
      <Field label="实际藏品名称" value={form.name} onChange={v => set('name', v)} />
      <Field label="藏品分类" value={form.category} onChange={v => set('category', v)} />
      <SelectField label="采购品相" value={form.condition} options={CONDITIONS} onChange={v => set('condition', v)} />
      <SelectField label="采购渠道" value={form.channel} options={PLATFORMS} onChange={v => set('channel', v)} />
      <Field label="采购日期" value={form.date} onChange={v => set('date', v)} type="date" />
      <SelectField label="采购成本口径" value={form.basis}
        options={Object.entries(costLabels).map(([value, label]) => ({ value, label }))} onChange={v => set('basis', v)} />
      {form.basis === 'HAMMER_ONLY' && components.map(([key, label]) => <Field key={key} label={label} value={form[key]}
        onChange={v => set(key, v)} unit="¥" confirmZero={key !== 'hammer'} />)}
      {form.basis === 'LANDED_TOTAL' && <Field label="已含采购附加费用的总成本" value={form.landed} onChange={v => set('landed', v)} unit="¥" />}
      {form.basis === 'UNKNOWN' && <p className="warn-text">成本待核对。补齐前，经营总览会提示有库存成本未结算。</p>}
      {!transfer && <SelectField label="关联估值测算" value={form.bidId} options={[{ value: '', label: '无关联测算' },
        ...state.calculations.filter(c => !c.input.demo).map(c => ({ value: c.id, label: (c.input.name || '未命名藏品') + ' · ' + clockTime(c.time) }))]}
        onChange={v => set('bidId', v)} />}
      <Field label="采购备注" value={form.note} onChange={v => set('note', v)} />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-actions"><button type="button" className="button" onClick={close}>取消</button>
        <button className="button primary" type="submit">保存采购记录</button></div>
    </Submit>
  </Dialog>;
}
