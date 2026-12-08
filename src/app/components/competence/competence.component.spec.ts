import { importProvidersFrom } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { AngularSvgIconModule } from 'angular-svg-icon';
import { of } from 'rxjs';
import { UserSettingService } from 'src/app/core/services/user-setting/user-setting.service';
import { provideMock } from 'src/testing/provide-mock';
import { CompetenceComponent } from './competence.component';

describe('CompetenceComponent', () => {
  let fixture: ComponentFixture<CompetenceComponent>;

  const element = (): HTMLElement => fixture.nativeElement;
  const starCounts = () => ({
    filled: element().querySelectorAll('svg-icon.filledStar').length,
    empty: element().querySelectorAll('svg-icon:not(.filledStar)').length,
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CompetenceComponent],
      providers: [
        provideTranslateService(),
        // svg-icon henter ikonet med HttpClient. Forespørselen blir aldri besvart, men det trenger ikke testene.
        importProvidersFrom(AngularSvgIconModule.forRoot()),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideMock(UserSettingService, { userCompetenceUrl$: of('https://example.com/kompetanse') }),
      ],
    });
    fixture = TestBed.createComponent(CompetenceComponent);
  });

  it('links to the competence description', async () => {
    await fixture.whenStable();

    expect(element().querySelector('a')?.getAttribute('href')).toBe('https://example.com/kompetanse');
  });

  it.each([undefined, 0])('shows unknown competence when starCount is %s', async (starCount) => {
    fixture.componentRef.setInput('starCount', starCount);
    await fixture.whenStable();

    expect(element().querySelector('.small-text')?.textContent?.trim()).toBe('COMPETENCE.UNKNOWN');
    expect(starCounts()).toEqual({ filled: 0, empty: 0 });
  });

  it.each([
    { starCount: 1, filled: 1, empty: 4 },
    { starCount: 5, filled: 5, empty: 0 },
    { starCount: 6, filled: 5, empty: 0 },
  ])(
    'shows $filled filled and $empty empty stars when starCount is $starCount',
    async ({ starCount, filled, empty }) => {
      fixture.componentRef.setInput('starCount', starCount);
      await fixture.whenStable();

      expect(starCounts()).toEqual({ filled, empty });
      expect(element().querySelector('.small-text')).toBeNull();
    }
  );
});
