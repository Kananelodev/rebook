import { expect, test, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// The core demo journey on a phone-sized screen:
// Vault → Creator Hub → Studio AI (template fallback) → Connect booking → Earnings.

const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/screens/${name}.png`, fullPage: true });
const handle = `ayanda-${Date.now().toString(36)}`;

test("a creator goes from sign-up to a simulated payout", async ({ browser }) => {
  const creator = await (await browser.newContext()).newPage();
  const business = await (await browser.newContext()).newPage();

  // Landing → sign up as a creator
  await creator.goto("/?for=creators");
  await shot(creator, "01-landing");
  await creator.getByRole("link", { name: "Join free" }).first().click();
  await creator.getByLabel("Your name").fill("Ayanda Zulu");
  await creator.getByLabel("Email").fill(`${handle}@example.com`);
  await creator.getByLabel("Password").fill("a-strong-password");
  await creator.getByRole("button", { name: "Create account" }).click();
  await expect(creator).toHaveURL(/\/terms\/accept/);
  await creator.getByRole("button", { name: "I agree", exact: true }).click();
  await expect(creator).toHaveURL(/\/app\/hub$/);

  // Creator Hub profile
  await creator.getByLabel("Your link").fill(handle);
  await creator.getByLabel("What you do").fill("Photographer");
  await creator.getByLabel("Where you work").fill("Durban");
  await creator.getByLabel("About you").fill("I shoot food and small businesses around Durban.");
  await creator.getByRole("button", { name: "Save profile" }).click();
  await expect(creator.getByText("Profile saved.")).toBeVisible();

  // Vault: upload an original and see its server fingerprint
  await creator.goto("/app/vault");
  await creator.getByLabel("File", { exact: false }).first().setInputFiles(fixture("launch-day.png"));
  await creator.getByLabel("Project").fill("Launch day");
  await creator.getByRole("button", { name: "Upload to Vault" }).click();
  const expectedHash = createHash("sha256").update(readFileSync(fixture("launch-day.png"))).digest("hex");
  await expect(creator.getByText(expectedHash).first()).toBeVisible();
  await creator.getByLabel("File to check").setInputFiles(fixture("launch-day.png"));
  await expect(creator.getByText(/Match: identical to "launch-day.png"/)).toBeVisible();
  await shot(creator, "02-vault");

  // Hub: publish the Vault image (explicit permission), add a service, publish the page
  await creator.goto("/app/hub");
  await creator.getByRole("tab", { name: /Portfolio/ }).click();
  await creator.getByRole("button", { name: "Add from Vault" }).click();
  await creator.getByRole("dialog").locator("label.choice").first().click();
  await creator.getByRole("dialog").getByRole("checkbox").check();
  await creator.getByRole("button", { name: "Publish to portfolio" }).click();
  await expect(creator.getByText("Published to your portfolio.")).toBeVisible();

  // Trust: a creator must be verified before offering services
  await creator.goto("/app/verify");
  await creator.getByRole("button", { name: "Send code" }).first().click();
  const emailCode = (await creator.locator(".notice strong.mono").textContent())!.trim();
  await creator.locator(".code-input").fill(emailCode);
  await creator.getByRole("button", { name: "Confirm" }).click();
  await expect(creator.getByText(/Email confirmed: /)).toBeVisible();
  await creator.getByLabel("Mobile number").fill("082 555 0101");
  await creator.getByRole("button", { name: "Send code" }).click();
  const phoneCode = (await creator.locator(".notice strong.mono").textContent())!.trim();
  await creator.locator(".code-input").fill(phoneCode);
  await creator.getByRole("button", { name: "Confirm" }).click();
  await expect(creator.getByText(/Mobile number confirmed: /)).toBeVisible();
  await creator.getByLabel("Full legal name").fill("Ayanda Zulu");
  await creator.getByLabel("South African ID number").fill("9001015009086");
  await creator.getByRole("checkbox").check();
  await creator.getByRole("button", { name: "Continue" }).click();
  await creator.locator('input[type="file"]').nth(0).setInputFiles(fixture("launch-day.png"));
  await expect(creator.getByText("Uploaded. Choose another file to replace it.")).toBeVisible();
  await creator.locator('input[type="file"]').nth(1).setInputFiles(fixture("final-photos.png"));
  await expect(creator.getByText("Uploaded. Choose another file to replace it.")).toHaveCount(2);
  await creator.getByRole("button", { name: "Submit for review" }).click();
  await expect(creator.getByText(/with a Rebook reviewer/)).toBeVisible();
  await shot(creator, "03a-verify");

  const admin = await (await browser.newContext()).newPage();
  await admin.goto("/signin");
  await admin.getByRole("listitem").filter({ hasText: "Rebook admin" }).getByRole("button", { name: "Continue" }).click();
  await admin.goto("/app/admin/verifications");
  await expect(admin.getByRole("heading", { name: "Ayanda Zulu" })).toBeVisible();
  await expect(admin.locator("img.doc-preview")).toHaveCount(2);
  await shot(admin, "03b-admin-review");
  await admin.getByRole("button", { name: "Approve" }).click();
  await expect(admin.getByText(/approved. Documents deleted/)).toBeVisible();

  await creator.goto("/app/hub");
  await expect(creator.getByText("Verify your ID")).toHaveCount(0);
  await creator.getByRole("tab", { name: /Services/ }).click();
  await creator.getByRole("button", { name: "Add service" }).first().click();
  const dialog = creator.getByRole("dialog");
  await dialog.getByLabel("Service name").fill("Restaurant menu shoot");
  await dialog.getByLabel("Price").fill("450");
  await dialog.getByLabel("What the client gets").fill("15 edited menu photos");
  await dialog.getByLabel("Usage rights").fill("Menus, website and social media");
  await dialog.getByRole("button", { name: "Add service" }).click();
  await expect(creator.getByText("Service added.")).toBeVisible();

  await creator.getByRole("tab", { name: /Preview/ }).click();
  await creator.getByRole("button", { name: "Publish my page" }).click();
  await expect(creator.getByText("Your Creator Hub is live!")).toBeVisible();
  await shot(creator, "03-hub-publish");

  // Studio AI with the template fallback
  await creator.goto("/app/studio");
  await expect(creator.getByText(/AI is turned off right now/)).toBeVisible();
  await creator.getByLabel("What are you making?").fill("Podcast episode");
  await creator.getByLabel("What should it achieve?").fill("Grow listeners");
  await creator.getByLabel("Equipment").fill("Smartphone and two mics");
  await creator.getByRole("button", { name: "Draft my plan" }).click();
  await expect(creator.getByText(/editable template/)).toBeVisible();
  await creator.getByLabel("Title").fill("Episode 1 plan");
  await creator.getByRole("button", { name: "Approve" }).first().click();
  await expect(creator.getByText("Plan approved.")).toBeVisible();
  await shot(creator, "04-studio");

  // A business (demo profile) finds the public page signed-out first, then books
  await business.goto(`/c/${handle}`);
  await expect(business.getByRole("heading", { name: "Ayanda Zulu" })).toBeVisible();
  await expect(business.getByText("Restaurant menu shoot")).toBeVisible();
  await shot(business, "05-public-hub");
  await business.getByRole("link", { name: "Book this", exact: true }).click();
  await expect(business).toHaveURL(/\/signin/);
  await business.getByRole("listitem").filter({ hasText: "Sipho Dlamini" }).getByRole("button", { name: "Continue" }).click();
  await expect(business).toHaveURL(/\/book\//);
  await business.getByLabel("What do you need?").fill("Shoot on Saturday morning, natural light.");
  await shot(business, "06-book");
  await business.getByRole("button", { name: "Send booking request" }).click();
  await expect(business.getByText("Waiting for Ayanda Zulu to accept.")).toBeVisible();
  const bookingUrl = business.url();

  // Creator accepts (payment secured, simulated) and delivers through the Vault
  await creator.goto(bookingUrl);
  await creator.getByRole("button", { name: "Accept booking" }).click();
  await expect(creator.getByText("Payment secured", { exact: true })).toBeVisible();
  await creator.getByLabel("File", { exact: false }).first().setInputFiles(fixture("final-photos.png"));
  await creator.getByLabel("Note to the client").fill("Here are your photos!");
  await creator.getByRole("button", { name: "Deliver" }).click();
  await expect(creator.getByText(/Delivered. Waiting for Dlamini Car Wash/)).toBeVisible();

  // Business reviews and approves
  await business.reload();
  await expect(business.getByText("final-photos.png")).toBeVisible();
  await shot(business, "07-review");
  await business.getByRole("button", { name: "Approve work" }).click();
  await expect(business.getByText("Total charged")).toBeVisible();
  await expect(business.getByText("R 495.00")).toBeVisible();

  // Business reviews the creator; the review shows on the public Hub
  await business.getByRole("radio", { name: "5 stars" }).click();
  await business.getByLabel("What should others know?").fill("Beautiful menu photos, delivered early.");
  await business.getByRole("button", { name: "Post review" }).click();
  await expect(business.getByText("Thanks! Your review is on their Creator Hub.")).toBeVisible();
  await business.goto(`/c/${handle}`);
  await expect(business.getByText("Beautiful menu photos, delivered early.")).toBeVisible();

  // Creator sees the simulated payout: R450 − 10% = R405
  await creator.goto("/app/earnings");
  await expect(creator.getByText("R 405.00").first()).toBeVisible();
  await expect(creator.getByText("Simulated").first()).toBeVisible();
  await shot(creator, "08-earnings");
});

test("a verified business posts a job, a verified creator applies, and the business hires", async ({ browser }) => {
  const title = `Valet bay launch ${Date.now().toString(36)}`;
  const business = await (await browser.newContext()).newPage();
  await business.goto("/signin");
  await business.getByRole("listitem").filter({ hasText: "Sipho Dlamini" }).getByRole("button", { name: "Continue" }).click();
  await business.getByRole("link", { name: "Jobs" }).last().click();
  await business.getByRole("link", { name: "Post a job" }).first().click();
  await business.getByLabel("Job title").fill(title);
  await business.getByLabel("Category").selectOption("videography");
  await business.getByLabel("What do you need?").fill("A 30-second vertical video of our new valet bay for TikTok.");
  await business.getByLabel("Budget").fill("1800");
  await business.getByLabel("Province").selectOption("Gauteng");
  await business.getByLabel("What you'll receive").fill("One 30s 9:16 video");
  await business.getByLabel("Usage rights").fill("Social media, 12 months");
  await business.getByRole("button", { name: "Post job" }).click();
  await expect(business.getByRole("heading", { name: title })).toBeVisible();
  await expect(business.getByText("No applications yet")).toBeVisible();
  await shot(business, "09-job-posted");

  // AI matching (ranked fallback in tests): Thando fits a Gauteng video job; invite them to apply
  await business.getByRole("button", { name: /Suggest creators/ }).click();
  const suggestion = business.locator(".match").filter({ hasText: "Thando Mokoena" });
  await expect(suggestion.getByText(/ID verified · video/)).toBeVisible();
  await suggestion.getByRole("button", { name: "Invite to apply" }).click();
  await expect(suggestion.getByText("Invited", { exact: true })).toBeVisible();
  await shot(business, "09b-suggestions");

  const creator = await (await browser.newContext()).newPage();
  await creator.goto("/signin");
  await creator.getByRole("listitem").filter({ hasText: "Thando Mokoena" }).getByRole("button", { name: "Continue" }).click();
  await creator.getByRole("link", { name: "Jobs" }).last().click();
  const invites = creator.getByRole("region", { name: "Invited to apply" });
  await expect(invites.getByRole("link", { name: new RegExp(title) })).toBeVisible();
  await invites.getByRole("link", { name: new RegExp(title) }).click();
  await expect(creator.getByText("Dlamini Car Wash invited you to apply for this job.")).toBeVisible();
  await creator.getByLabel("Your price").fill("1650");
  await creator.getByLabel("Why you?").fill("I shoot vertical promos for car washes every month.");
  await creator.getByRole("button", { name: "Send application" }).click();
  await expect(creator.getByText(/will review your application/)).toBeVisible();
  await shot(creator, "10-applied");

  await business.reload();
  await expect(business.getByText("Thando Mokoena")).toBeVisible();
  await expect(business.getByText("ID verified").first()).toBeVisible();
  await shot(business, "11-applicants");
  await business.getByRole("button", { name: "Hire for R 1 650.00" }).click();
  await business.getByRole("dialog").getByRole("button", { name: "Send booking" }).click();
  await expect(business).toHaveURL(/\/app\/bookings\//);
  await expect(business.getByText("Waiting for Thando Mokoena to accept.")).toBeVisible();

  // The directory filters by category and shows ratings
  await business.goto("/creators?category=audio");
  await expect(business.getByText("Naledi Khumalo")).toBeVisible();
  await expect(business.getByText("Thando Mokoena")).toHaveCount(0);
  await shot(business, "12-directory-filtered");

  // Find a creator with AI: suggestions plus a drafted job the business can post
  await business.goto("/app/match");
  await business.getByLabel("What do you need?").fill("A jingle for our car wash radio ad");
  await business.getByLabel("Category").selectOption("audio");
  await business.getByRole("button", { name: /Suggest creators/ }).click();
  await expect(business.locator(".match").first().getByText("Naledi Khumalo")).toBeVisible();
  await shot(business, "13-match");
  await business.getByRole("button", { name: "Edit and post job" }).click();
  await expect(business.getByLabel("Job title")).toHaveValue("A jingle for our car wash radio ad");
  await expect(business.getByLabel("Category")).toHaveValue("audio");
});

test("a visitor becomes a learner, completes a course, and earns a badge from the instructor", async ({ browser }) => {
  const email = `learner-${Date.now().toString(36)}@example.com`;
  const learner = await (await browser.newContext()).newPage();
  await learner.goto("/academy");
  await expect(learner.getByRole("heading", { name: "Rebook Academy" })).toBeVisible();
  await shot(learner, "14-academy");
  await learner.getByRole("link", { name: /Podcast audio basics/ }).click();
  await expect(learner.getByText("taught by")).toBeVisible();
  await shot(learner, "15-course");
  await learner.getByRole("button", { name: /Start free/ }).click();

  // Sign up as a learner, then land back on the course
  await expect(learner).toHaveURL(/\/signup\?type=learner/);
  await learner.getByLabel("Your name").fill("Zanele Mthembu");
  await learner.getByLabel("Email").fill(email);
  await learner.getByLabel("Password").fill("a-strong-password");
  await learner.getByRole("button", { name: "Create account" }).click();
  await learner.getByRole("button", { name: "I agree", exact: true }).click();
  await expect(learner).toHaveURL(/\/app\/academy\//);
  await learner.getByRole("button", { name: "Start free" }).click();

  for (let lesson = 1; lesson <= 4; lesson++) {
    await expect(learner.getByText(`LESSON ${lesson} OF 4`)).toBeVisible();
    if (lesson === 1) await shot(learner, "16-lesson");
    await learner.getByRole("button", { name: "Mark complete and continue" }).click();
  }
  await expect(learner.getByRole("heading", { name: "Record and edit a 2-minute intro" })).toBeVisible();
  await learner.getByLabel("Your work", { exact: false }).setInputFiles(fixture("launch-day.png"));
  await learner.getByRole("button", { name: "Submit task" }).click();
  await expect(learner.getByText("Waiting for feedback")).toBeVisible();

  // The instructor passes it
  const naledi = await (await browser.newContext()).newPage();
  await naledi.goto("/signin");
  await naledi.getByRole("listitem").filter({ hasText: "Naledi Khumalo" }).getByRole("button", { name: "Continue" }).click();
  await naledi.goto("/app/teach");
  await naledi.getByRole("link", { name: /Podcast audio basics/ }).click();
  const row = naledi.locator("li").filter({ hasText: "Zanele Mthembu" });
  await expect(row.locator("img.submission-preview")).toBeVisible();
  await row.getByLabel("Feedback").fill("Clear and warm. Well done.");
  await shot(naledi, "17-teach-review");
  await row.getByRole("button", { name: "Mark passed" }).click();
  await expect(naledi.getByText("Zanele Mthembu passed. Their badge is live.")).toBeVisible();

  await learner.goto("/app/academy");
  await expect(learner.getByRole("heading", { name: "Your badges" })).toBeVisible();
  await expect(learner.locator(".academy-badge").getByText("Podcast audio basics")).toBeVisible();
  await shot(learner, "18-badge");
});
