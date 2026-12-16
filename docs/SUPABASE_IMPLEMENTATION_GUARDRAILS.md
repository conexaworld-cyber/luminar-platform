# Guardrails para implementação Supabase

Status: requisitos técnicos verificados em 2026-12-16. Projeto Supabase novo configurado e baseline de identidade aplicada. Ver docs/DATABASE_BOOTSTRAP.md.

## Estado da plataforma a considerar

- Supabase SSR usa cookies com PKCE para frameworks SSR. O pacote @supabase/ssr ainda está em beta; fixar versão, manter lockfile e revisar cada release antes de atualizar.
- Em Next.js App Router, separar cliente browser e cliente server. Cliente server deve ser criado por request, lendo cookies; o Proxy mantém refresh de sessão.
- Proteger dados server-side validando claims assinadas com getClaims() ou consultando o usuário com getUser() conforme a necessidade. Não tratar getSession() no servidor como validação da identidade.
- Preferir chaves publishable (sb_publishable_) nos contextos públicos autorizados por RLS. Chaves secret (sb_secret_) e service_role são somente server-side; nenhuma variável NEXT_PUBLIC_ pode conter credenciais privilegiadas.
- A plataforma passou a tratar exposição de tabelas do Data API como opt-in por padrão; novos objetos não devem ser considerados automaticamente consultáveis. Revisar schema exposto e grants explicitamente.
- CLI Supabase v3 executa comandos de banco localmente por padrão. Para qualquer comando remoto, indicar explicitamente --remote; alterações hospedadas exigem consentimento explícito e confirmação apropriada. Fixar a versão CLI em CI.

## Default privileges e migrações live

- As default privileges do role postgres para objetos em public foram alteradas para revogar anon/authenticated em tabelas, funções e sequences futuras.
- A tentativa equivalente para supabase_admin foi negada pelo PostgreSQL com permission denied. Não afirmar que esses defaults foram alterados.
- Migrações futuras devem usar o fluxo que cria objetos como postgres ou conter REVOKE/GRANT explícitos no mesmo arquivo; validar privilégios efetivos com has_table_privilege/has_function_privilege.
- A função live provision_personal_workspace é SECURITY INVOKER, search_path vazio e EXECUTE apenas para authenticated.
- A primeira versão restringe workspace a personal. A política de SELECT não consulta workspace_members para evitar recursão; team workspace aguarda novo desenho.

## SSR e sessão

- Implementar um createBrowserClient e um createServerClient separados.
- Criar o server client por request, com getAll/setAll para cookies.
- Usar proxy.ts de acordo com a versão de Next.js instalada no projeto.
- No Proxy, renovar a sessão via getClaims() e devolver exatamente a resposta com cookies/headers atualizados.
- Cookies de sessão nunca devem ser cacheados por CDN; propagar os headers de cache exigidos pelo helper.
- Usar PKCE em fluxos de confirmação de e-mail e recuperação.
- Validar redirects com allowlist local; não aceitar URL de retorno arbitrária.
- Mensagens de recuperação não revelam se o endereço existe.

## Data API, grants e RLS

- RLS em toda tabela/view de schema exposto; grants e policies são duas camadas distintas.
- Revogar acesso anon onde não há leitura pública.
- Conceder a authenticated apenas SELECT/INSERT/UPDATE/DELETE necessários por tabela, sem grants amplos por conveniência.
- Não expor private no Data API.
- Não considerar TO authenticated suficiente: combinar com predicate de membership, ownership e hub entitlement.
- UPDATE precisa de SELECT policy e de USING + WITH CHECK para impedir troca de ownership.
- Views expostas devem usar security_invoker quando suportado, ou ficar em schema não exposto com grants revogados.
- Funções acessíveis pelo Data API precisam de EXECUTE mínimo; REVOKE de função deve considerar também EXECUTE concedido a PUBLIC.
- Preferir SECURITY INVOKER. Qualquer SECURITY DEFINER exige ADR, função em schema não exposto quando possível, search_path fixo/vazio, objetos qualificados, checagem explícita auth.uid(), grants mínimos e revisão por advisors.

## Migrações e validação

- Não ligar o Supabase legado nem reaproveitar seu projeto, Auth, Storage, funções ou secrets.
- Primeiro configurar um projeto Supabase novo e independente, quando a criação e o custo forem autorizados.
- Desenvolver e testar localmente antes de apontar para qualquer projeto hospedado.
- Criar arquivos de migração com o fluxo oficial da versão CLI fixada; não inventar timestamp/nome de migração manualmente.
- Fazer revisão das migrações e das policies antes de aplicar em qualquer banco.
- Para cada tabela exposta, criar teste pgTAP para grants e SELECT/INSERT/UPDATE/DELETE, inclusive tentativas negativas cross-workspace.
- Rodar migration list, testes de banco e advisors de segurança/performance no ambiente de desenvolvimento.
- Gerar tipos TypeScript a partir do schema confirmado, não de um modelo hipotético.
- Nenhum deploy ou migração remota sem autorização expressa.

## Referências oficiais

- SSR: https://supabase.com/docs/guides/auth/server-side
- RLS: https://supabase.com/docs/guides/database/postgres/row-level-security
- Data API: https://supabase.com/docs/guides/api/securing-your-api
- CLI v3: https://supabase.com/changelog/supabase-cli-v3
- Changelog geral: https://supabase.com/changelog.md


## Legal acknowledgement ledger

- legal_document_versions stores version, exact text, SHA-256 and publication state. RLS exposes only published/current rows.
- user_legal_acceptances records accepted_terms and acknowledged_privacy separately.
- authenticated can SELECT own rows only; no client write grant or insert policy. service_role SELECT/INSERT is confined to server-only helper code.
- No public RPC writes legal records.
- Callback validates signed intent, email confirmation and current document hashes before using the privileged server client.
- Do not expose SUPABASE_SECRET_KEY or LEGAL_CONSENT_SIGNING_SECRET through NEXT_PUBLIC_ or commit them.
- Drafts are not current and must not be published without legal approval.
