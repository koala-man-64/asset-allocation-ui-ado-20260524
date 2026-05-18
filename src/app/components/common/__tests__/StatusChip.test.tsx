import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import {
  StatusChip,
  statusChipToneFor,
  type StatusChipTone
} from '@/app/components/common/StatusChip';

const TONES: StatusChipTone[] = ['success', 'warning', 'danger', 'info', 'neutral'];

describe('StatusChip', () => {
  it.each(TONES)('renders %s tone with the expected color tokens', (tone) => {
    render(<StatusChip tone={tone} label={`${tone}-label`} data-testid={`chip-${tone}`} />);

    const chip = screen.getByTestId(`chip-${tone}`);
    expect(chip).toBeInTheDocument();
    expect(chip).toHaveAttribute('data-tone', tone);
    expect(chip).toHaveTextContent(`${tone}-label`);
    expect(chip.className).toContain('label-caps');

    if (tone === 'neutral') {
      expect(chip.className).toContain('border-border');
      expect(chip.className).toContain('text-muted-foreground');
      expect(chip.className).toContain('bg-muted/40');
    } else {
      // Each non-neutral tone must wire border/bg/text to the matching --status-* token.
      const tokenName = tone === 'danger' ? 'danger' : tone;
      expect(chip.className).toContain(`border-[color:var(--status-${tokenName})]`);
      expect(chip.className).toContain(`text-[color:var(--status-${tokenName})]`);
      expect(chip.className).toContain(`bg-[color:var(--status-${tokenName})]/15`);
    }
  });

  it('renders the optional icon slot', () => {
    render(
      <StatusChip
        tone="info"
        label="With Icon"
        icon={<svg data-testid="chip-icon" />}
        data-testid="chip-with-icon"
      />
    );

    expect(screen.getByTestId('chip-icon')).toBeInTheDocument();
    expect(screen.getByTestId('chip-with-icon')).toContainElement(screen.getByTestId('chip-icon'));
  });

  it('matches the chip snapshot for the success tone', () => {
    const { container } = render(<StatusChip tone="success" label="OK" data-testid="snap" />);
    expect(container.firstChild).toMatchSnapshot();
  });
});

describe('statusChipToneFor', () => {
  it.each([
    ['success', 'success'],
    ['succeeded', 'success'],
    ['completed', 'success'],
    ['healthy', 'success'],
    ['warning', 'warning'],
    ['degraded', 'warning'],
    ['stale', 'warning'],
    ['failed', 'danger'],
    ['failure', 'danger'],
    ['error', 'danger'],
    ['critical', 'danger'],
    ['running', 'info'],
    ['processing', 'info'],
    ['inprogress', 'info'],
    ['queued', 'info'],
    ['waiting', 'info'],
    ['scheduling', 'info'],
    ['pending', 'neutral'],
    ['idle', 'neutral'],
    ['', 'neutral'],
    [null, 'neutral'],
    [undefined, 'neutral']
  ] as const)('maps %s to %s', (input, expected) => {
    expect(statusChipToneFor(input)).toBe(expected);
  });
});
