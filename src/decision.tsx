import { useState } from 'react';
import { FORMULA_VERSION, PLATFORMS, type BidCalculation, type BidInput, type Workspace } from './model.ts';
import { inputNumber, quote, selectedSamples } from './math.ts';
import { clockTime, decimal, money, percent } from './format.ts';
import { Card, Dialog, Empty, Field, Group, MoneyMetric, Pill, SectionHead, Sensitivity, Toggle } from './ui.tsx';

type UpdateDraft = (patch: Partial<BidInput>) => void;

export function makeCalculation(state: Workspace): BidCalculation {
  const { draft, comparables } = state;
  const value = quote(draft, comparables);
  if (!value.result || value.expected === null) throw new Error('请先补齐测算参数。');
  const result = value.result;
  return {
    id: crypto.randomUUID(), time: new Date().toISOString(), formula: FORMULA_VERSION,
    input: structuredClone(draft), comparables: selectedSamples(draft, comparables), overrides: structuredClone(state.overrides),
    result: {
      reference: value.reference, expected: value.expected, max: result.max, rawMax: result.rawMax,
      profit: result.suggested?.profit ?? null, roi: result.suggested?.roi ?? null, next: result.next,
    },
  };
}

export function Decision({ state, change, onSave, onTransfer, onSamples, onExample, onLoad }: {
  state: Workspace; change: UpdateDraft; onSave: () => void; onTransfer: () => void;
  onSamples: () => void; onExample: () => void; onLoad: (record: BidCalculation) => void;
}) {
  const [viewHistory, setViewHistory] = useState(false);
  const draft = state.draft;
  const { result, needs, sampleCount, sampleMedian, reference, expected } = quote(draft, state.comparables);
  const step = inputNumber(draft.step);
  const base = result && result.status !== 'infeasible' ? result.max : null;
  const interval = step ?? Math.max(1, Math.round((base ?? 0) * .08));
  const points = base === null || !result ? [] : Array.from({ length: 9 }, (_, i) => {
    const price = base + (i - 4) * interval;
    return { price, profit: result.atPrice(price).profit };
  }).filter(point => point.price >= 0);
  const limit = result?.suggested;
  const status = result?.status ?? 'pending';
  const tone = status === 'safe' ? 'safe' : status === 'over' || status === 'infeasible' ? 'danger' : 'neutral';
  const statusText = {
    pending: '参数未齐', ready: '已算出上限', safe: '预算范围内 · 可继续参与',
    over: '超出预算 · 停止追价', infeasible: '当前条件下不具备采购可行性',
  }[status];

  const field = (key: keyof BidInput, label: string, unit?: string, opts: {
    zero?: boolean; max?: number; places?: number; placeholder?: string; disabled?: boolean;
  } = {}) => {
    const value = String(draft[key]);
    return <Field label={label} value={value} onChange={next => change({ [key]: next })}
      unit={unit} placeholder={opts.placeholder} confirmZero={opts.zero} disabled={opts.disabled}
      invalid={Boolean(unit && value.trim() && inputNumber(value, opts.max, opts.places) === null)} />;
  };
  return <>
    <div className="page-title decision-title">
      <div><h1>采购竞拍决策</h1><p>从预期售价和目标收益，反推采购的出价上限。</p></div>
      <div className="actions">
        <button className="button" onClick={() => setViewHistory(true)}>测算记录 <span className="button-count">{state.calculations.length}</span></button>
        <button className="button" onClick={onExample}>载入验收算例</button>
      </div>
    </div>
    {draft.demo && <div className="notice demo-notice"><Pill tone="demo">测试数据</Pill> 当前草稿是交接文件中的验收算例。新建测算后可录入真实交易。</div>}
    <div className="decision-grid">
      <Card className="parameters">
        <SectionHead title="测算参数"><span className="muted">金额单位 CNY</span></SectionHead>
        <div onKeyDown={event => {
          if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement) || !event.target.hasAttribute('data-advance')) return;
          const inputs = [...event.currentTarget.querySelectorAll<HTMLInputElement>('[data-advance]:enabled')].filter(node => node.offsetParent !== null);
          const next = inputs[inputs.indexOf(event.target) + 1];
          if (next) { event.preventDefault(); next.focus(); }
        }}>
          <Group title="藏品与渠道">
            {field('name', '藏品名称', undefined, { placeholder: '输入本次测算对象' })}
            <div className="field">
              <label htmlFor="bid-sku">藏品编号（SKU）</label>
              <input id="bid-sku" value={draft.sku} onChange={e => change({ sku: e.target.value })} placeholder="选填，可关联台账" list="skus" data-advance="" maxLength={80} />
              <datalist id="skus">{state.inventory.map(row => <option key={row.sku} value={row.sku}>{row.name}</option>)}</datalist>
            </div>
            <div className="field">
              <span className="field-label">目标销售渠道</span>
              <div className="segments" aria-label="目标销售渠道">{PLATFORMS.slice(0, 2).map(platform =>
                <button key={platform} className={draft.platform === platform ? 'selected' : ''} type="button"
                  aria-pressed={draft.platform === platform} onClick={() => change({ platform })}>{platform}</button>)}</div>
            </div>
          </Group>
          <Group title="市场估值">
            <div className="field"><span className="field-label">可比成交样本</span>
              <button className="button align-start" onClick={onSamples}>管理可比记录 <span className="button-count">{sampleCount} / 3</span></button>
            </div>
            <div className="field read-field"><span>样本中位数</span><strong>{money(sampleMedian)}</strong></div>
            {sampleCount < 3 && <p className="hint warn-text">样本不足 3 条。可填写人工市场参考价，或直接填写保守预期售价。</p>}
            {field('reference', '人工市场参考价', '¥', { placeholder: sampleMedian === null ? '选填，记录人工估值' : '选填，优先于样本中位数' })}
            {field('discount', '保守折价率', '%', { max: 100, places: 4, disabled: draft.manual })}
            <div className="field read-field"><span>采用的市场参考价</span><strong>{money(reference)}</strong></div>
            <Toggle label="手动填写保守预期售价" checked={draft.manual} onChange={manual => change({ manual })} />
            {draft.manual ? <>
              {field('expected', '保守预期售价', '¥', { placeholder: '填写预计可实现的售价' })}
              {field('manualNote', '手动估值备注', undefined, { placeholder: '选填，随测算留痕' })}
            </> : <div className="field read-field"><span>保守预期售价</span><strong>{money(expected)}</strong></div>}
          </Group>
          <Group title="成本与费率">
            {field('sellRate', '销售费率', '%', { zero: true, max: 100, places: 4 })}
            {field('sellFixed', '销售固定成本', '¥', { zero: true })}
            {field('reserve', '风险准备金', '¥', { zero: true })}
            <div className="field-divider" />
            {field('buyRate', '采购附加费率', '%', { zero: true, max: 10_000, places: 4 })}
            {field('buyFixed', '采购固定成本', '¥', { zero: true })}
          </Group>
          <Group title="目标与加价单位">
            <div className="goal-row"><Toggle label="最低目标净利润" checked={draft.profitEnabled} onChange={profitEnabled => change({ profitEnabled })} />
              {field('profit', '最低目标净利润金额', '¥', { disabled: !draft.profitEnabled })}</div>
            <div className="goal-row"><Toggle label="目标投资回报率" checked={draft.roiEnabled} onChange={roiEnabled => change({ roiEnabled })} />
              {field('roi', '目标投资回报率数值', '%', { max: 10_000, places: 4, disabled: !draft.roiEnabled })}</div>
            {field('step', '竞价加价单位', '¥', { placeholder: '选填，按步长向下取整' })}
          </Group>
        </div>
      </Card>
      <div className="results-column">
        <div className="results-scroll">
        <Card className={'bid-hero hero-' + tone}>
          <div className="hero-head"><h2>最高可接受落槌价</h2><span className="formula">公式 v{FORMULA_VERSION}</span></div>
          <div className="bid-amount" aria-live="polite">{result ? money(result.max) : '—'}</div>
          <div className="hero-detail">
            {result
              ? <span>计算上限 ¥{decimal(result.rawMax, 6).replace(/0+$/, '').replace(/\.$/, '')} <span className="bullet">·</span> {step ? '按 ' + money(step) + ' 向下取整' : '出价精确到分'} <span className="bullet">·</span> {result.constraint}约束</span>
              : <span>填齐售价、费用与收益目标，实时计算上限。</span>}
          </div>
          <div className="hero-status" aria-live="polite"><Pill tone={tone}>{statusText}</Pill>
            {draft.manual && <Pill tone="neutral">手动售价</Pill>}
            {result?.currentOver && result.status !== 'infeasible' && <Pill tone="danger">当前出价已超上限</Pill>}
          </div>
          {!result && <p className="hero-message">待补齐：{needs.join('、')}</p>}
          {result && result.next !== null && result.nextEstimate && result.status !== 'infeasible' &&
            <p className="hero-message">下一次出价 <strong>{money(result.next)}</strong>，预计净利润 <strong>{money(result.nextEstimate.profit)}</strong>，
              投资回报率 <strong>{percent(result.nextEstimate.roi)}</strong>。</p>}
          {result && status === 'ready' && (draft.current || draft.increment) &&
            <p className="hero-message">填写有效的当前出价和大于 0 的加价幅度，可判断下一次出价。</p>}
          <div className="hero-inputs">
            {field('current', '当前平台最高价', '¥', { placeholder: '手动输入' })}
            {field('increment', '下一次加价幅度', '¥', { placeholder: step ? '默认 ' + money(step) : '手动输入' })}
          </div>
        </Card>
        <div className="metrics-grid">
          <MoneyMetric label="预计销售净收入" value={result?.net} note={expected == null ? '待填写预计售价与费用' : '保守售价 ' + money(expected)} />
          <MoneyMetric label="最高采购总成本" value={limit?.total} note={limit ? '采购附加成本 ' + money(limit.extras) : '包含落槌价与采购附加费用'} />
          <MoneyMetric label="预计净利润" value={limit?.profit} tone={limit ? 'green-number' : ''} note="按系统可出价上限测算" />
          <div className="metric"><span>预计投资回报率</span><strong>{percent(limit?.roi)}</strong><small>预计净利润 ÷ 采购总成本</small></div>
        </div>
        <Card className="chart-card">
          <SectionHead title="利润敏感度"><span className="muted">落槌价 × 预计净利润</span></SectionHead>
          <Sensitivity points={points} threshold={draft.profitEnabled ? inputNumber(draft.profit) : null} />
        </Card>
        </div>
        <div className="action-bottom">
          <button className="button" disabled={!result} onClick={onSave}>保存本次测算</button>
          <button className="button primary" disabled={!result || result.status === 'infeasible' || draft.demo} onClick={onTransfer}>采纳并转入采购建仓 <span aria-hidden="true">→</span></button>
        </div>
      </div>
    </div>
    {viewHistory && <Dialog title="历史测算记录" onClose={() => setViewHistory(false)} drawer>
      {state.calculations.length ? <div className="history-list">{[...state.calculations].reverse().map(record =>
        <article key={record.id} className="mini-card">
          <div className="spread"><strong>{record.input.name || '未命名藏品'}</strong>{record.input.demo && <Pill tone="demo">测试数据</Pill>}</div>
          <p>{clockTime(record.time)} · 公式 v{record.formula}{record.input.sku ? ' · ' + record.input.sku : ''}</p>
          <div className="spread"><span>上限 <strong>{money(record.result.max)}</strong></span>
            <button className="button" onClick={() => { onLoad(record); setViewHistory(false); }}>载入参数</button></div>
          {!!record.overrides.length && <details className="mini-detail"><summary>手动估值修改（{record.overrides.length}）</summary>
            <ul>{record.overrides.map(change => <li key={change.id}>{clockTime(change.time)} · {change.active ? change.expected || '待填' : '取消手动售价'} {change.note}</li>)}</ul>
          </details>}
        </article>)}</div> : <Empty title="暂无已保存的测算" note="计算结果生成后，可保存当前参数和公式版本。" />}
    </Dialog>}
  </>;
}
