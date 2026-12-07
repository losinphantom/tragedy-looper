import { useClient, useClientState } from '../../net/use-client';

export function Toasts() {
  const client = useClient();
  const { toasts } = useClientState();
  if (toasts.length === 0) return null;
  return (
    <div className="tl-toasts" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <button
          key={toast.id}
          type="button"
          className={`tl-toast tl-toast-${toast.tone}`}
          onClick={() => client.dismissToast(toast.id)}
        >
          {toast.text}
        </button>
      ))}
    </div>
  );
}
