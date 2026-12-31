import { useLayoutEffect, useRef, type ReactNode } from "react";

// The browser's own modal dialog: Escape closes it, Tab stays inside it, and
// closing returns the focus to the control that opened it.
export default function SiteDialog({
  className,
  labelledBy,
  onClose,
  children,
}: {
  className: string;
  labelledBy: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  // Closed while it is still in the document, or the focus has nowhere to return from.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={`site-dialog ${className}`}
      aria-labelledby={labelledBy}
      onClose={() => { if (!ref.current?.open) onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="site-dialog__body">
        <button className="site-dialog__close" type="button" aria-label="Close" onClick={onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </button>
        {children}
      </div>
    </dialog>
  );
}
