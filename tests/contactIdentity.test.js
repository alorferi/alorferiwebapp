import { describe, expect, it } from 'vitest';
import { sameContact } from '@/auth/contactIdentity';

describe('contact identity', () => {
    it.each([
        [' Reader@Example.test ', 'reader@example.test', true],
        ['01712-345678', '+8801712345678', true],
        ['8801712345678', '01712345678', true],
        ['01712 345678#2', '+8801712345678#2', true],
        ['01712345678#2', '+8801712345678', false],
        ['01712345678', '01812345678', false],
        ['a@example.test', 'b@example.test', false],
    ])('compares %s and %s', (left, right, same) => {
        expect(sameContact(left, right)).toBe(same);
    });
});
