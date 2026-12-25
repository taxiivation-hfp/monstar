// PrimeNG 17 -> 18+ renames. Run in frontend/: node primeng-codemod.mjs
// Safe to run again: it only touches old names.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const swap = (text, pairs) => pairs.reduce((t, [from, to]) => t.replace(from, to), text);

const html = [
  [/(<\/?)p-dropdown\b/g, '$1p-select'],
  [/(<\/?)p-inputSwitch\b/g, '$1p-toggleswitch'],
  [/(<\/?)p-overlayPanel\b/g, '$1p-popover'],
  [/\bpInputTextarea\b/g, 'pTextarea'],
  [/(<\/?)p-confirmPopup\b/g, '$1p-confirmpopup'],
  [/(<\/?)p-multiSelect\b/g, '$1p-multiselect'],
  [/\bp-toolbar-group-(start|center|end)\b/g, 'p-toolbar-$1'],
  [/\bp-text-secondary\b/g, 'text-color-secondary'],
  [/\bp-chip-text\b/g, 'p-chip-label'],
];
// <p-accordionTab header="x"> becomes a panel with its own header and content
const accordion = (t) => {
  let n = 0;
  return t.replace(
    /^( *)<p-accordionTab\s+header="([^"]*)"\s*>([\s\S]*?)^\1<\/p-accordionTab>/gm,
    (_, pad, header, body) =>
      `${pad}<p-accordion-panel value="${n++}">\n${pad}  <p-accordion-header>${header}</p-accordion-header>\n${pad}  <p-accordion-content>${body.replace(/^(?=.)/gm, '  ')}${pad}  </p-accordion-content>\n${pad}</p-accordion-panel>`
  );
};
const ts = [
  [/\bDropdownModule\b/g, 'SelectModule'],
  [/\bDropdown\b(?=[ ,;}!])/g, 'Select'],
  [/primeng\/dropdown/g, 'primeng/select'],
  [/\bInputSwitchModule\b/g, 'ToggleSwitchModule'],
  [/primeng\/inputswitch/g, 'primeng/toggleswitch'],
  [/\bOverlayPanel(Module)?\b/g, 'Popover$1'],
  [/primeng\/overlaypanel/g, 'primeng/popover'],
  [/\bInputTextareaModule\b/g, 'TextareaModule'],
  [/primeng\/inputtextarea/g, 'primeng/textarea'],
  [/(?<=\bconfirmPopup\.)accept\(/g, 'onAccept('],
  [/(?<=\bconfirmPopup\.)reject\(/g, 'onReject('],
];
const multiselect = [
  [/p-multiselect-panel\b/g, 'p-multiselect-overlay'],
  [/p-multiselect-items\b/g, 'p-multiselect-list'],
  [/p-multiselect-item(?=-group\b|\b)/g, 'p-multiselect-option'],
];
const scss = [
  ...multiselect,
  [/(?<![\w-])p-dropdown(?![\w-])/g, 'p-select'],
  [/p-dropdown-trigger\b/g, 'p-select-dropdown'],
  [/p-dropdown-panel\b/g, 'p-select-overlay'],
  [/p-dropdown-items\b/g, 'p-select-list'],
  [/p-dropdown-item\b/g, 'p-select-option'],
  [/p-dropdown-label\b/g, 'p-select-label'],
  [/p-overlayPanel\b/g, 'p-popover'],
  [/p-chip-text\b/g, 'p-chip-label'],
  [/p-accordion-header-link\b/g, 'p-accordionheader'],
  [/p-accordion-tab\b/g, 'p-accordionpanel'],
  [/p-accordion-content\b/g, 'p-accordioncontent-content'],
  [/p-scrollpanel-wrapper\b/g, 'p-scrollpanel-content-container'],
  [/p-toolbar-group-(start|center|end)\b/g, 'p-toolbar-$1'],
];
const run = (file) => {
  const old = readFileSync(file, 'utf8');
  const kind = extname(file);
  let next = old;
  if (kind === '.html') next = accordion(swap(old, html));
  // Only files that import PrimeNG: other code may own the same words
  else if (kind === '.ts' && old.includes("from 'primeng/")) {
    next = swap(old, ts);
    if (/from 'primeng\/(tag|toast|api)'/.test(old)) next = next.replace(/(?<=severity: )'warning'|(?<=return )'warning'/g, "'warn'");
  } else if (kind === '.scss') next = swap(old, scss);
  if (file.endsWith('.spec.ts'))
    next = swap(next, multiselect).replace(/\.p-confirm-popup\b/g, '.p-confirmpopup').replace(/\.p-menuitem-link\b/g, '.p-menu-item-link');
  if (next !== old) {
    writeFileSync(file, next);
    console.log(file);
  }
};
for (const f of readdirSync('src', { recursive: true, withFileTypes: true }))
  if (f.isFile()) run(join(f.parentPath, f.name));
