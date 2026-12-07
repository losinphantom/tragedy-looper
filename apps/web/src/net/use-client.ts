import { createContext, useContext, useSyncExternalStore } from 'react';
import type { ClientState, GameClient } from './game-client';

export const ClientContext = createContext<GameClient | null>(null);

export function useClient(): GameClient {
  const client = useContext(ClientContext);
  if (!client) throw new Error('缺少 GameClient 上下文');
  return client;
}

export function useClientState(): ClientState {
  const client = useClient();
  return useSyncExternalStore(client.subscribe, client.getState, client.getState);
}
