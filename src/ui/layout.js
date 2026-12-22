// Partes fixas da tela: barra de elementos à esquerda (recolhível, com descrições).

const PALETTE_KEY = 'diagrama.paletteCollapsed';
const TIP_DELAY_MS = 600;

const readFlag = (key) => {
  try { return localStorage.getItem(key) === '1'; } catch { return false; }
};
const writeFlag = (key, on) => {
  try { localStorage.setItem(key, on ? '1' : '0'); } catch { /* sem armazenamento: só não lembra */ }
};

export function installPalette(bar) {
  const toggle = bar.querySelector('.palette-toggle');
  const apply = (collapsed) => {
    bar.classList.toggle('collapsed', collapsed);
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.title = collapsed ? 'Mostrar os nomes' : 'Recolher a barra';
  };
  apply(readFlag(PALETTE_KEY));
  toggle.addEventListener('click', () => {
    const collapsed = !bar.classList.contains('collapsed');
    apply(collapsed);
    writeFlag(PALETTE_KEY, collapsed);
  });

  // Descrição ao parar o mouse (ou o foco do teclado) sobre um elemento.
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.setAttribute('role', 'tooltip');
  tip.id = 'palette-tip';
  tip.hidden = true;
  document.body.append(tip);
  let timer = null;
  const hide = () => { clearTimeout(timer); tip.hidden = true; };
  const show = (item) => {
    const r = item.getBoundingClientRect();
    tip.innerHTML = '<strong></strong><span></span>';
    tip.querySelector('strong').textContent = item.dataset.name;
    tip.querySelector('span').textContent = item.dataset.tip;
    tip.hidden = false;
    tip.style.left = `${r.right + 10}px`;
    tip.style.top = `${Math.max(8, r.top + r.height / 2 - tip.offsetHeight / 2)}px`;
  };
  for (const item of bar.querySelectorAll('[data-add]')) {
    item.setAttribute('aria-describedby', 'palette-tip');
    const later = () => { clearTimeout(timer); timer = setTimeout(() => show(item), TIP_DELAY_MS); };
    item.addEventListener('mouseenter', later);
    item.addEventListener('focus', later);
    item.addEventListener('mouseleave', hide);
    item.addEventListener('blur', hide);
    item.addEventListener('click', hide);
  }
}

// ---- Painel lateral de Executar / Cenários ----

const PANEL_KEY = 'diagrama.panelWidth';
const PANEL_MIN = 280;
const PANEL_MAX = 640;
const PANEL_DEFAULT = 340;

// Largura do painel entre 280 px e o menor de 640 px e 60% da janela.
export function clampPanelWidth(width, windowWidth) {
  if (!Number.isFinite(width)) return PANEL_DEFAULT;
  const max = Math.max(PANEL_MIN, Math.min(PANEL_MAX, Math.floor(windowWidth * 0.6)));
  return Math.min(max, Math.max(PANEL_MIN, Math.round(width)));
}

// side: <aside> com .panel-resizer e .panel[data-panel]; buttons: { run, scenarios }.
// Um painel aberto por vez; clicar no botão do painel aberto fecha.
export function createSidePanel(side, buttons) {
  let current = null;
  const readWidth = () => {
    try { return Number(localStorage.getItem(PANEL_KEY)); } catch { return NaN; }
  };
  let width = clampPanelWidth(readWidth() || NaN, window.innerWidth);
  const applyWidth = () => { side.style.width = `${clampPanelWidth(width, window.innerWidth)}px`; };

  function show(name) {
    current = name;
    side.hidden = !name;
    for (const panel of side.querySelectorAll('.panel')) panel.hidden = panel.dataset.panel !== name;
    for (const [key, btn] of Object.entries(buttons)) btn.setAttribute('aria-pressed', String(key === name));
    applyWidth();
  }

  for (const [key, btn] of Object.entries(buttons)) {
    btn.addEventListener('click', () => show(current === key ? null : key));
  }

  // Puxar a borda esquerda muda a largura.
  const resizer = side.querySelector('.panel-resizer');
  resizer.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    resizer.setPointerCapture(ev.pointerId);
    const startX = ev.clientX;
    const startW = side.getBoundingClientRect().width;
    const move = (e) => { width = clampPanelWidth(startW + (startX - e.clientX), window.innerWidth); applyWidth(); };
    const up = () => {
      resizer.removeEventListener('pointermove', move);
      resizer.removeEventListener('pointerup', up);
      resizer.removeEventListener('pointercancel', up);
      try { localStorage.setItem(PANEL_KEY, String(width)); } catch { /* sem armazenamento */ }
    };
    resizer.addEventListener('pointermove', move);
    resizer.addEventListener('pointerup', up);
    resizer.addEventListener('pointercancel', up);
  });
  resizer.addEventListener('keydown', (ev) => {
    const step = ev.key === 'ArrowLeft' ? 20 : ev.key === 'ArrowRight' ? -20 : 0;
    if (!step) return;
    ev.preventDefault();
    width = clampPanelWidth(side.getBoundingClientRect().width + step, window.innerWidth);
    applyWidth();
    try { localStorage.setItem(PANEL_KEY, String(width)); } catch { /* sem armazenamento */ }
  });
  window.addEventListener('resize', () => { if (current) applyWidth(); });

  show(null);
  return { show, toggle: (name) => show(current === name ? null : name), get current() { return current; } };
}
