import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'test-results/screenshots/sprint-0-1d');
const RECORDING_DIR = path.resolve(process.cwd(), 'test-results/recordings/sprint-0-1d');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
fs.mkdirSync(RECORDING_DIR, { recursive: true });

async function setTheme(page: Page, theme: 'dark' | 'light') {
  const currentTheme = await page.locator('html').getAttribute('data-theme');
  if (currentTheme !== theme) {
    const label = theme === 'light' ? /Switch to light theme/i : /Switch to dark theme/i;
    await page.getByRole('button', { name: label }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  }
}

async function assertNoOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow, `Horizontal overflow detected at ${label}`).toBe(false);
}

async function runAxeCheck(page: Page, label: string, scope?: Locator) {
  let builder = new AxeBuilder({ page }).withTags([
    'wcag2a',
    'wcag2aa',
    'wcag21a',
    'wcag21aa',
    'wcag22aa',
  ]);
  if (scope) {
    const selector = await scope.evaluate((el) => {
      const tid = el.getAttribute('data-testid');
      return tid ? `[data-testid="${tid}"]` : '';
    });
    if (selector) builder = builder.include(selector);
  }
  const results = await builder.analyze();
  const serious = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(
    serious,
    `Axe serious/critical violations at ${label}: ${JSON.stringify(serious.map((v) => v.id))}`,
  ).toEqual([]);
}

test.describe('AXIOM Sprint 0.1D — Enlarged Illustrations, Expanded Mode, Activity Cues & Focused Recordings', () => {
  test('verifies Illustrations A/B/C refinements, reusable Expanded Mode, simplified sidebar, 5 activity cues, 360/390/768/1440 responsive light/dark & Axe, and screenshots', async ({
    page,
  }) => {
    test.setTimeout(240_000);

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/learn/M01/M01-L01');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    // Wait for lesson hydration before reading sidebar open/expanded state (N-6)
    await expect(page.getByRole('heading', { name: "The Machine's Language" })).toBeVisible();

    // 1. Simplified chapter sidebar with intuitive beginner-friendly navSubtitle + progressive disclosure objectives
    const chaptersToggle = page.getByRole('button', { name: 'Chapters' });
    await expect(chaptersToggle).toBeVisible();
    const sidebar = page.locator('#lesson-chapter-sidebar');
    if ((await chaptersToggle.getAttribute('aria-expanded')) !== 'true') {
      await chaptersToggle.click();
    }
    await expect(chaptersToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(sidebar).toBeVisible();
    await expect(sidebar).toContainText('Why can "9" > "81" be True?');
    await expect(sidebar).toContainText('What really happens when you change a variable?');
    await expect(sidebar).toContainText('Lesson Objectives (0/5 demonstrated)');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'lesson-simplified-sidebar-light.png'),
    });
    await page.getByRole('button', { name: /Close chapter navigation sidebar/i }).click();

    // Verify subtle 5-activity cues on Focus Mode page
    await expect(page.locator('[data-activity="understand"]').first()).toBeVisible();
    await expect(page.locator('[data-activity="explore"]').first()).toBeVisible();

    // 2. Illustration C (Chapter 1) — changed-only highlighting, expanded mode + state preservation, Escape close
    const instC = page.getByTestId('program-execution-visualizer');
    await expect(instC).toBeVisible();
    await instC.getByRole('button', { name: /^Next$/i }).click();
    await instC.getByRole('button', { name: /^Next$/i }).click();
    await expect(instC.getByTestId('program-execution-step-counter')).toContainText('Step 3 / 8');
    await expect(instC.locator('[data-var-name="text_wins"]')).toHaveAttribute(
      'data-changed',
      'true',
    );
    await expect(instC.locator('[data-var-name="raw_a"]')).toHaveAttribute('data-changed', 'false');

    await instC.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'illustration-c-execution-light.png'),
    });

    // Expand Illustration C via reusable control
    const expandBtnC = instC.getByTestId('visual-expand-btn');
    await expandBtnC.click();
    await expect(instC).toHaveAttribute('data-expanded', 'true');
    await expect(instC).toHaveAttribute('role', 'dialog');
    await expect(instC.getByTestId('program-execution-step-counter')).toContainText('Step 3 / 8');
    // Wait for active CSS transitions/animations to settle before running Axe contrast checks (N-6)
    await page.evaluate(() =>
      Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))),
    );
    await runAxeCheck(page, 'Illustration C Expanded Light', instC);

    await instC.getByRole('button', { name: /Jump to step 8 of 8/i }).click();
    await expect(instC.locator('[data-stdout-new="true"]')).toContainText('As numbers: False');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'illustration-c-expanded-light.png'),
    });

    // Escape closes Expanded Mode and restores step 8 state + focus back to Expand button
    await page.keyboard.press('Escape');
    await expect(instC).toHaveAttribute('data-expanded', 'false');
    await expect(instC.getByTestId('program-execution-step-counter')).toContainText('Step 8 / 8');
    await expect(instC.getByTestId('visual-expand-btn')).toBeFocused();

    // 3. Chapter 2 — Illustration A: score=82 -> original=score -> score=score+3 transitions & Expand state preservation
    const stepperNav = page.getByRole('navigation', { name: 'Chapter progress' });
    await stepperNav.getByRole('button', { name: /2\.\s*Inside Variables/i }).click();
    const instA = page.getByTestId('name-binding-stepper');
    await expect(instA).toBeVisible();

    const predGroupA = instA.getByRole('radiogroup', { name: /Predicted next state transition/i });
    await predGroupA.getByRole('radio', { name: /Binds original -> 82 \(int\)/i }).click();
    await instA.getByRole('button', { name: /Check & Next/i }).click();
    await predGroupA
      .getByRole('radio', { name: /Moves only score -> 85 \(int\); original stays 82/i })
      .click();
    await instA.getByRole('button', { name: /Check & Next/i }).click();

    await expect(instA.getByTestId('name-binding-step-counter')).toContainText('Step 3 / 5');
    await expect(instA.getByTestId('name-binding-rhs-eval')).toContainText('82 + 3 → 85');
    const bindingSvg = instA.getByRole('img', { name: /Namespace binding diagram at line 3/i });
    expect(await bindingSvg.locator('path[data-arrow-state="changed"]').count()).toBe(1);
    expect(await bindingSvg.locator('path[data-arrow-state="unchanged"]').count()).toBe(1);
    expect(await bindingSvg.locator('path[data-arrow-state="removed"]').count()).toBe(1);

    await instA.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'illustration-a-desktop-light.png'),
    });

    // Expand Illustration A -> verify step + prediction preserved -> edit line 1 -> collapse -> verify edit preserved
    await instA.getByTestId('visual-expand-btn').click();
    await expect(instA).toHaveAttribute('data-expanded', 'true');
    await expect(instA.getByText('Prediction Confirmed')).toBeVisible();
    await runAxeCheck(page, 'Illustration A Expanded Light', instA);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'illustration-a-expanded-light.png'),
    });

    await instA.getByRole('button', { name: /Edit Values \/ Names/i }).click();
    await instA.getByLabel('L1').fill('score = 90');
    await instA.getByTestId('visual-close-expanded-btn').click();
    await expect(instA).toHaveAttribute('data-expanded', 'false');
    await expect(instA.getByLabel('L1')).toHaveValue('score = 90');

    // Verify Workbench <-> Focus preserves Chapter 2 & notes
    await page.getByRole('button', { name: 'Workbench Mode' }).click();
    await expect(page.locator('.lesson-workbench')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Inside Variables' })).toBeVisible();
    await page.getByRole('button', { name: 'Focus Mode' }).click();
    await expect(page.locator('.lesson-focus-canvas')).toBeVisible();

    // 4. Chapter 3 — Illustration B: Conceptual Character Scanner (int("88%") -> ValueError + valid signed/padded)
    await stepperNav.getByRole('button', { name: /3\.\s*Type Laboratory/i }).click();
    const instB = page.getByTestId('type-conversion-playground');
    await expect(instB).toBeVisible();

    await instB.getByRole('button', { name: '"88%"' }).click();
    await instB.getByRole('tab', { name: 'int(x)' }).click();
    await instB.getByRole('radio', { name: 'ValueError' }).click();
    await instB.getByRole('button', { name: 'Evaluate' }).click();

    const scanner = instB.getByTestId('type-lab-scanner');
    await expect(scanner.locator('[data-char-index="2"]')).toHaveAttribute(
      'data-char-status',
      'error',
      { timeout: 5000 },
    );
    await expect(scanner).toContainText("Conceptual representation of character validation");
    await instB.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'illustration-b-scanner-error-light.png'),
    });

    // Expand Illustration B in Dark theme -> state & error card preserved
    await setTheme(page, 'dark');
    await instB.getByTestId('visual-expand-btn').click();
    await expect(instB).toHaveAttribute('data-expanded', 'true');
    await expect(instB.getByText('Result: ValueError (Exception)')).toBeVisible();
    await runAxeCheck(page, 'Illustration B Expanded Dark', instB);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'illustration-b-expanded-dark.png'),
    });
    await page.keyboard.press('Escape');
    await expect(instB).toHaveAttribute('data-expanded', 'false');

    // Test signed + padded valid conversion (`" -12 "` -> -12) and verify in real Pyodide
    await setTheme(page, 'light');
    await instB.getByRole('button', { name: '" -12 "' }).click();
    await instB.getByRole('radio', { name: /-12 \(int\)/i }).click();
    await instB.getByRole('button', { name: 'Evaluate' }).click();
    await expect(instB.getByText('Prediction Matched')).toBeVisible();
    await instB.getByRole('button', { name: /Run in Pyodide/i }).click();
    await expect(instB.locator('.console-pane').last()).toContainText('-12 int', { timeout: 45_000 });

    // Verify Chapter 4 & Chapter 5 activity cues (practice, demonstrate, remember)
    await stepperNav.getByRole('button', { name: /4\.\s*Engineering Task/i }).click();
    await expect(page.locator('[data-activity="practice"]').first()).toBeVisible();
    await expect(page.locator('[data-activity="demonstrate"]').first()).toBeVisible();

    await stepperNav.getByRole('button', { name: /5\.\s*Mission Debrief/i }).click();
    await expect(page.locator('[data-activity="remember"]').first()).toBeVisible();

    // 5. Responsive verification at 768px, 390px, and 360px in BOTH Light & Dark themes + mobile screenshots
    await stepperNav.getByRole('button', { name: /2\.\s*Inside Variables/i }).click();
    await page.setViewportSize({ width: 768, height: 1024 });
    await assertNoOverflow(page, '768px Light Ch2');
    await runAxeCheck(page, '768px Light Ch2');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'tablet-768-light-lesson.png') });

    await setTheme(page, 'dark');
    await assertNoOverflow(page, '768px Dark Ch2');
    await runAxeCheck(page, '768px Dark Ch2');

    // 360px Light Illustration A
    await setTheme(page, 'light');
    await page.setViewportSize({ width: 360, height: 800 });
    await assertNoOverflow(page, '360px Light Ch2');
    await runAxeCheck(page, '360px Light Ch2');
    await page.getByTestId('name-binding-stepper').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-360-light-illustration-a.png') });

    // Mobile expanded mode overflow check
    await page.getByTestId('name-binding-stepper').getByTestId('visual-expand-btn').click();
    await assertNoOverflow(page, '360px Light Expanded Illustration A');
    await page.keyboard.press('Escape');

    // 390px Dark Illustration B
    await stepperNav.getByRole('button', { name: /3\.\s*Type Laboratory/i }).click();
    await setTheme(page, 'dark');
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoOverflow(page, '390px Dark Ch3');
    await runAxeCheck(page, '390px Dark Ch3');
    await page.getByTestId('type-conversion-playground').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-390-dark-illustration-b.png') });

    await setTheme(page, 'light');
    await assertNoOverflow(page, '390px Light Ch3');
    await page.setViewportSize({ width: 360, height: 800 });
    await setTheme(page, 'dark');
    await assertNoOverflow(page, '360px Dark Ch3');

    expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
  });

  test('records 3 short demonstration .webm videos focused directly on the conceptual animations and state transitions', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(180_000);
    const rootUrl = baseURL ?? 'http://127.0.0.1:4173';

    const saveVideo = async (fileName: string, run: (page: Page) => Promise<void>) => {
      const ctx = await browser.newContext({
        viewport: { width: 1280, height: 720 },
        recordVideo: {
          dir: RECORDING_DIR,
          size: { width: 1280, height: 720 },
        },
      });
      const vidPage = await ctx.newPage();
      const video = vidPage.video();
      try {
        await run(vidPage);
      } finally {
        await ctx.close();
      }
      if (video) {
        const rawPath = await video.path();
        const destPath = path.join(RECORDING_DIR, fileName);
        if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
        fs.renameSync(rawPath, destPath);
      }
    };

    // Recording 1: Illustration A — Expanded Variable Binding Animation (`score=82`, `original=score`, `score=score+3`)
    await saveVideo('01-illustration-a-binding-transitions.webm', async (p) => {
      await p.goto(`${rootUrl}/learn/M01/M01-L01`);
      await p
        .getByRole('navigation', { name: 'Chapter progress' })
        .getByRole('button', { name: /2\.\s*Inside Variables/i })
        .click();
      const instA = p.getByTestId('name-binding-stepper');
      await instA.getByTestId('visual-expand-btn').click();
      await expect(instA).toHaveAttribute('data-expanded', 'true');
      await instA.getByRole('button', { name: /Predict Before Step/i }).click();
      await p.waitForTimeout(450);
      await instA.getByRole('button', { name: /^Next$/i }).click();
      await p.waitForTimeout(700);
      await instA.getByRole('button', { name: /^Next$/i }).click();
      await expect(instA.getByTestId('name-binding-rhs-eval')).toContainText('82 + 3 → 85');
      await p.waitForTimeout(900);
      await instA.getByRole('button', { name: /^Next$/i }).click();
      await p.waitForTimeout(550);
      await instA.getByRole('button', { name: /^Next$/i }).click();
      await p.waitForTimeout(700);
    });

    // Recording 2: Illustration B — Expanded Type Lab Conceptual Character Scanner (`int("88%")` -> ValueError, then `" 84.5 "` -> 84.5)
    await saveVideo('02-illustration-b-character-scanner.webm', async (p) => {
      await p.goto(`${rootUrl}/learn/M01/M01-L01`);
      await p
        .getByRole('navigation', { name: 'Chapter progress' })
        .getByRole('button', { name: /3\.\s*Type Laboratory/i })
        .click();
      const instB = p.getByTestId('type-conversion-playground');
      await instB.getByTestId('visual-expand-btn').click();
      await expect(instB).toHaveAttribute('data-expanded', 'true');
      await instB.getByRole('button', { name: '"88%"' }).click();
      await instB.getByRole('tab', { name: 'int(x)' }).click();
      await instB.getByRole('radio', { name: 'ValueError' }).click();
      await instB.getByRole('button', { name: 'Evaluate' }).click();
      await expect(instB.locator('[data-char-index="2"]')).toHaveAttribute(
        'data-char-status',
        'error',
        { timeout: 5000 },
      );
      await p.waitForTimeout(950);
      await instB.getByRole('button', { name: '" 84.5 "' }).click();
      await instB.getByRole('tab', { name: 'float(x)' }).click();
      await instB.getByRole('radio', { name: /84\.5 \(float\)/i }).click();
      await instB.getByRole('button', { name: 'Evaluate' }).click();
      await expect(instB.locator('[data-char-index="5"]')).toHaveAttribute(
        'data-char-status',
        'trimmed',
        { timeout: 5000 },
      );
      await p.waitForTimeout(850);
    });

    // Recording 3: Illustration C — Expanded Program Execution ("9" > "81" lens, changed-only variable state, stdout)
    await saveVideo('03-illustration-c-execution-state.webm', async (p) => {
      await p.goto(`${rootUrl}/learn/M01/M01-L01`);
      const instC = p.getByTestId('program-execution-visualizer');
      await instC.getByTestId('visual-expand-btn').click();
      await expect(instC).toHaveAttribute('data-expanded', 'true');
      await p.waitForTimeout(450);
      await instC.getByRole('button', { name: /^Next$/i }).click();
      await p.waitForTimeout(450);
      await instC.getByRole('button', { name: /^Next$/i }).click();
      await expect(instC.locator('[data-var-name="text_wins"]')).toHaveAttribute(
        'data-changed',
        'true',
      );
      await p.waitForTimeout(750);
      await instC.getByRole('button', { name: /Jump to step 6 of 8/i }).click();
      await p.waitForTimeout(700);
      await instC.getByRole('button', { name: /Jump to step 8 of 8/i }).click();
      await expect(instC.locator('[data-stdout-new="true"]')).toContainText('As numbers: False');
      await p.waitForTimeout(750);
      await p.keyboard.press('Escape');
      await expect(instC).toHaveAttribute('data-expanded', 'false');
      await p.waitForTimeout(350);
    });
  });
});
