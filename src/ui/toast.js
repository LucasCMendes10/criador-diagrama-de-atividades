// Aviso temporário sobre o quadro.
let toastTimer = null;

export function showToast(message, ms = 2800) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// Botão que pede um segundo clique em até 3 s antes de agir.
export function confirmingButton(btn, label, confirmLabel, action) {
  let timer = null;
  btn.addEventListener('click', () => {
    if (!btn.dataset.confirm) {
      btn.dataset.confirm = '1';
      btn.textContent = confirmLabel;
      timer = setTimeout(() => { delete btn.dataset.confirm; btn.textContent = label; }, 3000);
      return;
    }
    clearTimeout(timer);
    delete btn.dataset.confirm;
    btn.textContent = label;
    action();
  });
}
