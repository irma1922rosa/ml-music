# ML Music

Cloudflare Pages: arquivos estáticos em `public/`, rotas em `functions/api/` e binding opcional Workers AI já configurado em `wrangler.toml`. A correção de ritmo não altera o backend, as chamadas ao Workers AI, a API CVoice nem adiciona chaves ou dependências.

## Ritmo no modo Apenas INES

O problema anterior era distribuir até cinco sinais em um verso usando a quantidade de letras, com intervalos a partir de 0,55 s, e depois comprimir 78% de cada clipe no intervalo escolhido. Por exemplo, cinco clipes de 2,67 s em três segundos exigiriam aproximadamente 3,47× de velocidade.

A duração agora é medida no navegador ao validar cada MP4, inclusive variantes e arquivos normalizados. Depois da verificação dos clipes, `public/libras-rhythm.mjs` calcula o tempo necessário para percorrer de 10% a 88% de cada arquivo, com aceleração máxima de 1,25×. Conceitos que não cabem são resumidos no relatório; a negação e seu conceito principal são preservados. A ordenação dos conceitos selecionados permanece.

Uma variante curta do mesmo conceito pode recuperar um verso isolado. Versos vizinhos muito curtos podem compartilhar seu intervalo no vídeo, limitados a oito segundos e sem cruzar pausas acima de 220 ms. A origem de cada verso permanece em `sourceVerses`; áudio, palavras e timestamps do SRT não são modificados. Sobras de tempo permitem preparação/repouso, em vez de câmera lenta extrema. O compositor também impede que uma mudança tardia de arquivo ultrapasse o limite de velocidade.

Se nem variantes nem agrupamento permitirem articular os conceitos essenciais em um trecho isolado, a exportação avisa qual intervalo precisa de revisão. O SRT continua disponível. Não é matematicamente possível manter simultaneamente um movimento completo, um limite de velocidade e um intervalo vocal arbitrariamente curto.

O modo **INES e VLibras** conserva o planejador e a interpolação anteriores. O catálogo e as rotas Pages/Workers AI permanecem os do repositório.

## Verificação

Com Node 22 ou mais recente:

```sh
npm test
```

Os testes incluem a regressão de velocidade, duração real dos clipes, negação, agrupamento e instrumentais, variantes curtas, arquivos normalizados, cancelamento, modo combinado e compatibilidade com a resposta do backend Pages/Workers AI. O teste do Workers AI usa um substituto local e não consome a cota do serviço.

Validação desta correção: 17 testes automatizados aprovados e uma exportação real no navegador de quatro segundos, 1920×1080, H.264 + AAC, com os timestamps do SRT preservados. A música POR AÍ completa não foi validada porque seu SRT/áudio de entrada não foi fornecido junto ao repositório.
