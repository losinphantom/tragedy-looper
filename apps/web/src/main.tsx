import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { GameClient } from './net/game-client';
import './styles.css';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('找不到根节点 #root');
}

// 客户端单例置于 React 之外，避免 StrictMode 双重挂载导致重复建连
const client = new GameClient();
client.resumeFromStorage();

createRoot(rootEl).render(
  <StrictMode>
    <App client={client} />
  </StrictMode>,
);
