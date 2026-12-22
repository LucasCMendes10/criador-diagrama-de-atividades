// Markdown colado na regra de negócio → HTML (o resultado ainda passa pela limpeza).
// Reconhece: # títulos (até ###), **negrito**, *itálico* / _itálico_, `código`, blocos ```,
// listas - * e 1., > citação, [texto](link); linha em branco separa parágrafos.

const escapeMd = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export function looksLikeMarkdown(text) {
  return /^(#{1,6}\s|[-*]\s|\d+\.\s|>\s?|```)/m.test(text)
    || /\*\*[^*\n]+\*\*/.test(text)
    || /`[^`\n]+`/.test(text)
    || /\[[^\]\n]+\]\([^)\s]+\)/.test(text);
}

function inline(raw) {
  const codes = [];
  let s = escapeMd(raw).replace(/`([^`]+)`/g, (_, code) => {
    codes.push(code);
    return `\u0000${codes.length - 1}\u0000`;
  });
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
  s = s.replace(/\*\*(?!\s)([^*]+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*(?!\s)([^*]+?)\*/g, '<em>$1</em>');
  s = s.replace(/(^|[^\w])_(?!\s)([^_]+?)_(?!\w)/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
}

export function markdownToHtml(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let para = [];
  const flush = () => {
    if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`);
    para = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^```/.test(line)) {
      flush();
      const code = [];
      for (i += 1; i < lines.length && !/^```/.test(lines[i]); i++) code.push(lines[i]);
      out.push(`<pre><code>${escapeMd(code.join('\n'))}</code></pre>`);
      continue;
    }
    if (!line.trim()) { flush(); continue; }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      out.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`);
      continue;
    }
    const list = [['ul', /^[-*]\s+(.*)$/], ['ol', /^\d+\.\s+(.*)$/]].find(([, re]) => re.test(line));
    if (list) {
      flush();
      const [tag, re] = list;
      const items = [];
      for (; i < lines.length && re.test(lines[i]); i++) items.push(`<li>${inline(re.exec(lines[i])[1])}</li>`);
      i -= 1;
      out.push(`<${tag}>${items.join('')}</${tag}>`);
      continue;
    }
    if (/^>\s?/.test(line)) {
      flush();
      const quote = [];
      for (; i < lines.length && /^>\s?/.test(lines[i]); i++) quote.push(inline(lines[i].replace(/^>\s?/, '')));
      i -= 1;
      out.push(`<blockquote>${quote.join('<br>')}</blockquote>`);
      continue;
    }
    para.push(line);
  }
  flush();
  return out.join('');
}
