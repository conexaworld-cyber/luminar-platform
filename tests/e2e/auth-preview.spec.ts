import { expect, test } from "@playwright/test";

test("landing page exposes account entry points", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Entrar", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Cadastre-se grátis" })).toBeVisible();
});

test("registration validates fields and never claims to create an account", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Crie sua conta na Luminar." })).toBeVisible();
  await page.getByRole("button", { name: "Criar conta" }).click();

  await expect(page.getByText("Informe seu nome.")).toBeVisible();
  await expect(page.getByText("Informe um e-mail válido.")).toBeVisible();
  await expect(page.getByText("A senha precisa ter pelo menos 8 caracteres.")).toBeVisible();

  await page.getByLabel("Nome").fill("Pessoa de teste");
  await page.getByLabel("E-mail").fill("pessoa@example.com");
  await page.getByLabel("Senha", { exact: true }).fill("senha-segura-123");
  await page.getByLabel("Confirme sua senha").fill("senha-segura-123");
  await page.getByLabel("Li e aceito os Termos de Uso.").check();
  await page.getByLabel("Li a Política de Privacidade e estou ciente sobre o tratamento de dados descrito.").check();
  await page.getByRole("button", { name: "Criar conta" }).click();

  await expect(page.getByRole("status")).toContainText("Prévia validada");
  await expect(page.getByRole("status")).toContainText("Nenhuma conta foi criada");
});

test("registration catches password mismatch and missing terms acceptance", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Nome").fill("Pessoa de teste");
  await page.getByLabel("E-mail").fill("pessoa@example.com");
  await page.getByLabel("Senha", { exact: true }).fill("senha-segura-123");
  await page.getByLabel("Confirme sua senha").fill("senha-diferente");
  await page.getByRole("button", { name: "Criar conta" }).click();

  await expect(page.getByText("As senhas não coincidem.")).toBeVisible();
  await expect(page.getByText("Você precisa aceitar os Termos de Uso.")).toBeVisible();
  await expect(page.getByText("Você precisa reconhecer a Política de Privacidade.")).toBeVisible();
});

test("login and recovery screens explain that requests are not connected", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Boas-vindas à Luminar" })).toBeVisible();
  await page.getByRole("button", { name: "Esqueceu a senha?" }).click();
  await expect(page).toHaveURL(/forgot-password/);
  await page.getByLabel("E-mail").fill("pessoa@example.com");
  await page.getByRole("button", { name: "Enviar instruções" }).click();
  const recoveryStatus = page.getByRole("status").filter({ hasText: "Nenhum e-mail foi enviado" });
  await expect(recoveryStatus).toContainText("Nenhum e-mail foi enviado");
  await expect(recoveryStatus).toContainText("sem revelar se o endereço está cadastrado");
});

test("email confirmation is clearly presented as a preview", async ({ page }) => {
  await page.goto("/email-confirmation");
  await expect(page.getByRole("heading", { name: "Confirme seu endereço de e-mail." })).toBeVisible();
  await expect(page.getByText("Prévia da etapa de confirmação")).toBeVisible();
  await expect(page.getByText("Nenhum e-mail foi enviado nesta versão.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver prévia do onboarding" })).toBeVisible();
});

test("onboarding lets a person choose either hub or both without granting a subscription", async ({ page }) => {
  await page.goto("/onboarding");
  await expect(page.getByRole("heading", { name: "Por onde você quer começar?" })).toBeVisible();
  await page.getByText("Quero usar os dois ambientes", { exact: true }).click();
  await page.getByRole("button", { name: "Continuar" }).click();
  const onboardingStatus = page.getByRole("status").filter({ hasText: "Seller e Afiliado" });
  await expect(onboardingStatus).toContainText("Seller e Afiliado");
  await expect(onboardingStatus).toContainText("nenhuma assinatura foi ativada");
});

test("registration layout fits a narrow mobile viewport and saves visual evidence", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Crie sua conta na Luminar." })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("auth-register-mobile.png"), fullPage: true });
  const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(hasHorizontalOverflow).toBe(false);
});

test("registration desktop layout saves visual evidence", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Crie sua conta na Luminar." })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("auth-register-desktop.png"), fullPage: true });
});

test("legal document links explain that draft documents are not in force", async ({ page }) => {
  await page.goto("/legal/terms");
  await expect(page.getByRole("heading", { name: "Termos de Uso" })).toBeVisible();
  await expect(page.getByText("Documento em elaboração — ainda não vigente.")).toBeVisible();

  await page.goto("/legal/privacy");
  await expect(page.getByRole("heading", { name: "Política de Privacidade" })).toBeVisible();
  await expect(page.getByText("Documento em elaboração — ainda não vigente.")).toBeVisible();
});

test("auth email interstitial does not expose or follow an untrusted confirmation link", async ({ page }) => {
  const unsafe = encodeURIComponent("https://attacker.example/auth/v1/verify?token=secret&type=email&redirect_to=https%3A%2F%2Fattacker.example%2Fauth%2Fcallback%3Fnext%3D%252Fonboarding");
  const response = await page.goto(`/auth/email-link?confirmation_url=${unsafe}`);
  expect(response).not.toBeNull();
  expect(response?.headers()["cache-control"]).toContain("no-store");
  expect(response?.headers()["referrer-policy"]).toBe("no-referrer");
  await expect(page.getByRole("heading", { name: "Este link não é válido." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Confirmar meu e-mail" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Voltar ao cadastro" })).toBeVisible();
});

test("official login uses the existing preview action and does not start a session", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Entrar com Google" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Entrar com GitHub" })).toBeEnabled();
  await expect(page.getByLabel("Lembrar de mim")).toBeChecked();
  await page.getByLabel("Lembrar de mim").uncheck();
  await expect(page.getByLabel("Lembrar de mim")).not.toBeChecked();
  await page.getByRole("button", { name: "Entrar com Google" }).click();
  await expect(page.getByRole("status")).toContainText("OAuth");
  await page.getByRole("button", { name: "Entrar com GitHub" }).click();
  await expect(page.getByRole("status")).toContainText("GitHub");
  await page.getByLabel("E-mail").fill("pessoa@example.com");
  await page.getByLabel("Senha", { exact: true }).fill("senha-segura-123");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("status")).toContainText("nenhuma sessão foi iniciada");
  await page.getByRole("link", { name: "Entrar no app →" }).click();
  await expect(page).toHaveURL(/affiliate\/official\/demo/);
});
