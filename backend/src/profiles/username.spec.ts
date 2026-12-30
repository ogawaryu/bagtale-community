import { usernameFrom, usernameProblem } from './username.js';

describe('usernames', () => {
  it('makes one from the name, Instagram-like', () => {
    expect(usernameFrom('Ryu Ogawa')).toBe('ryu.ogawa');
    expect(usernameFrom('  Márcia  ')).toBe('marcia');
    expect(usernameFrom('Zé')).toBe('ze.viajante');
    expect(usernameFrom('!!!')).toBe('viajante');
    expect(usernameFrom('a'.repeat(40)).length).toBeLessThanOrEqual(25);
  });

  it('accepts letters, digits, dots and underscores only, 3 to 30, no dots at the ends or twice', () => {
    for (const ok of ['ryu.ogawa', 'ryu_ogawa', 'aline2026', 'abc'])
      expect(usernameProblem(ok)).toBeNull();
    for (const bad of [
      'ab',
      'a'.repeat(31),
      '.ryu',
      'ryu.',
      'ryu..ogawa',
      'Ryu',
      'ryu-ogawa',
      'ryu ogawa',
      'p',
      'admin',
    ])
      expect(usernameProblem(bad)).not.toBeNull();
  });
});
