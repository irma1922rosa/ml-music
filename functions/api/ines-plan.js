import {
  createInesIndex,
  buildInesPlan,
  searchInes,
  timeInesSigns,
  detectInesLanguage,
} from '../../public/ines-only-plan.mjs';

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

function basicSign(sign) {
  const { palavra, video, source, cached, keyMode, concept, method, alternatives } = sign;
  return { palavra, video, source, cached, keyMode, concept, method, alternatives };
}

async function enrichWithWorkersAI(plan, index, env, language) {
  if (!env?.AI) return plan;

  const targets = plan
    .map((verse, idx) => ({ verse, idx }))
    .filter(({ verse }) => verse.approximate || (verse.missing && verse.missing.length > 0))
    .slice(0, 24);

  if (!targets.length) return plan;

  const lines = targets
    .map(({ verse, idx }) => `${idx}: ${verse.text}`)
    .join('\n');

  const prompt = `Você é um intérprete de Libras. Para cada verso numerado abaixo (em ${language === 'en' ? 'inglês' : language === 'es' ? 'espanhol' : 'português'}), traduza o SENTIDO (gírias, metáforas e expressões idiomáticas) para 1 a 4 palavras-chave simples em português no infinitivo ou substantivo/adjetivo base (ex: AMOR, QUERER, LUTAR, TRISTE, SONHO, NAO) que existam em dicionário de Libras. Coloque negações (NAO, NUNCA) no final.
Responda APENAS um JSON válido no formato {"0":["palavra1","palavra2"],...} sem texto extra.

Versos:
${lines}`;

  try {
    const res = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
      messages: [
        { role: 'system', content: 'Responda apenas JSON válido mapeando o índice do verso para uma lista de palavras-chave em português.' },
        { role: 'user', content: prompt },
      ],
      max_tokens: 700,
    });

    const rawText = String(res?.response || res?.text || '').trim();
    const match = rawText.match(/\{[\s\S]*\}/);
    if (!match) return plan;

    const parsed = JSON.parse(match[0]);
    for (const { verse, idx } of targets) {
      const suggestions = parsed[String(idx)];
      if (!Array.isArray(suggestions) || !suggestions.length) continue;

      const capacity = Math.max(1, Math.min(5, Math.floor((verse.end - verse.start) / 550)));
      const found = [];
      for (const word of suggestions) {
        const sign = searchInes(String(word || ''), index);
        if (sign && !found.some((s) => s.concept === sign.concept)) {
          found.push({ ...basicSign(sign), method: 'adaptação IA' });
        }
      }

      if (!found.length) continue;
      if (verse.approximate || found.length > verse.signs.length) {
        const selected = found.slice(0, capacity);
        verse.signs = timeInesSigns(selected, verse.start, verse.end);
        verse.approximate = false;
        verse.adaptations = [
          ...(verse.adaptations || []).filter((a) => !a.startsWith('Verso sem equivalência')),
          `Interpretação semântica (Workers AI) → ${selected.map((s) => s.palavra).join(' + ')}`,
        ];
        const pool = [...selected, ...(verse.recoverySigns || [])];
        verse.recoverySigns = [...new Map(pool.map((s) => [s.video, s])).values()].slice(0, 8);
      }
    }
  } catch {
    // Fallback silencioso para o plano determinístico se o Workers AI não estiver ativo
  }

  return plan;
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const rows = Array.isArray(body?.rows) ? body.rows : [];
    let language = body?.language || 'auto';

    if (!rows.length) {
      return Response.json({ error: 'Nenhuma palavra sincronizada para montar o plano.' }, { status: 400 });
    }

    if (!['pt', 'en', 'es'].includes(language)) {
      language = detectInesLanguage(rows);
    }

    const index = await getIndex(request, env);
    const plan = buildInesPlan(rows, index, language);
    await enrichWithWorkersAI(plan, index, env, language);

    return Response.json({
      plan,
      aiEnhanced: Boolean(env?.AI),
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
