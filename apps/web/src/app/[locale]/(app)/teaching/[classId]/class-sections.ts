import type { ClassMenuSection } from '@casestudyhub/core';

/**
 * Where each part of a class lives, and which part a page belongs to. Kept
 * apart from the menu so the class home page and the tests read the same map.
 */

/** Path of each menu entry, after `/teaching/<class>`. */
export const SECTION_PATH: Record<ClassMenuSection, string> = {
  home: '',
  students: '/students',
  cases: '/cases',
  presentations: '/presentations',
  project: '/group-project',
  tracking: '/overview',
  settings: '/settings',
};

/** Which entry a page belongs to, from the first segment after the class. */
export function sectionOfPath(rest: string): ClassMenuSection {
  const segment = rest.split('/').filter(Boolean)[0] ?? '';
  switch (segment) {
    case '':
      return 'home';
    case 'students':
      return 'students';
    case 'cases':
    case 'grade':
      return 'cases';
    case 'presentations':
    case 'questions':
    case 'presentation':
      return 'presentations';
    case 'group-project':
    case 'project':
      return 'project';
    case 'overview':
    case 'report':
    case 'participation':
      return 'tracking';
    case 'settings':
      return 'settings';
    default:
      return 'home';
  }
}
