import { useEffect, useId, useRef, type ReactNode } from 'react';
import { FaTimes } from 'react-icons/fa';
import { GameButton } from '@/components/game/GameUI';

export default function CampaignDialog({ title, onClose, children, className = '', status }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  status?: ReactNode;
}) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element || element.open) return;
    const opener = document.activeElement;
    element.showModal();
    return () => {
      if (element.open) element.close();
      requestAnimationFrame(() => {
        if (opener instanceof HTMLElement && opener.isConnected && document.activeElement === document.body)
          opener.focus({ preventScroll: true });
      });
    };
  }, []);

  useEffect(() => { dialog.current?.querySelector<HTMLButtonElement>('header button')?.focus(); }, [title]);

  return <dialog ref={dialog} className={'campaign-pokemon-dialog campaign-context-dialog ' + className} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><h2 id={titleId}>{title}</h2>{status}<GameButton variant="secondary" aria-label="Close dialog" onClick={onClose}><FaTimes aria-hidden="true" /></GameButton></header>
    {children}
  </dialog>;
}
