import {
  AttachmentUploadEditModel,
  RegistrationTid,
  SyncStatus,
} from 'src/app/modules/common-registration/registration.models';
import { NewAttachmentService } from 'src/app/modules/common-registration/registration.services';
import { BasePageService } from './base-page-service';
import { DraftRepositoryService } from 'src/app/core/services/draft/draft-repository.service';
import { RegistrationDraft } from 'src/app/core/services/draft/draft-model';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTestLogger } from 'src/testing/test-logging';
import { injectMock, provideMock } from 'src/testing/provide-mock';

describe('BasePageService', () => {
  let service: BasePageService;

  const avalancheObsDraft: RegistrationDraft = {
    uuid: 'draft',
    syncStatus: SyncStatus.Draft,
    simpleMode: false,
    registration: {
      GeoHazardTID: 10,
      DtObsTime: 'obsTime',
      AvalancheObs: {
        DtAvalancheTime: 'avalancheTime',
        Comment: 'avalance obs comment',
      },
      Incident: {
        Comment: 'incident comment',
      },
    },
  };

  const attachments: AttachmentUploadEditModel[] = [
    {
      id: '1',
      type: 'Attachment',
      AttachmentId: 1,
      RegistrationTID: RegistrationTid.Incident,
    },
    {
      id: '2',
      type: 'Attachment',
      AttachmentId: 2,
      RegistrationTID: RegistrationTid.Incident,
    },
    {
      id: '3',
      type: 'Attachment',
      AttachmentId: 3,
      RegistrationTID: RegistrationTid.AvalancheObs,
    },
    {
      id: '4',
      type: 'Attachment',
      AttachmentId: 4,
      RegistrationTID: RegistrationTid.DangerObs,
    },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService(),
        provideTestLogger(),
        provideMock(DraftRepositoryService),
        provideMock(NewAttachmentService, { getAttachments: vi.fn(() => of(attachments)), removeAttachment: vi.fn() }),
      ],
    });
    service = TestBed.inject(BasePageService);
  });

  it('delete should delete the avalanche and incident registration', async () => {
    const expectedEmptyDraft: RegistrationDraft = {
      uuid: 'draft',
      syncStatus: SyncStatus.Draft,
      simpleMode: false,
      registration: {
        GeoHazardTID: 10,
        DtObsTime: 'obsTime',
        //No AvalancheObs or Incident anymore
      },
    };
    const registrationTids = [RegistrationTid.AvalancheObs, RegistrationTid.Incident];

    const actualDraft = await service.delete(avalancheObsDraft, registrationTids);

    expect(actualDraft).toEqual(expectedEmptyDraft);
    const newAttachmentService = injectMock(NewAttachmentService);
    expect(newAttachmentService.getAttachments).toHaveBeenCalledExactlyOnceWith('draft');
    expect(newAttachmentService.removeAttachment).toHaveBeenCalledTimes(3);
    expect(newAttachmentService.removeAttachment).toHaveBeenCalledWith('draft', '1');
    expect(newAttachmentService.removeAttachment).toHaveBeenCalledWith('draft', '2');
    expect(newAttachmentService.removeAttachment).toHaveBeenCalledWith('draft', '3');
  });
});
