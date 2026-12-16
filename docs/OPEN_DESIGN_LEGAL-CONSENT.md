# Open Design — Confirmação legal no cadastro

Status: primeira implementação responsiva no fluxo de cadastro. Documentos continuam draft e não podem ser aceitos como versões vigentes.

## Objetivo

Permitir que a pessoa leia e tome duas decisões distintas e informadas, sem transformar ciência da Política de Privacidade em consentimento genérico.

## Hierarquia e interação

1. Campos de nome, e-mail e senha.
2. Bloco legal com duas caixas independentes: aceite dos Termos e ciência da Política.
3. Cada linha possui link visível para o documento em rota própria.
4. Criar conta valida ambas as caixas e os campos; erros aparecem no controle correspondente.
5. Servidor exige duas versões publicadas/atuais e verifica SHA-256 do texto.
6. Após confirmação do e-mail, callback verifica o comprovante HMAC e grava o histórico. Falha não cria workspace.

## Estados

- Minuta não vigente: página informa que o documento está em elaboração; cadastro real bloqueado.
- Versão publicada: página mostra versão, data de publicação e conteúdo integral.
- Aceite pendente: validação individual de cada caixa.
- Documento alterado antes da confirmação: voltar e rever versões atuais.
- Registro falhou: nenhum workspace provisionado.
- Documento novo pós-login: exigir confirmação da nova versão.

## Princípios visuais e acessibilidade

- Identidade clean da Luminar; sem wizard longo ou tela legal cheia de controles.
- Linguagem simples, sem termos técnicos como hash/HMAC/version_id.
- Checkboxes e links independentes, foco de teclado e erros associados.
- Layout de uma coluna no mobile.
- Nunca apresentar draft como documento vigente.

## Critérios de aceite

- [x] Termos e Política com caixas independentes.
- [x] Links para documentos separados.
- [x] Páginas informam que as minutas não estão vigentes.
- [x] Cadastro exige ambas as confirmações.
- [x] Server vincula e-mail e versões num comprovante HMAC.
- [x] Callback revalida e registra após email confirmado.
- [x] Gravação não pode ser feita por INSERT direto do usuário.
- [ ] Aprovar e publicar documentos finais.
- [ ] Testar fluxo real com SMTP e mailbox dedicado.
