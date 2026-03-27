import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { TranslateButton } from '../TranslateButton';

describe('TranslateButton', () => {
  it('renders the translate button with i18n label', () => {
    render(<TranslateButton />);

    const button = screen.getByRole('button', { name: /translate/i });
    expect(button).toBeDefined();
  });

  it('shows the joke message when clicked', () => {
    render(<TranslateButton />);

    // Click the translate button
    const button = screen.getByRole('button', { name: /translate/i });
    fireEvent.click(button);

    // The joke message should appear (sourced from i18n)
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeDefined();

    // Check the joke text is visible (from i18n translateButton.joke)
    expect(screen.getByText(/vittu etko sa oikeesti/i)).toBeDefined();
  });

  it('hides the joke message when dismiss button is clicked', () => {
    render(<TranslateButton />);

    // Show the joke
    const button = screen.getByRole('button', { name: /translate/i });
    fireEvent.click(button);

    // Dialog should be visible
    expect(screen.getByRole('dialog')).toBeDefined();

    // Click dismiss (the "OK FINE" button from i18n)
    const dismissButton = screen.getByText(/ok fine/i);
    fireEvent.click(dismissButton);

    // Dialog should be gone
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('can be shown again after dismissing', () => {
    render(<TranslateButton />);

    const button = screen.getByRole('button', { name: /translate/i });

    // First click: show
    fireEvent.click(button);
    expect(screen.getByRole('dialog')).toBeDefined();

    // Dismiss
    const dismissButton = screen.getByText(/ok fine/i);
    fireEvent.click(dismissButton);
    expect(screen.queryByRole('dialog')).toBeNull();

    // Second click: show again
    fireEvent.click(button);
    expect(screen.getByRole('dialog')).toBeDefined();
    expect(screen.getByText(/vittu etko sa oikeesti/i)).toBeDefined();
  });

  it('hides the joke when clicking the overlay backdrop', () => {
    render(<TranslateButton />);

    // Show the joke
    const button = screen.getByRole('button', { name: /translate/i });
    fireEvent.click(button);

    // Click the backdrop overlay (the dialog element itself)
    const dialog = screen.getByRole('dialog');
    fireEvent.click(dialog);

    // Dialog should be gone
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('has visual affordance suggesting translation functionality', () => {
    render(<TranslateButton />);

    // The button text contains the globe emoji and "Translate" text from i18n
    const button = screen.getByRole('button', { name: /translate/i });
    expect(button.textContent).toContain('Translate');
  });
});
