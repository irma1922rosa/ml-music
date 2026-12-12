# ML Music — Projeto Completo para Cloudflare Pages

Este pacote contém todo o frontend recuperado e todas as rotas `/api/*` recriadas em **Cloudflare Pages Functions** (`functions/api/`):

- `GET /api/config` — configuração do provedor CVoice
- `POST /api/check-key` — validação da chave CVoice (ElevenLabs `sk_...`)
- `POST /api/align` — transcrição por palavra + alinhamento com a letra (streaming NDJSON)
- `POST /api/export` — exportação de `.srt` e projeto `.json`
- `POST /api/import` — importação de `.srt` e projeto `.json`
- `POST /api/ines-plan` — plano do modo **Apenas INES** com lematização e busca ampliada
- `GET /api/libras` — proxy de vídeos do VLibras
- `GET /api/ines` — proxy de vídeos do INES

## Como hospedar na Cloudflare Pages (grátis)

> **Importante:** Como o site usa `functions/api/*` para o backend, **não** use "Direct Upload" apenas da pasta `public/` pelo navegador (o Direct Upload pelo painel web não envia a pasta `functions/`). Use uma das duas opções abaixo:

### Opção 1 — Pelo GitHub (mais fácil, sem precisar de terminal)
1. Crie um repositório no GitHub e envie todos os arquivos e pastas deste ZIP (`public/`, `functions/`, `wrangler.toml`).
2. Acesse o painel da **Cloudflare** → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Selecione o repositório:
   - **Build command:** deixe em branco
   - **Build output directory:** `public`
4. Clique em **Save and Deploy**.

### Opção 2 — Pelo terminal com Wrangler (1 comando)
Na pasta extraída do projeto, execute:
```bash
npx wrangler pages deploy public --project-name=ml-music
```
O Wrangler detecta automaticamente `functions/api/*` na raiz e publica tudo junto.

### Chave fixa no servidor (opcional)
Se quiser que o site já venha com uma chave CVoice configurada sem precisar digitar na interface, adicione a variável de ambiente secreta `CVOICE_API_KEY` nas configurações do projeto na Cloudflare Pages (**Settings → Environment variables**).
