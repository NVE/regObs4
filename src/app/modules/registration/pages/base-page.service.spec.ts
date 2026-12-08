import type { Mock, MockedObject } from 'vitest';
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

describe('BasePageService', () => {
  let service: BasePageService;
  let newAttachmentService: MockedObject<NewAttachmentService>;

  let draftRepository: {
    save: Mock;
  };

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
    TestBed.configureTestingModule({});

    draftRepository = {
      save: vi.fn().mockName('DraftService.save'),
    };

    newAttachmentService = {
      getAttachments: vi.fn().mockName('NewAttachmentService.getAttachments'),
      removeAttachment: vi.fn().mockName('NewAttachmentService.removeAttachment'),
    };

    TestBed.configureTestingModule({
      providers: [
        provideTranslateService(),
        provideTestLogger(),
        { provide: DraftRepositoryService, useValue: draftRepository },
        { provide: NewAttachmentService, useValue: newAttachmentService },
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
    newAttachmentService.getAttachments.mockReturnValue(of(attachments));
    const registrationTids = [RegistrationTid.AvalancheObs, RegistrationTid.Incident];

    const actualDraft = await service.delete(avalancheObsDraft, registrationTids);

    expect(actualDraft).toEqual(expectedEmptyDraft);
    expect(newAttachmentService.getAttachments).toHaveBeenCalledTimes(1);
    expect(newAttachmentService.getAttachments).toHaveBeenCalledWith('draft');
    expect(newAttachmentService.removeAttachment).toHaveBeenCalledTimes(3);
    expect(newAttachmentService.removeAttachment).toHaveBeenCalledWith('draft', '1');
    expect(newAttachmentService.removeAttachment).toHaveBeenCalledWith('draft', '2');
    expect(newAttachmentService.removeAttachment).toHaveBeenCalledWith('draft', '3');
  });
});
