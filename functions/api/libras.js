export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const task = String(url.searchParams.get('task') || '').trim();

  if (!/^\d{1,10}$/.test(task)) {
    return Response.json({ error: 'Identificador de tarefa VLibras inválido.' }, { status: 400 });
  }

  try {
    const metaRes = await fetch(`https://wikiback.vlibras.gov.br/object-task/${task}/2`);
    if (!metaRes.ok) {
      return Response.json({ error: 'Clipe VLibras não encontrado.' }, { status: 404 });
    }

    const items = await metaRes.json();
    const path = Array.isArray(items) && items[0]?.path ? String(items[0].path).replace(/^\/+/, '') : '';
    if (!path || path.includes('..')) {
      return Response.json({ error: 'Clipe VLibras indisponível.' }, { status: 404 });
    }

    const videoRes = await fetch(`https://wikiback.vlibras.gov.br/download/${path}`);
    if (!videoRes.ok || !videoRes.body) {
      return Response.json({ error: 'Falha ao baixar vídeo do VLibras.' }, { status: 502 });
    }

    return new Response(videoRes.body, {
      status: 200,
      headers: {
        'Content-Type': 'video/mp4',
        'Cache-Control': 'public, max-age=604800',
        'X-Content-Type-Options': 'nosniff',
        'X-Libras-Source': 'VLibras',
      },
    });
  } catch {
    return Response.json({ error: 'Erro ao consultar o servidor VLibras.' }, { status: 502 });
  }
}
