import { ASSET_MANIFEST } from '@tragedy-looper/content';
import { LOCATIONS } from '@tragedy-looper/shared';
import { PROTOCOL_VERSION } from '@tragedy-looper/protocol';

/** Phase 0 暗夜 2×2 悬疑牌桌基础壳（仅做架构定盘预览，正式玩法 UI 将于 Phase 2 落地） */
export function App() {
  return (
    <div className="tl-shell">
      <header className="tl-databar">
        <div className="tl-brand">
          <span className="tl-brand-mark">TL</span>
          <strong>惨剧轮回 · TRAGEDY LOOPER</strong>
        </div>
        <div className="tl-status-pills">
          <span className="tl-pill">Loop 1 / 3</span>
          <span className="tl-pill">Day 1 / 4</span>
          <span className="tl-pill tl-pill-accent">Auto / Manual 同核双模</span>
          <span className="tl-pill">素材 {ASSET_MANIFEST.stats.totalAssets} WebP</span>
          <span className="tl-pill">Protocol v{PROTOCOL_VERSION}</span>
        </div>
      </header>

      <main className="tl-workspace">
        <section className="tl-board-grid" aria-label="2x2 地点棋盘">
          {LOCATIONS.map((loc) => (
            <article key={loc.id} className="tl-location-cell">
              <div className="tl-location-header">
                <span className="tl-location-name">{loc.nameZh}</span>
                <span className="tl-location-en">{loc.nameEn}</span>
                <span className="tl-intrigue-badge">阴谋 0</span>
              </div>
              <div className="tl-location-body">
                坐标 ({loc.coord.col}, {loc.coord.row}) · 人物与暗置牌槽位（Phase 2 接入）
              </div>
            </article>
          ))}
        </section>

        <aside className="tl-drawer" aria-label="推理与剧作家抽屉">
          <h2>档案抽屉（Phase 2 接入）</h2>
          <p>主角默认展开跨轮回推理笔记矩阵；剧作家默认展开机密剧本与防剧透播报台。</p>
        </aside>
      </main>

      <footer className="tl-handbar">
        <span>私密手牌区（支持 2 / 3 / 4 人统一 1 剧作家 + 3 主角牌组模型）</span>
      </footer>
    </div>
  );
}
