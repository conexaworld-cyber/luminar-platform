# ECC Plan — Registro versionado de aceite legal

Status: implementação e validação técnica; publicação dos documentos e ativação Auth bloqueadas por revisão jurídica/configuração.
Data: 16/12/2026.

## 1. Descoberta

A versão anterior utilizava uma única checkbox para Termos e Política, sem persistir a versão exata lida. Isso confundia aceite contratual com ciência de aviso e não criava evidência documental.

## 2. Escopo

Incluído:
- Catálogo versionado com texto integral e SHA-256.
- Registro separado de accepted_terms e acknowledged_privacy.
- Histórico por usuário e versão.
- Verificação do conteúdo contra hash.
- Comprovante HMAC de curta duração, ligado ao e-mail e às versões exatas.
- Callback PKCE que valida e grava após confirmação.
- RLS e GRANTs que impedem escrita direta pelo browser.
- Fluxo de revisão quando uma versão atual muda.
- Testes de segurança e bloqueio do signup real enquanto os documentos forem draft.

Fora:
- Redação jurídica final e determinação das bases legais.
- SMTP/domínio e ativação real do Auth.
- Consentimentos facultativos para marketing/IA/telemetria.
- Retenção legal final e exclusão/anonymização.
- Teste real com mailbox de produção.

## 3. Regras de domínio

- Uma versão published/current por tipo documental.
- Signup exige exatamente uma versão atual de Termos e uma de Política.
- Hash SHA-256 deve corresponder ao texto UTF-8.
- O aceite de Termos e a ciência da Política são ações diferentes.
- Comprovante HMAC liga e-mail normalizado, IDs/tipos/versões/hashes e issued_at.
- Callback valida PKCE, email confirmado, assinatura, validade de 24 horas e equivalência com as versões atuais.
- Timestamp de signup deriva do token assinado; revisão pós-login usa timestamp do servidor.
- Browser não define user_id, versão, timestamp ou evento gravado.
- Falha bloqueia provisionamento do workspace.

## 4. Segurança

- authenticated: SELECT próprio no ledger, nenhum write.
- anon: somente versões published/current do catálogo.
- service_role: SELECT/INSERT no ledger, usado por módulo server-only após validar comprovante.
- Nenhuma RPC pública para gravar histórico.
- Segredos HMAC e Supabase secret só em runtime server-side.
- Sem IP/fingerprint/device ID nesta etapa.

## 5. Open Design

Ver docs/OPEN_DESIGN_LEGAL-CONSENT.md para hierarquia, estados, acessibilidade, mobile e critérios de aceite.

## 6. Critérios de validação

- [x] Migrações live espelhadas no Git com as versões reais.
- [x] RLS e GRANTs revisados.
- [x] Teste rollback-only cobre catálogo, grants, ledger, isolamento e negação de write do usuário.
- [x] Testes unitários para assinatura, adulteração, email binding e expiração.
- [x] E2E para duas caixas e páginas draft.
- [ ] CI do commit final aprovada.
- [ ] Documentos finais aprovados/publicados.
- [ ] Testes reais de Auth/SMTP após configuração.

Nenhum agente ECC externo foi executado; plano e critérios estão registrados para revisão rastreável.
