import { useState, useEffect, useRef } from 'react';
import { FaCog } from 'react-icons/fa';
import styles from './RPGActivityPanel.module.css';

export type ActivityMessage = {
  /** The type of message – determines which tab it appears in */
  type: 'chat' | 'system' | 'adventure';
  /** The message body – plain text */
  content: string;
  /** Optional timestamp for display */
  timestamp?: string;
};

export interface RPGActivityPanelProps {
  /** All messages that should be displayed in the panel */
  messages: ActivityMessage[];
  /** Optional title for the panel header */
  title?: string;
}

/**
 * A reusable RPG activity panel that shows chat, system and adventure messages.
 *
 * Features:
 * - Three tabs (Chat, System, Adventure)
 * - Expand / collapse button
 * - Scrollable message history
 * - Semi‑transparent dark RPG styling
 * - Responsive bottom‑left positioning
 * - Empty state when no messages exist
 */
export default function RPGActivityPanel({
  messages,
  title = 'Activity',
}: RPGActivityPanelProps) {
  const [activeTab, setActiveTab] = useState<'chat' | 'system' | 'adventure'>('chat');
  const [collapsed, setCollapsed] = useState(false);
  const [opacity, setOpacity] = useState(70);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const historyRef = useRef<HTMLDivElement>(null);
  const [preferenceLoaded, setPreferenceLoaded] = useState(false);

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    const stored = localStorage.getItem('rpg-activity-opacity');
    if (stored !== null) {
      const saved = Number(stored);
      if (Number.isFinite(saved) && saved >= 10 && saved <= 100) setOpacity(saved);
    }
    setPreferenceLoaded(true);
  }, []);

  useEffect(() => {
    if (preferenceLoaded) localStorage.setItem('rpg-activity-opacity', String(opacity));
  }, [opacity, preferenceLoaded]);

  useEffect(() => {
    if (historyRef.current) {
      historyRef.current.scrollTop = historyRef.current.scrollHeight;
    }
  }, [messages, activeTab]);

  const filtered = messages.filter((m) => m.type === activeTab);

  // Map tab names to CSS class names for message styling
  const typeClassMap: Record<string, string> = {
    chat: styles.chat,
    system: styles.system,
    adventure: styles.adventure,
  };

  return (
    <aside className={styles.panel} style={{'--panel-opacity':opacity/100} as React.CSSProperties} aria-label="RPG activity panel" onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()} onKeyDown={event => { if (/^(ArrowUp|ArrowDown|ArrowLeft|ArrowRight|w|a|s|d|e)$/i.test(event.key)) { event.preventDefault(); event.stopPropagation(); } }}>
      <div className={styles.header}>
        <h3 className={styles.title}>{title}</h3>
        <button className={styles.settingsToggle} aria-label="Activity panel settings" aria-expanded={settingsOpen} onClick={() => setSettingsOpen(open => !open)}><FaCog /></button>
        <button
          className={styles.toggle}
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand activity panel' : 'Collapse activity panel'}
        >
          {collapsed ? '▾' : '▴'}
        </button>
      </div>

      {settingsOpen && <label className={styles.settings}>Opacity <input aria-label="Activity panel opacity" type="range" min="10" max="100" value={opacity} onChange={event => setOpacity(Number(event.target.value))} /><span>{opacity}%</span></label>}

      {!collapsed && (
        <>
          <div className={styles.tabs} role="tablist">
            {(['chat', 'system', 'adventure'] as const).map((tab) => (
              <button
                key={tab}
                role="tab"
                aria-selected={activeTab === tab}
                className={`${styles.tab} ${activeTab === tab ? styles.active : ''}`}
                onClick={() => setActiveTab(tab)}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>

          <div className={styles.history} ref={historyRef} role="region" aria-live="polite">
            {filtered.length === 0 ? (
              <p className={styles.empty}>No {activeTab} messages yet.</p>
            ) : (
              filtered.map((msg, i) => (
                <div key={i} className={`${styles.message} ${typeClassMap[msg.type]}`}>
                  {msg.timestamp && (
                    <span className={styles.timestamp}>{msg.timestamp}</span>
                  )}
                  <span className={styles.content}>{msg.content}</span>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </aside>
  );
}
