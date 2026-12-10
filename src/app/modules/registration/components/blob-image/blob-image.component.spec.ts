import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BlobImageComponent } from './blob-image.component';

describe('BlobImageComponent', () => {
  let fixture: ComponentFixture<BlobImageComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [BlobImageComponent] });
    fixture = TestBed.createComponent(BlobImageComponent);
    fixture.componentRef.setInput('imgBlob', new Blob(['image'], { type: 'image/jpeg' }));
  });

  it('shows the blob as background image', async () => {
    await fixture.whenStable();

    const preview: HTMLElement = fixture.nativeElement.querySelector('.image-preview');
    expect(preview.style.backgroundImage).toMatch(/^url\("blob:/);
  });

  it('revokes the blob url when destroyed', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    await fixture.whenStable();

    fixture.destroy();

    expect(revoke).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/^blob:/));
  });
});
