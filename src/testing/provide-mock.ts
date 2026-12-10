import { Provider, ProviderToken } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Mocked } from 'vitest';

/**
 * Erstatter en tjeneste med en mock som bare har metodene testen trenger.
 * Metoder som ikke er gitt, er undefined, så et uventet kall feiler.
 */
export function provideMock<T>(token: ProviderToken<T>, impl: Partial<Mocked<T>> = {}): Provider {
  return { provide: token, useValue: impl };
}

/** TestBed.inject(token), typet som Mocked<T>. */
export function injectMock<T>(token: ProviderToken<T>): Mocked<T> {
  return TestBed.inject(token) as Mocked<T>;
}
