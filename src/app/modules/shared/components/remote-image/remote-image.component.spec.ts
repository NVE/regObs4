import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { RemoteOrLocalAttachmentEditModel } from 'src/app/core/services/draft/draft-model';
import { RemoteImageComponent } from './remote-image.component';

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
    createComponent({ Url: 'https://test/original.jpg', UrlFormats: { Thumbnail: 'https://test/thumb.jpg' } });
    await fixture.whenStable();

    expect(image().getAttribute('src')).toBe('https://test/thumb.jpg');
  });

  it('falls back to the original image when the preferred size cannot be loaded', async () => {
    createComponent({ Url: 'https://test/original.jpg', UrlFormats: { Thumbnail: 'https://test/thumb.jpg' } });
    await fixture.whenStable();

    image().dispatchEvent(new Event('error'));
    await fixture.whenStable();

    expect(image().getAttribute('src')).toBe('https://test/original.jpg');
  });

  it('shows the broken-image fallback with text when no image can be loaded', async () => {
    createComponent({ Url: 'https://test/original.jpg' });
    fixture.componentRef.setInput('withFallbackText', true);
    await fixture.whenStable();

    image().dispatchEvent(new Event('error'));
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('.error')).not.toBeNull();
    expect(image().getAttribute('src')).toContain('broken-image.svg');
    expect(fixture.nativeElement.textContent).toContain('REGISTRATION.COULD_NOT_DOWNLOAD_IMAGE');
  });
});
