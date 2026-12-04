const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const modal = read('src/components/Modal.tsx');
const panel = read('src/components/game/RPGActivityPanel.tsx');
const panelCss = read('src/components/game/RPGActivityPanel.module.css');
const archiveCss = read('src/styles/battle-archive.css');
const combatCss = read('src/styles/combat-immersive.css');

assert.match(modal, /aria-modal="true"/);
assert.match(modal, /first\?\.focus\(\{ preventScroll: true \}\)/);
assert.match(modal, /opener\.focus\(\{ preventScroll: true \}\)/);
assert.match(modal, /event\.key === "Escape"[\s\S]*?setShowModal\(false\)/);
assert.match(modal, /event\.shiftKey && document\.activeElement === first/);
assert.match(modal, /document\.activeElement === last/);

assert.match(panel, /\[collapsed, setCollapsed\] = useState\(false\)/);
assert.match(panel, /useState\(70\)/);
assert.match(panelCss, /left:\s*8px; bottom:\s*max\(8px, env\(safe-area-inset-bottom/);
assert.match(panelCss, /opacity:\s*var\(--panel-opacity\)/);
assert.match(panelCss, /\.panel:hover,\.panel:focus-within,\.panel:active/);

assert.match(archiveCss, /\.journal-columns\s*\{\s*grid-template-columns:minmax\(0,1fr\)/);
assert.match(archiveCss, /\.archive-page :is\(button,input,select,a,summary\):focus-visible/);
assert.match(combatCss, /touch-action:\s*none/);
assert.match(combatCss, /env\(safe-area-inset-bottom/);
console.log('RPG modal focus, activity panel defaults, journal responsiveness and combat touch/safe-area contracts PASS');
