// Limpeza do HTML da regra de negócio: só passa formatação (lista de permitidos).
// sanitizeTree trabalha sobre nós no formato do DOM (testável sem navegador);
// sanitizeHtml usa o <template> do navegador para ler o texto (sem executar nada).

export const ALLOWED_TAGS = new Set([
  'p', 'br', 'div', 'span', 'strong', 'b', 'em', 'i', 'u', 's', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li',
  'blockquote', 'pre', 'code', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr', 'img',
]);
export const DROP_WITH_CONTENT = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select',
  'link', 'meta', 'svg', 'math', 'noscript', 'template', 'title', 'head',
]);
const VOID_TAGS = new Set(['br', 'hr', 'img']);
const STYLE_PROPS = new Set(['color', 'background-color', 'font-weight', 'font-style', 'text-decoration', 'text-align', 'font-size']);

const escapeHtmlText = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const escapeHtmlAttr = (s) => escapeHtmlText(s).replaceAll('"', '&quot;');

// Endereço permitido para link ('link') ou imagem ('image'); senão null.
export function safeUrl(url, kind) {
  const value = String(url ?? '').trim();
  // Navegadores ignoram espaços, tabs e caracteres de controle dentro do "javascript:".
  const squeezed = value.replace(/[\u0000-\u0020\u007f]/g, '').toLowerCase();
  if (kind === 'image') {
    return squeezed.startsWith('https:') || /^data:image\/(png|jpeg|gif|webp)[;,]/.test(squeezed) ? value : null;
  }
  return /^(https?|mailto):/.test(squeezed) ? value : null;
}

// Só propriedades de aparência do texto; nada com url(), expression ou barra invertida.
export function cleanStyle(style) {
  const kept = [];
  for (const decl of String(style ?? '').split(';')) {
    const colon = decl.indexOf(':');
    if (colon === -1) continue;
    const prop = decl.slice(0, colon).trim().toLowerCase();
    const value = decl.slice(colon + 1).trim();
    if (!STYLE_PROPS.has(prop) || !value) continue;
    if (/url\s*\(|expression|\\|[<>"]/i.test(value)) continue;
    if (prop === 'font-size' && !/^\d+(\.\d+)?(px|em|rem|%)$/.test(value)) continue;
    kept.push(`${prop}: ${value}`);
  }
  return kept.join('; ');
}

function cleanAttributes(tag, attributes) {
  const out = [];
  for (const { name, value } of attributes ?? []) {
    const attr = name.toLowerCase();
    if (attr === 'style') {
      const style = cleanStyle(value);
      if (style) out.push(['style', style]);
    } else if (tag === 'a' && attr === 'href') {
      const url = safeUrl(value, 'link');
      if (url) out.push(['href', url]);
    } else if (tag === 'img' && attr === 'src') {
      const url = safeUrl(value, 'image');
      if (url) out.push(['src', url]);
    } else if (tag === 'img' && attr === 'alt') {
      out.push(['alt', value]);
    } else if ((tag === 'td' || tag === 'th') && (attr === 'colspan' || attr === 'rowspan') && /^\d{1,3}$/.test(value)) {
      out.push([attr, value]);
    }
  }
  if (tag === 'a') out.push(['target', '_blank'], ['rel', 'noopener noreferrer']);
  return out.map(([n, v]) => ` ${n}="${escapeHtmlAttr(v)}"`).join('');
}

export function sanitizeTree(node) {
  let html = '';
  for (const child of node.childNodes ?? []) {
    if (child.nodeType === 3) {
      html += escapeHtmlText(child.nodeValue);
    } else if (child.nodeType === 1) {
      const tag = child.tagName.toLowerCase();
      if (DROP_WITH_CONTENT.has(tag)) continue;
      const inner = sanitizeTree(child);
      if (!ALLOWED_TAGS.has(tag)) { html += inner; continue; }
      html += `<${tag}${cleanAttributes(tag, child.attributes)}>`;
      if (!VOID_TAGS.has(tag)) html += `${inner}</${tag}>`;
    } else if (child.nodeType === 11) {
      html += sanitizeTree(child);
    }
  }
  return html;
}

const PLAINISH_TAGS = new Set(['DIV', 'SPAN', 'P', 'BR', 'PRE', 'CODE', 'META', 'STYLE', 'HTML', 'HEAD', 'BODY']);

// HTML que editores de código colocam ao copiar (só blocos e cores, sem formatação de texto).
export function isPlainishHtml(node) {
  for (const child of node.childNodes ?? []) {
    if (child.nodeType !== 1) continue;
    if (!PLAINISH_TAGS.has(child.tagName.toUpperCase()) || !isPlainishHtml(child)) return false;
  }
  return true;
}

function parseHtml(html) {
  const template = document.createElement('template');
  template.innerHTML = String(html ?? '');
  return template.content;
}

export function sanitizeHtml(html) {
  return sanitizeTree(parseHtml(html));
}

export function htmlIsPlainish(html) {
  return isPlainishHtml(parseHtml(html));
}

// Código HTML da regra com cada bloco numa linha (para ler e editar na janela de HTML).
const BLOCK_OPEN = /<(ul|ol|li|table|thead|tbody|tr|td|th|p|h[1-4]|blockquote|pre|hr|div)\b/g;
const LIST_CLOSE = /<\/(ul|ol|table|thead|tbody|tr)>/g;
const BLOCK_CLOSE = /(<\/(p|h[1-4]|li|ul|ol|blockquote|pre|table|thead|tbody|tr|td|th|div)>|<hr>)/g;

export function formatHtmlSource(html) {
  return String(html ?? '')
    .replace(BLOCK_OPEN, '\n$&')
    .replace(LIST_CLOSE, '\n$&')
    .replace(BLOCK_CLOSE, '$&\n')
    .replace(/\n[ \t]*(?:\n[ \t]*)+/g, '\n')
    .replace(/^\n+|\n+$/g, '');
}
