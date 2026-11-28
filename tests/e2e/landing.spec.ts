import { expect, test, type Page } from "@playwright/test";

// The landing page: businesses by default, a toggle for creatives, shareable and remembered.
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/screens/${name}.png`, fullPage: true });

/** Section-by-section shots at real size, for review. */
async function sectionShots(page: Page, prefix: string) {
  const sections = ["section.lp-hero", ".lp-how", ".lp-trust", ".lp-matching", ".lp-academy", ".lp-addons"];
  for (const [index, selector] of sections.entries()) {
    await page.locator(selector).first().screenshot({ path: `test-results/screens/${prefix}-${index}.png` });
  }
}

/** Scroll through the page so in-view animations play before a full-page screenshot. */
async function scrollThrough(page: Page) {
  const height = Number(await page.evaluate("document.body.scrollHeight"));
  for (let y = 0; y < height; y += 500) {
    await page.evaluate(`window.scrollTo(0, ${y})`);
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(2600); // the Academy sequence is the longest (~2.4s)
  await page.evaluate("window.scrollTo(0, 0)");
}

test("businesses see the marketplace first; the toggle switches to creatives and is remembered", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Hire local creators" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Hire a creator" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("link", { name: "Find a creator" }).first()).toHaveAttribute("href", "/creators");
  await scrollThrough(page);
  await shot(page, "20-landing-business-phone");
  await sectionShots(page, "lp-biz-phone");

  await page.getByRole("radio", { name: "Get hired" }).click();
  await expect(page).toHaveURL(/\?for=creators/);
  await expect(page.getByRole("heading", { level: 1, name: "Get hired" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /How getting booked works/ })).toBeVisible();
  await scrollThrough(page);
  await shot(page, "21-landing-creators-phone");
  await sectionShots(page, "lp-cre-phone");

  // Remembered on the next visit without the parameter.
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Get hired" })).toBeVisible();

  // The cross-link at the bottom switches back.
  await page.getByRole("button", { name: /Hire on Rebook/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Hire local creators" })).toBeVisible();
  await expect(page).toHaveURL(/\?for=business/);
});

test("on a wide screen the phone follows the steps; reduced motion shows every demo's final state", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/?for=business");
  await expect(page.getByRole("heading", { level: 1, name: "Hire local creators" })).toBeVisible();

  const story = page.locator(".lp-how-sticky");
  await expect(story).toBeVisible();
  await page.locator(".lp-steps li").nth(2).scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 200);
  await expect(story.getByText("Payment secured until you approve")).toBeVisible();

  // Reduced motion: the AI demo shows the full need and the results without typing.
  await page.locator(".lp-match").scrollIntoViewIfNeeded();
  await expect(page.locator(".lp-match").getByText("Bright photos of our salon for Instagram and a window poster. Soweto, about R1 500.")).toBeVisible();
  await expect(page.locator(".lp-match").getByText("Thando Mokoena")).toBeVisible();
  await page.locator(".lp-academy-demo").scrollIntoViewIfNeeded();
  await expect(page.locator(".lp-academy-demo").getByText("Dlamini Car Wash invited Sizwe to apply")).toBeVisible();
  await scrollThrough(page);
  await shot(page, "22-landing-business-desktop");
  await page.screenshot({ path: "test-results/screens/lp-biz-desktop-hero.png" });

  await page.goto("/?for=creators");
  await scrollThrough(page);
  await shot(page, "23-landing-creators-desktop");
  await context.close();
});
