import { TestBed } from '@angular/core/testing';
import { AlertController } from '@ionic/angular';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { AttachmentUploadEditModel, SyncStatus } from 'src/app/modules/common-registration/registration.models';
import { NewAttachmentService } from 'src/app/modules/common-registration/registration.services';
import { LoggingService } from 'src/app/modules/shared/services/logging/logging.service';
import { injectMock, provideMock } from 'src/testing/provide-mock';
import { provideTestLogger } from 'src/testing/test-logging';
import { UserSetting } from '../../models/user-settings.model';
import { RegistrationDraft } from '../draft/draft-model';
import { UserSettingService } from '../user-setting/user-setting.service';
import { UploadAttachmentsService } from './upload-attachments.service';
import { UploadSingleAttachmentService } from './upload-single-attachment.service';

describe('UploadAttachmentsService', () => {
  let service: UploadAttachmentsService;

  const draft: RegistrationDraft = {
    uuid: '12345-abc',
    syncStatus: SyncStatus.Sync,
    simpleMode: false,
    registration: {
      GeoHazardTID: 10,
      DtObsTime: '2025-10-21T11:19:58+02:00',
    },
  };

  function givenAttachments(attachments: AttachmentUploadEditModel[]) {
    injectMock(NewAttachmentService).getAttachments.mockReturnValue(of(attachments));
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService(),
        provideTestLogger(),
        // Uten fotograf og opphavsrett i innstillingene får vedleggene ingen ekstra metadata
        provideMock(UserSettingService, { userSetting$: of({} as UserSetting) }),
        provideMock(NewAttachmentService, {
          getAttachments: vi.fn(),
          getBlob: vi.fn(() => of(new Blob(['test'], { type: 'image/png' }))),
          saveAttachmentMeta$: vi.fn(() => of(true)),
        }),
        provideMock(UploadSingleAttachmentService, {
          upload: vi.fn(async (attachment: AttachmentUploadEditModel) => ({
            ...attachment,
            AttachmentUploadId: `uploaded-${attachment.id}`,
          })),
        }),
        provideMock(AlertController, {
          create: vi.fn(async () => ({ present: vi.fn() }) as unknown as HTMLIonAlertElement),
        }),
      ],
    });
    service = TestBed.inject(UploadAttachmentsService);
  });

  it('does not upload attachments that already have an AttachmentUploadId', async () => {
    const attachments: AttachmentUploadEditModel[] = [
      { id: '1234', type: 'Attachment', AttachmentUploadId: '1234' },
      { id: '5678', type: 'Attachment', AttachmentUploadId: '5678' },
    ];
    givenAttachments(attachments);

    const result = await service.uploadAllAttachments(draft);

    expect(result).toEqual([
      { id: '1234', type: 'Attachment', AttachmentUploadId: '1234' },
      { id: '5678', type: 'Attachment', AttachmentUploadId: '5678' },
    ]);
    expect(injectMock(UploadSingleAttachmentService).upload).not.toHaveBeenCalled();
  });

  it('uploads attachments without AttachmentUploadId and saves the new metadata', async () => {
    givenAttachments([
      { id: '1234', type: 'Attachment', AttachmentUploadId: '1234' },
      { id: '5678', type: 'Attachment' },
    ]);

    const result = await service.uploadAllAttachments(draft);

    const uploaded = { id: '5678', type: 'Attachment', AttachmentUploadId: 'uploaded-5678' };
    expect(result).toEqual([{ id: '1234', type: 'Attachment', AttachmentUploadId: '1234' }, uploaded]);
    expect(injectMock(NewAttachmentService).saveAttachmentMeta$).toHaveBeenCalledWith(draft.uuid, uploaded);
  });

  it('returns only the uploaded attachments and logs an error when an upload fails', async () => {
    givenAttachments([
      { id: '1-abc', type: 'Attachment', AttachmentUploadId: '1234' },
      { id: '2-abc', type: 'Attachment' },
    ]);
    injectMock(UploadSingleAttachmentService).upload.mockRejectedValue(new Error('upload failed'));
    const logError = vi.spyOn(TestBed.inject(LoggingService), 'error');

    const result = await service.uploadAllAttachments(draft);

    expect(result).toEqual([{ id: '1-abc', type: 'Attachment', AttachmentUploadId: '1234' }]);
    expect(logError).toHaveBeenCalledOnce();
  });
});
