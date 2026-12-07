import { useEffect, useState } from 'react';
import type { PublicScriptInfo } from '@tragedy-looper/protocol';

let cache: Promise<readonly PublicScriptInfo[]> | undefined;

/** 公开剧本信息一律经 GET /api/scripts 获取，前端不内置剧本真值目录 */
export function loadPublicScripts(): Promise<readonly PublicScriptInfo[]> {
  cache ??= fetch('/api/scripts')
    .then((res) => (res.ok ? (res.json() as Promise<PublicScriptInfo[]>) : []))
    .catch(() => {
      cache = undefined;
      return [];
    });
  return cache;
}

export function useScriptInfo(scriptId: string | undefined): PublicScriptInfo | undefined {
  const [info, setInfo] = useState<PublicScriptInfo>();
  useEffect(() => {
    let alive = true;
    if (!scriptId) return undefined;
    void loadPublicScripts().then((list) => {
      if (alive) setInfo(list.find((item) => item.id === scriptId));
    });
    return () => {
      alive = false;
    };
  }, [scriptId]);
  return info;
}
