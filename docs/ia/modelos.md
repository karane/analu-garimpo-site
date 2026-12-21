# Modelos de IA para a Society Intelligence — comparação e recomendação (11/12/2026)

**Status: NENHUM modelo real está conectado.** Existe a interface substituível (`runtime/lib/models/`), um modelo de teste (mock) e um adaptador do Ollama **desligado por padrão**. Conectar exige sua decisão (abaixo).

## O computador (medido nesta máquina)
| Item | Valor |
|---|---|
| CPU | Intel i5-12450HX, 8 núcleos / 12 threads |
| RAM | 15,7 GB |
| GPU | NVIDIA RTX 3050 Laptop, **6 GB** de VRAM (o Windows reporta 4 GB por limitação do campo; `nvidia-smi` confirma 6144 MiB) + Intel UHD |
| Disco C: | **19 GB livres** (apertado: cada modelo ocupa 2–5 GB) |
| Já instalado | Ollama 0.40.16 (escuta só em 127.0.0.1), Claude Code, Codex CLI; LM Studio **não** instalado |
| Modelos já no Ollama | qwen3.5:4b, phi4-mini:3.8b, granite4:3b, qwen3:4b, qwen3:4b-instruct-2507, qwen3:8b, qwen2.5:7b, qwen2.5:3b |

### Teste de desempenho (prompt fictício, sem dados do projeto)
| Modelo | Tamanho | Velocidade de geração | Observação |
|---|---|---|---|
| qwen3:4b-instruct-2507 (Q4) | 2,5 GB | **≈ 43 tokens/s** | cabe inteiro na GPU; carga a frio ≈ 14 s |
| qwen3:8b (Q4) | 5,2 GB (6,0 GB em uso) | ≈ 12 tokens/s | não cabe na GPU: 30 % CPU / 70 % GPU; lento |
Estimativa: uma legenda de ~120 tokens leva ≈ 3 s com o 4B (fora a carga a frio). Resultado vale para esta máquina com ela ociosa.

## Comparação
| Opção | Custo | Privacidade | Automação recorrente | Licença / termos (evidência) | Veredito |
|---|---|---|---|---|---|
| **Ollama + modelo local (4B)** | R$ 0 | **Nada sai do computador** | Sim, enquanto o notebook estiver ligado | Licença do **modelo** é o que importa: Qwen em geral Apache 2.0 (conferir o cartão de cada checkpoint); Llama tem licença própria; Gemma tem termos próprios. Licença do próprio Ollama: **não confirmada nesta pesquisa** (verificar no repositório oficial). Fontes: resumos de buscas, não os textos integrais. | **Recomendado** |
| LM Studio | R$ 0 | Local | Sim (servidor local), mas aplicativo de interface | Gratuito também para trabalho desde jul/2025 (blog oficial do LM Studio); termos de ago/2026 **não lidos integralmente**; app não é código aberto | Alternativa equivalente; **desnecessária** (Ollama já instalado; disco curto) |
| Claude Code (`claude -p`) | Depende do plano | Dados vão à Anthropic | **Não presumir.** A documentação oficial descreve o modo `-p`, mas a página legal diz que o login por assinatura (OAuth) é para uso ordinário do Claude Code, e que produtos construídos sobre o SDK devem usar chave de API (cobrada) | Docs oficiais (resumo de busca). Há indício de mudança de cobrança do SDK em jun/2026 visto só em uma tradução — **não confirmado** | Usar **como assistente de desenvolvimento**, não como motor do runtime |
| Codex CLI | Depende do plano | Dados vão à OpenAI | **Não confirmado**: não encontrei regra sobre execução programada; pelas páginas, usa franquia compartilhada do plano | Termos do ChatGPT/Codex (não lidos integralmente) | Idem: assistente de desenvolvimento |
| API Gemini (nível gratuito) | R$ 0 com cota | **Desfavorável**: os termos do nível gratuito dizem que conteúdo enviado e respostas podem ser usados para melhorar produtos e revisados por pessoas | Limitado por cota | Termos oficiais (resumo de busca) | **Não usar** com dados de plataformas/produtos |
| Outras APIs com nível gratuito | — | Não avaliadas | — | — | Não pesquisadas (fora do necessário) |

## O que NÃO é permitido pelo projeto (e não será feito)
Endpoints não oficiais, reaproveitar sessão/login do navegador ou do Claude Code/Codex, qualquer contorno de limite. Assinatura existente **não** autoriza integração programática por si só.

## Recomendação
1. **Modelo local via Ollama com `qwen3:4b-instruct-2507-q4_K_M`** (já instalado; 43 tokens/s; 100 % local; R$ 0). Não usar o 8B nesta máquina.
2. Uso esperado: rascunho de legendas/roteiros e classificação de referências, **sempre revisados por pessoa**. Qualidade de um modelo de 4B em português criativo é limitada; ele não substitui a revisão e não verifica fatos (preço/desconto continuam vindo só do cadastro verificado).
3. Mesmo local, o uso de IA continua passando pela Central: a ferramenta pede a permissão **"IA"** (processamento por inteligência artificial) da plataforma do produto; sem ela, bloqueia. Dados de plataformas só entram no modelo se a permissão estiver válida.
4. Limites práticos: notebook precisa estar ligado e com GPU livre; disco com 19 GB livres (evitar baixar mais modelos); contexto padrão do Ollama é pequeno (4096 tokens).

## Para conectar (depende de você — quando quiser)
`$env:MODEL_ENABLE_LOCAL="1"; $env:OLLAMA_MODEL="qwen3:4b-instruct-2507-q4_K_M"` no ambiente do runtime e registrar a decisão aqui. O adaptador só aceita endereço local, não tem streaming nem ferramentas, e a saída é tratada como dado não confiável.
