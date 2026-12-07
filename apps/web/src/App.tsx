import { Lobby } from './components/lobby/Lobby';
import { WaitingRoom } from './components/lobby/WaitingRoom';
import { Table } from './components/table/Table';
import { Toasts } from './components/ui/Toasts';
import type { GameClient } from './net/game-client';
import { ClientContext, useClient, useClientState } from './net/use-client';

export function App({ client }: { readonly client: GameClient }) {
  return (
    <ClientContext.Provider value={client}>
      <Screen />
      <Toasts />
    </ClientContext.Provider>
  );
}

function Screen() {
  const state = useClientState();
  if (state.status === 'replaced') return <ReplacedNotice />;
  if (!state.session) return <Lobby />;
  if (!state.room?.started || !state.snapshot) return <WaitingRoom />;
  return <Table />;
}

function ReplacedNotice() {
  const client = useClient();
  return (
    <div className="tl-fullscreen-notice">
      <div className="tl-notice-card">
        <span className="tl-kicker">SESSION REPLACED</span>
        <h1>本座位已在其他窗口接管</h1>
        <p>同一席位同时只能保持一个连接。你可以在此窗口重新接管，或返回大厅。</p>
        <div className="tl-row-gap">
          <button type="button" className="tl-btn tl-btn-primary" onClick={() => client.retryNow()}>在此窗口重新接管</button>
          <button type="button" className="tl-btn" onClick={() => client.disconnectLocal()}>返回大厅</button>
        </div>
      </div>
    </div>
  );
}
