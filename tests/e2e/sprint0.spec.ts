import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const M01_L01 = JSON.parse(
  fs.readFileSync(
    path.resolve(process.cwd(), 'curriculum/modules/M01/M01-L01.json'),
    'utf-8',
  ),
);

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'docs/screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

test.describe('AXIOM Sprint 0 End-to-End Smoke & Visual Audit', () => {
  test('navigates all core routes, executes real Pyodide Python, persists progress, and captures desktop + mobile screenshots', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    // 1. Mission Control (Desktop 1440px, Dark Theme)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /AXIOM Research Academy/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /M02 Not yet published/i })).toBeVisible();
    await expect(page.getByText(/Not yet published/i).first()).toBeVisible();

    // Check zero horizontal overflow at 1440px
    const overflowDesktop = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowDesktop).toBe(false);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-dark-mission-control.png'),
      fullPage: false,
    });

    // Toggle to Light Theme and capture screenshot
    await page.getByRole('button', { name: /Switch to light theme/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-light-mission-control.png'),
      fullPage: false,
    });

    // Switch back to Dark Theme for remaining desktop shots
    await page.getByRole('button', { name: /Switch to dark theme/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    // 2. Navigate to Module Overview & Unpublished Module Check
    await page.getByRole('link', { name: 'M01 Overview', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Python Programming' })).toBeVisible();
    await page.goto('/modules/M04');
    await expect(page.getByText(/Curriculum Pack Pending Authoring/i)).toBeVisible();

    // 3. Navigate to Lesson 01
    await page.goto('/learn/M01/M01-L01');
    await expect(page.getByRole('heading', { name: /Mission 01 — Make the machine think/i })).toBeVisible();

    // Prediction challenge: lock & reveal
    await page.getByRole('radio', { name: /False 85\.0 float/i }).click();
    await page.getByRole('button', { name: /Lock Prediction & Reveal Output/i }).click();
    await expect(page.getByText(/Prediction matched exact Python output/i)).toBeVisible();

    // Step through Interactive Visualizers
    const memVis = page.getByTestId('variable-memory-visualizer');
    await expect(memVis.getByTestId('memory-step-counter')).toContainText('Step 1 / 4');
    await memVis.getByRole('button', { name: /Next memory step/i }).click();
    await expect(memVis.getByTestId('memory-step-counter')).toContainText('Step 2 / 4');

    const traceVis = page.getByTestId('execution-trace-stepper');
    await traceVis.getByRole('button', { name: '"91.5%"', exact: true }).click();
    await traceVis.getByRole('button', { name: /Next execution line/i }).click();
    await expect(traceVis).toContainText('Step 2');

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-dark-lesson01.png'),
      fullPage: false,
    });

    // 4. Lab Studio: Real Pyodide Execution (Starter fails -> Solution passes -> Infinite loop stopped -> Recovery)
    await page.goto('/lab/M01-L01-lab1');
    await expect(page.getByRole('heading', { name: /Lab 1: Synthetic Evaluation Score Record Parser/i })).toBeVisible();

    // Run starter code tests (must FAIL honestly — starter stub passes only 3 invalid-input assertions)
    await page.getByRole('button', { name: /Run Tests/i }).click();
    await expect(page.getByText('3/6 Passed')).toBeVisible({ timeout: 45_000 });

    // Paste reference solution into CodeMirror and run tests (must PASS 6/6 Independent)
    const solution1 = M01_L01.independentExercise[0].solutionCode;
    const cmContent = page.locator('.cm-content').first();
    await cmContent.click();
    await page.keyboard.press('Control+A');
    await page.evaluate((code) => {
      navigator.clipboard?.writeText?.(code).catch(() => {});
    }, solution1);
    // Use CodeMirror direct input via keyboard.insertText after clearing
    await page.keyboard.press('Backspace');
    await page.keyboard.insertText(solution1);

    await page.getByRole('button', { name: /Run Tests/i }).click();
    await expect(page.getByText('6/6 Passed (Independent)')).toBeVisible({ timeout: 20_000 });

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-dark-lab-studio.png'),
      fullPage: false,
    });

    // Infinite loop Stop verification in Sandbox
    await page.goto('/lab/sandbox');
    const sandboxEditor = page.locator('.cm-content').first();
    await sandboxEditor.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Backspace');
    await page.keyboard.insertText('while True:\n    pass\n');
    await page.getByRole('button', { name: /^Run$/i }).click();
    const stopBtn = page.getByRole('button', { name: /^Stop$/i });
    await expect(stopBtn).toBeEnabled();
    await stopBtn.click();
    await expect(page.getByText(/Execution stopped by learner/i)).toBeVisible();

    // Recovery after Stop: run normal Python immediately
    await sandboxEditor.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Backspace');
    await page.keyboard.insertText('print("worker recovered ok")\n');
    await page.getByRole('button', { name: /^Run$/i }).click();
    await expect(page.getByText('worker recovered ok')).toBeVisible({ timeout: 20_000 });

    // 5. Reload Persistence & Review Queue Scheduling
    await page.reload();
    await page.goto('/');
    await expect(page.getByTestId('telemetry-labs')).toContainText('1 / 3');
    await expect(page.getByTestId('telemetry-objectives')).toContainText('4 / 5');

    await page.goto('/review');
    await expect(page.getByText(/Rule-Based Initial Heuristic Notice/i)).toBeVisible();
    await expect(page.getByText(/Upcoming Scheduled \(4\)/i)).toBeVisible();

    // 6. Exam Demo & Brief Export
    await page.goto('/exam/M01');
    await expect(page.getByText(/DEMO — NO LIVE EXAMINER/i)).toBeVisible();
    await expect(page.getByTestId('exam-brief-preview')).toContainText('PASSED INDEPENDENTLY');

    // 7. Settings Export/Import round-trip & invalid rejection check
    await page.goto('/settings');
    await expect(page.getByRole('button', { name: /Validate & Import Pasted JSON/i })).toBeDisabled();

    // Test invalid JSON rejection
    await page.getByLabel('Paste progress JSON').fill('{broken json');
    await page.getByRole('button', { name: /Validate & Import Pasted JSON/i }).click();
    await expect(page.getByText(/Invalid JSON syntax/i)).toBeVisible();

    // Test valid export download & re-import round-trip
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export Progress JSON/i }).click();
    const download = await downloadPromise;
    const exportPath = await download.path();
    const exportedJson = fs.readFileSync(exportPath!, 'utf-8');
    expect(exportedJson).toContain('"schemaVersion": 1');
    expect(exportedJson).toContain('M01-L01-lab1');

    await page.getByLabel('Paste progress JSON').fill(exportedJson);
    await page.getByRole('button', { name: /Validate & Import Pasted JSON/i }).click();
    await expect(page.getByText(/Imported and validated progress snapshot/i)).toBeVisible();

    // Check Skip Link keyboard accessibility on Mission Control
    await page.goto('/');
    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: /Skip to main content/i });
    await expect(skipLink).toBeFocused();

    // 8. Mobile 390px Viewport (Dark + Light, zero horizontal overflow)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const overflowMobileHome = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowMobileHome).toBe(false);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'mobile-390-dark-mission-control.png'),
      fullPage: false,
    });

    await page.getByRole('button', { name: /Switch to light theme/i }).click();
    await page.goto('/learn/M01/M01-L01');
    await expect(page.getByRole('heading', { name: /Mission 01 — Make the machine think/i })).toBeVisible();
    const overflowMobileLesson = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowMobileLesson).toBe(false);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'mobile-390-light-lesson01.png'),
      fullPage: false,
    });

    expect(consoleErrors, `Console errors detected: ${consoleErrors.join('; ')}`).toEqual([]);
    expect(pageErrors, `Page errors detected: ${pageErrors.join('; ')}`).toEqual([]);
  });
});
