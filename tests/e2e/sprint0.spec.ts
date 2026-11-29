import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { chromium, expect, test, type Page } from '@playwright/test';

const M01_L01 = JSON.parse(
  fs.readFileSync(
    path.resolve(process.cwd(), 'curriculum/modules/M01/M01-L01.json'),
    'utf-8',
  ),
);

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'test-results/screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

async function replaceCodeMirrorContent(page: Page, code: string) {
  const cmContent = page.locator('.cm-content').first();
  await cmContent.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await page.keyboard.insertText(code);
}

async function setTheme(page: Page, theme: 'dark' | 'light') {
  const currentTheme = await page.locator('html').getAttribute('data-theme');
  if (currentTheme !== theme) {
    const label = theme === 'light' ? /Switch to light theme/i : /Switch to dark theme/i;
    await page.getByRole('button', { name: label }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  }
}

test.describe('AXIOM Sprint 0.1A End-to-End Verification, Probes & Accessibility', () => {
  test('verifies /favicon.svg 200, core routes, B-1..B-5 & H-2 live probes, keyboard navigation, and persistence', async ({
    page,
  }) => {
    test.setTimeout(180_000);

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const exfilRequests: string[] = [];
    let faviconStatus: number | undefined;

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });
    page.on('request', (req) => {
      if (req.url().includes('/audit-exfil')) {
        exfilRequests.push(req.url());
      }
    });
    page.on('response', (res) => {
      if (res.url().endsWith('/favicon.svg')) {
        faviconStatus = res.status();
      }
    });

    // 1. Mission Control + Light #F8F6F1 default theme + /favicon.svg check
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    const initialBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(initialBg).toBe('rgb(248, 246, 241)');
    await expect(page.getByRole('heading', { name: /AXIOM Research Academy/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /M02 Not yet published/i })).toBeVisible();
    await expect(page.getByText(/Not yet published/i).first()).toBeVisible();

    const favResp = await page.request.get('/favicon.svg');
    expect(favResp.status()).toBe(200);
    expect(favResp.headers()['content-type']).toContain('image/svg+xml');
    if (typeof faviconStatus === 'number') {
      expect(faviconStatus).toBe(200);
    }

    // Keyboard check 1: Skip link on Mission Control
    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: /Skip to main content/i });
    await expect(skipLink).toBeFocused();

    // 2. Module Overview & Unpublished Module Check
    await page.getByRole('link', { name: 'M01 Overview', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Python Programming' })).toBeVisible();
    await page.goto('/modules/M04');
    await expect(page.getByText(/Curriculum Pack Pending Authoring/i)).toBeVisible();

    // 3. Lesson 01: Prediction Challenge, Tablist Keyboard Navigation, and B-1 Quiz Lock + v2 Switch
    await page.goto('/learn/M01/M01-L01');
    await expect(page.getByRole('heading', { name: /Mission 01 — Make the machine think/i })).toBeVisible();

    await page.getByRole('radio', { name: /False 85\.0 float/i }).click();
    await page.getByRole('button', { name: /Lock Prediction & Reveal Output/i }).click();
    await expect(page.getByText(/Prediction matched exact Python output/i)).toBeVisible();

    // Keyboard check 2: ProgramExecutionVisualizer tablist ArrowRight / End / Home in Chapter 1
    const execVis = page.getByTestId('program-execution-visualizer');
    const execTabs = execVis.getByRole('tab');
    await execTabs.nth(0).focus();
    await page.keyboard.press('ArrowRight');
    await expect(execTabs.nth(1)).toBeFocused();
    await expect(execTabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('End');
    await expect(execTabs.nth(2)).toBeFocused();
    await page.keyboard.press('Home');
    await expect(execTabs.nth(0)).toBeFocused();

    // Navigate to Chapter 5 (Mission Debrief) in Focus Mode for B-1 Quiz & Radiogroup checks
    await page
      .getByRole('navigation', { name: 'Chapter progress' })
      .getByRole('button', { name: /5\.\s*Mission Debrief/i })
      .click();
    await expect(page.getByRole('heading', { name: 'Mission Debrief' })).toBeVisible();

    // B-1 / B-3: Shuffled quiz option select by text -> Commit Answer -> locked -> switch to unseen variant v2
    const q1Group = page.getByRole('radiogroup', { name: /Question 1 \(v1\) options/i });
    const q1Radios = q1Group.getByRole('radio');
    await q1Group.getByRole('radio', { name: /Both return a boolean/i }).click();
    const commitBtn = page.getByRole('button', { name: 'Commit Answer' }).first();
    await commitBtn.click();

    await expect(page.getByText('Needs Review (Committed)').first()).toBeVisible();
    await expect(page.getByText('Explanation (Attempt Locked)').first()).toBeVisible();
    for (let i = 0; i < 3; i += 1) {
      await expect(q1Radios.nth(i)).toBeDisabled();
    }

    await page.getByRole('button', { name: /Try Fresh Equivalent Variant/i }).first().click();
    await expect(page.getByText(/Check 1 · M01\.L01\.OBJ1 · Variant v2/i)).toBeVisible();
    await expect(page.getByText(/First attempt \(v1\): Incorrect \(locked\)/i)).toBeVisible();

    const q1V2Group = page.getByRole('radiogroup', { name: /Question 1 \(v2\) options/i });
    await q1V2Group.getByRole('radio', { name: /raises a SyntaxError/i }).click();
    await page.getByRole('button', { name: 'Commit Answer' }).first().click();
    await expect(page.getByText('Correct (Committed)').first()).toBeVisible();

    // Keyboard check 3: Radiogroup ArrowDown navigation on Question 2 (v1)
    const q2Group = page.getByRole('radiogroup', { name: /Question 2 \(v1\) options/i });
    const q2Radios = q2Group.getByRole('radio');
    await q2Radios.nth(0).focus();
    await page.keyboard.press('ArrowDown');
    await expect(q2Radios.nth(1)).toBeFocused();
    await expect(q2Radios.nth(1)).toHaveAttribute('aria-checked', 'true');

    // 4. B-2 & H-2 in Sandbox: network/IDB exfil blocked & builtins poisoning isolated
    await page.goto('/lab/sandbox');
    await replaceCodeMirrorContent(
      page,
      [
        'import js',
        'try:',
        '    js.fetch("/audit-exfil")',
        '    print("FETCH_UNEXPECTED")',
        'except Exception as e:',
        '    print("FETCH_BLOCKED", type(e).__name__)',
        'try:',
        '    js.indexedDB.open("axiom_academy_v1")',
        '    print("IDB_UNEXPECTED")',
        'except Exception as e:',
        '    print("IDB_BLOCKED", type(e).__name__)',
      ].join('\n'),
    );
    await page.getByRole('button', { name: /^Run$/i }).click();
    const sandboxConsole = page.locator('.console-pane');
    await expect(sandboxConsole).toContainText('FETCH_BLOCKED', { timeout: 45_000 });
    await expect(sandboxConsole).toContainText('IDB_BLOCKED');
    await expect(sandboxConsole).not.toContainText('FETCH_UNEXPECTED');
    await expect(sandboxConsole).not.toContainText('IDB_UNEXPECTED');
    expect(exfilRequests).toEqual([]);

    // H-2: Poison builtins.float and math.isfinite in Sandbox
    await replaceCodeMirrorContent(
      page,
      [
        'import builtins, math',
        'builtins.float = lambda *_a, **_kw: 999.0',
        'math.isfinite = lambda _x: False',
        'print("POISONED_SANDBOX_OK")',
      ].join('\n'),
    );
    await page.getByRole('button', { name: /^Run$/i }).click();
    await expect(sandboxConsole).toContainText('POISONED_SANDBOX_OK', { timeout: 20_000 });

    // Sandbox Stop & Recovery
    await replaceCodeMirrorContent(page, 'while True:\n    pass\n');
    await page.getByRole('button', { name: /^Run$/i }).click();
    const sandboxStop = page.getByRole('button', { name: /^Stop$/i });
    await expect(sandboxStop).toBeEnabled();
    await sandboxStop.click();
    await expect(sandboxConsole).toContainText(/Execution stopped by learner/i);

    await replaceCodeMirrorContent(page, 'print("worker recovered ok")\n');
    await page.getByRole('button', { name: /^Run$/i }).click();
    await expect(sandboxConsole).toContainText('worker recovered ok', { timeout: 20_000 });

    // 5. Lab 1: Keyboard check 4 (separator Arrow keys), H-2 verification, and B-4 Stop after Pass
    await page.goto('/lab/M01-L01-lab1');
    await expect(
      page.getByRole('heading', { name: /Lab 1: Synthetic Evaluation Score Normalization/i }),
    ).toBeVisible();

    const separator = page.getByRole('separator', { name: /Adjust split pane width/i });
    await expect(separator).toHaveAttribute('aria-valuenow', '52');
    await separator.focus();
    await page.keyboard.press('ArrowRight');
    await expect(separator).toHaveAttribute('aria-valuenow', '56');
    await page.keyboard.press('ArrowLeft');
    await expect(separator).toHaveAttribute('aria-valuenow', '52');

    // Starter code fails 1/8 honestly (6 tests + 2 varied trials)
    await page.getByRole('button', { name: /Run Tests/i }).click();
    await expect(page.getByText('1/8 Passed')).toBeVisible({ timeout: 45_000 });

    // H-2: Solution code passes 8/8 Independent despite earlier Sandbox poisoning
    const solution1 = M01_L01.independentExercise[0].solutionCode;
    await replaceCodeMirrorContent(page, solution1);
    await page.getByRole('button', { name: /Run Tests/i }).click();
    await expect(page.getByText('8/8 Passed (Independent)')).toBeVisible({ timeout: 45_000 });

    // B-4: Edit passed Lab 1 to heavy top-level compute -> Run Tests -> Stop -> implementation & historical pass preserved, runtimeEvent logged
    await replaceCodeMirrorContent(page, 'big_val = 3 ** 6000000\nprint(big_val)\n');
    await page.getByRole('button', { name: /Run Tests/i }).click();
    const labStopBtn = page.getByRole('button', { name: /^Stop$/i });
    await expect(labStopBtn).toBeEnabled();
    await labStopBtn.click();
    await expect(page.getByText(/Execution ended with/i)).toBeVisible({ timeout: 15_000 });

    // Verify localStorage v2 runtimeEvents & preserved implementation evidence (B-2 / B-4) before navigating
    const storedAfterB4 = await page.evaluate(() => {
      const raw = localStorage.getItem('axiom_progress_v2');
      return raw ? JSON.parse(raw) : null;
    });
    expect(storedAfterB4).not.toBeNull();
    expect(
      storedAfterB4.runtimeEvents.some(
        (e: { kind: string; itemId: string }) => e.kind === 'stopped' && e.itemId === 'M01-L01-lab1',
      ),
    ).toBe(true);
    expect(storedAfterB4.objectives['M01.L01.OBJ2']?.dimensions?.implementation).toBe(true);
    expect(storedAfterB4.objectives['M01.L01.OBJ2']?.status).toBe('learning');
    expect(storedAfterB4.labs['M01-L01-lab1']?.historicalIndependentPass).not.toBeNull();

    // Verify Exam Brief separates historicalIndependentPass from untested edits (B-4)
    await page.goto('/exam/M01');
    await expect(page.getByText(/DEMO — NO LIVE EXAMINER/i)).toBeVisible();
    const briefPreview = page.getByTestId('exam-brief-preview');
    await expect(briefPreview).toContainText('HISTORICAL INDEPENDENT PASS');
    await expect(briefPreview).toContainText(
      'WARNING — currentCode has untested or divergent edits relative to historicalIndependentPass!',
    );
    await expect(briefPreview).toContainText('historicalIndependentPass Code');
    await expect(briefPreview).toContainText('currentCode (untested edits — NOT verified against tests)');
    await expect(briefPreview).toContainText('big_val = 3 ** 6000000');

    // 6. B-5: Practice mode assistance tracking & Fresh Variant restoration on Lab 2
    await page.goto('/lab/M01-L01-lab2');
    await expect(page.getByText(/Assessment Mode \(Unassisted\)/i)).toBeVisible();

    await page.getByRole('button', { name: 'Practice Mode' }).click();
    await expect(page.getByText(/Practice Mode \(Hints & Diagnostics Enabled\)/i)).toBeVisible();

    // Run failing tests in Practice mode -> triggers hint_on_fail
    await page.getByRole('button', { name: /Run Tests/i }).click();
    await expect(page.getByText(/\/7 Passed/)).toBeVisible({ timeout: 45_000 });

    // Reveal hint & open Common Pitfalls
    await page.getByRole('button', { name: /Reveal Hint \(0\/3\)/i }).click();
    await page.locator('summary', { hasText: /Common Pitfalls & Diagnostics/i }).click();

    await expect(page.getByRole('button', { name: 'Independent Assessment Mode' })).toBeDisabled();
    await expect(
      page.getByText(/Assisted on variant v1 — independent credit disabled on this variant/i),
    ).toBeVisible();

    const storedAfterB5 = await page.evaluate(() => {
      const raw = localStorage.getItem('axiom_progress_v2');
      return raw ? JSON.parse(raw) : null;
    });
    const lab2Events = storedAfterB5.labs['M01-L01-lab2']?.exposedVariants?.v1?.assistanceEvents ?? [];
    expect(lab2Events).toEqual(
      expect.arrayContaining(['left_assessment', 'hint_on_fail', 'hint', 'pitfall']),
    );

    // Switch to Fresh Assessment Variant -> restores Assessment Mode on v2
    await page.getByRole('button', { name: /Switch to Fresh Assessment Variant/i }).click();
    await expect(page.getByText(/Variant v2 · Objectives:/i)).toBeVisible();
    await expect(page.getByText(/Assessment Mode \(Unassisted\)/i)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Independent Assessment Mode' })).toBeEnabled();

    // 7. Reload Persistence, Review Queue Early Practice Flow & Settings v2 Export/Import
    await page.reload();
    await page.goto('/');
    await expect(page.getByTestId('telemetry-labs')).toContainText('1 / 3');
    // Single Lab 1 + PRED1 does NOT falsely award demonstrated status to OBJ1..5 (B-2)
    await expect(page.getByTestId('telemetry-objectives')).toContainText('0 / 5');

    // Complete Question 4 (OBJ4, which already holds understanding from PRED1) so 1 objective becomes demonstrated and enters spaced review
    await page.goto('/learn/M01/M01-L01');
    await page.locator('nav[aria-label="Chapter progress"] button', { hasText: '5.' }).click();
    const q4Group = page.getByRole('radiogroup', { name: /Question 4 \(v1\) options/i });
    await q4Group.locator('[data-option-id="a"]').click();
    await q4Group.locator('xpath=ancestor::article[1]').getByRole('button', { name: 'Commit Answer' }).click();
    await expect(
      q4Group.locator('xpath=ancestor::article[1]').getByText('Correct (Committed)'),
    ).toBeVisible();

    await page.goto('/review');
    await expect(page.getByText(/Rule-Based Initial Heuristic & Evidence Boundary/i)).toBeVisible();
    await page.getByLabel(/Include upcoming scheduled items/i).check();
    const firstTextarea = page.locator('textarea[id^="recall-response-"]').first();
    await firstTextarea.fill('= binds a name to an object; == compares equality and returns bool.');
    await page.getByRole('button', { name: /Reveal Reference Answer/i }).first().click();
    await expect(page.getByText(/Self-Reported Recall/i).first()).toBeVisible();
    await page.getByRole('button', { name: /Recalled Accurately \(Early Practice\)/i }).first().click();
    await expect(page.getByText(/Early practice — logged without advancing/i).first()).toBeVisible();

    await page.goto('/settings');
    await expect(page.getByRole('button', { name: /Validate & Import Pasted JSON/i })).toBeDisabled();
    await page.getByLabel('Paste progress JSON').fill('{broken json');
    await page.getByRole('button', { name: /Validate & Import Pasted JSON/i }).click();
    await expect(page.getByText(/Invalid JSON syntax/i)).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export Progress JSON/i }).click();
    const download = await downloadPromise;
    const exportPath = await download.path();
    const exportedJson = fs.readFileSync(exportPath!, 'utf-8');
    expect(exportedJson).toContain('"schemaVersion": 2');
    expect(exportedJson).toContain('M01-L01-lab1');

    await page.getByLabel('Paste progress JSON').fill(exportedJson);
    await page.getByRole('button', { name: /Validate & Import Pasted JSON/i }).click();
    await expect(page.getByText(/Imported and validated progress snapshot/i)).toBeVisible();

    expect(consoleErrors, `Console errors detected: ${consoleErrors.join('; ')}`).toEqual([]);
    expect(pageErrors, `Page errors detected: ${pageErrors.join('; ')}`).toEqual([]);
  });

  test('responsive overflow sweep (360, 390, 768, 1440) and @axe-core/playwright WCAG checks in dark and light themes', async ({
    page,
  }) => {
    test.setTimeout(120_000);

    const routes = [
      { path: '/', name: 'mission-control' },
      { path: '/modules/M01', name: 'module-m01' },
      { path: '/learn/M01/diagnostic', name: 'diagnostic' },
      { path: '/learn/M01/M01-L01', name: 'lesson-01' },
      { path: '/lab/M01-L01-lab1', name: 'lab-01' },
      { path: '/review', name: 'review' },
      { path: '/exam/M01', name: 'exam-m01' },
      { path: '/portfolio', name: 'portfolio' },
      { path: '/settings', name: 'settings' },
    ];
    const widths = [360, 390, 768, 1440];
    const themes: Array<'dark' | 'light'> = ['dark', 'light'];

    await page.goto('/');
    const axeFailures: string[] = [];
    for (const theme of themes) {
      await setTheme(page, theme);

      for (const route of routes) {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(route.path);
        await expect(page.locator('main')).toBeVisible();

        // Axe accessibility scan on each key route in both dark & light themes
        const axeResults = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        const seriousOrCritical = axeResults.violations.filter(
          (v) => v.impact === 'critical' || v.impact === 'serious',
        );
        if (seriousOrCritical.length > 0) {
          axeFailures.push(
            `${route.path} (${theme}): ${JSON.stringify(
              seriousOrCritical.map((v) => ({
                id: v.id,
                impact: v.impact,
                targets: v.nodes.map((n) => n.target),
                html: v.nodes.map((n) => n.html),
              })),
            )}`,
          );
        }

        // Responsive overflow check across 360, 390, 768, 1440
        for (const width of widths) {
          await page.setViewportSize({ width, height: 844 });
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth,
          );
          expect(overflow, `Horizontal overflow at ${width}px on ${route.path} (${theme})`).toBe(
            false,
          );
        }
      }
    }
    expect(axeFailures, `Axe violations:\n${axeFailures.join('\n')}`).toEqual([]);

    // Save verification screenshots strictly inside test-results/screenshots/
    await page.setViewportSize({ width: 1440, height: 900 });
    await setTheme(page, 'dark');
    await page.goto('/');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-dark-mission-control.png'),
    });

    await setTheme(page, 'light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'desktop-1440-light-mission-control.png'),
    });

    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/learn/M01/M01-L01');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'mobile-360-light-lesson01.png'),
    });
  });

  test('verifies full Chromium binary (--headless=new) loads app with /favicon.svg 200 and zero console errors', async ({
    baseURL,
  }) => {
    const executablePath = chromium.executablePath();
    expect(fs.existsSync(executablePath)).toBe(true);

    const browser = await chromium.launch({
      executablePath,
      headless: true,
      args: ['--headless=new'],
    });
    try {
      const context = await browser.newContext();
      const page = await context.newPage();
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      let faviconStatus: number | undefined;

      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => pageErrors.push(err.message));
      page.on('response', (res) => {
        if (res.url().endsWith('/favicon.svg')) faviconStatus = res.status();
      });

      await page.goto(baseURL ?? 'http://127.0.0.1:4173');
      await expect(page.getByRole('heading', { name: /AXIOM Research Academy/i })).toBeVisible();
      expect(faviconStatus).toBe(200);
      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    } finally {
      await browser.close();
    }
  });
});
