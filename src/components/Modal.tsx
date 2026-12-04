import React, { ReactNode, useEffect, useRef } from "react";

interface ModalProps {
  modal_id: string;
  modalTitle: string;
  showModal: boolean;
  setShowModal: (showModal: boolean) => void;
  children: ReactNode;
  actionButton?: ReactNode;
}

const Modal: React.FC<ModalProps> = ({
  modal_id,
  modalTitle,
  showModal,
  setShowModal,
  children,
  actionButton
}) => {
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!showModal) return;
    const opener = document.activeElement;
    const root = dialog.current;
    const first = root?.querySelector<HTMLElement>(
      'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    );
    first?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [showModal]);
  if (!showModal) return null;
  return (
    <div>
      {/* Modal */}
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 text-black p-4"
        ref={dialog}
        id={modal_id}
        role="dialog"
        aria-modal="true"
        aria-label={modalTitle}
        onKeyDown={event => {
          if (event.key === "Escape") {
            event.preventDefault();
            setShowModal(false);
          } else if (event.key === "Tab") {
            const items = Array.from(dialog.current?.querySelectorAll<HTMLElement>(
              'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
            ) ?? []).filter(item => item.getClientRects().length > 0);
            if (!items.length) { event.preventDefault(); return; }
            const first = items[0], last = items[items.length - 1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
          }
        }}
      >
        <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white p-6 rounded-xl shadow-xl">
          <h1 className="text-xl font-bold mb-4">{modalTitle}</h1>
          <div className="mb-6">{children}</div>
          <div className="flex justify-end">
            <div className="flex gap-x-2">
                {actionButton}
              <button
                className="bg-blue-500 hover:bg-blue-600 text-white py-2 px-4 rounded"
                onClick={() => setShowModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Modal;
