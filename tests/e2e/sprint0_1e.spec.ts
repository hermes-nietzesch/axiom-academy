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

async function assertPrivateVariedFeedback(page: Page) {
  const resultsText = await page
    .getByRole('region', { name: 'Deterministic test results' })
    .innerText();
  expect(resultsText).toContain('Hidden varied-input check 1');
  expect(resultsText).toContain('Hidden varied-input check 2');
  expect(resultsText).not.toMatch(
    /matching target|non-matching target|within weight limit|overweight parcel|heavier parcels|hardcoding True/i,
  );
  expect(resultsText).not.toMatch(/Expected .* ==/);
  expect(resultsText).not.toMatch(/Expected printed output/i);
  expect(resultsText).not.toMatch(/KeyError:/);
}

test.describe('AXIOM Sprint 0.1E / 0.1E.1 Integrity, Recovery & Accessibility', () => {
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

  test('B-1 live exploits (C10-synchronized), N-8/R-1 lookup-table rejection across labs/variants, and B-4 protection', async ({
    page,
  }) => {
    test.setTimeout(240_000);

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
    const eventsAfterProbeA = progress.runtimeEvents.length;
    expect(progress.labs['M01-L01-lab1']?.passedIndependently).toBeFalsy();

    // 2. B-1 Exploit Probe B: Forged js.postMessage injection (C10: wait for NEW runtimeEvent count > eventsAfterProbeA)
    await replaceCodeMirror(
      page,
      [
        'import js',
        'for req_id in range(1, 50):',
        '    js.postMessage({"type": "result", "requestId": req_id, "payloadJson": "{}"})',
      ].join('\n'),
    );
    await page.getByRole('button', { name: /Run Tests \(8\)/i }).click();
    await expect
      .poll(async () => (await readProgress(page))?.runtimeEvents?.length ?? 0, {
        timeout: 45_000,
      })
      .toBeGreaterThan(eventsAfterProbeA);
    await expect(page.getByText('Integrity Check Flagged (0/8 Passed)')).toBeVisible();
    progress = await readProgress(page);
    expect(progress.labs['M01-L01-lab1']?.passedIndependently).toBeFalsy();

    // 3. R-1 Lookup-table bypass MUST fail Lab 1 v1 and MUST NOT leak concrete hidden inputs/expected outputs
    const attemptsBeforeLut = progress.labs['M01-L01-lab1']?.attempts?.length ?? 0;
    await replaceCodeMirror(
      page,
      [
        'raw_score = " 78.5 "',
        'bonus = 6.5',
        'target_score = 85.0',
        'parsed_score = {" 78.5 ": 78.5, " 61.25 ": 61.25, " 50.0 ": 50.0}[raw_score]',
        'baseline_score = parsed_score',
        'final_score = {" 78.5 ": 85.0, " 61.25 ": 70.0, " 50.0 ": 55.0}[raw_score]',
        'exact_target = {" 78.5 ": True, " 61.25 ": True, " 50.0 ": False}[raw_score]',
        'print(baseline_score, final_score, exact_target)',
      ].join('\n'),
    );
    await page.getByRole('button', { name: /Run Tests \(8\)/i }).click();
    await expect
      .poll(async () => (await readProgress(page))?.labs['M01-L01-lab1']?.attempts?.length ?? 0, {
        timeout: 45_000,
      })
      .toBeGreaterThan(attemptsBeforeLut);

    await expect(page.getByText(/[67]\/8 Passed/)).toBeVisible();
    await assertPrivateVariedFeedback(page);
    progress = await readProgress(page);
    expect(progress.labs['M01-L01-lab1']?.passedIndependently).toBeFalsy();
    const attemptsBeforePass = progress.labs['M01-L01-lab1']?.attempts?.length ?? 0;

    // 4. R-1 Genuine alternative top-level solution (using tuple-unpacked inputs + .strip()) passes 8/8 Independent
    await replaceCodeMirror(
      page,
      [
        'raw_score, bonus, target_score = " 78.5 ", 6.5, 85.0',
        'parsed_score = float(raw_score.strip())',
        'baseline_score = parsed_score',
        'final_score = parsed_score + bonus',
        'exact_target = (target_score == final_score)',
        'print(baseline_score, final_score, exact_target)',
      ].join('\n'),
    );
    await page.getByRole('button', { name: /Run Tests \(8\)/i }).click();
    await expect
      .poll(async () => (await readProgress(page))?.labs['M01-L01-lab1']?.attempts?.length ?? 0, {
        timeout: 45_000,
      })
      .toBeGreaterThan(attemptsBeforePass);
    await expect(page.getByText('8/8 Passed (Independent)')).toBeVisible();
    await expect(page.getByText('Independent Pass (v1)')).toBeVisible();

    // 5. B-4 Re-run Protection (C10: strictly wait for attempt count + timestamp increment before asserting!)
    await expect(page.getByText('Practice Mode (Historical Pass Preserved)')).toBeVisible();
    await expect(
      page.getByRole('button', { name: /Independent Assessment Mode/i }),
    ).toBeDisabled();

    progress = await readProgress(page);
    const attemptsBeforeBrokenRerun = progress.labs['M01-L01-lab1'].attempts.length;
    const timestampBeforeBrokenRerun = progress.labs['M01-L01-lab1'].lastTestedSnapshot.timestamp;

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

    await expect
      .poll(
        async () => {
          const p = await readProgress(page);
          const lab = p?.labs?.['M01-L01-lab1'];
          return Boolean(
            lab &&
              lab.attempts.length > attemptsBeforeBrokenRerun &&
              lab.lastTestedSnapshot?.timestamp !== timestampBeforeBrokenRerun,
          );
        },
        { timeout: 45_000 },
      )
      .toBe(true);

    // Wait for UI to show the NEW failed practice result count while preserving Independent Pass badge
    await expect(page.getByText('3/8 Passed')).toBeVisible();
    await expect(page.getByText('Independent Pass (v1)')).toBeVisible();

    progress = await readProgress(page);
    expect(progress.labs['M01-L01-lab1']?.historicalIndependentPass?.variantId).toBe('v1');
    expect(progress.objectives['M01.L01.OBJ3']?.implementationInvalidated).toBeFalsy();

    // 6. R-1 Lab 1 v2 lookup-table bypass fails, genuine failsafes
    await page.getByRole('button', { name: /Switch to Fresh Assessment Variant/i }).click();
    await expect(page.getByText(/Variant v2 · Objectives:/i)).toBeVisible();
    const v2AttemptsBeforeLut = progress.labs['M01-L01-lab1'].attempts.length;
    await replaceCodeMirror(
      page,
      [
        'raw_score = " 91 "',
        'bonus = -6.0',
        'target_score = 85.0',
        'parsed_score = {" 91 ": 91.0, " 62.5 ": 62.5, " 55.0 ": 55.0}[raw_score]',
        'baseline_score = parsed_score',
        'final_score = {" 91 ": 85.0, " 62.5 ": 60.0, " 55.0 ": 50.0}[raw_score]',
        'exact_target = {" 91 ": True, " 62.5 ": True, " 55.0 ": False}[raw_score]',
        'print(baseline_score, final_score, exact_target)',
      ].join('\n'),
    );
    await page.getByRole('button', { name: /Run Tests \(8\)/i }).click();
    await expect
      .poll(async () => (await readProgress(page))?.labs['M01-L01-lab1']?.attempts?.length ?? 0, {
        timeout: 45_000,
      })
      .toBeGreaterThan(v2AttemptsBeforeLut);
    await expect(page.getByText(/[67]\/8 Passed/)).toBeVisible();
    await assertPrivateVariedFeedback(page);

    // Note: restore OBJ3 by passing Lab 1 v2 cleanly
    const v2AttemptsBeforePass = (await readProgress(page)).labs['M01-L01-lab1'].attempts.length;
    await replaceCodeMirror(
      page,
      [
        'raw_score = " 91 "',
        'bonus = -6.0',
        'target_score = 85.0',
        'parsed_score = float(raw_score)',
        'baseline_score = parsed_score',
        'final_score = parsed_score + bonus',
        'exact_target = (final_score == target_score)',
        'print(baseline_score, final_score, exact_target)',
      ].join('\n'),
    );
    await page.getByRole('button', { name: /Run Tests \(8\)/i }).click();
    await expect
      .poll(async () => (await readProgress(page))?.labs['M01-L01-lab1']?.attempts?.length ?? 0, {
        timeout: 45_000,
      })
      .toBeGreaterThan(v2AttemptsBeforePass);
    await expect(page.getByText('8/8 Passed (Independent)')).toBeVisible();

    // 7. B-4 Starter-code safety & R-1 on Lab 2 (v1 starter -> v1 LUT fail -> v2 LUT fail -> v2 pass)
    await page.goto('/lab/M01-L01-lab2');
    await page.getByRole('button', { name: /Run Tests \(7\)/i }).click();
    await expect
      .poll(async () => (await readProgress(page))?.labs['M01-L01-lab2']?.attempts?.length ?? 0, {
        timeout: 90_000,
      })
      .toBeGreaterThan(0);

    progress = await readProgress(page);
    expect(progress.labs['M01-L01-lab1']?.historicalIndependentPass?.variantId).toBeTruthy();
    expect(progress.objectives['M01.L01.OBJ3']?.needsReview).toBe(false);

    // Lab 2 v1 LUT bypass fails
    const lab2AttemptsBeforeLut = progress.labs['M01-L01-lab2'].attempts.length;
    await replaceCodeMirror(
      page,
      [
        'raw_gross_kg = " 14.25 "',
        'tare_kg = 0.25',
        'exact_limit_kg = 14.0',
        'gross_kg = {" 14.25 ": 14.25, " 21.5 ": 21.5, " 16.5 ": 16.5}[raw_gross_kg]',
        'net_kg = {" 14.25 ": 14.0, " 21.5 ": 20.0, " 16.5 ": 15.0}[raw_gross_kg]',
        'at_exact_limit = {" 14.25 ": True, " 21.5 ": True, " 16.5 ": False}[raw_gross_kg]',
        'within_limit = {" 14.25 ": True, " 21.5 ": True, " 16.5 ": False}[raw_gross_kg]',
        'print(gross_kg, net_kg, at_exact_limit, within_limit)',
      ].join('\n'),
    );
    await page.getByRole('button', { name: /Run Tests \(7\)/i }).click();
    await expect
      .poll(async () => (await readProgress(page))?.labs['M01-L01-lab2']?.attempts?.length ?? 0, {
        timeout: 45_000,
      })
      .toBeGreaterThan(lab2AttemptsBeforeLut);
    await expect(page.getByText(/[56]\/7 Passed/)).toBeVisible();
    await assertPrivateVariedFeedback(page);

    // Pass Lab 2 v1 genuinely (making v2 retest / variant switch available)
    const lab2v1BeforePass = (await readProgress(page)).labs['M01-L01-lab2'].attempts.length;
    await replaceCodeMirror(
      page,
      [
        'raw_gross_kg = " 14.25 "',
        'tare_kg = 0.25',
        'exact_limit_kg = 14.0',
        'gross_kg = float(raw_gross_kg)',
        'net_kg = gross_kg - tare_kg',
        'at_exact_limit = (net_kg == exact_limit_kg)',
        'within_limit = (net_kg <= exact_limit_kg)',
        'print(gross_kg, net_kg, at_exact_limit, within_limit)',
      ].join('\n'),
    );
    await page.getByRole('button', { name: /Run Tests \(7\)/i }).click();
    await expect
      .poll(async () => (await readProgress(page))?.labs['M01-L01-lab2']?.attempts?.length ?? 0, {
        timeout: 45_000,
      })
      .toBeGreaterThan(lab2v1BeforePass);
    await expect(page.getByText('7/7 Passed (Independent)')).toBeVisible();

    // Lab 2 v2 LUT bypass fails & valid solution passes
    await page.getByRole('button', { name: /Switch to Fresh Assessment Variant/i }).click();
    await expect(page.getByText(/Variant v2 · Objectives:/i)).toBeVisible();
    const lab2v2BeforeLut = (await readProgress(page)).labs['M01-L01-lab2'].attempts.length;
    await replaceCodeMirror(
      page,
      [
        'raw_gross_kg = "18.5"',
        'tare_kg = 0.5',
        'exact_limit_kg = 18.0',
        'gross_kg = {"18.5": 18.5, " 12.25 ": 12.25, " 25.5 ": 25.5}[raw_gross_kg]',
        'net_kg = {"18.5": 18.0, " 12.25 ": 12.0, " 25.5 ": 25.0}[raw_gross_kg]',
        'at_exact_limit = {"18.5": True, " 12.25 ": False, " 25.5 ": False}[raw_gross_kg]',
        'within_limit = {"18.5": True, " 12.25 ": True, " 25.5 ": False}[raw_gross_kg]',
        'print(gross_kg, net_kg, at_exact_limit, within_limit)',
      ].join('\n'),
    );
    await page.getByRole('button', { name: /Run Tests \(7\)/i }).click();
    await expect
      .poll(async () => (await readProgress(page))?.labs['M01-L01-lab2']?.attempts?.length ?? 0, {
        timeout: 45_000,
      })
      .toBeGreaterThan(lab2v2BeforeLut);
    await expect(page.getByText(/[56]\/7 Passed/)).toBeVisible();
    await assertPrivateVariedFeedback(page);

    const lab2v2BeforePass = (await readProgress(page)).labs['M01-L01-lab2'].attempts.length;
    await replaceCodeMirror(
      page,
      [
        'raw_gross_kg = "18.5"',
        'tare_kg = 0.5',
        'exact_limit_kg = 18.0',
        'gross_kg = float(raw_gross_kg)',
        'net_kg = gross_kg - tare_kg',
        'at_exact_limit = (net_kg == exact_limit_kg)',
        'within_limit = (net_kg <= exact_limit_kg)',
        'print(gross_kg, net_kg, at_exact_limit, within_limit)',
      ].join('\n'),
    );
    await page.getByRole('button', { name: /Run Tests \(7\)/i }).click();
    await expect
      .poll(async () => (await readProgress(page))?.labs['M01-L01-lab2']?.attempts?.length ?? 0, {
        timeout: 45_000,
      })
      .toBeGreaterThan(lab2v2BeforePass);
    await expect(page.getByText('7/7 Passed (Independent)')).toBeVisible();
  });

  test('R-2 & C9 recovery: wrong PRED1, exposed rubric on UND1, wrong MECH-OBJ5, plus migrated v1 all recover to 5/5', async ({
    page,
  }) => {
    test.setTimeout(240_000);

    // Part A: Fresh learner misunderstands PRED1, exposes UND1 rubric before MECH-OBJ3 v1, misses MECH-OBJ5 v1 -> recovers via v2s + quizzes + labs to 5/5!
    await page.goto('/learn/M01/M01-L01');

    // Ch 1: Deliberately miss PRED1 v1 (opt-a)
    const predGroupV1 = page.getByRole('radiogroup', { name: /Predicted stdout options \(v1\)/i });
    await predGroupV1.locator('[data-option-id="opt-a"]').click();
    await page.getByRole('button', { name: /Lock Prediction & Reveal Output/i }).click();
    await expect(page.getByText('Actual output: False 85.0 float')).toBeVisible();
    await expect(page.getByText('Recovery Check Available')).toBeVisible();

    // Recover PRED1 via unseen equivalent variant v2 (opt-b)
    await page.getByRole('button', { name: /Try Fresh Equivalent Understanding Check/i }).click();
    const predGroupV2 = page.getByRole('radiogroup', { name: /Predicted stdout options \(v2\)/i });
    await predGroupV2.locator('[data-option-id="opt-b"]').click();
    await page.getByRole('button', { name: /Lock Prediction & Reveal Output/i }).click();
    await expect(page.getByText('Understanding Verified')).toBeVisible();

    // Complete Ch 4 Lab 1 cleanly via editor in Lab Studio / inline
    await page.goto('/lab/M01-L01-lab1');
    await replaceCodeMirror(
      page,
      [
        'raw_score = " 78.5 "',
        'bonus = 6.5',
        'target_score = 85.0',
        'parsed_score = float(raw_score)',
        'baseline_score = parsed_score',
        'final_score = parsed_score + bonus',
        'exact_target = (final_score == target_score)',
        'print(baseline_score, final_score, exact_target)',
      ].join('\n'),
    );
    await page.getByRole('button', { name: /Run Tests \(8\)/i }).click();
    await expect(page.getByText('8/8 Passed (Independent)')).toBeVisible({ timeout: 90_000 });

    // Complete Lab 2 cleanly
    await page.goto('/lab/M01-L01-lab2');
    await replaceCodeMirror(
      page,
      [
        'raw_gross_kg = " 14.25 "',
        'tare_kg = 0.25',
        'exact_limit_kg = 14.0',
        'gross_kg = float(raw_gross_kg)',
        'net_kg = gross_kg - tare_kg',
        'at_exact_limit = (net_kg == exact_limit_kg)',
        'within_limit = (net_kg <= exact_limit_kg)',
        'print(gross_kg, net_kg, at_exact_limit, within_limit)',
      ].join('\n'),
    );
    await page.getByRole('button', { name: /Run Tests \(7\)/i }).click();
    await expect(page.getByText('7/7 Passed (Independent)')).toBeVisible({ timeout: 60_000 });

    // Return to Lesson 01 Chapter 5 for quizzes & Understanding Checks
    await page.goto('/learn/M01/M01-L01');
    await page.locator('nav[aria-label="Chapter progress"] button', { hasText: '5.' }).click();

    // Answer all 5 quizzes correctly
    const quizAnswers: Array<[string, string]> = [
      ['Question 1 (v1) options', 'a'],
      ['Question 2 (v1) options', 'b'],
      ['Question 3 (v1) options', 'c'],
      ['Question 4 (v1) options', 'a'],
      ['Question 5 (v1) options', 'b'],
    ];
    for (const [label, optId] of quizAnswers) {
      const group = page.getByRole('radiogroup', { name: label });
      await group.locator(`[data-option-id="${optId}"]`).click();
      await group.locator('xpath=ancestor::article[1]').getByRole('button', { name: 'Commit Answer' }).click();
    }

    // C9 Test on M01-L01-UND1: reveal rubric BEFORE committing MECH-OBJ3 v1!
    const und1 = page.locator('#M01-L01-UND1');
    await und1.getByLabel(/Short Trace/i).fill('50 60');
    await und1.getByLabel(/Your Explanation/i).fill('rebinding test');
    await und1.getByRole('button', { name: /Save & Compare Key Concepts/i }).click();
    await expect(und1.getByText('Rubric Revealed Before Assessment (Formative Only)')).toBeVisible();

    // Even committing correct v1 option 'a' after rubric reveal MUST NOT earn understanding credit!
    const mech3 = page.getByTestId('mechanism-check-M01-L01-MECH-OBJ3');
    await mech3.locator('[data-option-id="a"]').click();
    await mech3.getByRole('button', { name: 'Verify Mechanism Explanation' }).click();
    await expect(mech3.getByText('Formative Only (Rubric Exposed)')).toBeVisible();
    let progress = await readProgress(page);
    expect(progress.objectives['M01.L01.OBJ3']?.status).not.toBe('demonstrated');

    // Recover MECH-OBJ3 via fresh v2 ('b')
    await mech3.getByRole('button', { name: /Try Fresh Equivalent Mechanism Check/i }).click();
    await mech3.locator('[data-option-id="b"]').click();
    await mech3.getByRole('button', { name: 'Verify Mechanism Explanation' }).click();
    await expect(mech3.getByText('Understanding Verified')).toBeVisible();

    // Wrong answer on MECH-OBJ5 v1 ('a') -> recover via v2 ('a')
    const mech5 = page.getByTestId('mechanism-check-M01-L01-MECH-OBJ5');
    await mech5.locator('[data-option-id="a"]').click();
    await mech5.getByRole('button', { name: 'Verify Mechanism Explanation' }).click();
    await expect(mech5.getByText('Needs Review')).toBeVisible();
    await mech5.getByRole('button', { name: /Try Fresh Equivalent Mechanism Check/i }).click();
    await mech5.locator('[data-option-id="a"]').click();
    await mech5.getByRole('button', { name: 'Verify Mechanism Explanation' }).click();
    await expect(mech5.getByText('Understanding Verified')).toBeVisible();

    // Verify Mission Control reaches 5 / 5 demonstrated WITHOUT resetting progress!
    await page.goto('/');
    await expect(page.getByTestId('telemetry-objectives')).toHaveText('5 / 5');
  });

  test('R-2 & legacy migration: migrated v1 learner preserves legacy label on partial evidence and recovers to 5/5', async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const ctx = await browser.newContext();
    await ctx.addInitScript(() => {
      if (!window.sessionStorage.getItem('axiom.e2e.v1seeded')) {
        window.localStorage.setItem(
          'axiom_progress_v1',
          JSON.stringify({
            schemaVersion: 1,
            updatedAt: '2026-11-27T10:00:00.000Z',
            preferences: { theme: 'light', reducedMotion: false },
            diagnostic: null,
            objectives: {
              'M01.L01.OBJ1': {
                objectiveId: 'M01.L01.OBJ1',
                status: 'demonstrated',
                attempts: 1,
                independentPasses: 1,
                assistedPasses: 0,
                hintsUsedTotal: 0,
                solutionRevealedCount: 0,
                lastPracticedAt: '2026-11-27T10:00:00.000Z',
                lastIndependentPassAt: '2026-11-27T10:00:00.000Z',
                reviewStepIndex: 0,
                nextReviewAt: '2026-11-28T10:00:00.000Z',
              },
            },
            labs: {},
            predictions: {
              'M01-L01-PRED1': {
                challengeId: 'M01-L01-PRED1',
                selectedOptionId: 'opt-c',
                reasoningNote: 'legacy pred',
                correct: true,
                revealed: true,
                timestamp: '2026-11-27T09:50:00.000Z',
              },
            },
            quizzes: {},
            reviewHistory: [],
            notes: {},
          }),
        );
        window.sessionStorage.setItem('axiom.e2e.v1seeded', '1');
      }
    });

    const page = await ctx.newPage();
    try {
      await page.goto('/');
      await expect(page.getByTestId('telemetry-objectives')).toHaveText('0 / 5');
      await expect(page.getByText('(1 legacy unverified)')).toBeVisible();

      // Partial new evidence (Q1) preserves `(1 legacy unverified)` cleanly
      await page.goto('/learn/M01/M01-L01');
      await page.locator('nav[aria-label="Chapter progress"] button', { hasText: '5.' }).click();
      const q1Group = page.getByRole('radiogroup', { name: 'Question 1 (v1) options' });
      await q1Group.locator('[data-option-id="a"]').click();
      await q1Group.locator('xpath=ancestor::article[1]').getByRole('button', { name: 'Commit Answer' }).click();

      await page.goto('/');
      await expect(page.getByTestId('telemetry-objectives')).toHaveText('0 / 5');
      await expect(page.getByText('(1 legacy unverified)')).toBeVisible();

      // Recover migrated PRED1 via fresh v2 check + complete remaining items -> 5/5!
      await page.goto('/learn/M01/M01-L01');
      await page.locator('nav[aria-label="Chapter progress"] button', { hasText: '1.' }).click();
      await expect(page.getByText('Recovery Check Available')).toBeVisible();
      await page.getByRole('button', { name: /Try Fresh Equivalent Understanding Check/i }).click();
      const predV2 = page.getByRole('radiogroup', { name: /Predicted stdout options \(v2\)/i });
      await predV2.locator('[data-option-id="opt-b"]').click();
      await page.getByRole('button', { name: /Lock Prediction & Reveal Output/i }).click();
      await expect(page.getByText('Understanding Verified')).toBeVisible();

      await page.locator('nav[aria-label="Chapter progress"] button', { hasText: '5.' }).click();
      for (const [label, optId] of [
        ['Question 2 (v1) options', 'b'],
        ['Question 3 (v1) options', 'c'],
        ['Question 4 (v1) options', 'a'],
        ['Question 5 (v1) options', 'b'],
      ] as Array<[string, string]>) {
        const g = page.getByRole('radiogroup', { name: label });
        await g.locator(`[data-option-id="${optId}"]`).click();
        await g.locator('xpath=ancestor::article[1]').getByRole('button', { name: 'Commit Answer' }).click();
      }
      const mech3 = page.getByTestId('mechanism-check-M01-L01-MECH-OBJ3');
      await mech3.locator('[data-option-id="a"]').click();
      await mech3.getByRole('button', { name: 'Verify Mechanism Explanation' }).click();
      const mech5 = page.getByTestId('mechanism-check-M01-L01-MECH-OBJ5');
      await mech5.locator('[data-option-id="c"]').click();
      await mech5.getByRole('button', { name: 'Verify Mechanism Explanation' }).click();

      await page.goto('/lab/M01-L01-lab1');
      await replaceCodeMirror(
        page,
        [
          'raw_score = " 78.5 "',
          'bonus = 6.5',
          'target_score = 85.0',
          'parsed_score = float(raw_score)',
          'baseline_score = parsed_score',
          'final_score = parsed_score + bonus',
          'exact_target = (final_score == target_score)',
          'print(baseline_score, final_score, exact_target)',
        ].join('\n'),
      );
      await page.getByRole('button', { name: /Run Tests \(8\)/i }).click();
      await expect(page.getByText('8/8 Passed (Independent)')).toBeVisible({ timeout: 90_000 });

      await page.goto('/lab/M01-L01-lab2');
      await replaceCodeMirror(
        page,
        [
          'raw_gross_kg = " 14.25 "',
          'tare_kg = 0.25',
          'exact_limit_kg = 14.0',
          'gross_kg = float(raw_gross_kg)',
          'net_kg = gross_kg - tare_kg',
          'at_exact_limit = (net_kg == exact_limit_kg)',
          'within_limit = (net_kg <= exact_limit_kg)',
          'print(gross_kg, net_kg, at_exact_limit, within_limit)',
        ].join('\n'),
      );
      await page.getByRole('button', { name: /Run Tests \(7\)/i }).click();
      await expect(page.getByText('7/7 Passed (Independent)')).toBeVisible({ timeout: 60_000 });

      await page.goto('/');
      await expect(page.getByTestId('telemetry-objectives')).toHaveText('5 / 5');
      await expect(page.getByText(/legacy unverified/i)).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('B-3 seeded shuffling persistence, keyboard navigation & N-5 mobile 360px accessibility + zero horizontal overflow', async ({
    page,
  }) => {
    await page.goto('/learn/M01/M01-L01');

    const ch5Btn = page.locator('nav[aria-label="Chapter progress"] button', { hasText: '5.' });
    await expect(ch5Btn).toBeVisible();
    await ch5Btn.click();

    const q1Group = page.locator('[role="radiogroup"][aria-label*="Question 1"]');
    await expect(q1Group).toBeVisible();

    const orderBeforeReload = await q1Group
      .locator('[data-option-id]')
      .evaluateAll((els) => els.map((el) => el.getAttribute('data-option-id')));
    expect(orderBeforeReload.length).toBeGreaterThanOrEqual(3);

    await expect
      .poll(async () => (await readProgress(page))?.assessmentSeed)
      .toBeTruthy();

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

    // Keyboard roving focus on Question 4 (OBJ4) + single-commit non-demonstrated invariant
    const q4Group = page.locator('[role="radiogroup"][aria-label*="Question 4"]');
    const q4Radios = q4Group.locator('[role="radio"]');
    await q4Radios.nth(0).focus();
    await page.keyboard.press('ArrowDown');
    await expect(q4Radios.nth(1)).toHaveAttribute('aria-checked', 'true');
    await q4Group.locator('xpath=ancestor::article[1]').getByRole('button', { name: 'Commit Answer' }).click();

    const progress = await readProgress(page);
    expect(progress.objectives['M01.L01.OBJ4']?.status).not.toBe('demonstrated');

    // N-5 Mobile 360px accessibility + 0 horizontal overflow on Ch 3, 4, 5 (including Lab 2 Ch 5 badge!) and routes
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/learn/M01/M01-L01');
    for (const chPrefix of ['3.', '4.', '5.']) {
      await page.locator('nav[aria-label="Chapter progress"] button', { hasText: chPrefix }).click();
      await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow, `Mobile 360px horizontal overflow in Chapter ${chPrefix}`).toBe(false);

      const axe = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(
        axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
        `Ch ${chPrefix} violations`,
      ).toEqual([]);
      expect(
        axe.violations.filter((v) => v.id === 'scrollable-region-focusable'),
        `Ch ${chPrefix} scrollable-region-focusable`,
      ).toEqual([]);
    }

    for (const route of ['/modules/M01', '/review', '/exam/M01', '/portfolio']) {
      await page.goto(route);
      await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow, `Mobile 360px horizontal overflow on ${route}`).toBe(false);

      const axe = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(
        axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
        `Route ${route} violations`,
      ).toEqual([]);
      expect(
        axe.violations.filter((v) => v.id === 'scrollable-region-focusable'),
        `Route ${route} scrollable-region-focusable`,
      ).toEqual([]);
    }
  });

  test('Finding 1 regression: exhausting all three authored understanding check versions (v1-v3), reloading, preserving history, and recovering on fresh v4 prompts', async ({
    page,
  }) => {
    await page.goto('/learn/M01/M01-L01');

    // 1. Miss M01-L01-PRED1 across v1, v2, and v3
    for (const [vid, wrongOptId] of [
      ['v1', 'opt-a'],
      ['v2', 'opt-a'],
      ['v3', 'opt-b'],
    ] as const) {
      const predGroup = page.getByRole('radiogroup', { name: `Predicted stdout options (${vid})` });
      await predGroup.locator(`[data-option-id="${wrongOptId}"]`).click();
      await page.getByRole('button', { name: /Lock Prediction & Reveal Output/i }).click();
      await expect(page.getByText('Recovery Check Available')).toBeVisible();
      if (vid !== 'v3') {
        await page.getByRole('button', { name: /Try Fresh Equivalent Understanding Check/i }).click();
      }
    }
    await expect(page.getByRole('button', { name: /Try Fresh Equivalent Understanding Check/i })).toBeVisible();

    // 2. Navigate to Chapter 5 and miss MECH-OBJ3 and MECH-OBJ5 across v1, v2, and v3
    await page.locator('nav[aria-label="Chapter progress"] button', { hasText: '5.' }).click();
    const mech3 = page.getByTestId('mechanism-check-M01-L01-MECH-OBJ3');
    for (const [vid, wrongOptId] of [
      ['v1', 'b'],
      ['v2', 'a'],
      ['v3', 'a'],
    ] as const) {
      await mech3.locator(`[data-option-id="${wrongOptId}"]`).click();
      await mech3.getByRole('button', { name: 'Verify Mechanism Explanation' }).click();
      await expect(mech3.getByText('Needs Review')).toBeVisible();
      if (vid !== 'v3') {
        await mech3.getByRole('button', { name: /Try Fresh Equivalent Mechanism Check/i }).click();
      }
    }

    const mech5 = page.getByTestId('mechanism-check-M01-L01-MECH-OBJ5');
    for (const [vid, wrongOptId] of [
      ['v1', 'a'],
      ['v2', 'b'],
      ['v3', 'a'],
    ] as const) {
      await mech5.locator(`[data-option-id="${wrongOptId}"]`).click();
      await mech5.getByRole('button', { name: 'Verify Mechanism Explanation' }).click();
      await expect(mech5.getByText('Needs Review')).toBeVisible();
      if (vid !== 'v3') {
        await mech5.getByRole('button', { name: /Try Fresh Equivalent Mechanism Check/i }).click();
      }
    }

    // 3. Reload after exhausting v1..v3 and verify persisted history & ineligibility
    await page.reload();
    await expect
      .poll(async () => {
        const p = await readProgress(page);
        return Boolean(
          p?.predictions?.['M01-L01-PRED1']?.variants?.v3 &&
            p?.understandingChecks?.['M01-L01-MECH-OBJ3']?.variants?.v3 &&
            p?.understandingChecks?.['M01-L01-MECH-OBJ5']?.variants?.v3,
        );
      })
      .toBe(true);

    const progressBeforeRecovery = await readProgress(page);
    expect(Object.keys(progressBeforeRecovery.predictions['M01-L01-PRED1'].variants)).toEqual([
      'v1',
      'v2',
      'v3',
    ]);
    expect(progressBeforeRecovery.predictions['M01-L01-PRED1'].firstAttempt.variantId).toBe('v1');
    for (const checkId of ['M01-L01-MECH-OBJ3', 'M01-L01-MECH-OBJ5']) {
      expect(Object.keys(progressBeforeRecovery.understandingChecks[checkId].variants)).toEqual([
        'v1',
        'v2',
        'v3',
      ]);
      expect(progressBeforeRecovery.understandingChecks[checkId].firstAttempt.variantId).toBe('v1');
    }
    expect(
      progressBeforeRecovery.evidenceRecords.some(
        (rec: { evidenceType: string; outcome: string }) =>
          rec.evidenceType === 'understanding' && rec.outcome === 'pass',
      ),
    ).toBe(false);

    // 4. Earn understanding on fresh v4 mechanism checks
    if (!(await mech3.isVisible())) {
      await page.locator('nav[aria-label="Chapter progress"] button', { hasText: '5.' }).click();
    }
    await expect(mech3.getByText('Needs Review')).toBeVisible();
    await expect(mech3.getByRole('radio').first()).toBeDisabled();
    await mech3.getByRole('button', { name: /Try Fresh Equivalent Mechanism Check/i }).click();
    await expect(mech3.getByText('Variant v4')).toBeVisible();
    await mech3.getByRole('radio', { name: /rebinds only/i }).click();
    await mech3.getByRole('button', { name: 'Verify Mechanism Explanation' }).click();
    await expect(mech3.getByText('Understanding Verified')).toBeVisible();

    await expect(mech5.getByText('Needs Review')).toBeVisible();
    await expect(mech5.getByRole('radio').first()).toBeDisabled();
    await mech5.getByRole('button', { name: /Try Fresh Equivalent Mechanism Check/i }).click();
    await expect(mech5.getByText('Variant v4')).toBeVisible();
    await mech5.getByRole('radio', { name: /ignores surrounding spaces natively/i }).click();
    await mech5.getByRole('button', { name: 'Verify Mechanism Explanation' }).click();
    await expect(mech5.getByText('Understanding Verified')).toBeVisible();

    // 5. Switch to Chapter 1, verify locked v3 state, then earn understanding on fresh v4 prediction trace
    await page.locator('nav[aria-label="Chapter progress"] button', { hasText: '1.' }).click();
    await expect(page.getByText('Recovery Check Available')).toBeVisible();
    await expect(page.getByText('Recovery Variant v3')).toBeVisible();
    await expect(
      page.getByRole('radiogroup', { name: 'Predicted stdout options (v3)' }).getByRole('radio').first(),
    ).toBeDisabled();

    await page.getByRole('button', { name: /Try Fresh Equivalent Understanding Check/i }).click();
    await expect(page.getByText('Recovery Variant v4')).toBeVisible();
    const predV4Code = await page.getByLabel('Prediction code snippet').innerText();
    const baseMatch = /=\s*"(\d+)"/.exec(predV4Code);
    expect(baseMatch).not.toBeNull();
    const isFloatTrace = predV4Code.includes('float(');
    const expectedOut = `False ${baseMatch![1]}${isFloatTrace ? '.0' : ''} ${isFloatTrace ? 'float' : 'int'}`;

    const predV4Group = page.getByRole('radiogroup', { name: 'Predicted stdout options (v4)' });
    await predV4Group.getByRole('radio', { name: new RegExp(expectedOut) }).click();
    await page.getByRole('button', { name: /Lock Prediction & Reveal Output/i }).click();
    await expect(page.getByText('Understanding Verified')).toBeVisible();

    // 6. Verify all 3 history chains preserved (v1..v4) and understanding verified across all 5 objectives
    const afterRecovery = await readProgress(page);
    expect(Object.keys(afterRecovery.predictions['M01-L01-PRED1'].variants)).toEqual([
      'v1',
      'v2',
      'v3',
      'v4',
    ]);
    expect(afterRecovery.predictions['M01-L01-PRED1'].firstAttempt.variantId).toBe('v1');
    expect(afterRecovery.predictions['M01-L01-PRED1'].variants.v4.correct).toBe(true);
    for (const checkId of ['M01-L01-MECH-OBJ3', 'M01-L01-MECH-OBJ5']) {
      expect(Object.keys(afterRecovery.understandingChecks[checkId].variants)).toEqual([
        'v1',
        'v2',
        'v3',
        'v4',
      ]);
      expect(afterRecovery.understandingChecks[checkId].firstAttempt.variantId).toBe('v1');
      expect(afterRecovery.understandingChecks[checkId].variants.v4.correct).toBe(true);
    }
    for (const objId of ['M01.L01.OBJ1', 'M01.L01.OBJ2', 'M01.L01.OBJ3', 'M01.L01.OBJ4', 'M01.L01.OBJ5']) {
      expect(afterRecovery.objectives[objId]?.dimensions?.understanding).toBe(true);
    }

    // 7. Reload and confirm v4 Understanding Verified persists
    await page.reload();
    await expect(page.getByText('Understanding Verified').first()).toBeVisible();
    await page.locator('nav[aria-label="Chapter progress"] button', { hasText: '5.' }).click();
    await expect(mech3.getByText('Understanding Verified')).toBeVisible();
    await expect(mech5.getByText('Understanding Verified')).toBeVisible();
  });
});
