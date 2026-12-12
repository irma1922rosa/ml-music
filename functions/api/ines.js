import { inesClipURL } from '../../public/ines-file.mjs';

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const file = url.searchParams.get('file') || '';

  let targetUrl;
  try {
    targetUrl = inesClipURL(file);
  } catch {
    return Response.json({ error: 'Arquivo de sinal INES inválido.' }, { status: 400 });
  }

  try {
    const videoRes = await fetch(targetUrl);
    if (!videoRes.ok || !videoRes.body) {
      return Response.json({ error: 'Clipe do INES não encontrado.' }, { status: 404 });
    }

    return new Response(videoRes.body, {
      status: 200,
      headers: {
        'Content-Type': 'video/mp4',
        'Cache-Control': 'public, max-age=604800',
        'X-Content-Type-Options': 'nosniff',
        'X-Libras-Source': 'INES',
      },
    });
  } catch {
    return Response.json({ error: 'Erro ao consultar o servidor do INES.' }, { status: 502 });
  }
}
