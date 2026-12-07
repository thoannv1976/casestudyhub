import { describe, expect, it } from 'vitest';
import {
  SECTION_PATH,
  sectionOfPath,
} from '../app/[locale]/(app)/teaching/[classId]/class-sections';

/**
 * The class menu lights up the entry a page belongs to. A page that lands
 * under the wrong entry leaves the lecturer unsure where they are, so every
 * page of a class is checked here, deeper pages included.
 */
describe('which menu entry a class page belongs to', () => {
  it('maps every entry back to itself', () => {
    for (const [section, path] of Object.entries(SECTION_PATH)) {
      expect(sectionOfPath(path)).toBe(section);
    }
  });

  it('puts the pages below an entry under that entry', () => {
    expect(sectionOfPath('/grade/A1')).toBe('cases');
    expect(sectionOfPath('/presentation/A1')).toBe('presentations');
    expect(sectionOfPath('/questions')).toBe('presentations');
    expect(sectionOfPath('/questions/S1')).toBe('presentations');
    expect(sectionOfPath('/project/G1')).toBe('project');
    expect(sectionOfPath('/project/G1/questions')).toBe('project');
    expect(sectionOfPath('/report')).toBe('tracking');
    expect(sectionOfPath('/participation')).toBe('tracking');
  });

  it('falls back to the class home for anything unknown', () => {
    expect(sectionOfPath('')).toBe('home');
    expect(sectionOfPath('/')).toBe('home');
    expect(sectionOfPath('/something-new')).toBe('home');
  });
});
