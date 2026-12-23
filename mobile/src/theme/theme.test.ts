import { court, designColors } from './theme';

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(start => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground: string, background: string) {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

it.each(['light', 'dark'] as const)('keeps normal text legible in %s mode', mode => {
  const c = designColors[mode];
  for (const background of [c.background, c.raised, c.surface]) {
    for (const label of [c.ink, c.muted, c.faint, c.accent, c.danger, c.warning]) {
      expect(contrast(label, background)).toBeGreaterThanOrEqual(4.5);
    }
  }
  expect(contrast(c.onAccent, c.accent)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(c.onDanger, c.danger)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(c.accent, c.accentSoft)).toBeGreaterThanOrEqual(4.5);
});

it('keeps the court banner readable in both themes', () => {
  for (const label of [court.white, court.mint, court.line]) {
    expect(contrast(label, court.deep)).toBeGreaterThanOrEqual(4.5);
  }
});
