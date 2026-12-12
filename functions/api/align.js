const strip = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]/g, '');

function seconds(s) {
  return s
    .trim()
    .replace(',', '.')
    .split(':')
    .reduce((n, v) => n * 60 + Number(v), 0);
}

function parseLyrics(text) {
  text = String(text || '').normalize('NFC').replace(/\r|\uFEFF/g, '').trim();
  const lines = [];
  const pauses = [];
  const delay = Number(text.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1] || 0) / 1000;

  function add(body, time = null, end = null) {
    const t = body
      .replace(/<[^>]*>|\{\\[^}]*\}|\[[^\]]*\]/g, ' ')
      .replace(/[’‘`´]/g, "'")
      .trim();
    if (!t && time != null) pauses.push(time);
    if (
      !t ||
      /^\(?\s*(refr[aã]o|ponte|estrofe|verso|pr[eé][- ]?refr[aã]o|solo|bridge|verse|pre[- ]?chorus|chorus|intro|outro|instrumental|interlude)(\s+\d+)?\s*[:)]\s*$/i.test(
        t
      )
    )
      return;
    const matches = [...t.matchAll(/[\p{L}\p{M}0-9]+(?:['\-‐‑][\p{L}\p{M}0-9]+)*/gu)];
    const words = matches.map((m) => m[0]);
    const sentenceEnds = matches.map((m, i) =>
      /[.!?;:,]/.test(t.slice(m.index + m[0].length, matches[i + 1]?.index ?? t.length))
    );
    if (words.length) lines.push({ words, time, end, sentenceEnds });
    else if (time != null) pauses.push(time);
  }

  if (/^\s*(?:\d+:){1,2}\d+[.,]\d+\s*-->/m.test(text)) {
    for (const block of text.split(/\n\s*\n/)) {
      const m = block.match(
        /((?:\d+:){1,2}\d+[.,]\d+)\s*-->\s*((?:\d+:){1,2}\d+[.,]\d+)[^\n]*\n([\s\S]+)/
      );
      if (m) add(m[3], seconds(m[1]), seconds(m[2]));
    }
  } else {
    for (const row of text.split('\n')) {
      const tags = [...row.matchAll(/\[((?:\d+:){1,2}\d+(?:[.,]\d+)?)\]/g)];
      if (tags.length) {
        for (const t of tags) add(row, Math.max(0, seconds(t[1]) + delay));
      } else {
        add(row);
      }
    }
    if (lines.length && lines.every((l) => l.time !== null)) {
      lines.sort((a, b) => a.time - b.time);
    }
  }

  const words = [];
  lines.forEach((l, i) => {
    if (l.time != null && l.end == null) {
      l.end = pauses.find((t) => t > l.time && t < (lines[i + 1]?.time ?? Infinity)) ?? null;
    }
    l.words.forEach((w, k) =>
      words.push({
        text: w,
        line: i,
        sentenceEnd: Boolean(l.sentenceEnds?.[k]),
        anchor: k === 0 ? l.time : null,
        until: k === 0 ? l.end : null,
      })
    );
  });
  return { lines, words };
}

function guessLanguage(words) {
  const pt = new Set(
    'eu tu voce pra meu minha amor seu sua que o da de se e te um uma em sem nao vai foi com como dos na me por tem sou mais no do as ao nos ceu esta quando ja tambem aqui so coracao noite luz vida oi ola mundo sonho agora volta saudade gente tudo nunca sempre olhos dia'.split(
      ' '
    )
  );
  const en = new Set(
    "you as the a an that this he she it it's but and now have your be was up down they we me for so all on i my been what hello world will dream goodbye like night run heart want when get go baby let come back home rain boy girl someone again gonna her his love is too can can't i'm to from would could".split(
      ' '
    )
  );
  const es = new Set(
    'yo usted ustedes nosotros nosotras conmigo contigo quiero quieres puedo puedes corazon miedo hoy ayer manana ahora siempre noche nunca jamas llorar llorando suenos eres estoy del los las el sin mi tu'.split(
      ' '
    )
  );
  let ptScore = 0;
  let enScore = 0;
  let esScore = 0;
  for (const w of words) {
    const x = strip(w.text);
    if (pt.has(x)) ptScore++;
    if (en.has(x)) enScore++;
    if (es.has(x)) esScore++;
    if (/[ãõçêâ]/i.test(w.text)) ptScore += 2;
    if (/[ñ¿¡]/i.test(w.text)) esScore += 2;
  }
  if (esScore >= 2 && esScore > ptScore && esScore > enScore) return 'es';
  if (enScore > ptScore) return 'en';
  return 'pt';
}

function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const n = a.length;
  const m = b.length;
  if (Math.abs(n - m) > Math.max(2, Math.floor(Math.max(n, m) * 0.45))) return 0;
  let prev = new Uint16Array(m + 1);
  let curr = new Uint16Array(m + 1);
  for (let j = 0; j <= m; j++) prev[j] = j;
  for (let i = 1; i <= n; i++) {
    curr[0] = i;
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return 1 - prev[m] / Math.max(n, m);
}

function alignWords(lyricWords, asrWords, durationMs) {
  const n = lyricWords.length;
  const m = asrWords.length;
  const aNorm = lyricWords.map((w) => strip(w.text));
  const bNorm = asrWords.map((w) => strip(w.text));

  const matchedIndex = new Int32Array(n).fill(-1);
  const matchedSim = new Float32Array(n);

  if (n > 0 && m > 0 && n * m <= 4000000) {
    const cols = m + 1;
    const dp = new Float32Array((n + 1) * cols);
    const trace = new Uint8Array((n + 1) * cols);
    const GAP = -1.0;

    for (let i = 1; i <= n; i++) {
      dp[i * cols] = i * GAP;
      trace[i * cols] = 2;
    }
    for (let j = 1; j <= m; j++) {
      dp[j] = j * GAP;
      trace[j] = 3;
    }

    for (let i = 1; i <= n; i++) {
      const ai = aNorm[i - 1];
      for (let j = 1; j <= m; j++) {
        const sim = similarity(ai, bNorm[j - 1]);
        const subScore = sim === 1 ? 3.0 : sim >= 0.72 ? 1.5 * sim : -1.6;
        const diag = dp[(i - 1) * cols + (j - 1)] + subScore;
        const up = dp[(i - 1) * cols + j] + GAP;
        const left = dp[i * cols + (j - 1)] + GAP;

        const idx = i * cols + j;
        if (diag >= up && diag >= left) {
          dp[idx] = diag;
          trace[idx] = 1;
        } else if (up >= left) {
          dp[idx] = up;
          trace[idx] = 2;
        } else {
          dp[idx] = left;
          trace[idx] = 3;
        }
      }
    }

    let i = n;
    let j = m;
    while (i > 0 && j > 0) {
      const t = trace[i * cols + j];
      if (t === 1) {
        const sim = similarity(aNorm[i - 1], bNorm[j - 1]);
        if (sim >= 0.72) {
          matchedIndex[i - 1] = j - 1;
          matchedSim[i - 1] = sim;
        }
        i--;
        j--;
      } else if (t === 2) {
        i--;
      } else {
        j--;
      }
    }
  }

  let lastEnd = 0;
  return lyricWords.map((w, idx) => {
    const base = {
      text: w.text,
      line: w.line,
      sentenceEnd: w.sentenceEnd,
    };
    const asrIdx = matchedIndex[idx];
    if (asrIdx >= 0) {
      const asr = asrWords[asrIdx];
      let start = Math.max(lastEnd, Math.min(durationMs - 2, Math.round(asr.start * 1000)));
      let end = Math.max(start + 1, Math.min(durationMs, Math.round(asr.end * 1000)));
      if (end > start && end <= durationMs) {
        lastEnd = end;
        return {
          ...base,
          start,
          end,
          review: matchedSim[idx] < 1,
        };
      }
    }
    if (w.anchor != null) {
      const anchorMs = Math.max(lastEnd, Math.min(durationMs - 2, Math.round(w.anchor * 1000)));
      const endMs = w.until != null
        ? Math.max(anchorMs + 1, Math.min(durationMs, Math.round(w.until * 1000)))
        : Math.min(durationMs, anchorMs + 280);
      if (endMs > anchorMs) {
        lastEnd = endMs;
        return {
          ...base,
          start: anchorMs,
          end: endMs,
          review: true,
        };
      }
    }
    return {
      ...base,
      unresolved: true,
    };
  });
}

export async function onRequestPost({ request, env }) {
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();

  const send = async (obj) => {
    await writer.write(encoder.encode(JSON.stringify(obj) + '\n'));
  };

  (async () => {
    try {
      const form = await request.formData();
      const file = form.get('file');
      const lyricsText = String(form.get('lyrics') || '');
      const requestedLang = String(form.get('language') || 'auto');
      const durationMs = Math.round(Number(form.get('duration') || 0));
      const key =
        String(form.get('apiKey') || '').trim() ||
        String(env.CVOICE_API_KEY || env.ELEVENLABS_API_KEY || '').trim();

      if (!file || typeof file === 'string') {
        await send({ type: 'error', error: 'Arquivo de áudio ausente.' });
        return;
      }
      if (!durationMs || durationMs <= 0) {
        await send({ type: 'error', error: 'Duração do áudio inválida.' });
        return;
      }
      if (key.length < 15) {
        await send({ type: 'error', error: 'Chave CVoice ausente ou inválida.' });
        return;
      }

      const song = parseLyrics(lyricsText);
      if (!song.words.length) {
        await send({ type: 'error', error: 'Cole a letra da música antes de alinhar.' });
        return;
      }

      await send({ type: 'stage', label: 'Enviando áudio para o CVoice…' });

      const sttForm = new FormData();
      sttForm.append('file', file, file.name || 'audio.mp3');
      sttForm.append('model_id', 'scribe_v1');
      sttForm.append('timestamps_granularity', 'word');
      if (requestedLang === 'pt') sttForm.append('language_code', 'por');
      else if (requestedLang === 'en') sttForm.append('language_code', 'eng');
      else if (requestedLang === 'es') sttForm.append('language_code', 'spa');

      const sttRes = await fetch('https://cvoice.ai/api/eleven/v1/speech-to-text', {
        method: 'POST',
        headers: { 'xi-api-key': key },
        body: sttForm,
      });

      if (!sttRes.ok) {
        let code = `http_${sttRes.status}`;
        try {
          const err = await sttRes.json();
          code = err?.detail?.status || err?.detail?.message || code;
        } catch {}
        await send({
          type: 'error',
          error: `O CVoice recusou o áudio ou a chave (${code}). Confira sua cota e tente novamente.`,
        });
        return;
      }

      await send({ type: 'stage', label: 'Alinhando letra com a voz reconhecida…' });

      const sttData = await sttRes.json();
      const asrWords = (Array.isArray(sttData?.words) ? sttData.words : []).filter(
        (w) =>
          (w.type === 'word' || !w.type) &&
          w.text &&
          Number.isFinite(w.start) &&
          Number.isFinite(w.end) &&
          w.end > w.start
      );

      const rows = alignWords(song.words, asrWords, durationMs);
      const isoMap = { por: 'pt', pt: 'pt', eng: 'en', en: 'en', spa: 'es', es: 'es' };
      const finalLang =
        requestedLang !== 'auto'
          ? requestedLang
          : isoMap[String(sttData?.language_code || '').toLowerCase()] ||
            guessLanguage(song.words);

      await send({
        type: 'result',
        rows,
        duration: durationMs,
        language: finalLang,
        provider: 'CVoice',
        method: 'CVoice + alinhamento',
      });
    } catch (err) {
      await send({
        type: 'error',
        error: err?.message || 'Erro interno durante o alinhamento.',
      });
    } finally {
      await writer.close();
    }
  })();

  return new Response(readable, {
    status: 200,
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache',
    },
  });
}
