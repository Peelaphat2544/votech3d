import { describe, expect, it } from 'vitest';
import {
  canAddPrinter,
  canDeletePrinter,
  MAX_PRINTERS,
  MIN_PRINTERS,
  resolveEditorPrinterStatus,
} from './printerConstants';

describe('printerConstants & 1..20 printer cap enforcement', () => {
  it('enforces MIN_PRINTERS = 1 and MAX_PRINTERS = 20', () => {
    expect(MIN_PRINTERS).toBe(1);
    expect(MAX_PRINTERS).toBe(20);
  });

  it('allows adding printers from 1 up to 19 and blocks at 20', () => {
    expect(canAddPrinter(4).allowed).toBe(true);
    expect(canAddPrinter(19).allowed).toBe(true);
    const atCap = canAddPrinter(20);
    expect(atCap.allowed).toBe(false);
    expect(atCap.reason).toContain('20');
  });

  it('blocks deleting the last remaining printer or an actively printing printer', () => {
    expect(canDeletePrinter(1, { status: 'available' }).allowed).toBe(false);
    expect(canDeletePrinter(4, { status: 'printing' }).allowed).toBe(false);
    expect(canDeletePrinter(4, { status: 'available', bambu_state: 'RUNNING' }).allowed).toBe(false);
    expect(canDeletePrinter(4, { status: 'available', bambu_state: 'IDLE' }).allowed).toBe(true);
  });

  it('resolves Unity Editor visual statuses accurately', () => {
    expect(resolveEditorPrinterStatus({ status: 'available', enabled: false })).toBe('offline');
    expect(resolveEditorPrinterStatus({ status: 'available', bambu_state: 'OFFLINE' })).toBe('offline');
    expect(resolveEditorPrinterStatus({ status: 'maintenance' })).toBe('error');
    expect(resolveEditorPrinterStatus({ status: 'printing', bambu_state: 'PAUSE' })).toBe('paused');
    expect(resolveEditorPrinterStatus({ status: 'printing', bambu_state: 'RUNNING' })).toBe('printing');
    expect(resolveEditorPrinterStatus({ status: 'available', bambu_state: 'IDLE' })).toBe('idle');
  });
});
