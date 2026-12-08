import { useState } from 'react';
import { EVIDENCE_DATE, history } from './evidence.ts';
import { CONDITIONS, PLATFORMS, today, type ComparableSale, type Workspace } from '../../src/model.ts';
import { inputNumber } from '../../src/math.ts';
import { money } from '../../src/format.ts';
import { Dialog, Empty, Field, Pill, SelectField, Submit } from '../../src/ui.tsx';

export type Commit = (mutate: (current: Workspace) => Workspace, message?: string) => Promise<boolean>;

const defaultSample = (): ComparableSale => ({
  id: '', name: '', category: '', model: '', condition: '未知', completeness: '', certificate: '',
  platform: '未知', date: today(), price: 0, status: '已完成', source: '', note: '',
});

export function SampleDialog({ state, commit, close }: { state: Workspace; commit: Commit; close: () => void }) {
  const [tab, setTab] = useState<'selected' | 'record' | 'finance'>('selected');
  const [form, setForm] = useState(defaultSample);
  const [price, setPrice] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [condition, setCondition] = useState('');
  const [error, setError] = useState('');
  const picked = new Set(state.draft.sampleIds);
  const finance = history.filter(row => (!category || row.category === category) && (!condition || row.condition === condition)
    && row.name.toLowerCase().includes(search.trim().toLowerCase()));
  const set = <K extends keyof ComparableSale>(key: K, value: ComparableSale[K]) =>
    setForm(previous => ({ ...previous, [key]: value }));

  async function save() {
    const parsed = inputNumber(price);
    if (!form.name.trim() || !form.source.trim() || !parsed || (!form.date && !form.financeId)) {
      setError('请填写藏品名称、有效成交价、成交日期及来源。由历史台账带入的未知日期可以留空。');
      return;
    }
    const id = crypto.randomUUID();
    if (await commit(s => ({
      ...s,
      comparables: [...s.comparables, { ...form, price: parsed, id }],
      draft: { ...s.draft, sampleIds: [...s.draft.sampleIds, id] },
    }), '可比成交已保存')) {
      setForm(defaultSample());
      setPrice('');
      setError('');
      setTab('selected');
    }
  }

  function pick(id: string, checked: boolean) {
    void commit(s => ({ ...s, draft: { ...s.draft, sampleIds: checked
      ? [...new Set([...s.draft.sampleIds, id])] : s.draft.sampleIds.filter(value => value !== id) } }));
  }

  return <Dialog title="可比成交样本" onClose={close} wide>
    <div className="segments dialog-tabs">
      <button className={tab === 'selected' ? 'selected' : ''} onClick={() => setTab('selected')}>样本库</button>
      <button className={tab === 'record' ? 'selected' : ''} onClick={() => setTab('record')}>录入样本</button>
      <button className={tab === 'finance' ? 'selected' : ''} onClick={() => setTab('finance')}>查找历史财务记录</button>
    </div>
    {tab === 'selected' && <>
      <p className="muted">勾选本次测算的同类成交。已完成且价格有效的样本达到 3 条后，显示中位数。</p>
      {state.comparables.length ? <div className="history-list">{state.comparables.map(row => <div className="mini-card" key={row.id}>
        <div className="spread"><label className="check-row"><input type="checkbox" checked={picked.has(row.id)}
          onChange={e => pick(row.id, e.target.checked)} />{row.name}</label><strong>{money(row.price)}</strong></div>
        <p>{row.platform} · {row.date || '日期未知'} · {row.condition} · {row.status}</p>
        <small>{row.source}</small>
      </div>)}</div> : <Empty title="暂无可比成交记录" note="录入已完成的同类交易，或从历史财务记录起草样本。" art>
        <button className="button primary" onClick={() => setTab('record')}>录入样本</button>
      </Empty>}
    </>}
    {tab === 'record' && <Submit submit={save}>
      {form.financeId && <div className="notice">历史记录带入的金额和名称可核对后补充。请确认可比性及交易状态。</div>}
      <div className="form-two">
        <Field label="样本名称" value={form.name} onChange={v => set('name', v)} />
        <Field label="藏品类别" value={form.category} onChange={v => set('category', v)} />
        <Field label="具体款式或型号" value={form.model} onChange={v => set('model', v)} />
        <SelectField label="品相" value={form.condition} options={CONDITIONS} onChange={v => set('condition', v as ComparableSale['condition'])} />
        <Field label="完整性" value={form.completeness} onChange={v => set('completeness', v)} />
        <Field label="证书与来源说明" value={form.certificate} onChange={v => set('certificate', v)} />
        <SelectField label="成交平台" value={form.platform} options={['未知', ...PLATFORMS]} onChange={v => set('platform', v as ComparableSale['platform'])} />
        <Field label="成交日期" value={form.date} onChange={v => set('date', v)} type="date" />
        <Field label="样本成交价" value={price} onChange={setPrice} unit="¥" />
        <SelectField label="交易状态" value={form.status} options={['已完成', '待核实', '取消']} onChange={v => set('status', v as ComparableSale['status'])} />
      </div>
      <Field label="来源凭证" value={form.source} onChange={v => set('source', v)} placeholder="链接、截图编号或来源文件页码" />
      <Field label="样本备注" value={form.note} onChange={v => set('note', v)} />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-actions"><button className="button primary" type="submit">保存可比记录</button></div>
    </Submit>}
    {tab === 'finance' && <>
      <div className="filters">
        <Field label="商品搜索" value={search} onChange={setSearch} placeholder="输入财务原表中的商品名称" />
        <SelectField label="商品类别" value={category} options={[{ value: '', label: '全部类别' },
          ...Array.from(new Set(history.map(row => row.category))).map(value => ({ value, label: value }))]} onChange={setCategory} />
        <SelectField label="品相" value={condition} options={[{ value: '', label: '全部品相' }, { value: '未知', label: '未知' }]} onChange={setCondition} />
      </div>
      <p className="muted">以下为合成示例。拍卖组合按订单内各拍品的落槌价合计带入。</p>
      <div className="history-list">{finance.map(row => <div className="mini-card" key={row.id}>
        <div className="spread"><strong>{row.name}</strong><strong>{money(row.receipt.hammer ?? row.receipt.amount)}</strong></div>
        <p>{row.category} · {row.platform} · {row.receipt.date ?? '日期未显示'} · {row.receipt.status}</p>
        <div className="spread"><Pill tone="safe">演示记录</Pill>
          <button className="button" onClick={() => {
            const order = row.receipt;
            setForm({ ...defaultSample(), name: row.name, category: row.category, platform: order.platform,
              date: order.date ?? '', status: '待核实', financeId: row.id,
              note: order.lots.length > 1 ? '组合订单。带入整组落槌价，请确认是否可比。' : order.status,
              source: order.screenshot + ' 第 ' + order.screenshotRow + ' 笔（' + EVIDENCE_DATE + '，合成数据）· 财务 ' + row.sourceGroup + ' 组' });
            setPrice(String(order.hammer ?? order.amount)); setError(''); setTab('record');
          }}>用作样本草稿</button></div>
      </div>)}</div>
      {!finance.length && <Empty title="没有符合筛选条件的商品" />}
    </>}
  </Dialog>;
}
