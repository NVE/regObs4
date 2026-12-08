import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Platform } from '@ionic/angular';
import { ReplaySubject, Subject } from 'rxjs';
import { SyncStatus } from 'src/app/modules/common-registration/registration.models';
import { RegistrationViewModel } from 'src/app/modules/common-regobs-api';
import { LoggingService } from 'src/app/modules/shared/services/logging/logging.service';
import { injectMock, provideMock } from 'src/testing/provide-mock';
import { provideTestLogger } from 'src/testing/test-logging';
import { AddUpdateDeleteRegistrationService } from '../add-update-delete-registration/add-update-delete-registration.service';
import { NetworkStatusService } from '../network-status/network-status.service';
import { RegistrationDraft, RegistrationDraftErrorCode } from './draft-model';
import { DraftRepositoryService } from './draft-repository.service';
import { DraftToRegistrationService } from './draft-to-registration.service';

const draft: RegistrationDraft = {
  uuid: 'abc',
  syncStatus: SyncStatus.Sync,
  simpleMode: false,
  registration: {
    GeoHazardTID: 10,
    DtObsTime: 'Test',
  },
};

const registration = { RegId: 123456, GeoHazardTID: 10, DtObsTime: 'Test' } as RegistrationViewModel;

const networkError = { code: RegistrationDraftErrorCode.NoNetworkOrTimedOut };

// Lang nok til at alle lagringer og opplastinger blir ferdige, men kortere enn intervallet
// på 5 minutter som prøver kladder med nettverksfeil på nytt
const LET_UPLOADS_FINISH_MS = 10_000;

describe('DraftToRegistrationService', () => {
  let service: DraftToRegistrationService;
  let connected: ReplaySubject<boolean>;
  let drafts: ReplaySubject<RegistrationDraft[]>;

  beforeEach(() => {
    drafts = new ReplaySubject<RegistrationDraft[]>();
    connected = new ReplaySubject<boolean>();

    TestBed.configureTestingModule({
      providers: [
        provideTestLogger(),
        provideMock(DraftRepositoryService, {
          drafts$: drafts.asObservable() as DraftRepositoryService['drafts$'],
          save: vi.fn(async () => undefined),
          delete: vi.fn(async () => undefined),
        }),
        provideMock(AddUpdateDeleteRegistrationService, { add: vi.fn(), update: vi.fn() }),
        provideMock(NetworkStatusService, { connected$: connected.asObservable() }),
        provideMock(Platform, { resume: new Subject<void>() }),
      ],
    });
    service = TestBed.inject(DraftToRegistrationService);
  });

  describe('createSubscriptions', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    it('adds a network error to drafts it tries to upload without a connection', async () => {
      let testDrafts = [
        { ...draft, uuid: 'a' },
        { ...draft, uuid: 'b' },
      ];
      // Lagring tar 100 ms og oppdaterer drafts$
      injectMock(DraftRepositoryService).save.mockImplementation(
        (draftToSave) =>
          new Promise((resolve) =>
            setTimeout(() => {
              testDrafts = [...testDrafts.filter((d) => d.uuid !== draftToSave.uuid), draftToSave];
              drafts.next(testDrafts);
              resolve();
            }, 100)
          )
      );
      connected.next(false);
      drafts.next(testDrafts);

      service.createSubscriptions();
      // Legg til en kladd mens de to første lagres
      await vi.advanceTimersByTimeAsync(50);
      testDrafts = [...testDrafts, { ...draft, uuid: 'c' }];
      drafts.next(testDrafts);
      await vi.advanceTimersByTimeAsync(LET_UPLOADS_FINISH_MS);

      const error = expect.objectContaining(networkError);
      expect(injectMock(DraftRepositoryService).save.mock.calls).toEqual([
        [{ ...draft, uuid: 'a', error }],
        [{ ...draft, uuid: 'b', error }],
        [{ ...draft, uuid: 'c', error }],
      ]);
      expect(injectMock(AddUpdateDeleteRegistrationService).add).not.toHaveBeenCalled();
    });

    it('saves the draft with an error and logs it when the upload fails', async () => {
      const errorSpy = vi.spyOn(TestBed.inject(LoggingService), 'error');
      injectMock(AddUpdateDeleteRegistrationService).add.mockRejectedValue(
        new HttpErrorResponse({ status: HttpStatusCode.InternalServerError })
      );
      connected.next(true);
      drafts.next([{ ...draft }]);

      service.createSubscriptions();
      await vi.advanceTimersByTimeAsync(LET_UPLOADS_FINISH_MS);

      expect(injectMock(DraftRepositoryService).save).toHaveBeenCalledExactlyOnceWith({
        ...draft,
        error: {
          code: RegistrationDraftErrorCode.ServerError,
          message: expect.any(String),
          timestamp: expect.any(Number),
        },
      });
      expect(errorSpy).toHaveBeenCalledOnce();
    });

    it('removes network errors from drafts when the connection comes back', async () => {
      connected.next(false);
      drafts.next([
        { ...draft, uuid: 'a', error: networkError },
        { ...draft, uuid: 'b', error: networkError },
        { ...draft, uuid: 'c', error: { code: RegistrationDraftErrorCode.ServerError } },
        { ...draft, uuid: 'd', syncStatus: SyncStatus.Draft },
      ]);

      service.createSubscriptions();
      await vi.advanceTimersByTimeAsync(50);

      expect(injectMock(DraftRepositoryService).save).not.toHaveBeenCalled();

      connected.next(true);
      await vi.advanceTimersByTimeAsync(LET_UPLOADS_FINISH_MS);

      expect(injectMock(DraftRepositoryService).save.mock.calls).toEqual([
        [{ ...draft, uuid: 'a' }],
        [{ ...draft, uuid: 'b' }],
      ]);
    });

    it('removes network errors only once, even if drafts$ changes while saving', async () => {
      // Lagring tar 51 ms
      injectMock(DraftRepositoryService).save.mockImplementation(
        () => new Promise((resolve) => setTimeout(() => resolve(), 51))
      );
      connected.next(true);
      drafts.next([
        { ...draft, uuid: 'a', error: networkError },
        { ...draft, uuid: 'b', error: networkError },
        { ...draft, uuid: 'c', error: { code: RegistrationDraftErrorCode.ServerError } },
        { ...draft, uuid: 'd', syncStatus: SyncStatus.Draft },
      ]);

      service.createSubscriptions();
      await vi.advanceTimersByTimeAsync(50);

      expect(injectMock(DraftRepositoryService).save).toHaveBeenCalledTimes(2);

      // Feilen på a er fjernet
      drafts.next([
        { ...draft, uuid: 'a' },
        { ...draft, uuid: 'b', error: networkError },
        { ...draft, uuid: 'c', error: { code: RegistrationDraftErrorCode.ServerError } },
        { ...draft, uuid: 'd', syncStatus: SyncStatus.Draft },
      ]);
      await vi.advanceTimersByTimeAsync(2);
      // d får et faretegn
      drafts.next([
        { ...draft, uuid: 'a' },
        { ...draft, uuid: 'b', error: networkError },
        { ...draft, uuid: 'c', error: { code: RegistrationDraftErrorCode.ServerError } },
        {
          ...draft,
          uuid: 'd',
          syncStatus: SyncStatus.Draft,
          registration: { ...draft.registration, DangerObs: [{ DangerSignTID: 1 }] },
        },
      ]);
      await vi.advanceTimersByTimeAsync(LET_UPLOADS_FINISH_MS);

      expect(injectMock(DraftRepositoryService).save.mock.calls).toEqual([
        [{ ...draft, uuid: 'a' }],
        [{ ...draft, uuid: 'b' }],
      ]);
    });

    it('uploads a draft once and deletes it afterwards, even if drafts$ changes during the upload', async () => {
      // Opplastingen tar 500 ms
      injectMock(AddUpdateDeleteRegistrationService).add.mockImplementation(
        () => new Promise((resolve) => setTimeout(() => resolve(registration), 500))
      );
      connected.next(true);

      service.createSubscriptions();
      drafts.next([draft]);
      await vi.advanceTimersByTimeAsync(100);

      expect(injectMock(AddUpdateDeleteRegistrationService).add).toHaveBeenCalledExactlyOnceWith(draft);
      expect(injectMock(DraftRepositoryService).delete).not.toHaveBeenCalled();

      // Brukeren redigerer en annen kladd mens denne lastes opp
      drafts.next([draft, { ...draft, uuid: 'def', syncStatus: SyncStatus.Draft }]);
      await vi.advanceTimersByTimeAsync(LET_UPLOADS_FINISH_MS);

      expect(injectMock(AddUpdateDeleteRegistrationService).add).toHaveBeenCalledExactlyOnceWith(draft);
      expect(injectMock(DraftRepositoryService).delete).toHaveBeenCalledExactlyOnceWith(draft.uuid);
    });

    it('does not save the draft with an error when the upload succeeds but deleting the draft fails', async () => {
      // Regresjonstest for RO-3167: try/catch omfattet før både opplasting og sletting, så en feil ved
      // sletting (f.eks. fra Filesystem.rmdir) lagret kladden med feil selv om observasjonen var sendt inn.
      const errorSpy = vi.spyOn(TestBed.inject(LoggingService), 'error');
      injectMock(AddUpdateDeleteRegistrationService).add.mockResolvedValue(registration);
      injectMock(DraftRepositoryService).delete.mockRejectedValue(new Error('Filesystem.rmdir failed'));
      connected.next(true);
      drafts.next([draft]);

      service.createSubscriptions();
      await vi.advanceTimersByTimeAsync(LET_UPLOADS_FINISH_MS);

      expect(injectMock(DraftRepositoryService).save).not.toHaveBeenCalled();
      expect(errorSpy).toHaveBeenCalledOnce();
    });
  });

  describe('markDraftAsReadyToSubmit', () => {
    it('saves the draft with SyncStatus.Sync', async () => {
      await service.markDraftAsReadyToSubmit({ ...draft, syncStatus: SyncStatus.Draft });

      expect(injectMock(DraftRepositoryService).save).toHaveBeenCalledExactlyOnceWith({
        ...draft,
        syncStatus: SyncStatus.Sync,
      });
    });

    it('removes an existing error so the draft can be retried', async () => {
      await service.markDraftAsReadyToSubmit({ ...draft, error: { ...networkError, timestamp: 12345 } });

      expect(injectMock(DraftRepositoryService).save).toHaveBeenCalledExactlyOnceWith({
        ...draft,
        syncStatus: SyncStatus.Sync,
      });
    });

    it('resolves only after the save is complete', async () => {
      // Regresjonstest for RO-3167: save() ble kalt uten await, så metoden returnerte før lagringen var ferdig
      let saveResolved = false;
      injectMock(DraftRepositoryService).save.mockImplementation(async () => {
        await Promise.resolve();
        saveResolved = true;
      });

      await service.markDraftAsReadyToSubmit(draft);

      expect(saveResolved).toBe(true);
    });
  });
});
