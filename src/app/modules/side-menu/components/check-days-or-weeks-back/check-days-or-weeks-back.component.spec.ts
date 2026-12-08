import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { CheckDaysOrWeeksBackComponent } from './check-days-or-weeks-back.component';

describe('CheckDaysOrWeeksBackComponent', () => {
  let fixture: ComponentFixture<CheckDaysOrWeeksBackComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CheckDaysOrWeeksBackComponent],
      providers: [provideTranslateService()],
    });
    fixture = TestBed.createComponent(CheckDaysOrWeeksBackComponent);
  });

  it.each([
    { daysBack: 0, expected: 'MENU.TODAYS_OBSERVATIONS' },
    { daysBack: 1, expected: '1 menu.day_back' },
    { daysBack: 2, expected: '2 menu.days_back' },
    { daysBack: 27, expected: '27 menu.days_back' },
    { daysBack: 28, expected: '4 menu.weeks_back' },
  ])('shows "$expected" for $daysBack days back', async ({ daysBack, expected }) => {
    fixture.componentRef.setInput('daysBack', daysBack);
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent.trim()).toBe(expected);
  });
});
