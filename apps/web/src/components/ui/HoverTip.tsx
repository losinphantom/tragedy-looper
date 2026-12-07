import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * 暗夜悬浮规则提示：替代延迟长、内容截断的原生 title。
 * 悬停 / 键盘聚焦 120ms 后显示，自动避让视口边缘；提示本身不拦截指针。
 */
export function HoverTip({ content, children, width = 300, className = '' }: {
  readonly content: () => ReactNode;
  readonly children: ReactNode;
  readonly width?: number;
  readonly className?: string;
}) {
  const [rect, setRect] = useState<DOMRect>();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const anchor = useRef<HTMLSpanElement>(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const show = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setRect(anchor.current?.getBoundingClientRect()), 120);
  };
  const hide = () => {
    clearTimeout(timer.current);
    setRect(undefined);
  };

  let style: { left: number; top?: number; bottom?: number; width: number } | undefined;
  if (rect) {
    const left = Math.min(window.innerWidth - width - 10, Math.max(10, rect.left + rect.width / 2 - width / 2));
    const below = rect.bottom + 8;
    style = below < window.innerHeight * 0.62
      ? { left, top: below, width }
      : { left, bottom: window.innerHeight - rect.top + 8, width };
  }

  return (
    <span
      ref={anchor}
      className={`tl-tip-anchor ${className}`}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onClick={hide}
    >
      {children}
      {style && createPortal(<div className="tl-tip" role="tooltip" style={style}>{content()}</div>, document.body)}
    </span>
  );
}
