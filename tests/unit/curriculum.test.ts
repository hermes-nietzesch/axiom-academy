import { describe, expect, it } from 'vitest';
import {
  CURRICULUM_CATALOG,
  PUBLISHED_DIAGNOSTICS,
  PUBLISHED_LESSONS,
} from '@curriculum/index';
import { validateCurriculum } from '@curriculum/validate';

describe('Curriculum schema and content integrity', () => {
  it('validates catalog, M01-L01, and M01-diagnostic with zero errors', () => {
    const result = validateCurriculum(
      CURRICULUM_CATALOG,
      PUBLISHED_LESSONS,
      PUBLISHED_DIAGNOSTICS,
    );
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('lists all 12 modules and honestly marks M02–M12 as not_yet_published', () => {
    expect(CURRICULUM_CATALOG.modules).toHaveLength(12);
    expect(CURRICULUM_CATALOG.modules[0].id).toBe('M01');
    expect(CURRICULUM_CATALOG.modules[0].status).toBe('partial');

    const otherModules = CURRICULUM_CATALOG.modules.slice(1);
    expect(otherModules).toHaveLength(11);
    for (const mod of otherModules) {
      expect(mod.status).toBe('not_yet_published');
      for (const lesson of mod.plannedLessons) {
        expect(lesson.status).toBe('not_yet_published');
      }
    }
  });

  it('keeps M01-L01 free of clinical treatment thresholds', () => {
    const serialized = JSON.stringify(PUBLISHED_LESSONS).toLowerCase();
    expect(serialized).not.toContain('dosage');
    expect(serialized).not.toContain('mg/dl');
    expect(serialized).not.toContain('mmhg');
    expect(serialized).not.toContain('prescribe');
  });
});
