import { useEffect, useState } from 'react';
import { countMarks } from '../../lib/notes';
import { useTable } from '../table/table-context';
import { MastermindConsole } from './MastermindConsole';
import { NotesPanel } from './NotesPanel';
import { PublicScriptPanel } from './PublicScriptPanel';
import { RuleSheetPanel } from '../rules/RuleSheet';
import { Timeline } from './Timeline';

type TabId = 'notes' | 'console' | 'rules' | 'timeline' | 'script';

const TAB_LABEL: Record<TabId, string> = {
  notes: '推理笔记',
  console: '机密剧本',
  rules: '规则表',
  timeline: '时间轴',
  script: '公开剧本',
};

export function Drawer({ open, onToggle }: { readonly open: boolean; readonly onToggle: () => void }) {
  const { view, sharedNotes } = useTable();
  const tabs: readonly TabId[] = view.viewerSeat === 'mastermind'
    ? ['console', 'rules', 'timeline', 'script']
    : view.viewerSeat === 'spectator'
      ? ['timeline', 'rules', 'script']
      : ['notes', 'rules', 'timeline', 'script'];
  const [tab, setTab] = useState<TabId>(tabs[0]!);
  useEffect(() => {
    if (!tabs.includes(tab)) setTab(tabs[0]!);
  }, [tabs, tab]);
  const marks = sharedNotes ? countMarks(sharedNotes) : undefined;
  const logCount = view.auditLog.length;

  return (
    <aside className={`tl-drawer ${open ? 'is-open' : 'is-collapsed'}`} aria-label="档案抽屉">
      <nav className="tl-drawer-tabs" role="tablist">
        <button type="button" className="tl-drawer-toggle" onClick={onToggle} title={open ? '收起抽屉' : '展开抽屉'} aria-expanded={open}>
          {open ? '›' : '‹'}
        </button>
        {tabs.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`tl-drawer-tab tab-${id} ${tab === id ? 'is-active' : ''}`}
            onClick={() => {
              setTab(id);
              if (!open) onToggle();
            }}
          >
            {TAB_LABEL[id]}
            {id === 'notes' && marks && marks.confirmed > 0 && <small>{marks.confirmed}</small>}
            {id === 'timeline' && <small>{logCount}</small>}
          </button>
        ))}
      </nav>
      {open && (
        <div className="tl-drawer-body">
          {tab === 'notes' && <NotesPanel />}
          {tab === 'console' && <MastermindConsole />}
          {tab === 'rules' && <RuleSheetPanel />}
          {tab === 'timeline' && <Timeline />}
          {tab === 'script' && <PublicScriptPanel />}
        </div>
      )}
    </aside>
  );
}
