import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'test-results/screenshots/sprint-0-1c');
const RECORDING_DIR = path.resolve(process.cwd(), 'test-results/recordings/sprint-0-1c');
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

async function replaceLabCodeMirror(page: Page, container: ReturnType<Page['locator']>, code: string) {
  const cmContent = container.locator('.cm-content').first();
  await cmContent.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await page.keyboard.insertText(code);
}

test.describe('AXIOM Sprint 0.1C — Editorial Design, 5-Chapter Flow, Illustrations A/B/C, Recovery & Recordings', () => {
  test('verifies Light #F8F6F1 default, self-hosted fonts, 5-chapter navigation, persistence, Focus<->Workbench, Illustrations A/B/C, reduced motion, keyboard nav, Axe, and screenshots', async ({
    page,
  }) => {
    test.setTimeout(240_000);

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const externalFontRequests: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });
    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('fonts.googleapis.com') || url.includes('fonts.gstatic.com')) {
        externalFontRequests.push(url);
      }
    });

    // 1. Default Light #F8F6F1 theme & self-hosted fonts on Mission Control
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    const canvasBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(canvasBg).toBe('rgb(248, 246, 241)');

    const loadedFontFamilies = await page.evaluate(async () => {
      await document.fonts.ready;
      return Array.from(document.fonts)
        .filter((f) => f.status === 'loaded')
        .map((f) => f.family.replace(/['"]/g, ''));
    });
    expect(loadedFontFamilies).toEqual(
      expect.arrayContaining(['Source Serif 4', 'IBM Plex Sans', 'JetBrains Mono']),
    );
    expect(externalFontRequests).toEqual([]);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'mission-control-light.png'),
    });
    await setTheme(page, 'dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'mission-control-dark.png'),
    });
    await setTheme(page, 'light');

    // 2. Lesson 01 opens in Focus Mode on Chapter 1 + Illustration C (ProgramExecutionVisualizer)
    await page.goto('/learn/M01/M01-L01');
    await expect(page.getByRole('button', { name: 'Focus Mode' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('heading', { name: "The Machine's Language" })).toBeVisible();

    const stepperNav = page.getByRole('navigation', { name: 'Chapter progress' });
    await expect(stepperNav.getByRole('button', { name: /1\.\s*Machine's Language/i })).toHaveAttribute(
      'aria-current',
      'step',
    );
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'lesson-focus-ch1-light.png'),
    });

    // Illustration C: step "9" > "81" trace, Expression Evaluation Lens, stdout, Verify in Real Python
    const instC = page.getByTestId('program-execution-visualizer');
    await expect(instC).toBeVisible();
    await expect(instC.getByTestId('program-execution-step-counter')).toContainText('Step 1 / 8');

    await instC.getByRole('button', { name: /^Next$/i }).click();
    await instC.getByRole('button', { name: /^Next$/i }).click();
    await expect(instC.getByTestId('program-execution-step-counter')).toContainText('Step 3 / 8');
    await expect(instC).toContainText("Unicode 57");
    await expect(instC).toContainText("Updated Binding: text_wins");

    // Jump to final step (line 8) to verify progressive stdout
    await instC.getByRole('button', { name: /Jump to step 8 of 8/i }).click();
    await expect(instC.getByTestId('program-execution-step-counter')).toContainText('Step 8 / 8');
    await expect(instC).toContainText('As text: True');
    await expect(instC).toContainText('As numbers: False');
    await instC.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'illustration-c-execution.png'),
    });

    const coldStart = performance.now();
    await instC.getByRole('button', { name: /Verify in Real Python/i }).click();
    await expect(instC.getByText(/Pyodide status: ok/i)).toBeVisible({ timeout: 45_000 });
    await expect(instC.locator('.console-pane').last()).toContainText('As text: True');
    await expect(instC.locator('.console-pane').last()).toContainText('As numbers: False');
    const coldWallMs = Math.round(performance.now() - coldStart);

    // 3. Navigate Ch1 -> Ch2 via Chapter End Next button + Illustration A (NameBindingStepper)
    await page.getByRole('button', { name: /Next: 2\. Inside Variables/i }).click();
    await expect(page.getByRole('heading', { name: 'Inside Variables' })).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'lesson-focus-ch2-light.png'),
    });

    const instA = page.getByTestId('name-binding-stepper');
    await expect(instA).toBeVisible();
    await expect(instA.getByTestId('name-binding-step-counter')).toContainText('Step 1 / 5');

    // Predict-Next-State on L2 (original = score) and L3 (score = score + 3)
    const predGroupA = instA.getByRole('radiogroup', { name: /Predicted next state transition/i });
    await predGroupA.getByRole('radio', { name: /Binds original -> 82 \(int\)/i }).click();
    await instA.getByRole('button', { name: /Check & Next/i }).click();
    await expect(instA.getByText('Prediction Confirmed')).toBeVisible();

    await predGroupA
      .getByRole('radio', { name: /Moves only score -> 85 \(int\); original stays 82/i })
      .click();
    await instA.getByRole('button', { name: /Check & Next/i }).click();
    await expect(instA.getByTestId('name-binding-step-counter')).toContainText('Step 3 / 5');
    await expect(instA.getByText('Prediction Confirmed')).toBeVisible();

    const bindingSvg = instA.getByRole('img', { name: /Namespace binding diagram at line 3/i });
    await expect(bindingSvg).toContainText('original');
    await expect(bindingSvg).toContainText('score');
    await expect(bindingSvg).toContainText('82');
    await expect(bindingSvg).toContainText('85');
    expect(await bindingSvg.locator('path[stroke-dasharray]').count()).toBeGreaterThanOrEqual(1);
    await instA.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'illustration-a-binding.png'),
    });

    // Safe editing + Verify in Real Python (warm!)
    await instA.getByRole('button', { name: /Edit Values \/ Names/i }).click();
    await instA.getByLabel('L1').fill('score = 90');
    const warmStart = performance.now();
    await instA.getByRole('button', { name: /Verify in Real Python/i }).click();
    await expect(instA.getByText(/Pyodide status: ok/i)).toBeVisible({ timeout: 20_000 });
    await expect(instA.locator('.console-pane').last()).toContainText('90 93 False');
    const warmWallMs = Math.round(performance.now() - warmStart);

    // 4. Navigate Ch2 -> Ch3 via Chapter Nav Sidebar + Illustration B (TypeConversionPlayground)
    const chapterSidebar = page.locator('#lesson-chapter-sidebar');
    if (!(await chapterSidebar.isVisible())) {
      await page.getByRole('button', { name: 'Chapters' }).click();
    }
    await expect(chapterSidebar).toBeVisible();
    await chapterSidebar.getByRole('button', { name: /The Type Laboratory/i }).click();
    await expect(page.getByRole('heading', { name: 'The Type Laboratory', exact: true })).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'lesson-focus-ch3-light.png'),
    });

    const instB = page.getByTestId('type-conversion-playground');
    await expect(instB).toBeVisible();
    await instB.getByRole('button', { name: '" 84.5 "' }).click();
    await instB.getByRole('tab', { name: 'float(x)' }).click();
    await instB.getByRole('radio', { name: /84\.5 \(float\)/i }).click();
    await instB.getByRole('button', { name: 'Evaluate' }).click();
    await expect(instB.getByText('Prediction Matched')).toBeVisible();
    await instB.getByRole('button', { name: /Run in Pyodide/i }).click();
    await expect(instB.locator('.console-pane').last()).toContainText('84.5 float', {
      timeout: 20_000,
    });

    // Trigger ValueError Visual Error Diagnostic Card
    await instB.getByRole('button', { name: '"88%"' }).click();
    await instB.getByRole('tab', { name: 'int(x)' }).click();
    await instB.getByRole('radio', { name: 'ValueError' }).click();
    await instB.getByRole('button', { name: 'Evaluate' }).click();
    await expect(instB.getByText('Result: ValueError (Exception)')).toBeVisible();
    await expect(instB).toContainText('What failed:');
    await expect(instB).toContainText('Rule that applies:');
    await instB.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'illustration-b-type-lab.png'),
    });

    // 5. Stepper -> Ch4 & Ch5 (Mission Debrief) + Previous button
    await stepperNav.getByRole('button', { name: /5\.\s*Mission Debrief/i }).click();
    await expect(page.getByRole('heading', { name: 'Mission Debrief' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Your Demonstrated Competencies So Far/i })).toBeVisible();
    await expect(page.getByText(/Retention Reality Check/i)).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'lesson-focus-ch5-light.png'),
    });

    await page.getByRole('button', { name: /Previous: 4\. Engineering Task/i }).click();
    await expect(page.getByRole('heading', { name: 'Your First Engineering Task' })).toBeVisible();

    // 6. Focus <-> Workbench mode switch + notes/code draft + reading position persistence across reload
    await page.getByRole('button', { name: /Notes & Scratchpad/i }).click();
    await page.locator('#lesson-notes-input').fill('Sprint 0.1C persistence check');
    await page.getByRole('button', { name: /Close notes and scratchpad drawer/i }).click();

    const lab1Focus = page.locator('#M01-L01-B-LAB1');
    await lab1Focus.scrollIntoViewIfNeeded();
    await replaceLabCodeMirror(page, lab1Focus, '# draft preserved\nscore = 85.0\n');
    await expect(lab1Focus.locator('.cm-content').first()).toContainText('# draft preserved');

    await page.evaluate(() => window.scrollTo({ top: 320, behavior: 'auto' }));
    await page.getByRole('button', { name: 'Workbench Mode' }).click();
    await expect(page.locator('.lesson-workbench')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your First Engineering Task' })).toBeVisible();

    // Check right pane Labs & Notes preserve drafts
    await expect(page.locator('.lesson-workbench-right .cm-content').first()).toContainText(
      '# draft preserved',
    );
    await page.locator('.lesson-workbench-right').getByRole('button', { name: /Notes & Scratchpad/i }).click();
    await expect(page.locator('#lesson-notes-input')).toHaveValue('Sprint 0.1C persistence check');
    await page.locator('.lesson-workbench-right').getByRole('button', { name: /Interactive Labs/i }).click();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'lesson-workbench-ch4-light.png'),
    });

    // Reload -> reading position (ch4-engineering-task), Workbench mode, notes, and lab draft persist
    await page.reload();
    await expect(page.locator('.lesson-workbench')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your First Engineering Task' })).toBeVisible();
    await expect(page.locator('.lesson-workbench-right .cm-content').first()).toContainText(
      '# draft preserved',
    );
    const savedPos = await page.evaluate(() => {
      const raw = localStorage.getItem('axiom_lesson_reading_pos_v1');
      return raw ? JSON.parse(raw) : null;
    });
    expect(savedPos?.['M01-L01']?.activeChapterId).toBe('ch4-engineering-task');
    expect(savedPos?.['M01-L01']?.mode).toBe('workbench');

    // Return to Focus Mode cleanly
    await page.getByRole('button', { name: 'Focus Mode' }).click();
    await expect(page.locator('.lesson-focus-canvas')).toBeVisible();

    // 7. Reduced motion toggle -> data-reduced-motion="true" & keyboard-only navigation
    await page.goto('/settings');
    await page.getByLabel('Force reduced motion').check();
    await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'true');

    await page.goto('/learn/M01/M01-L01');
    const ch1StepperBtn = stepperNav.getByRole('button', { name: /1\.\s*Machine's Language/i });
    await ch1StepperBtn.focus();
    await page.keyboard.press('Tab');
    await expect(stepperNav.getByRole('button', { name: /2\.\s*Inside Variables/i })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Inside Variables' })).toBeVisible();

    const instAKeyboard = page.getByTestId('name-binding-stepper');
    const instALine1 = instAKeyboard.locator('button.trace-code-line').first();
    await instALine1.focus();
    await page.keyboard.press('ArrowDown');
    await expect(instAKeyboard.locator('button.trace-code-line').nth(1)).toBeFocused();

    // 8. Axe wcag22aa across all 5 chapters (light & dark)
    const axeChapterFailures: string[] = [];
    for (const theme of ['light', 'dark'] as const) {
      await setTheme(page, theme);
      for (const chLabel of [
        /1\.\s*Machine's Language/i,
        /2\.\s*Inside Variables/i,
        /3\.\s*Type Laboratory/i,
        /4\.\s*Engineering Task/i,
        /5\.\s*Mission Debrief/i,
      ]) {
        await stepperNav.getByRole('button', { name: chLabel }).click();
        const axe = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        const serious = axe.violations.filter(
          (v) => v.impact === 'critical' || v.impact === 'serious',
        );
        if (serious.length > 0) {
          axeChapterFailures.push(`${theme} ${chLabel}: ${JSON.stringify(serious.map((v) => v.id))}`);
        }
      }
    }
    expect(axeChapterFailures).toEqual([]);

    // 9. Mobile 360px & 390px Light & Dark screenshots + 0 horizontal overflow
    await stepperNav.getByRole('button', { name: /1\.\s*Machine's Language/i }).click();
    await setTheme(page, 'light');
    await page.setViewportSize({ width: 360, height: 800 });
    await expect(page.getByRole('button', { name: 'Chapters' })).toHaveAttribute('aria-expanded', 'false');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-360-light-lesson-ch1.png') });

    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-390-light-lesson-ch1.png') });

    await setTheme(page, 'dark');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-390-dark-lesson-ch1.png') });

    await page.goto('/');
    await page.setViewportSize({ width: 360, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-360-dark-mission-control.png') });

    // Record Sprint 0.1C Pyodide benchmark
    fs.writeFileSync(
      path.join(process.cwd(), 'test-results/pyodide-benchmark-01c.json'),
      JSON.stringify(
        {
          recordedAt: new Date().toISOString(),
          coldBootAndVerifyWallMs: coldWallMs,
          warmRunWallMs: warmWallMs,
          externalFontRequestsCount: externalFontRequests.length,
        },
        null,
        2,
      ),
    );

    expect(externalFontRequests).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
  });

  test('verifies slow / interrupted network Pyodide recovery via Retry Runtime Init', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext();
    const page = await context.newPage();

    try {
      let abortedOnce = false;
      await page.route('**/pyodide/v0.29.5/pyodide.asm.wasm', async (route) => {
        if (!abortedOnce) {
          abortedOnce = true;
          await route.abort('failed');
          return;
        }
        await route.continue();
      });

      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(`${baseURL ?? 'http://127.0.0.1:4173'}/lab/M01-L01-lab1`);

      await page.getByRole('button', { name: /^Run$/i }).click();
      await expect(page.getByTestId('pyodide-error-card')).toBeVisible({ timeout: 25_000 });
      const retryBtn = page.getByRole('button', { name: /Retry Runtime Init/i });
      await expect(retryBtn).toBeVisible();

      await page.unroute('**/pyodide/v0.29.5/pyodide.asm.wasm');
      await retryBtn.click();

      await expect(page.getByText('Worker Ready')).toBeVisible({ timeout: 45_000 });
      await expect(page.getByTestId('pyodide-error-card')).toHaveCount(0);

      // Verify Python executes cleanly after recovery
      await page.getByRole('button', { name: /^Run$/i }).click();
      await expect(page.locator('.console-pane')).toContainText('0.0 0.0 False', { timeout: 20_000 });
      await expect(page.getByText(/ok · \d+ ms/)).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('records 3 short demonstration .webm videos for Illustrations A/B/C and Focus/Workbench transitions', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(180_000);
    const rootUrl = baseURL ?? 'http://127.0.0.1:4173';

    const saveRecordedVideo = async (
      targetFileName: string,
      fn: (page: Page) => Promise<void>,
    ) => {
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
        await fn(vidPage);
      } finally {
        await ctx.close();
      }
      if (video) {
        const rawPath = await video.path();
        const destPath = path.join(RECORDING_DIR, targetFileName);
        if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
        fs.renameSync(rawPath, destPath);
      }
    };

    // Recording 1: Focus Mode Ch1 -> Illustration C ("9" > "81") -> Ch2 & Focus/Workbench switch
    await saveRecordedVideo('01-focus-chapters-and-illustration-c.webm', async (p) => {
      await p.goto(`${rootUrl}/learn/M01/M01-L01`);
      const instC = p.getByTestId('program-execution-visualizer');
      await instC.scrollIntoViewIfNeeded();
      await p.waitForTimeout(300);
      await instC.getByRole('button', { name: /^Next$/i }).click();
      await instC.getByRole('button', { name: /^Next$/i }).click();
      await p.waitForTimeout(450);
      await instC.getByRole('button', { name: /Jump to step 8 of 8/i }).click();
      await instC.getByRole('button', { name: /Verify in Real Python/i }).click();
      await expect(instC.getByText(/Pyodide status: ok/i)).toBeVisible({ timeout: 45_000 });
      await expect(instC.locator('.console-pane').last()).toContainText('As text: True');
      await p.waitForTimeout(400);
      await p.getByRole('button', { name: /Next: 2\. Inside Variables/i }).click();
      await expect(p.getByRole('heading', { name: 'Inside Variables' })).toBeVisible();
      await p.getByRole('button', { name: 'Workbench Mode' }).click();
      await expect(p.locator('.lesson-workbench')).toBeVisible();
      await p.waitForTimeout(450);
    });

    // Recording 2: Illustration A (NameBindingStepper Predict-Next-State + Rebinding Ghost Arrow + Safe Edit)
    await saveRecordedVideo('02-illustration-a-binding-and-edit.webm', async (p) => {
      await p.goto(`${rootUrl}/learn/M01/M01-L01`);
      await p
        .getByRole('navigation', { name: 'Chapter progress' })
        .getByRole('button', { name: /2\.\s*Inside Variables/i })
        .click();
      const instA = p.getByTestId('name-binding-stepper');
      await instA.scrollIntoViewIfNeeded();
      const predGroupA = instA.getByRole('radiogroup', { name: /Predicted next state transition/i });
      await predGroupA.getByRole('radio', { name: /Binds original -> 82 \(int\)/i }).click();
      await instA.getByRole('button', { name: /Check & Next/i }).click();
      await p.waitForTimeout(350);
      await predGroupA
        .getByRole('radio', { name: /Moves only score -> 85 \(int\); original stays 82/i })
        .click();
      await instA.getByRole('button', { name: /Check & Next/i }).click();
      await p.waitForTimeout(450);
      await instA.getByRole('button', { name: /Edit Values \/ Names/i }).click();
      await instA.getByLabel('L1').fill('score = 90');
      await instA.getByRole('button', { name: /Verify in Real Python/i }).click();
      await expect(instA.locator('.console-pane').last()).toContainText('90 93 False', {
        timeout: 45_000,
      });
      await p.waitForTimeout(400);
    });

    // Recording 3: Illustration B (TypeConversionPlayground) + Ch5 Mission Debrief
    await saveRecordedVideo('03-illustration-b-type-lab-and-debrief.webm', async (p) => {
      await p.goto(`${rootUrl}/learn/M01/M01-L01`);
      const nav = p.getByRole('navigation', { name: 'Chapter progress' });
      await nav.getByRole('button', { name: /3\.\s*Type Laboratory/i }).click();
      const instB = p.getByTestId('type-conversion-playground');
      await instB.scrollIntoViewIfNeeded();
      await instB.getByRole('button', { name: '" 84.5 "' }).click();
      await instB.getByRole('tab', { name: 'float(x)' }).click();
      await instB.getByRole('radio', { name: /84\.5 \(float\)/i }).click();
      await instB.getByRole('button', { name: 'Evaluate' }).click();
      await p.waitForTimeout(400);
      await instB.getByRole('button', { name: '"88%"' }).click();
      await instB.getByRole('tab', { name: 'int(x)' }).click();
      await instB.getByRole('radio', { name: 'ValueError' }).click();
      await instB.getByRole('button', { name: 'Evaluate' }).click();
      await instB.getByRole('button', { name: /Run in Pyodide/i }).click();
      await expect(instB.locator('.console-pane').last()).toContainText('ValueError', {
        timeout: 45_000,
      });
      await p.waitForTimeout(350);
      await nav.getByRole('button', { name: /5\.\s*Mission Debrief/i }).click();
      await expect(p.getByRole('heading', { name: 'Mission Debrief' })).toBeVisible();
      await p.waitForTimeout(450);
    });
  });
});
