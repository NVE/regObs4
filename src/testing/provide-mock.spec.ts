import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { injectMock, provideMock } from './provide-mock';

@Injectable({ providedIn: 'root' })
class GreetingService {
  greet(name: string): string {
    return `Hei ${name}`;
  }
  farewell(): string {
    return 'Ha det';
  }
}

describe('provideMock', () => {
  it('replaces the service with the given methods', () => {
    TestBed.configureTestingModule({
      providers: [provideMock(GreetingService, { greet: vi.fn(() => 'mocked') })],
    });

    expect(TestBed.inject(GreetingService).greet('Kari')).toBe('mocked');
    expect(injectMock(GreetingService).greet).toHaveBeenCalledExactlyOnceWith('Kari');
  });

  it('leaves out methods that are not given', () => {
    TestBed.configureTestingModule({ providers: [provideMock(GreetingService)] });

    expect(injectMock(GreetingService).farewell).toBeUndefined();
  });
});
