import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const M01_L01 = JSON.parse(
  fs.readFileSync(
    path.resolve(process.cwd(), 'curriculum/modules/M01/M01-L01.json'),
    'utf-8',
  ),
);

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'test-results/screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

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

test.describe('AXIOM Sprint 0.1B — Instruments, Focus/Workbench, Benchmarks & Screenshots', () => {
  test('verifies Mission Control SVG map, Focus Mode default, Instruments A & B, Workbench preservation, top-level Lab 1, keyboard flow, Pyodide timings, and captures screenshots', async ({
    page,
  }) => {
    test.setTimeout(240_000);

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Mission Control SVG prerequisite map + Light #F8F6F1 initial default + 5-capability mastery summary
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await setTheme(page, 'dark');

    const missionMapSvg = page.locator('svg.mission-svg-overlay');
    await expect(missionMapSvg).toBeVisible();
    const edgeCount = await missionMapSvg.locator('path').count();
    expect(edgeCount).toBeGreaterThan(5);

    const capabilityRegion = page.getByLabel('Five-capability mastery summary');
    await expect(capabilityRegion).toBeVisible();
    for (const cap of ['Recognition', 'Understanding', 'Implementation', 'Transfer', 'Retention']) {
      await expect(capabilityRegion).toContainText(cap);
    }

    // Selecting M02 updates SVG connections and inspector prerequisites
    await page.getByRole('button', { name: /M02 Not yet published/i }).click();
    await expect(page.getByRole('button', { name: /M02 Not yet published/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('heading', { name: /APIs, HTTP & JSON/i })).toBeVisible();
    await page.getByRole('button', { name: /M01 Available/i }).click();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-dark-mission-control.png'),
    });
    await setTheme(page, 'light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-light-mission-control.png'),
    });
    await setTheme(page, 'dark');

    // 2. Lesson 01 Focus Mode default (no persistent bottom console, hook below compact header)
    await page.goto('/learn/M01/M01-L01');
    await expect(
      page.getByRole('heading', { name: /Mission 01 — Make the machine think in variables/i }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Focus Mode' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.locator('.lesson-bottom-console')).toHaveCount(0);
    await expect(
      page.getByRole('heading', { name: /Why "9" > "81" Is True in Python/i }),
    ).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-dark-lesson01-focus.png'),
    });
    await setTheme(page, 'light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-light-lesson01-focus.png'),
    });
    await setTheme(page, 'dark');

    // Mobile 390px & 360px: drawers collapsed by default, hook visible immediately below compact header
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole('button', { name: 'Chapters' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await expect(page.getByRole('button', { name: /Notes & Scratchpad/i })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    const hookBox390 = await page
      .getByRole('heading', { name: /Why "9" > "81" Is True in Python/i })
      .boundingBox();
    expect(hookBox390).not.toBeNull();
    await setTheme(page, 'light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'mobile-390-light-lesson01.png'),
    });

    await page.setViewportSize({ width: 360, height: 800 });
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'mobile-360-light-lesson01.png'),
    });
    await setTheme(page, 'dark');

    // Mobile Mission Control captures (390px & 360px)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'mobile-390-dark-mission-control.png'),
    });
    await page.setViewportSize({ width: 360, height: 800 });
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'mobile-360-dark-mission-control.png'),
    });

    // Return to desktop 1440px Lesson 01 and navigate to Chapter 2 (Inside Variables)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/learn/M01/M01-L01');
    const stepperNav = page.getByRole('navigation', { name: 'Chapter progress' });
    await stepperNav.getByRole('button', { name: /2\.\s*Inside Variables/i }).click();
    await expect(page.getByRole('heading', { name: 'Inside Variables' })).toBeVisible();

    // 3. Interactive Instrument A: NameBindingStepper (predict, step, back, reset, edit literal, Verify in Real Python)
    const instA = page.getByTestId('name-binding-stepper');
    await instA.scrollIntoViewIfNeeded();
    await expect(instA.getByTestId('name-binding-step-counter')).toContainText('Step 1 / 5');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-dark-instrument-a-before.png'),
    });

    // Keyboard ArrowRight/Home on Instrument A tablist + ArrowDown on prediction radiogroup
    const instATabs = instA.getByRole('tab');
    await instATabs.nth(0).focus();
    await page.keyboard.press('ArrowRight');
    await expect(instATabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Home');
    await expect(instATabs.nth(0)).toHaveAttribute('aria-selected', 'true');

    const predGroupA = instA.getByRole('radiogroup', { name: /Predicted next state transition/i });
    const predRadiosA = predGroupA.getByRole('radio');
    await predRadiosA.nth(0).focus();
    await page.keyboard.press('ArrowDown');
    await expect(predRadiosA.nth(1)).toHaveAttribute('aria-checked', 'true');

    // Select the correct prediction for line 2 (`original = score` -> Binds original -> 82 (int)) and Check & Next
    await predGroupA.getByRole('radio', { name: /Binds original -> 82 \(int\)/i }).click();
    await instA.getByRole('button', { name: /Check & Next/i }).click();
    await expect(instA.getByTestId('name-binding-step-counter')).toContainText('Step 2 / 5');
    await expect(instA.getByText('Prediction Confirmed')).toBeVisible();

    // Step forward once more (turn off Predict Before Step for quick step), Back, then Reset
    await instA.getByRole('button', { name: /Predict Before Step/i }).click();
    await instA.getByRole('button', { name: /^Next$/i }).click();
    await expect(instA.getByTestId('name-binding-step-counter')).toContainText('Step 3 / 5');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-dark-instrument-a-after.png'),
    });
    await instA.getByRole('button', { name: /^Back$/i }).click();
    await expect(instA.getByTestId('name-binding-step-counter')).toContainText('Step 2 / 5');
    await instA.getByRole('button', { name: /Reset script and step to line 1/i }).click();
    await expect(instA.getByTestId('name-binding-step-counter')).toContainText('Step 1 / 5');

    // Edit literal value in constrained line editor + Verify in Real Python (COLD Pyodide Boot!)
    await instA.getByRole('button', { name: /Edit Values \/ Names/i }).click();
    await instA.getByLabel('L1').fill('score = 90');
    await expect(instA.getByRole('img', { name: /Namespace binding diagram/i })).toContainText('90');

    const coldStart = performance.now();
    await instA.getByRole('button', { name: /Verify in Real Python/i }).click();
    await expect(instA.locator('.console-pane')).toContainText('90 93 False', { timeout: 45_000 });
    const coldWallMs = Math.round(performance.now() - coldStart);

    // 4. Navigate to Chapter 3 (Type Laboratory) for Interactive Instrument B: TypeConversionPlayground
    await stepperNav.getByRole('button', { name: /3\.\s*Type Laboratory/i }).click();
    await expect(
      page.getByRole('heading', { name: 'The Type Laboratory', exact: true, level: 2 }),
    ).toBeVisible();
    const instB = page.getByTestId('type-conversion-playground');
    await instB.scrollIntoViewIfNeeded();

    await instB.getByRole('button', { name: '" 84.5 "' }).click();
    const floatOpTab = instB.getByRole('tab', { name: 'float(x)' });
    await floatOpTab.focus();
    await page.keyboard.press('ArrowRight');
    await expect(instB.getByRole('tab', { name: 'str(x)' })).toHaveAttribute('aria-selected', 'true');
    await floatOpTab.click();

    await instB.getByRole('radio', { name: /84\.5 \(float\)/i }).click();
    await instB.getByRole('button', { name: 'Evaluate' }).click();
    await expect(instB.getByText('Prediction Matched')).toBeVisible();
    await expect(instB.getByText(/works natively without calling/i)).toBeVisible();

    const warmStart = performance.now();
    await instB.getByRole('button', { name: /Run in Pyodide/i }).click();
    await expect(instB.locator('.console-pane')).toContainText('84.5 float', { timeout: 20_000 });
    const warmWallMs = Math.round(performance.now() - warmStart);

    // Custom literal check ("88%" -> ValueError)
    await instB.getByLabel('x =').fill('"88%"');
    await instB.getByRole('radio', { name: 'ValueError' }).click();
    await instB.getByRole('button', { name: 'Evaluate' }).click();
    await expect(instB.getByText('Result: ValueError (Exception)')).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-dark-instrument-b.png'),
    });

    // 5. Navigate to Chapter 4 (Engineering Task) for Guided Scaffold, then Chapter 5 (Mission Debrief) for UnderstandingCheck
    await stepperNav.getByRole('button', { name: /4\.\s*Engineering Task/i }).click();
    await expect(page.getByRole('heading', { name: 'Your First Engineering Task' })).toBeVisible();
    const guidedBlock = page.locator('[data-block-type="guided_scaffold"]').first();
    await guidedBlock.scrollIntoViewIfNeeded();
    await guidedBlock.getByRole('button', { name: /Reveal Next Checkpoint/i }).click();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-dark-guided-scaffold.png'),
    });

    await stepperNav.getByRole('button', { name: /5\.\s*Mission Debrief/i }).click();
    await expect(page.getByRole('heading', { name: 'Mission Debrief' })).toBeVisible();
    const understandingCheck = page.getByTestId('understanding-check').first();
    await understandingCheck.scrollIntoViewIfNeeded();
    await understandingCheck.getByLabel(/Short Trace/i).fill('50 60');
    await understandingCheck
      .getByLabel(/Your Explanation/i)
      .fill('RHS evaluates 50 + 10 to 60 and rebinds current without changing baseline.');
    await understandingCheck.getByRole('button', { name: /Save & Compare Key Concepts/i }).click();
    await expect(understandingCheck.getByText(/Self-Check Comparison & Key Concepts/i)).toBeVisible();
    await expect(understandingCheck.getByText(/Self-Reported Explanation \(Local Only\)/i)).toBeVisible();

    // 6. Workbench Mode toggle preserving scroll/draft/mode + keyboard separator
    await page.getByRole('button', { name: /Notes & Scratchpad/i }).click();
    const notesInput = page.locator('#lesson-notes-input');
    await notesInput.fill('Workbench preservation note: float() ignores spaces.');
    await page.getByRole('button', { name: /Close notes and scratchpad drawer/i }).click();

    await page.evaluate(() => window.scrollTo({ top: 900, behavior: 'auto' }));
    const scrollBeforeToggle = await page.evaluate(() => window.scrollY);
    expect(scrollBeforeToggle).toBeGreaterThan(200);

    await page.getByRole('button', { name: 'Workbench Mode' }).click();
    await expect(page.locator('.lesson-workbench')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('axiom_lesson_view_mode'))).toBe(
      'workbench',
    );
    const wbSep = page.getByRole('separator', { name: /Adjust lesson workbench split width/i });
    await wbSep.focus();
    await page.keyboard.press('ArrowRight');
    await expect(wbSep).toHaveAttribute('aria-valuenow', '52');
    await page.keyboard.press('ArrowLeft');
    await expect(wbSep).toHaveAttribute('aria-valuenow', '48');

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-dark-lesson01-workbench.png'),
    });

    // Reload in Workbench Mode -> mode and notes draft persist
    await page.reload();
    await expect(page.locator('.lesson-workbench')).toBeVisible();
    await page.getByRole('button', { name: /Notes & Scratchpad/i }).click();
    await expect(page.locator('#lesson-notes-input')).toHaveValue(
      'Workbench preservation note: float() ignores spaces.',
    );

    // Switch back to Focus Mode and navigate to Chapter 4 for Lab 1
    await page.getByRole('button', { name: 'Focus Mode' }).click();
    await expect(page.locator('.lesson-focus-canvas')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('axiom_lesson_view_mode'))).toBe('focus');

    await stepperNav.getByRole('button', { name: /4\.\s*Engineering Task/i }).click();
    await expect(page.getByRole('heading', { name: 'Your First Engineering Task' })).toBeVisible();

    // 7. Top-level Lab 1 (Independent Assessment Mode): starter fails, top-level solution passes 8/8
    const lab1Block = page.locator('#M01-L01-B-LAB1');
    await lab1Block.scrollIntoViewIfNeeded();
    await expect(lab1Block.getByText(/Assessment Mode \(Unassisted\)/i)).toBeVisible();

    await lab1Block.getByRole('button', { name: /Run Tests/i }).click();
    await expect(lab1Block.getByText('1/8 Passed')).toBeVisible({ timeout: 45_000 });
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-dark-independent-assessment.png'),
    });

    const topLevelSolution = [
      'raw_score = " 78.5 "',
      'bonus = 6.5',
      'target_score = 85.0',
      'parsed_score = float(raw_score)',
      'baseline_score = parsed_score',
      'final_score = parsed_score + bonus',
      'exact_target = (final_score == target_score)',
      'print(baseline_score, final_score, exact_target)',
    ].join('\n');
    await replaceLabCodeMirror(page, lab1Block, topLevelSolution);
    await lab1Block.getByRole('button', { name: /Run Tests/i }).click();
    await expect(lab1Block.getByText('8/8 Passed (Independent)')).toBeVisible({ timeout: 45_000 });

    // 8. Desktop Lab Studio & Feedback/Reassessment screenshots (/lab/M01-L01-lab2)
    await page.goto('/lab/M01-L01-lab2');
    await expect(page.getByText(/Assessment Mode \(Unassisted\)/i)).toBeVisible();
    await page.getByRole('button', { name: 'Practice Mode' }).click();
    await page.getByRole('button', { name: /Run Tests/i }).click();
    await expect(page.getByText(/\/7 Passed/)).toBeVisible({ timeout: 45_000 });
    await page.getByRole('button', { name: /Reveal Hint \(0\/3\)/i }).click();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-dark-feedback-reassessment.png'),
    });

    await page.getByRole('button', { name: /Switch to Fresh Assessment Variant/i }).click();
    await replaceLabCodeMirror(page, page.locator('main'), M01_L01.independentExercise[1].variants[0].solutionCode);
    await page.getByRole('button', { name: /Run Tests/i }).click();
    await expect(page.getByText('7/7 Passed (Independent)')).toBeVisible({ timeout: 45_000 });
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-dark-lab-studio.png'),
    });

    // 9. Review page & Exam export screenshots
    await page.goto('/review');
    await page.getByLabel(/Include upcoming scheduled items/i).check();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-dark-review.png'),
    });

    await page.goto('/exam/M01');
    await expect(page.getByTestId('exam-brief-preview')).toContainText('HISTORICAL INDEPENDENT PASS');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-dark-exam-export.png'),
    });

    // Write observed Pyodide timing benchmark JSON inside test-results/
    fs.writeFileSync(
      path.join(process.cwd(), 'test-results/pyodide-benchmark.json'),
      JSON.stringify(
        {
          recordedAt: new Date().toISOString(),
          coldBootAndVerifyWallMs: coldWallMs,
          warmRunWallMs: warmWallMs,
          assumptions: 'Localhost 127.0.0.1 vite preview in headless Chromium; self-hosted Pyodide v0.29.5 buffers fetched from local loopback.',
        },
        null,
        2,
      ),
    );

    expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
  });
});
