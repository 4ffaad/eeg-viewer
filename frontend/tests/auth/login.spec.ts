import { test, expect } from "@playwright/test";

test("registration, refresh, readable errors, login and logout use the backend session", async ({
  page,
}) => {
  let signedIn = false;
  let registerRequestUrl = "";
  let registrationInviteCode = "";
  await page.route("**/api/auth/session", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        authenticated: signedIn,
        mode: "local-accounts",
        user: signedIn
          ? {
              id: "USR-TEST",
              email: "teammate@example.test",
              display_name: "teammate",
            }
          : null,
      }),
    });
  });
  await page.route("**/api/auth/register", async (route) => {
    registerRequestUrl = route.request().url();
    registrationInviteCode = JSON.parse(
      route.request().postData() ?? "{}",
    ).invite_code;
    signedIn = true;
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        authenticated: true,
        user: {
          id: "USR-TEST",
          email: "teammate@example.test",
          display_name: "teammate",
        },
      }),
    });
  });
  await page.route("**/api/auth/login", async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}");
    if (body.password !== "correct horse battery") {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ detail: "Email or password is incorrect." }),
      });
      return;
    }
    signedIn = true;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        authenticated: true,
        user: {
          id: "USR-TEST",
          email: "teammate@example.test",
          display_name: "teammate",
        },
      }),
    });
  });
  await page.route("**/api/auth/logout", async (route) => {
    signedIn = false;
    await route.fulfill({ status: 204, body: "" });
  });

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Email address").fill("teammate@example.test");
  await page.getByLabel("Password").fill("correct horse battery");
  await page
    .getByLabel("Workspace invitation code")
    .fill("synthetic-test-invite-code-0123456789");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  expect(registerRequestUrl).toMatch(
    /^http:\/\/localhost:8000\/api\/auth\/register/,
  );
  expect(registrationInviteCode).toBe("synthetic-test-invite-code-0123456789");
  await expect(page.getByTitle("teammate@example.test").first()).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel("Email address").fill("teammate@example.test");
  await page.getByLabel("Password").fill("wrong password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Email or password is incorrect." }),
  ).toBeVisible();
  await page.getByLabel("Password").fill("correct horse battery");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
});

test("shows the free-backend wake-up message during a slow session check", async ({
  page,
}) => {
  await page.route("**/api/auth/session", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        authenticated: false,
        mode: "local-accounts",
        user: null,
      }),
    });
  });

  await page.goto("/login");
  await expect(
    page.getByText(/demo server sleeps when nobody is using it/i),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Sign in to Epoch" }),
  ).toBeVisible();
});

test("shows the free-backend wake-up message on a direct workspace visit", async ({
  page,
}) => {
  await page.route("**/api/auth/session", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        authenticated: false,
        mode: "local-accounts",
        user: null,
      }),
    });
  });

  await page.goto("/dashboard");
  await expect(
    page.getByText(/demo server sleeps when nobody is using it/i),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});
