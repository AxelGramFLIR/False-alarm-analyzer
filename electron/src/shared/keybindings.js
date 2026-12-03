/* Keyboard shortcuts: defaults, formatting and event matching – shared by main (menus) and renderer.
   Shortcuts are stored as Electron accelerator strings, e.g. "CmdOrCtrl+O", "T", "Space", "Up". */
(function (root) {
  /** scope "menu": registered as menu accelerator (needs a modifier or F-key); "app": handled in the window. */
  const ACTIONS = [
    { id: 'analyze', scope: 'menu', group: 'app', label: 'Analyze ZIP File…', mac: 'CmdOrCtrl+O', win: 'CmdOrCtrl+O' },
    { id: 'report', scope: 'menu', group: 'app', label: 'Report…', mac: 'CmdOrCtrl+E', win: 'CmdOrCtrl+E' },
    { id: 'undo', scope: 'menu', group: 'app', label: 'Undo', mac: 'CmdOrCtrl+Z', win: 'CmdOrCtrl+Z' },
    { id: 'settings', scope: 'menu', group: 'app', label: 'Settings…', mac: 'CmdOrCtrl+,', win: 'CmdOrCtrl+,' },
    { id: 'toggleLog', scope: 'menu', group: 'app', label: 'Show Log', mac: 'CmdOrCtrl+Shift+L', win: 'CmdOrCtrl+Shift+L' },
    { id: 'guide', scope: 'menu', group: 'app', label: 'User Guide', mac: 'CmdOrCtrl+Shift+/', win: 'F1' },
    { id: 'rateTrue', scope: 'app', group: 'validation', label: 'Mark as True Alarm', mac: 'T', win: 'T' },
    { id: 'rateFalse', scope: 'app', group: 'validation', label: 'Mark as False Alarm', mac: 'F', win: 'F' },
    { id: 'skip', scope: 'app', group: 'validation', label: 'Skip / next unrated video', mac: 'S', win: 'S' },
    { id: 'badWeather', scope: 'app', group: 'validation', label: 'Mark as bad weather (toggle)', mac: 'W', win: 'W' },
    { id: 'playPause', scope: 'app', group: 'player', label: 'Play / pause', mac: 'Space', win: 'Space' },
    { id: 'back5', scope: 'app', group: 'player', label: 'Back 5 seconds', mac: 'J', win: 'J' },
    { id: 'fwd5', scope: 'app', group: 'player', label: 'Forward 5 seconds', mac: 'L', win: 'L' },
    { id: 'frameBack', scope: 'app', group: 'player', label: 'Previous frame', mac: ',', win: ',' },
    { id: 'frameFwd', scope: 'app', group: 'player', label: 'Next frame', mac: '.', win: '.' },
    { id: 'prev', scope: 'app', group: 'explorer', label: 'Previous video', mac: 'Up', win: 'Up' },
    { id: 'next', scope: 'app', group: 'explorer', label: 'Next video', mac: 'Down', win: 'Down' },
    { id: 'collapse', scope: 'app', group: 'explorer', label: 'Collapse folder', mac: 'Left', win: 'Left' },
    { id: 'expand', scope: 'app', group: 'explorer', label: 'Expand folder', mac: 'Right', win: 'Right' },
  ];
  const GROUPS = [
    { id: 'validation', label: 'Alarm validation' },
    { id: 'player', label: 'Video Player' },
    { id: 'explorer', label: 'Explorer' },
    { id: 'app', label: 'Application' },
  ];
  /** Combinations used by the system / edit menu that cannot be reassigned. */
  const RESERVED = ['CmdOrCtrl+C', 'CmdOrCtrl+V', 'CmdOrCtrl+X', 'CmdOrCtrl+A', 'CmdOrCtrl+Q', 'CmdOrCtrl+W', 'CmdOrCtrl+H',
    'CmdOrCtrl+M', 'CmdOrCtrl+Plus', 'CmdOrCtrl+-', 'CmdOrCtrl+0', 'Escape', 'Tab', 'Enter'];

  function defaults(platform) {
    const mac = platform === 'darwin';
    return Object.fromEntries(ACTIONS.map(a => [a.id, mac ? a.mac : a.win]));
  }

  /** Stored bindings merged over the defaults ("" = no shortcut). */
  function resolve(stored, platform) {
    const d = defaults(platform);
    const out = {};
    for (const a of ACTIONS) out[a.id] = stored && typeof stored[a.id] === 'string' ? stored[a.id] : d[a.id];
    return out;
  }

  const MOD_ORDER = ['CmdOrCtrl', 'Ctrl', 'Alt', 'Shift'];
  function normalize(acc) {
    if (!acc) return '';
    const parts = acc.split('+').filter(Boolean);
    const key = parts.pop() || (acc.endsWith('+') ? 'Plus' : '');
    const mods = MOD_ORDER.filter(m => parts.includes(m));
    return [...mods, key].join('+');
  }

  const hasModifier = acc => /(^|\+)(CmdOrCtrl|Ctrl|Alt)\+/.test(acc) || /^F\d{1,2}$/.test(acc);

  const KEY_NAMES = { ' ': 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', '+': 'Plus',
    Escape: 'Escape', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', Delete: 'Delete', Home: 'Home', End: 'End',
    PageUp: 'PageUp', PageDown: 'PageDown', Insert: 'Insert' };

  /** Accelerator for a keydown event (null for pure modifier presses). */
  function fromEvent(e, platform) {
    if (['Meta', 'Control', 'Shift', 'Alt', 'AltGraph', 'CapsLock', 'Dead'].includes(e.key)) return null;
    const mac = platform === 'darwin';
    let key = KEY_NAMES[e.key];
    if (!key) {
      if (/^F\d{1,2}$/.test(e.key)) key = e.key;
      else if (/^Key[A-Z]$/.test(e.code) && !/^[a-zäöü]$/i.test(e.key)) key = e.code.slice(3); // Alt-modified letters (macOS)
      else if (/^Digit\d$/.test(e.code) && (e.shiftKey || e.altKey)) key = e.code.slice(5);
      else if (e.code === 'Slash' && e.shiftKey) key = '/';
      else if (e.key.length === 1) key = e.key.toUpperCase();
      else return null;
    }
    const mods = [];
    if (mac ? e.metaKey : e.ctrlKey) mods.push('CmdOrCtrl');
    if (mac && e.ctrlKey) mods.push('Ctrl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey && (mods.length || key.length > 1 || /^[A-Z0-9/]$/.test(key))) mods.push('Shift');
    return normalize([...mods, key].join('+'));
  }

  const ARROWS = { Up: '↑', Down: '↓', Left: '←', Right: '→' };
  /** Human readable shortcut: "⇧⌘L" on macOS, "Strg+Umschalt+L" / "Ctrl+Shift+L" on Windows. */
  function format(acc, platform, lang) {
    if (!acc) return '—';
    const mac = platform === 'darwin';
    const parts = normalize(acc).split('+');
    let key = parts.pop();
    const space = { de: 'Leertaste', fr: 'Espace' }[lang] || 'Space';
    key = key === 'Space' ? space : key === 'Plus' ? '+' : ARROWS[key] || key;
    if (mac) {
      const sym = { CmdOrCtrl: '⌘', Ctrl: '⌃', Alt: '⌥', Shift: '⇧' };
      const order = ['Ctrl', 'Alt', 'Shift', 'CmdOrCtrl'];
      if (key === '/' && parts.includes('Shift')) { key = '?'; parts.splice(parts.indexOf('Shift'), 1); }
      return order.filter(m => parts.includes(m)).map(m => sym[m]).join('') + key;
    }
    const names = { CmdOrCtrl: lang === 'de' ? 'Strg' : 'Ctrl', Ctrl: lang === 'de' ? 'Strg' : 'Ctrl', Alt: 'Alt',
      Shift: lang === 'de' ? 'Umschalt' : lang === 'fr' ? 'Maj' : 'Shift' };
    return [...parts.map(m => names[m]), key].join('+');
  }

  const api = { ACTIONS, GROUPS, RESERVED, defaults, resolve, normalize, hasModifier, fromEvent, format };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KEYS = api;
})(typeof window !== 'undefined' ? window : globalThis);
