export async function onRequestPost({ request }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Dados inválidos para exportação.' }, { status: 400 });
  }

  const rows = Array.isArray(body?.rows) ? body.rows : [];
  const duration = Number(body?.duration) || 0;
  const format = body?.format || 'srt';
  const language = body?.language || 'auto';

  if (!rows.length) {
    return Response.json({ error: 'Nenhuma palavra para exportar.' }, { status: 400 });
  }

  if (format === 'project') {
    const payload = JSON.stringify({ version: 1, duration, language, rows }, null, 2);
    return new Response(payload, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="ML_Music_revisao.json"',
      },
    });
  }

  const stamp = (ms) => {
    const n = Math.max(0, Math.round(ms));
    const f = (x) => String(x).padStart(2, '0');
    return (
      f(Math.floor(n / 3600000)) +
      ':' +
      f(Math.floor(n / 60000) % 60) +
      ':' +
      f(Math.floor(n / 1000) % 60) +
      ',' +
      String(n % 1000).padStart(3, '0')
    );
  };

  let previous = 0;
  const blocks = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const start = Math.round(Number(r.start));
    const end = Math.round(Number(r.end));
    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < previous ||
      end <= start ||
      (duration > 0 && end > duration) ||
      !r.text ||
      /\s|-->|[<>]/.test(r.text)
    ) {
      return Response.json(
        { error: `Confira o tempo e o texto da palavra ${i + 1}.` },
        { status: 400 }
      );
    }
    previous = end;
    blocks.push(`${i + 1}\r\n${stamp(start)} --> ${stamp(end)}\r\n${r.text}\r\n\r\n`);
  }

  return new Response(blocks.join(''), {
    status: 200,
    headers: {
      'Content-Type': 'application/x-subrip; charset=utf-8',
      'Content-Disposition': 'attachment; filename="ML_Music_letra.srt"',
    },
  });
}
