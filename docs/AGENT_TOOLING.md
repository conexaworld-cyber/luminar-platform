# Tooling de agentes da Luminar

Decisão do fundador em 24/12/2026: ECC + wshobson para engenharia; PyModel Designer Skill assume o design no lugar do Open Design. Somente ferramentas de desenvolvimento; nenhuma dependência do Next.js, Vercel ou Supabase.

## Fontes fixadas

| Ferramenta | Fork | Revisão |
|---|---|---|
| wshobson/agents | https://github.com/conexaworld-cyber/agents | `a9ef5575c0232ded3cc5fcdce09bc4cef249d1b5` |
| PyModel Designer Skill | https://github.com/conexaworld-cyber/designer-skill | `ae7242f56806e393bda858066082965c34db37ef` |
| Designer MCP (npm oficial) | @pymodel/designer-skill-mcp | 0.27.0 |

MIT: preservar LICENSE e autoria em qualquer cópia. Atualizações dos forks não mudam automaticamente os pins. Revisar diffs de upstream e revalidar antes de trocar hashes. Não executar scripts/hooks de terceiros automaticamente.

## Responsabilidades e ordem

1. ECC: plano curto, TDD, autorização, isolamento, qualidade e revisão final. Manter a configuração ECC existente.
2. wshobson: especialista somente quando a necessidade justificar. TypeScript (typescript-pro, typescript-advanced-types), backend (backend-architect), DB (database-architect, sql-optimization-patterns), testes (test-automator, javascript-testing-patterns, e2e-testing-patterns), revisão (code-reviewer, code-review-excellence) e segurança (security-auditor, threat-mitigation-mapping). Se houver sobreposição, o ECC coordena e consolida um único plano. Perfis Markdown em plugins/*/agents podem orientar o host; eles não são subagentes nativos automaticamente. Delegar somente quando permitido pelo host e quando a tarefa justificar. Nenhuma autonomia para aprovar release.
3. PyModel: antes de design, ler DESIGN.md e docs/DESIGN_SYSTEM.md, identificar escopo e estados, seguir a skill fixada. MCP, quando observado: get_preflight_brief → load_project_context → dispatch_intent → get_reference → revisão estática review_and_gate. O host verifica renderização (desktop/tablet/mobile), acessibilidade, interação e regressão. Sem MCP, consultar diretamente SKILL.md e reference/. Não confundir detector estático com aprovação visual. Preservar marca, tokens, fluxos, dados reais e acessibilidade; não copiar interfaces proprietárias.
4. Gates existentes Quality e Database continuam. O smoke histórico OpenDesign é apenas histórico/fallback manual, não um critério de design futuro; não remover checks obrigatórios existentes nesta mudança. Se a proteção da main exigir esse check, migrar a proteção somente com autorização.

## Instalação por checkout Codex

Node >=22, Git e Bash. Execute `bash scripts/setup-agent-tooling.sh` na raiz da cópia de trabalho; o script busca apenas os commits fixados, não executa código upstream, instala via links locais de skills, preserva ECC e falha diante de colisões. A pasta de fontes e os links locais são ignorados por Git; configuração reproduzível está no repositório. Reinicie a sessão Codex e confira skills. `bash scripts/setup-agent-tooling.sh --check` verifica fontes e links sem rede.

Para o MCP no ambiente de desenvolvimento, se disponível e autorizado pelo host:
```bash
codex mcp add designer-skill --env NIBLET_DISABLED=1 -- npx -y @pymodel/designer-skill-mcp@0.27.0
codex mcp list
```
Não sobrescrever servidor existente sem inspeção. Após reiniciar o cliente, conferir efetivamente tools/list (get_preflight_brief, dispatch_intent, review_and_gate). Não assumir que configuração equivale a conexão. O smoke isolado do npm 0.27.0 inicializou e listou as três ferramentas requeridas; as ferramentas opcionais ainda aparecem apesar de NIBLET_DISABLED=1. O código de readiness retorna antes da chamada de rede se desativado; não as invoque. Nenhum token Niblet foi configurado nem chamada de catálogo realizada. O clone Git local foi bloqueado por TLS; não contornar verificação do certificado. O setup local completo não foi validado. Usar stdio local, sem chaves, sem Niblet e sem servidor HTTP. Não adicionar ao package.json nem ao build/deploy da aplicação. Não passar credenciais de produção ao processo.

A instalação de skills e a disponibilização de MCP são independentes. Quatro perfis TOML específicos da Luminar em `.codex/agents/` adaptam os especialistas wshobson para o host Codex, com sandbox read-only: code-reviewer, security-auditor, backend-architect e test-automator. O modelo é herdado; não instalar o conjunto inteiro de agentes via adapter. Conferir a descoberta efetiva pelo host antes de afirmar que estão ativos. Se o host não suportar perfis locais, consultar os Markdown fixados como referência. Não instalar catálogo inteiro, plugins externos ou camadas pagas. Os forks são públicos: nunca enviar segredos ou código privado para eles.

## Status da beta

Produção permanece no deploy já publicado: cadastro/login e Garimpo público estão ativos. Consulta autenticada de 24/12/2026 20:54 BRT retornou 50 ofertas reais; uma reserva confirmada, limites 6000 por 3630 s e 12 por conta/3600 s. Atribuição de link individual e mídia paga não liberadas. Nenhuma mudança de aplicação, schema, flags, limites, credenciais ou produção neste incremento.
