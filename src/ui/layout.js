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
