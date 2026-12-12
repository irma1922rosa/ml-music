import { createInesIndex, buildInesPlan } from '../../public/ines-only-plan.mjs';

let cachedIndex = null;

async function getIndex(request, env) {
  if (cachedIndex) return cachedIndex;

  const fetchAsset = async (path) => {
    const url = new URL(path, request.url);
    const res = env.ASSETS ? await env.ASSETS.fetch(url) : await fetch(url);
    if (!res.ok) throw new Error(`Falha ao carregar ${path}`);
    return res.json();
  };

  const [catalogData, packData] = await Promise.all([
    fetchAsset('/ines-catalog.json'),
    fetchAsset('/ines-pack.json').catch(() => ({ files: [] })),
  ]);

  const entries = Array.isArray(catalogData) ? catalogData : catalogData.entries || [];
  const cached = new Set(Array.isArray(packData?.files) ? packData.files : []);
  cachedIndex = createInesIndex(entries, cached);
  return cachedIndex;
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const rows = Array.isArray(body?.rows) ? body.rows : [];
    const language = body?.language || 'auto';

    if (!rows.length) {
      return Response.json({ error: 'Nenhuma palavra sincronizada para montar o plano.' }, { status: 400 });
    }

    const index = await getIndex(request, env);
    const plan = buildInesPlan(rows, index, language);

    return Response.json({
      plan,
      catalogSummary: {
        totalRecords: index.totalRecords,
        inesEntries: index.playableEntries,
      },
    });
  } catch (err) {
    return Response.json(
      { error: err?.message || 'Não foi possível preparar os sinais do INES.' },
      { status: 500 }
    );
  }
}
