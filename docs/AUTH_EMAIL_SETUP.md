# E-mail transacional do Supabase Auth — Luminar

Status: modelos e intersticial de confirmação implementados no repositório. SMTP/URLs ainda não foram alterados no Supabase hospedado e nenhum e-mail foi enviado.

## Domínio de envio verificado

O domínio `mail.shiqi.com.br` está verificado no Resend, com envio habilitado na região `sa-east-1`. Open tracking e click tracking permanecem desligados. Não habilite rastreamento de links para mensagens do Supabase Auth: a reescrita de links pode invalidar tokens de confirmação e recuperação.

## Valores de SMTP do Resend

Configure em Supabase → Authentication → SMTP Settings:

- Host: `smtp.resend.com`
- Port: `465` (TLS implícito)
- Username: `resend`
- Password: uma API key do Resend com permissão `sending_access`, restrita ao domínio `mail.shiqi.com.br`.
- Sender email: endereço real e monitorado dentro de `mail.shiqi.com.br` (definir o endereço antes de salvar; não usar um remetente sem monitoramento).
- Sender name: `Luminar`.
- Subject signup: `Confirme seu endereço de e-mail — Luminar`.
- Subject recovery: `Redefina sua senha — Luminar`.

A senha SMTP é a API key. Não a grave no Git, em variáveis `NEXT_PUBLIC_*`, em logs ou em mensagens. A chave deve ser armazenada somente no cofre de credenciais do Supabase. Não foi criada uma nova chave nesta etapa.

## Site URL e Redirect URLs

Enquanto o domínio próprio do aplicativo não estiver configurado no Vercel, usar o domínio de produção já publicado:

- Site URL: `https://luminar-platform-app.vercel.app`
- Redirect URL exata de produção: `https://luminar-platform-app.vercel.app/auth/callback`
- Redirect URL local de desenvolvimento: `http://localhost:3000/auth/callback`

Não use curingas amplos. Quando um domínio próprio for oficialmente conectado ao aplicativo, atualizar `NEXT_PUBLIC_SITE_URL`, Site URL e a allowlist de redirects no mesmo incremento.

## Templates de e-mail

Copie o conteúdo destes arquivos para os respectivos modelos do Supabase:

- Signup / Confirm signup: `supabase/templates/auth-confirmation.html`
- Recovery / Reset password: `supabase/templates/auth-recovery.html`

Os modelos envolvem `{{ .ConfirmationURL }}` em `/auth/email-link`. Essa página valida o host, caminho, tipo e destino internos, mas não consome o token. Só o clique humano no botão abre o link de uso único do Supabase. Isso reduz o risco de scanners automáticos de e-mail consumirem o token antes da pessoa.

Mantenha email confirmation habilitado e `mailer_autoconfirm=false`. Não configure templates para redirecionar diretamente a `/onboarding` ou `/update-password` sem passar pela rota de callback existente.

## Sequência de verificação antes de liberar

1. Salvar SMTP, From address e Sender name no Supabase.
2. Definir Site URL e Redirect URLs exatas.
3. Colar e salvar os dois templates.
4. Conferir no painel que confirmação de e-mail está ligada e autoconfirmação está desligada.
5. Garantir que o domínio de envio não reescreva/trackeie links.
6. Configurar as variáveis públicas de produção no Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e `NEXT_PUBLIC_SITE_URL`.
7. Publicar Termos e Política revisados juridicamente e atualizar `LUMINAR_LEGAL_CONSENT_READY` apenas depois de validar o ledger versionado.
8. Somente após testes reais, definir `LUMINAR_AUTH_ENABLED` para o ambiente aprovado.
9. Executar signup, confirmação, login, recuperação e redefinição com uma caixa de teste dedicada e verificar eventos de entrega no Resend.

## Não realizado neste incremento

- Não foi criada API key do Resend.
- Não foi gravada senha SMTP no Supabase.
- Não foram alteradas configurações de Auth ou Redirect URLs no Supabase.
- Não foi habilitado Auth ou autoconfirmação.
- Não foram publicados documentos legais.
- Não foi enviado e-mail real.
