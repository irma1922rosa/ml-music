function parseTimeMs(str) {
  const parts = str.trim().replace(',', '.').split(':');
  if (parts.length < 2 || parts.length > 3) return NaN;
  const sec = parts.reduce((acc, v) => acc * 60 + Number(v), 0);
  return Math.round(sec * 1000);
}

export async function onRequestPost({ request }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Arquivo inválido.' }, { status: 400 });
  }

  const content = String(body?.content || '').replace(/^\uFEFF/, '').trim();
  const duration = Math.round(Number(body?.duration) || 0);
  const language = body?.language || 'auto';

  if (!content) {
    return Response.json({ error: 'O arquivo importado está vazio.' }, { status: 400 });
  }

  if (content.startsWith('{') || content.startsWith('[')) {
    try {
      const parsed = JSON.parse(content);
      const rawRows = Array.isArray(parsed) ? parsed : parsed?.rows;
      if (!Array.isArray(rawRows) || !rawRows.length) {
        return Response.json({ error: 'Projeto JSON sem palavras válidas.' }, { status: 400 });
      }
      const rows = rawRows.map((r, i) => ({
        text: String(r.text || '').trim(),
        start: Number.isFinite(Number(r.start)) ? Math.round(Number(r.start)) : null,
        end: Number.isFinite(Number(r.end)) ? Math.round(Number(r.end)) : null,
        line: Number.isInteger(r.line) ? r.line : 0,
        sentenceEnd: Boolean(r.sentenceEnd),
        review: Boolean(r.review),
        estimated: Boolean(r.estimated),
        adjusted: Boolean(r.adjusted),
        unresolved: r.start == null || r.end == null,
      })).filter((r) => r.text);

      return Response.json({
        rows,
        duration: duration || Math.round(Number(parsed?.duration) || rows.at(-1)?.end || 0),
        language: parsed?.language || language,
        provider: 'Importado',
        method: 'Projeto JSON',
      });
    } catch {
      return Response.json({ error: 'Não foi possível ler o projeto JSON.' }, { status: 400 });
    }
  }

  // Parse SRT
  const blocks = content.replace(/\r/g, '').split(/\n\s*\n/);
  const rows = [];
  let lineIndex = 0;

  for (const block of blocks) {
    const m = block.match(/((?:\d+:){1,2}\d+[.,]\d+)\s*-->\s*((?:\d+:){1,2}\d+[.,]\d+)[^\n]*\n([\s\S]+)/);
    if (!m) continue;
    const start = parseTimeMs(m[1]);
    const end = parseTimeMs(m[2]);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;

    const cleanText = m[3].replace(/<[^>]*>|\{\\[^}]*\}/g, ' ').trim();
    const matches = [...cleanText.matchAll(/[\p{L}\p{M}0-9]+(?:['\-‐‑][\p{L}\p{M}0-9]+)*/gu)];
    if (!matches.length) continue;

    const totalLen = matches.reduce((s, w) => s + w[0].length, 0) || 1;
    let cursor = start;
    matches.forEach((w, idx) => {
      const isLast = idx === matches.length - 1;
      const wordEnd = isLast
        ? end
        : Math.min(end - (matches.length - 1 - idx), cursor + Math.max(1, Math.round((end - start) * w[0].length / totalLen)));
      const after = cleanText.slice(w.index + w[0].length, matches[idx + 1]?.index ?? cleanText.length);
      rows.push({
        text: w[0],
        start: cursor,
        end: Math.max(cursor + 1, wordEnd),
        line: lineIndex,
        sentenceEnd: /[.!?;:,]/.test(after),
      });
      cursor = Math.max(cursor + 1, wordEnd);
    });
    lineIndex++;
  }

  if (!rows.length) {
    return Response.json({ error: 'Nenhum tempo válido encontrado no SRT.' }, { status: 400 });
  }

  return Response.json({
    rows,
    duration: duration || rows.at(-1).end,
    language,
    provider: 'Importado',
    method: 'SRT',
  });
}
