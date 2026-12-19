# E-mail transacional do Supabase Auth — Luminar

Status em 18/12/2026: SMTP configurado no Supabase e comprovado por envio real via Resend; domínio de envio verificado; Site URL e Redirect URLs de produção configuradas; templates de confirmação e recuperação salvos no painel. A autenticação pública permanece bloqueada até revisão e aprovação jurídica dos documentos vigentes.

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
- A mensagem de recuperação anterior usou o destino padrão da raiz do site, o que não concluía o callback de sessão esperado pela aplicação. O fluxo TokenHash + POST deste incremento corrige esse desenho; precisa ser validado após deploy e atualização do template.
- A conta técnica de teste teve o e-mail confirmado e registrou sessão após o convite. Isso não representa liberação pública nem teste completo de login da aplicação.

## Sequência de verificação antes de liberar

1. Confirmar SMTP, From address e Sender name no Supabase.
2. Manter Site URL e Redirect URLs exatas de produção e desenvolvimento.
3. Manter os modelos Confirm signup e Reset password alinhados com os arquivos versionados.
4. Conferir que confirmação de e-mail está ligada e autoconfirmação desligada.
5. Manter rastreamento de link desligado no provedor.
6. Manter as variáveis públicas de produção da Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e `NEXT_PUBLIC_SITE_URL`.
7. Publicar Termos e Política somente após preencher dados reais do controlador, inventário de dados, finalidades/bases, fornecedores, transferências, retenção, direitos, segurança e regras comerciais; obter revisão e aprovação jurídica documentadas.
8. Atualizar `LUMINAR_LEGAL_CONSENT_READY` somente após os documentos finais publicados e o ledger de versões validado.
9. Habilitar `LUMINAR_AUTH_ENABLED` apenas em incremento de liberação aprovado, depois de testes reais de cadastro, confirmação, login, recuperação e redefinição.
10. Verificar os eventos de entrega no Resend e o estado de sessão no Supabase.

## Bloqueios mantidos

- Termos de Uso e Política de Privacidade continuam como `2026.12-draft.1`, `status=draft` e `is_current=false`.
- Cadastro público, login e recuperação pela interface da Luminar continuam em modo de prévia.
- O SMTP está funcionando, mas isso não autoriza liberar a autenticação nem publicar os documentos.
- Nenhuma migration remota foi aplicada neste incremento.
