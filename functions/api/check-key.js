export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Requisição inválida.' }, { status: 400 });
  }

  const key = String(body?.apiKey || '').trim() ||
    String(env.CVOICE_API_KEY || env.ELEVENLABS_API_KEY || '').trim();

  if (key.length < 15) {
    return Response.json(
      { error: 'Informe uma chave CVoice válida.' },
      { status: 400 }
    );
  }

  try {
    const res = await fetch('https://cvoice.ai/api/eleven/v1/user', {
      method: 'GET',
      headers: { 'xi-api-key': key },
    });

    if (!res.ok) {
      let code = `http_${res.status}`;
      try {
        const errData = await res.json();
        code = errData?.detail?.status || errData?.detail?.message || code;
      } catch {}
      return Response.json(
        {
          error: `O CVoice recusou a chave. Confira se ela foi criada na conta do serviço selecionado. Código do serviço: ${code}.`,
        },
        { status: 400 }
      );
    }

    return Response.json({
      ok: true,
      message: 'Chave CVoice confirmada. Conta pronta para alinhamento.',
    });
  } catch {
    return Response.json(
      { error: 'Não foi possível conectar ao CVoice agora. Tente novamente.' },
      { status: 502 }
    );
  }
}
