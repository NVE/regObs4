import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { ExternalLinkService } from 'src/app/core/services/external-link/external-link.service';
import { injectMock, provideMock } from 'src/testing/provide-mock';
import { AbonnerBannerComponent } from './abonner-banner.component';

describe('AbonnerBannerComponent', () => {
  let fixture: ComponentFixture<AbonnerBannerComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AbonnerBannerComponent],
      providers: [
        // ExternalLinkService åpner lenken med Capacitor Browser-pluginen
        provideMock(ExternalLinkService, { openExternalLink: vi.fn(async () => undefined) }),
        provideTranslateService(),
      ],
    });
    fixture = TestBed.createComponent(AbonnerBannerComponent);
  });

  it('opens abonner.varsom.no when the button is clicked', async () => {
    await fixture.whenStable();

    fixture.nativeElement.querySelector('ion-button').click();
    await fixture.whenStable();

    expect(injectMock(ExternalLinkService).openExternalLink).toHaveBeenCalledExactlyOnceWith(
      'https://abonner.varsom.no'
    );
  });
});
