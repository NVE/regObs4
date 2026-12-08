import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { RemoteOrLocalAttachmentEditModel } from 'src/app/core/services/draft/draft-model';
import { RemoteImageComponent } from './remote-image.component';

// Gyldige bilder som data-URL-er. Ekte URL-er gir nettverksfeil i Chromium, og
// error-hendelsen fra nettleseren kan da kalle onError() før testen selv gjør det.
const ORIGINAL = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const THUMBNAIL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

describe('RemoteImageComponent', () => {
  let fixture: ComponentFixture<RemoteImageComponent>;
  const image = (): HTMLImageElement => fixture.nativeElement.querySelector('img');

  const createComponent = (attachment: RemoteOrLocalAttachmentEditModel) => {
    fixture = TestBed.createComponent(RemoteImageComponent);
    fixture.componentRef.setInput('attachment', attachment);
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RemoteImageComponent],
      providers: [provideTranslateService()],
    });
  });

  it('shows the preferred size of the image', async () => {
    createComponent({ Url: ORIGINAL, UrlFormats: { Thumbnail: THUMBNAIL } });
    await fixture.whenStable();

    expect(image().getAttribute('src')).toBe(THUMBNAIL);
  });

  it('falls back to the original image when the preferred size cannot be loaded', async () => {
    createComponent({ Url: ORIGINAL, UrlFormats: { Thumbnail: THUMBNAIL } });
    await fixture.whenStable();

    image().dispatchEvent(new Event('error'));
    await fixture.whenStable();

    expect(image().getAttribute('src')).toBe(ORIGINAL);
  });

  it('shows the broken-image fallback with text when no image can be loaded', async () => {
    createComponent({ Url: ORIGINAL });
    fixture.componentRef.setInput('withFallbackText', true);
    await fixture.whenStable();

    image().dispatchEvent(new Event('error'));
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('.error')).not.toBeNull();
    expect(image().getAttribute('src')).toContain('broken-image.svg');
    expect(fixture.nativeElement.textContent).toContain('REGISTRATION.COULD_NOT_DOWNLOAD_IMAGE');
  });
});
