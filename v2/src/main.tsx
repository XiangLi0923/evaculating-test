import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Overview } from '../../src/analytics.tsx';
import { AuctionAnalytics } from './analytics.tsx';
import { DataManagement, unresolved } from './data-view.tsx';
import { Decision, makeCalculation } from '../../src/decision.tsx';
import { clockTime } from '../../src/format.ts';
import { Inventory, InventoryForm } from '../../src/inventory.tsx';
import { inputNumber } from '../../src/math.ts';
import { blankBid, emptyWorkspace, exampleBid, skuKey, type BidCalculation, type BidInput, type InventoryItem, type Workspace } from '../../src/model.ts';
import { SampleDialog, type Commit } from './samples.tsx';
import { readLocal, STORAGE_KEY, writeLocal } from '../../src/storage.ts';
import { Dialog, Pill, SaveError } from '../../src/ui.tsx';
import '../../src/style.css';
import { demoWorkspace } from './demo-workspace.ts';

const pages = [
  { id: 'overview', label: '经营总览', icon: '▦' },
  { id: 'decision', label: '竞拍决策', icon: '◈' },
  { id: 'auctions', label: '场次分析', icon: '▥' },
  { id: 'inventory', label: '库存台账', icon: '▤' },
  { id: 'data', label: '数据管理', icon: '◇' },
] as const;
type Page = typeof pages[number]['id'];
type EditInventory = { row?: InventoryItem; transfer?: BidCalculation };

function pageFromHash(): Page {
  return pages.find(page => '#' + page.id === location.hash)?.id ?? 'decision';
}

function start() {
  try {
    if (localStorage.getItem(STORAGE_KEY) === null) writeLocal(demoWorkspace());
    return { state: readLocal(), error: '' };
  }
  catch (error) { return { state: emptyWorkspace(), error: error instanceof Error ? error.message : '无法读取本地记录。' }; }
}

function App() {
  const [initial] = useState(start);
  const [state, setState] = useState(initial.state);
  const [page, setPage] = useState<Page>(pageFromHash);
  const [samples, setSamples] = useState(false);
  const [itemEdit, setItemEdit] = useState<EditInventory | null>(null);
  const [sku, setSku] = useState<string | null>(null);
  const [replacement, setReplacement] = useState<{ title: string; draft: BidInput } | null>(null);
  const [error, setError] = useState(initial.error);
  const [toast, setToast] = useState('');
  const toastTimer = useRef<number>(0);
  const content = useRef<HTMLElement>(null);

  const notify = useCallback((message: string) => {
    clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = window.setTimeout(() => setToast(''), 2500);
  }, []);

  const commit: Commit = useCallback(async (mutate, message) => {
    const save = () => {
      const next = mutate(readLocal());
      writeLocal(next);
      setState(next);
    };
    try {
      if (navigator.locks) await navigator.locks.request(STORAGE_KEY, save);
      else save();
      setError('');
      if (message) notify(message);
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '本地保存失败。');
      return false;
    }
  }, [notify]);

  useEffect(() => {
    const hash = () => { setPage(pageFromHash()); content.current?.scrollTo(0, 0); };
    const refresh = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      try { setState(readLocal()); setError(''); }
      catch (failure) { setError(failure instanceof Error ? failure.message : '无法读取本地记录。'); }
    };
    window.addEventListener('hashchange', hash);
    window.addEventListener('storage', refresh);
    return () => {
      clearTimeout(toastTimer.current);
      window.removeEventListener('hashchange', hash);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const go = (destination: Page) => {
    setPage(destination);
    location.hash = destination;
    content.current?.scrollTo(0, 0);
  };

  const change = (patch: Partial<BidInput>) => {
    void commit(current => {
      const draft = { ...current.draft, ...patch };
      const changedManual = current.draft.manual !== draft.manual;
      const changedValue = draft.manual && current.draft.expected !== draft.expected && inputNumber(draft.expected) !== null;
      const changedNote = draft.manual && current.draft.manualNote !== draft.manualNote;
      const overrides = changedManual || changedValue
        ? [...current.overrides, { id: crypto.randomUUID(), time: new Date().toISOString(),
          active: draft.manual, expected: draft.expected, note: draft.manualNote }]
        : changedNote && current.overrides.length
          ? current.overrides.map((event, i) => i === current.overrides.length - 1 ? { ...event, note: draft.manualNote } : event)
          : current.overrides;
      return { ...current, draft, overrides };
    });
  };

  const reset = (draft: BidInput, title: string) => {
    const old = state.draft;
    const hasProgress = JSON.stringify(old) !== JSON.stringify(blankBid());
    if (hasProgress) setReplacement({ title, draft });
    else void commit(s => ({ ...s, draft, overrides: [] })).then(ok => { if (ok) go('decision'); });
  };

  const save = () => void commit(current => ({
    ...current, calculations: [...current.calculations, makeCalculation(current)],
  }), '测算记录已保存');

  const canTransfer = () => {
    try {
      const transfer = makeCalculation(readLocal());
      if (transfer.input.demo || transfer.result.max < 0) return;
      const row = state.inventory.find(item => skuKey(item.sku) === skuKey(transfer.input.sku));
      setItemEdit({ transfer, row });
    } catch (failure) { setError(failure instanceof Error ? failure.message : '无法带入测算。'); }
  };

  const load = (record: BidCalculation) => {
    void commit(current => {
      const comparables = [...current.comparables];
      const sampleIds = record.comparables.map(sample => {
        const existing = comparables.find(candidate => candidate.id === sample.id);
        if (!existing) { comparables.push(sample); return sample.id; }
        if (JSON.stringify(existing) === JSON.stringify(sample)) return sample.id;
        const id = crypto.randomUUID();
        comparables.push({ ...sample, id });
        return id;
      });
      return { ...current, comparables, overrides: record.overrides, draft: { ...record.input, sampleIds } };
    }, '已载入保存的测算参数');
  };

  const navigation = pages.find(item => item.id === page)!;
  const pending = unresolved(state);
  return <SaveError.Provider value={error}><div className="shell">
    <aside className="sidebar">
      <a href="#decision" className="brand" onClick={e => { e.preventDefault(); go('decision'); }}>
        <span className="brand-mark" aria-hidden="true"><i /></span><span><strong>神秘藏宝阁</strong><small>公开演示 · 示例数据</small></span>
      </a>
      <nav aria-label="主要导航">{pages.map(item => <a key={item.id} href={'#' + item.id}
        aria-current={page === item.id ? 'page' : undefined} className={page === item.id ? 'active' : ''} aria-label={item.label}
        onClick={e => { e.preventDefault(); go(item.id); }}>
        <span className="nav-icon" aria-hidden="true">{item.icon}</span><span>{item.label}</span>
      </a>)}</nav>
      <div className="sidebar-bottom">
        <div className="storage-status"><span className={'status-dot' + (error ? ' error-dot' : '')} />{error ? '请核对本地存储提示' : '已启用本地存储'}</div>
        <small>最近备份 · {clockTime(state.lastBackup)}</small>
        <span className="system-version">V2.0 <span>公开演示版</span></span>
      </div>
    </aside>
    <div className="main">
      <header className="topbar">
        <div className="breadcrumb"><span>公开演示</span><span aria-hidden="true">/</span><strong>{navigation.label}</strong>
          {page === 'decision' && state.draft.name && <><span aria-hidden="true">/</span><span className="crumb-item">{state.draft.name}</span></>}</div>
        <div className="actions">
          {pending > 0 && <button className="pill-button" onClick={() => go('data')}><Pill tone="warn">{pending} 项数据待核对</Pill></button>}
          <button className="button header-new" onClick={() => reset(blankBid(), '新建估值测算')}>＋ 新建估值测算</button>
        </div>
      </header>
      <main ref={content} className={'workspace page-' + page}>
        <div className="workspace-inner">
          {page === 'decision' && <Decision state={state} change={change} onSave={save} onTransfer={canTransfer}
            onSamples={() => setSamples(true)} onExample={() => reset(exampleBid(), '载入验收算例')} onLoad={load} />}
          {page === 'overview' && <Overview state={state} pending={pending} showAuctions={() => go('auctions')}
            showData={() => go('data')} showInventory={() => go('inventory')} />}
          {page === 'auctions' && <AuctionAnalytics />}
          {page === 'inventory' && <Inventory state={state} onNew={() => setItemEdit({})}
            openSku={sku} setSku={setSku} onEdit={row => { setSku(null); setItemEdit({ row }); }} commit={commit} />}
          {page === 'data' && <DataManagement state={state} commit={commit} notify={notify} />}
        </div>
      </main>
    </div>
    {samples && <SampleDialog state={state} commit={commit} close={() => setSamples(false)} />}
    {itemEdit && <InventoryForm row={itemEdit.row} transfer={itemEdit.transfer} state={state}
      close={() => setItemEdit(null)} commit={commit} after={saved => { setItemEdit(null); setSku(saved); go('inventory'); }} />}
    {replacement && <Dialog title={replacement.title} onClose={() => setReplacement(null)}>
      <p>当前草稿将被替换。需要保留本次输入时，请先返回并保存测算。</p>
      <div className="dialog-actions"><button className="button" onClick={() => setReplacement(null)}>返回</button>
        <button className="button primary" onClick={() => {
          const draft = replacement.draft;
          void commit(s => ({ ...s, draft, overrides: [] })).then(ok => {
            if (ok) { setReplacement(null); go('decision'); }
          });
        }}>确认替换草稿</button></div>
    </Dialog>}
    {error && <div className="toast toast-error" role="alert">
      <span>{error}</span><button className="icon-button" aria-label="关闭提示" onClick={() => setError('')}>×</button>
    </div>}
    {toast && <div className="toast" role="status"><span className="status-dot" />{toast}</div>}
  </div></SaveError.Provider>;
}

createRoot(document.getElementById('root')!).render(<App />);
