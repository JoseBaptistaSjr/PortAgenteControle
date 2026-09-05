# CHANGELOG

Uma entrada por **fase concluída** do [roadmap](docs/roadmap.md) — não por PR.
PR individual já está no histórico do Git e na lista de PRs; repetir aqui só
criaria uma terceira cópia para desencontrar.

Cada entrada diz **o que mudou de verdade** e por quê, não a lista de arquivos.

---

## Fase 0 — Fundação

**Data:** 2026-09-05

Documentação e decisões antes da primeira linha de código. O projeto nasce com
escopo escrito, fronteira definida e a política de dados valendo desde o commit
inicial — não depois, quando já houvesse o que consertar.

**O que ficou decidido:**

- **TypeScript nos dois lados, com o domínio num pacote isolado** que não
  importa banco nem HTTP. O motivo, as alternativas descartadas e o que se paga
  por isso estão no [ADR 0001](docs/adr/0001-stack-e-fronteiras.md).
- **Escopo de uma fatia vertical** — apuração diária → cálculo → recibo. A
  tabela de fora de escopo no [roadmap](docs/roadmap.md) lista o que foi
  cortado e por quê.
- **Nenhum arquivo de dados versionado: o seed é código.** Resolve pela
  estrutura o risco de dado pessoal num repositório público, em vez de depender
  de vigilância. Ver [`docs/dados-ficticios.md`](docs/dados-ficticios.md).
- **Cada fato mora num lugar só**, e número que muda vem do CI, nunca de prosa.
  Seção 10 do [`CLAUDE.md`](CLAUDE.md).

**Barreira ativa:** `.githooks/pre-commit` bloqueia formato de dado e de
documento, segredo, e as pastas de dado e de saída que não se versiona.
