import { describe, expect, it } from 'vitest';
import { aboutLine, FOCUS_MAX, HOBBIES, ROLE_INFO, ROLES, suggestionsFor } from '../src/index.js';

describe('about you', () => {
  it('describes a person in one line', () => {
    expect(aboutLine({ role: 'student', focus: 'JEE' })).toBe('Student · JEE');
    expect(aboutLine({ role: 'student', focus: null })).toBe('Student');
    expect(aboutLine({ role: 'other', focus: 'Half marathon' })).toBe('Half marathon');
    expect(aboutLine({ role: 'other', focus: null })).toBeNull();
    expect(aboutLine({ role: null, focus: null })).toBeNull();
    expect(aboutLine(undefined)).toBeNull();
  });

  it('suggests the subjects of a known exam first, then the role, then hobbies', () => {
    const names = suggestionsFor({ role: 'student', focus: 'NEET' }).map((x) => x.name);
    expect(names.slice(0, 4)).toEqual(['Physics', 'Chemistry', 'Biology', 'Study']);
    expect(names).toContain('Painting');
  });

  it('falls back to the role or just hobbies, and never repeats a name', () => {
    expect(suggestionsFor({ role: 'employee', focus: 'My own thing' })[0]!.name).toBe('Work');
    expect(suggestionsFor({ role: null, focus: null })).toEqual(HOBBIES);
    for (const role of ROLES)
      for (const focus of ROLE_INFO[role].focuses) {
        expect(focus.length).toBeLessThanOrEqual(FOCUS_MAX);
        const names = suggestionsFor({ role, focus }).map((x) => x.name);
        expect(new Set(names).size).toBe(names.length);
        for (const n of names) expect(n.length).toBeLessThanOrEqual(30);
      }
  });
});
