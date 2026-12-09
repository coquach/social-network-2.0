import { fireEvent, render, screen } from '@testing-library/react';
import { getPolicyDocument, type Policy } from '@repo/shared';
import { describe, expect, it, vi } from 'vitest';
import { PolicyDocuments, PolicyPanel } from '../policy-panel';

const terms: Policy = {
  type: 'terms_of_service',
  version: '1.0',
  acceptedAt: null,
};
const privacy: Policy = {
  type: 'privacy_policy',
  version: '1.0',
  acceptedAt: null,
};

describe('policy panel', () => {
  it.each([
    terms,
    privacy,
    {
      type: 'ai_chat_disclaimer',
      version: '1.0',
      acceptedAt: null,
    } satisfies Policy,
  ])('preserves all original paragraphs for $type', (policy) => {
    const document = getPolicyDocument(policy.type, policy.version)!;
    const { container } = render(
      <PolicyDocuments
        policies={[policy]}
        ai={policy.type === 'ai_chat_disclaimer'}
      />,
    );
    const fields = Array.from(container.querySelectorAll('dl > div'), (field) =>
      Array.from(field.children, (part) => part.textContent).join(' '),
    );
    const sections = Array.from(
      container.querySelectorAll('section'),
      (section) =>
        Array.from(
          policy.type === 'ai_chat_disclaimer'
            ? section.querySelectorAll('p')
            : section.children,
          (part) => part.textContent,
        ).join(' '),
    );
    expect([...fields, ...sections]).toEqual(document.paragraphs);
  });

  it('requires both app checkboxes and clears them when the gate supplies a new revision', () => {
    const onAccept = vi.fn();
    const props = {
      policies: [terms, privacy],
      onAccept,
      onBack: vi.fn(),
      onRetry: vi.fn(),
    };
    const { rerender } = render(<PolicyPanel key={0} {...props} />);
    const accept = () =>
      screen.getByRole<HTMLButtonElement>('button', {
        name: 'Đồng ý và tiếp tục',
      });
    const checkboxes = screen.getAllByRole<HTMLInputElement>('checkbox');

    expect(checkboxes.every((checkbox) => !checkbox.checked)).toBe(true);
    expect(accept().disabled).toBe(true);
    fireEvent.click(checkboxes[0]);
    expect(accept().disabled).toBe(true);
    fireEvent.click(checkboxes[1]);
    expect(accept().disabled).toBe(false);
    fireEvent.click(accept());
    expect(onAccept).toHaveBeenCalledTimes(1);

    rerender(<PolicyPanel key={1} {...props} />);
    expect(accept().disabled).toBe(true);
  });

  it('disables acceptance when content for the current version is missing', () => {
    render(
      <PolicyPanel
        policies={[{ ...terms, version: '2.0' }]}
        onRetry={vi.fn()}
        onBack={vi.fn()}
        onAccept={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert').textContent).toContain('2.0');
    expect(
      screen.getByRole<HTMLButtonElement>('button', {
        name: 'Đồng ý và tiếp tục',
      }).disabled,
    ).toBe(true);
  });
});
