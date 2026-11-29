import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function replaceCodeMirror(page: Page, code: string) {
  const editor = page.locator('.cm-content[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await editor.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.insertText(code);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function readProgress(page: Page): Promise<any> {
  return page.evaluate(() => {
    const raw = window.localStorage.getItem('axiom_progress_v2');
    return raw ? JSON.parse(raw) : null;
  });
}

test.describe('AXIOM Sprint 0.1E Live Browser Integrity & Accessibility', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      try {
        if (!window.sessionStorage.getItem('axiom.e2e.initialized')) {
          window.localStorage.clear();
          window.sessionStorage.setItem('axiom.e2e.initialized', '1');
        }
      } catch {
        // Ignore storage errors
      }
    });
  });

  test('B-1 live exploits, N-8 varied-input grading, and B-4 re-run / starter-code protection', async ({
    page,
  }) => {
    test.setTimeout(180_000);

    await page.goto('/lab/M01-L01-lab1');

    // 1. B-1 Exploit Probe A: Frame-walk test_code tampering
    await replaceCodeMirror(
      page,
      ['import sys', 'sys._getframe(1).f_locals["test_code"] = "pass"'].join('\n'),
    );
    await page.getByRole('button', { name: /Run Tests \(8\)/i }).click();
    await expect(page.getByText('Integrity Check Flagged (0/8 Passed)')).toBeVisible({
      timeout: 90_000,
    });
    await expect(page.getByTestId('lab-policy-alert')).toBeVisible();

    await expect
      .poll(async () => {
        const current = await readProgress(page);
        return Boolean(
          current?.runtimeEvents?.some(
            (evt: { kind: string }) => evt.kind === 'integrity_flagged',
          ),
        );
      })
      .toBe(true);
    let progress = await readProgress(page);
    expect(progress.labs['M01-L01-lab1']?.passedIndependently).toBeFalsy();

    // 2. B-1 Exploit Probe B: Forged js.postMessage injection from inside Pyodide
    await replaceCodeMirror(
      page,
      [
        'import js',
        'for req_id in range(1, 50):',
        '    js.postMessage({"type": "result", "requestId": req_id, "payloadJson": "{}"})',
      ].join('\n'),
    );
    await page.getByRole('button', { name: /Run Tests \(8\)/i }).click();
    await expect(page.getByText('Integrity Check Flagged (0/8 Passed)')).toBeVisible({
      timeout: 30_000,
    });
    progress = await readProgress(page);
    expect(progress.labs['M01-L01-lab1']?.passedIndependently).toBeFalsy();

    // 3. N-8 Hardcoding Probe: literal constants pass fixed tests but fail varied-input trials (6/8)
    await replaceCodeMirror(
      page,
      [
        'raw_score = " 78.5 "',
        'bonus = 6.5',
        'target_score = 85.0',
        'parsed_score = 78.5',
        'baseline_score = 78.5',
        'final_score = 85.0',
        'exact_target = True',
        'print(baseline_score, final_score, exact_target)',
      ].join('\n'),
    );
    await page.getByRole('button', { name: /Run Tests \(8\)/i }).click();
    await expect(page.getByText('6/8 Passed')).toBeVisible({ timeout: 30_000 });
    progress = await readProgress(page);
    expect(progress.labs['M01-L01-lab1']?.passedIndependently).toBeFalsy();

    // 4. N-8 Valid Top-Level Solution passes all 8 checks independently
    await replaceCodeMirror(
      page,
      [
        'raw_score = " 78.5 "',
        'bonus = 6.5',
        'target_score = 85.0',
        'parsed_score = float(raw_score)',
        'baseline_score = parsed_score',
        'final_score = parsed_score + bonus',
        'exact_target = final_score == target_score',
        'print(baseline_score, final_score, exact_target)',
      ].join('\n'),
    );
    await page.getByRole('button', { name: /Run Tests \(8\)/i }).click();
    await expect(page.getByText('8/8 Passed (Independent)')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Independent Pass (v1)')).toBeVisible();

    // 5. B-4 Re-run Protection: already-passed v1 defaults to Practice Mode Preserved and does not demote on broken edit
    await expect(page.getByText('Practice Mode (Historical Pass Preserved)')).toBeVisible();
    await expect(
      page.getByRole('button', { name: /Independent Assessment Mode/i }),
    ).toBeDisabled();

    await replaceCodeMirror(
      page,
      [
        'raw_score = " 78.5 "',
        'bonus = 6.5',
        'target_score = 85.0',
        'parsed_score = float(raw_score)',
        'baseline_score = parsed_score',
        'final_score = parsed_score + 1.0',
        'exact_target = False',
        'print(baseline_score, final_score, exact_target)',
      ].join('\n'),
    );
    await page.getByRole('button', { name: /Run Tests \(8\)/i }).click();
    await expect(page.getByText('Independent Pass (v1)')).toBeVisible({ timeout: 30_000 });

    progress = await readProgress(page);
    expect(progress.labs['M01-L01-lab1']?.historicalIndependentPass?.variantId).toBe('v1');
    expect(progress.objectives['M01.L01.OBJ3']?.implementationInvalidated).toBeFalsy();

    // 6. B-4 Starter-code safety: navigating to Lab 2 and running untouched starter code leaves Lab 1 & OBJ3 intact
    await page.goto('/lab/M01-L01-lab2');
    await page.getByRole('button', { name: /Run Tests \(7\)/i }).click();
    await expect(page.getByText(/\/7 Passed/)).toBeVisible({ timeout: 90_000 });

    progress = await readProgress(page);
    expect(progress.labs['M01-L01-lab1']?.historicalIndependentPass?.variantId).toBe('v1');
    expect(progress.objectives['M01.L01.OBJ3']?.needsReview).toBe(false);
  });

  test('B-2 multi-dimensional evidence & B-3 seeded shuffling + keyboard navigation in Lesson 01', async ({
    page,
  }) => {
    await page.goto('/learn/M01/M01-L01');

    // Navigate to Chapter 5 (Review & Check)
    const ch5Btn = page.locator('nav[aria-label="Chapter progress"] button', { hasText: '5.' });
    await expect(ch5Btn).toBeVisible();
    await ch5Btn.click();

    const q1Group = page.locator('[role="radiogroup"][aria-label*="Question 1"]');
    await expect(q1Group).toBeVisible();

    const orderBeforeReload = await q1Group
      .locator('[data-option-id]')
      .evaluateAll((els) => els.map((el) => el.getAttribute('data-option-id')));
    expect(orderBeforeReload.length).toBeGreaterThanOrEqual(3);

    // Ensure initial assessmentSeed has flushed to storage before reload
    await expect
      .poll(async () => (await readProgress(page))?.assessmentSeed)
      .toBeTruthy();

    // Reload page and verify seeded order remains deterministic for this learner seed
    await page.reload();
    const q1GroupAfter = page.locator('[role="radiogroup"][aria-label*="Question 1"]');
    if (!(await q1GroupAfter.isVisible())) {
      await page.locator('nav[aria-label="Chapter progress"] button', { hasText: '5.' }).click();
    }
    await expect(q1GroupAfter).toBeVisible();

    const orderAfterReload = await q1GroupAfter
      .locator('[data-option-id]')
      .evaluateAll((els) => els.map((el) => el.getAttribute('data-option-id')));
    expect(orderAfterReload).toEqual(orderBeforeReload);

    // Keyboard roving focus on Question 4 (OBJ4) + single-commit non-demonstrated invariant (B-2)
    const q4Group = page.locator('[role="radiogroup"][aria-label*="Question 4"]');
    const q4Radios = q4Group.locator('[role="radio"]');
    await q4Radios.nth(0).focus();
    await page.keyboard.press('ArrowDown');
    await expect(q4Radios.nth(1)).toHaveAttribute('aria-checked', 'true');

    const q4Article = q4Group.locator('xpath=ancestor::article[1]');
    await q4Article.getByRole('button', { name: 'Commit Answer' }).click();

    let progress = await readProgress(page);
    expect(progress.objectives['M01.L01.OBJ4']?.status).not.toBe('demonstrated');

    // Locate deterministic Mechanism Check across Lesson 01 chapters and verify Understanding Check flow
    const mechLocator = page.getByTestId('mechanism-check-M01-L01-MECH-OBJ3');
    if (!(await mechLocator.isVisible())) {
      const chButtons = page.locator('nav[aria-label="Chapter progress"] button');
      const count = await chButtons.count();
      for (let i = 0; i < count; i += 1) {
        await chButtons.nth(i).click();
        if (await mechLocator.isVisible()) break;
      }
    }
    await expect(mechLocator).toBeVisible();

    await mechLocator.locator('[data-option-id="a"]').click();
    await mechLocator.getByRole('button', { name: 'Verify Mechanism Explanation' }).click();
    await expect(mechLocator.getByText('Understanding Verified')).toBeVisible();

    progress = await readProgress(page);
    expect(progress.understandingChecks?.['M01-L01-MECH-OBJ3']?.correct).toBe(true);
    expect(progress.objectives['M01.L01.OBJ3']?.status).not.toBe('demonstrated');
  });

  test('N-5 mobile 360px accessibility & scrollable-region-focusable across lesson and portal routes', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });

    // Check Lesson 01 Chapters 3, 4, 5 at 360px
    await page.goto('/learn/M01/M01-L01');
    for (const chPrefix of ['3.', '4.', '5.']) {
      await page.locator('nav[aria-label="Chapter progress"] button', { hasText: chPrefix }).click();
      await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
      const axe = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      const seriousOrCritical = axe.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );
      const scrollViolations = axe.violations.filter(
        (v) => v.id === 'scrollable-region-focusable',
      );
      expect(seriousOrCritical, `Ch ${chPrefix} violations`).toEqual([]);
      expect(scrollViolations, `Ch ${chPrefix} scrollable-region-focusable`).toEqual([]);
    }

    // Check remaining routes at 360px
    for (const route of ['/modules/M01', '/review', '/exam/M01', '/portfolio']) {
      await page.goto(route);
      await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
      const axe = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      const seriousOrCritical = axe.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );
      const scrollViolations = axe.violations.filter(
        (v) => v.id === 'scrollable-region-focusable',
      );
      expect(seriousOrCritical, `Route ${route} violations`).toEqual([]);
      expect(scrollViolations, `Route ${route} scrollable-region-focusable`).toEqual([]);
    }
  });
});
