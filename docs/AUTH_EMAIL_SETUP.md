# E-mail transacional do Supabase Auth — Luminar

Status em 19/12/2026: SMTP configurado no Supabase e comprovado por envio real via Resend; domínio de envio verificado; Site URL e Redirect URLs de produção configuradas. O fluxo técnico de recuperação está **validado no nível de rota/intersticial**, com testes automatizados e smoke test de produção usando TokenHash sintético. As mensagens reais de recuperação foram entregues pelo Resend. Nenhum token real foi consumido e nenhuma senha de usuário foi alterada durante a validação; o link real foi preservado para não ser consumido automaticamente. A autenticação pública permanece bloqueada até que os documentos legais sejam preenchidos, aprovados e publicados.

## Domínio de envio verificado

O domínio `mail.shiqi.com.br` está verificado no Resend, com envio habilitado na região `sa-east-1`. Open tracking e click tracking permanecem desligados. Não habilite rastreamento de links para mensagens do Supabase Auth: a reescrita de links pode invalidar tokens de confirmação e recuperação.

## Valores de SMTP do Resend

Configuração confirmada em Supabase → Authentication → SMTP Settings:

- Host: `smtp.resend.com`
- Port: `465` (TLS implícito)
- Username: `resend`
- Password: API key do Resend com permissão `sending_access`, restrita ao domínio `mail.shiqi.com.br`.
- Sender email: `no-reply@mail.shiqi.com.br`.
- Sender name: `Luminar`.

A senha SMTP é a API key. Não a grave no Git, em variáveis `NEXT_PUBLIC_*`, em logs ou em mensagens. A chave deve permanecer somente no cofre de credenciais do Supabase.

## Site URL e Redirect URLs

Enquanto o domínio próprio do aplicativo não estiver oficialmente conectado à Vercel:

- Site URL: `https://luminar-platform-app.vercel.app`
- Redirect URL exata de produção: `https://luminar-platform-app.vercel.app/auth/callback`
- Redirect URL local de desenvolvimento: `http://localhost:3000/auth/callback`

A URL pública de produção também está configurada em `NEXT_PUBLIC_SITE_URL`; localhost permanece exclusivo de Development. Não use curingas amplos. Quando um domínio próprio for conectado ao aplicativo, atualizar variável, Site URL e allowlist no mesmo incremento.

## Templates de e-mail

Os arquivos versionados são:

- Signup / Confirm signup: `supabase/templates/auth-confirmation.html`
- Recovery / Reset password: `supabase/templates/auth-recovery.html`

O modelo de confirmação de cadastro usa `{{ .ConfirmationURL }}` dentro de `/auth/email-link`. O intersticial valida host, caminho, tipo e callback assinado; não consome o token no carregamento. A confirmação só prossegue pelo botão humano e mantém o callback de aceite legal assinado.

O modelo de recuperação usa `{{ .TokenHash }}` e encaminha para `/auth/email-link?token_hash=...&type=recovery`. A página inicial apenas valida o formato e apresenta um formulário explícito. O formulário envia o token por POST same-origin para `/auth/confirm`; o servidor verifica o TokenHash com `verifyOtp`, cria a sessão segura por cookie e redireciona para `/update-password`. Um GET de pré-carregamento de e-mail não consome o token.

**Ação operacional após o deploy deste incremento:** atualizar novamente o template **Reset password** no Supabase com o arquivo `supabase/templates/auth-recovery.html`. O template atual salvo no painel ainda pode estar usando `{{ .ConfirmationURL }}`. Não é necessário alterar o modelo **Confirm signup** neste incremento.

Mantenha confirmação de e-mail habilitada e `mailer_autoconfirm=false`. Não direcione o modelo de cadastro para `/onboarding` sem passar pelo callback assinado existente.

## Evidências já obtidas

- Convite de usuário enviado pelo Supabase Auth e registrado como `delivered` pelo Resend.
- Mensagem de recuperação enviada pelo painel do Supabase e registrada como `delivered`.
- Remetente observado: `Luminar <no-reply@mail.shiqi.com.br>`.
- A mensagem de recuperação anterior usou o destino padrão da raiz do site, o que não concluía o callback de sessão esperado pela aplicação. O fluxo TokenHash + POST corrige esse desenho. O intersticial, a proteção contra consumo por scanner, a validação same-origin, o POST de confirmação, o redirecionamento para `/update-password` e a resposta `no-store` foram cobertos por testes automatizados e smoke test de produção com token sintético.
- A conta técnica de teste teve o e-mail confirmado e registrou sessão após o convite. Isso não representa liberação pública nem teste completo de login da aplicação.

## Estado de validação e sequência antes da liberação pública

1. [x] SMTP, remetente e domínio de envio verificados.
2. [x] Site URL e Redirect URLs exatas de produção configuradas.
3. [x] Templates versionados de confirmação e recuperação preparados; a mensagem de recuperação foi entregue pelo Resend.
4. [x] Intersticial scanner-safe, TokenHash, POST same-origin e redirecionamento para atualização de senha aprovados nos testes automatizados e smoke test de produção sintético.
5. [x] Testes de rota garantem que GET/pré-carregamento não consome o token.
6. [ ] Publicar Termos e Política somente depois de preencher dados reais do controlador, inventário de dados, finalidades/bases, fornecedores, transferências, retenção, direitos, segurança e regras comerciais, com revisão jurídica documentada.
7. [ ] Atualizar `LUMINAR_LEGAL_CONSENT_READY` somente após publicação válida e ledger de versões conferido.
8. [ ] Habilitar `LUMINAR_AUTH_ENABLED` somente após os gates jurídicos e testes de cadastro, confirmação, login e sessão em ambiente liberado.

A ausência de consumo de um token real é intencional e não invalida a validação técnica de rota/intersticial. Ela significa apenas que não foi executada uma troca real de senha por link de e-mail durante esse teste.

## Bloqueios mantidos

- Termos de Uso e Política de Privacidade continuam como `2026.12-draft.1`, `status=draft` e `is_current=false`; o texto disponível ainda é um roteiro com campos obrigatórios em aberto.
- Cadastro público, login e recuperação iniciada pela interface da Luminar continuam em modo de prévia porque `LUMINAR_AUTH_ENABLED=false`. A implementação da recuperação está tecnicamente validada, mas não há troca real de senha a declarar.
- O SMTP está funcionando, mas isso não autoriza liberar a autenticação nem publicar os documentos.
- Nenhuma migration remota foi aplicada neste incremento.
