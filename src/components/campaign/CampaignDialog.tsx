import { useEffect, useRef, type ReactNode } from 'react';
import { FaTimes } from 'react-icons/fa';
import { GameButton } from '@/components/game/GameUI';

export default function CampaignDialog({ title, onClose, children, className = '', status }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  status?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element || element.open) return;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  useEffect(() => { dialog.current?.querySelector<HTMLButtonElement>('header button')?.focus(); }, [title]);

  return <dialog ref={dialog} className={'campaign-pokemon-dialog campaign-context-dialog ' + className} aria-labelledby="campaign-dialog-title"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><h2 id="campaign-dialog-title">{title}</h2>{status}<GameButton variant="secondary" aria-label="Close dialog" onClick={onClose} autoFocus><FaTimes aria-hidden="true" /></GameButton></header>
    {children}
  </dialog>;
}
