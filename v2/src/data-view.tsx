import { useRef, useState, type ChangeEvent } from 'react';
import { SOURCE_DATE } from '../../src/data/sources.ts';
import { conflicts, EVIDENCE_DATE, financeSummaries, history, receipts, sourceArchiveV2 } from './evidence.ts';
import { EvidenceCard, OrdersDialog } from './order-evidence.tsx';
import { clockTime, money, percent } from '../../src/format.ts';
import { actualRevenue, landedCost } from '../../src/math.ts';
import type { Workspace } from '../../src/model.ts';
import { download, mergeBackup, parseBackup, SCHEMA_VERSION, toCsv } from '../../src/storage.ts';
import { Card, Dialog, Empty, Field, Pill, SectionHead, SelectField, Submit } from '../../src/ui.tsx';
import type { Commit } from './samples.tsx';

export function unresolved(state: Workspace) {
  return conflicts.filter(c => !c.resolved && !state.reviews.some(note => note.conflictId === c.id)).length;
}

const csvTypes = ['库存台账', '销售订单', '历史估值测算', '历史财务样本', '历史订单核对'] as const;
type CsvType = typeof csvTypes[number];

function csvFor(type: CsvType, state: Workspace) {
  switch (type) {
    case '库存台账': return toCsv(
      ['藏品编号', '名称', '分类', '品相', '采购渠道', '采购日期', '成本口径', '实际落槌价', '采购佣金', '采购运费', '鉴定及修复', '其他采购费', '采购总成本', '关联测算', '备注'],
      state.inventory.map(x => [x.sku, x.name, x.category, x.condition, x.channel, x.date, x.basis,
        x.hammer, x.buyerFee, x.shipping, x.repairs, x.other, landedCost(x), x.bidId, x.note]),
    );
    case '销售订单': return toCsv(
      ['订单编号', '藏品编号', '销售平台', '日期', '状态', '金额', '平台费', '物流包装', '售后成本', '退款金额', '实际净收入', '备注'],
      state.orders.map(x => [x.id, x.sku, x.platform, x.date, x.status, x.amount, x.fee, x.logistics, x.aftercare, x.refund, actualRevenue(x), x.note]),
    );
    case '历史估值测算': return toCsv(
      ['测算编号', '时间', '公式版本', '数据类型', '藏品编号', '名称', '市场参考价', '保守售价', '计算上限', '可出价上限', '预计净利润', '预计采购回报率', '下一次出价', '输入快照'],
      state.calculations.map(x => [x.id, x.time, x.formula, x.input.demo ? '测试数据' : '经营测算', x.input.sku,
        x.input.name, x.result.reference, x.result.expected, x.result.rawMax, x.result.max, x.result.profit,
        x.result.roi, x.result.next, JSON.stringify(x.input)]),
    );
    case '历史订单核对': return toCsv(
      ['内部凭证号', '财务编号', '平台', '场次日期', '示例状态', '示例来源', '示例行序', '获取日期', '落槌价', '所列佣金', '所列邮费', '订单页金额', '拍品及落槌价'],
      receipts.map(x => [x.id, x.financeId, x.platform, x.date, x.status, x.screenshot, x.screenshotRow, EVIDENCE_DATE,
        x.hammer, x.commission, x.shipping, x.amount, x.lots.map(([lot, value]) => 'Lot.' + lot + ' ' + value).join(' / ')]),
    );
    case '历史财务样本': return toCsv(
      ['记录编号', '原始商品名称', '来源', '页码', '获取日期', '来源等级', '数据组', '原平台标签', '核对后平台', '核对日期', '平台核验', '分类', '原收入', '原成本', '原毛利', '原毛利率', '完整采购成本', '重算毛利', '重算毛利率', '采购ROI', '销售费用', '净利润'],
      history.map(x => [x.id, x.rawName, x.sourceDocument, x.sourcePage, SOURCE_DATE, '演示', x.sourceGroup, x.sourcePlatformLabel,
        x.platform, EVIDENCE_DATE, '订单已核对', x.category, x.revenue, x.reportedCost, x.reportedGross, x.reportedMargin,
        x.landed, x.gross, x.grossMargin, x.roi, x.sellingExpenses, x.net]),
    );
  }
}

export function DataManagement({ state, commit, notify }: { state: Workspace; commit: Commit; notify: (text: string) => void }) {
  const [csv, setCsv] = useState<CsvType>('库存台账');
  const [incoming, setIncoming] = useState<Workspace | null>(null);
  const [importError, setImportError] = useState('');
  const [reviewKey, setReviewKey] = useState('');
  const [reviewText, setReviewText] = useState('');
  const [financial, setFinancial] = useState(false);
  const [showOrders, setShowOrders] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen) return;
    setImportError('');
    try {
      if (chosen.size > 15_000_000) throw new Error('文件超过 15 MB。请选择本系统生成的常规 JSON 备份。');
      setIncoming(parseBackup(await chosen.text()));
    } catch (error) { setImportError(error instanceof Error ? error.message : '打开备份失败。'); }
  }

  async function saveBackup() {
    const now = new Date().toISOString();
    let snapshot: Workspace | null = null;
    if (await commit(current => {
      snapshot = { ...current, lastBackup: now };
      return snapshot;
    })) {
      if (snapshot) download('神秘藏宝阁-V2-备份-' + now.replace(/[:.]/g, '-') + '.json',
        JSON.stringify({ version: SCHEMA_VERSION, exportedAt: now, data: snapshot, sources: sourceArchiveV2 }, null, 2), 'application/json');
      notify('已生成 JSON 备份下载');
    }
  }

  return <>
    <div className="page-title"><div><h1>数据管理</h1><p>管理浏览器备份，核对原始来源与统计口径。</p></div></div>
    <div className="dashboard-grid data-grid">
      <div className="stack">
        <EvidenceCard open={() => setShowOrders(true)} />
        <Card className="padded backup-card">
          <SectionHead title="本地备份与恢复" description={'最近备份 · ' + clockTime(state.lastBackup)} />
          <div className="chest-art data-art" aria-hidden="true" />
          <p>全量备份包含测算、可比样本、台账、核验记录和资料快照。换浏览器或清理缓存前，可先下载一份备份。</p>
          <div className="actions">
            <button className="button primary" onClick={() => void saveBackup()}>下载 JSON 备份</button>
            <button className="button" onClick={() => file.current?.click()}>选择 JSON 导入</button>
          </div>
          <input ref={file} type="file" accept=".json,application/json" onChange={e => void readFile(e)} hidden aria-label="选择 JSON 备份文件" />
          {importError && <p className="error" role="alert">{importError}</p>}
        </Card>
        <Card className="padded">
          <SectionHead title="导出表格" description="Excel 可直接打开的 UTF-8 CSV。" />
          <SelectField label="表格内容" value={csv} options={csvTypes} onChange={v => setCsv(v as CsvType)} />
          <div className="actions"><button className="button" onClick={() => {
            download(csv + '.csv', csvFor(csv, state), 'text/csv;charset=utf-8');
            notify('已生成 CSV 下载');
          }}>下载 CSV</button></div>
        </Card>
        <Card className="padded">
          <SectionHead title="历史财务样本" description="示例商品及分平台汇总。" />
          <p className="hint">用合成成本展示毛利与采购投资回报率的计算。</p>
          <button className="button" onClick={() => setFinancial(true)}>查看财务明细 →</button>
        </Card>
      </div>
      <Card className="padded conflicts-card">
        <SectionHead title="来源核对" description="核验意见随原始记录保存。"><Pill tone={unresolved(state) ? 'warn' : 'safe'}>{unresolved(state)} 项待核对</Pill></SectionHead>
        <div className="history-list">{conflicts.map(conflict => {
          const reviews = state.reviews.filter(note => note.conflictId === conflict.id);
          return <article className="conflict" key={conflict.id}>
            <div className="spread"><h3>{conflict.title}</h3><Pill tone={conflict.resolved || reviews.length ? 'safe' : 'warn'}>
              {conflict.resolved ? '订单已核对' : reviews.length ? '已人工核对' : '待核对'}</Pill></div>
            <div className="evidence-grid">{[conflict.left, conflict.right].map(source => <div className="evidence" key={source.title}>
              <strong>{source.title}</strong><p>{source.time}</p>
              <dl>{source.rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
              <small>{source.source}<br />获取日期 {source.date}</small>
            </div>)}</div>
            <p className="hint">{conflict.summary}</p>
            {!!reviews.length && <div className="reviews">{reviews.map(review => <div key={review.id}><p>{review.note}</p><small>{clockTime(review.time)}</small></div>)}</div>}
            <button className="button" onClick={() => { setReviewKey(conflict.id); setReviewText(''); }}>
              {conflict.resolved || reviews.length ? '追加核验备注' : '填写核验备注'}</button>
          </article>;
        })}</div>
      </Card>
    </div>
    {incoming && <ImportDialog incoming={incoming} state={state} commit={commit} close={() => setIncoming(null)} />}
    {reviewKey && <Dialog title="保存人工核验意见" onClose={() => setReviewKey('')}>
      <Submit submit={async () => {
        if (!reviewText.trim()) return;
        const note = { id: crypto.randomUUID(), conflictId: reviewKey, note: reviewText.trim(), time: new Date().toISOString() };
        if (await commit(s => ({ ...s, reviews: [...s.reviews, note] }), '人工核验意见已保存')) setReviewKey('');
      }}>
        <label className="stack-label">核验结论与凭证<textarea rows={4} maxLength={2400} value={reviewText}
          onChange={e => setReviewText(e.target.value)} placeholder="写明核对依据、结论和还需补齐的原件" /></label>
        <div className="dialog-actions"><button className="button primary" disabled={!reviewText.trim()} type="submit">保存并标记已核对</button></div>
      </Submit>
    </Dialog>}
    {financial && <FinanceDialog close={() => setFinancial(false)} />}
    {showOrders && <OrdersDialog close={() => setShowOrders(false)} />}
  </>;
}

function ImportDialog({ incoming, state, close, commit }: { incoming: Workspace; state: Workspace; close: () => void; commit: Commit }) {
  const [choices, setChoices] = useState<Record<string, 'skip' | 'copy'>>({});
  const [takeDraft, setTakeDraft] = useState(!state.draft.name && !state.draft.expected && !state.draft.reference
    && !state.draft.sampleIds.length && !state.draft.sellRate && !state.draft.buyRate && !state.draft.profit);
  const [saving, setSaving] = useState(false);
  const preview = mergeBackup(state, incoming, choices, takeDraft);
  const decisions = JSON.stringify(preview.issues);

  async function apply() {
    setSaving(true);
    const ok = await commit(latest => {
      const updated = mergeBackup(latest, incoming, choices, takeDraft);
      if (JSON.stringify(updated.issues) !== decisions) throw new Error('本地记录已变化，请重新核对导入预览。');
      return updated.state;
    }, '导入已完成，共新增 ' + preview.added + ' 条记录');
    setSaving(false);
    if (ok) close();
  }

  return <Dialog title="JSON 导入预览" onClose={close} wide>
    <div className="notice">将新增 {preview.added} 条记录，跳过 {preview.duplicates} 条相同记录，发现 {preview.issues.length} 项冲突。</div>
    <label className="check-row"><input type="checkbox" checked={takeDraft} onChange={e => setTakeDraft(e.target.checked)} />载入备份中的测算草稿</label>
    {!!preview.issues.length && <div className="history-list">{preview.issues.map(issue => <div className="mini-card" key={issue.key}>
      <strong>{issue.section} · {issue.record}</strong><p>{issue.text}</p>
      {issue.canCopy ? <SelectField label={'处理方式 · ' + issue.record} value={choices[issue.key] ?? 'skip'}
        options={[{ value: 'skip', label: '跳过导入记录' }, { value: 'copy', label: '保留为独立副本' }]}
        onChange={v => setChoices(old => ({ ...old, [issue.key]: v as 'skip' | 'copy' }))} />
        : <Pill tone="warn">跳过，需人工核对</Pill>}
    </div>)}</div>}
    <div className="dialog-actions"><button className="button" onClick={close}>取消</button>
      <button className="button primary" disabled={saving} onClick={() => void apply()}>确认导入</button></div>
  </Dialog>;
}

function FinanceDialog({ close }: { close: () => void }) {
  const [category, setCategory] = useState('全部');
  const [search, setSearch] = useState('');
  const [condition, setCondition] = useState('全部');
  const records = history.filter(row => (category === '全部' || category === row.category)
    && (condition === '全部' || condition === row.condition) && row.name.toLowerCase().includes(search.trim().toLowerCase()));
  return <Dialog title="历史财务样本库" onClose={close} wide>
    <p className="muted">本表为 {SOURCE_DATE} 整理的合成演示记录。</p>
    <div className="filters">
      <Field label="搜索历史商品" value={search} onChange={setSearch} />
      <SelectField label="历史商品类别" value={category} options={['全部', ...new Set(history.map(row => row.category))]} onChange={setCategory} />
      <SelectField label="历史商品品相" value={condition} options={['全部', '未知']} onChange={setCondition} />
    </div>
    <div className="table-scroll"><table><thead><tr>{['商品原名及出处', '原收入', '完整采购成本', '毛利', '原毛利率', '重算毛利率', '采购ROI', '净利润'].map(title => <th key={title}>{title}</th>)}</tr></thead>
      <tbody>{records.map(row => <tr key={row.id}><td><strong>{row.rawName}</strong>
        <small>第 {row.sourcePage} 页 · {row.sourceGroup} 组 · {row.category} · 原标签 {row.sourcePlatformLabel ?? '未标注'} · 核对后 {row.platform}</small></td>
        <td>{money(row.actualRevenue)}</td><td>{money(row.landed)}</td>
        <td>{money(row.gross)}<small>原表 {row.reportedGross}</small></td>
        <td>{row.reportedMargin}</td><td>{percent(row.grossMargin)}</td><td>{percent(row.roi)}</td><td>待费用补齐</td></tr>)}</tbody>
    </table></div>
    {!records.length && <Empty title="未找到匹配记录" />}
    <div className="table-scroll"><table><thead><tr><th>汇总来源</th><th>收入</th><th>成本</th><th>原毛利率</th><th>核对说明</th></tr></thead>
      <tbody>{financeSummaries.map(row => <tr key={row.group}><td>{row.group} 组 · 第 {row.page} 页 · {row.label}</td>
        <td>{money(row.income)}</td><td>{money(row.cost)}</td><td>{row.margin}</td><td>{row.interpretation}</td></tr>)}</tbody>
    </table></div>
  </Dialog>;
}
