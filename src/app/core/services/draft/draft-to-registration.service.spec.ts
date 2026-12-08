import type { Mock, MockedObject } from 'vitest';
import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { discardPeriodicTasks, fakeAsync, flush, TestBed, tick } from '@angular/core/testing';
import { Observable, ReplaySubject } from 'rxjs';
import { SyncStatus } from 'src/app/modules/common-registration/registration.models';
import { RegistrationViewModel } from 'src/app/modules/common-regobs-api';
import { LoggingService } from 'src/app/modules/shared/services/logging/logging.service';
import { AddUpdateDeleteRegistrationService } from '../add-update-delete-registration/add-update-delete-registration.service';
import { NetworkStatusService } from '../network-status/network-status.service';
import { RegistrationDraft, RegistrationDraftErrorCode } from './draft-model';
import { DraftRepositoryService } from './draft-repository.service';
import { DraftToRegistrationService } from './draft-to-registration.service';
import { provideTestLogger } from 'src/testing/test-logging';

describe('DraftToRegistrationService', () => {
  let service: DraftToRegistrationService;
  let addUpdateDeleteRegService: MockedObject<AddUpdateDeleteRegistrationService>;
  let connected: ReplaySubject<boolean>;
  let networkService: NetworkStatusService;

  const draft: RegistrationDraft = {
    // Default test draft
    uuid: 'abc',
    syncStatus: SyncStatus.Sync,
    simpleMode: false,
    registration: {
      GeoHazardTID: 10,
      DtObsTime: 'Test',
    },
  };
  let drafts: ReplaySubject<RegistrationDraft[]>;
  let draftService: {
    drafts$: Observable<RegistrationDraft[]>;
    delete: Mock;
    save: Mock;
  };

  let loggerService: LoggingService;

  beforeEach(() => {
    drafts = new ReplaySubject<RegistrationDraft[]>();
    draftService = {
      drafts$: drafts.asObservable(),
      delete: vi.fn().mockName('DraftService.delete'),
      save: vi.fn().mockName('DraftService.save'),
    };

    addUpdateDeleteRegService = {
      add: vi.fn().mockName('AddUpdateDeleteRegistrationService.add'),
      update: vi.fn().mockName('AddUpdateDeleteRegistrationService.update'),
    };

    connected = new ReplaySubject<boolean>();
    networkService = {
      connected$: connected.asObservable(),
    };

    TestBed.configureTestingModule({
      providers: [
        provideTestLogger(),
        { provide: DraftRepositoryService, useValue: draftService },
        { provide: AddUpdateDeleteRegistrationService, useValue: addUpdateDeleteRegService },
        { provide: NetworkStatusService, useValue: networkService },
      ],
    });
    service = TestBed.inject(DraftToRegistrationService);
    loggerService = TestBed.inject(LoggingService);
  });

  it('Adds a network error to the draft if we try to upload without a connection', fakeAsync(() => {
    // Test database for drafts
    let testDrafts = [
      { ...draft, uuid: 'a' },
      { ...draft, uuid: 'b' },
    ];

    draftService.save.mockImplementation((draftToSave) => {
      return new Promise((resolve) => {
        setTimeout(() => {
          testDrafts = [...testDrafts.filter((d) => d.uuid !== draftToSave.uuid), draftToSave];
          drafts.next(testDrafts);
          resolve();
        }, 100);
      });
    });

    // Start with no connection to internet and with two drafts to upload
    connected.next(false);
    drafts.next(testDrafts);

    // Start listening
    service.createSubscriptions();

    // Saving takes 100ms. After 50ms, add another draft.
    tick(50);
    testDrafts = [...testDrafts, { ...draft, uuid: 'c' }];
    drafts.next(testDrafts);

    // Let all timeouts etc complete
    flush();

    // The drafts should have been saved with an error object on it
    const error = expect.objectContaining({
      code: RegistrationDraftErrorCode.NoNetworkOrTimedOut,
    });
    expect(draftService.save).toHaveBeenCalledTimes(3);
    expect(vi.mocked(draftService.save).mock.calls).toEqual([
      [{ ...draft, uuid: 'a', error }],
      [{ ...draft, uuid: 'b', error }],
      [{ ...draft, uuid: 'c', error }],
    ]);

    // We should not try to upload any drafts
    expect(addUpdateDeleteRegService.add).toHaveBeenCalledTimes(0);

    discardPeriodicTasks();
  }));

  it('Handles errors while uploading registrations', fakeAsync(() => {
    vi.spyOn(loggerService, 'error');

    const error = new HttpErrorResponse({ status: HttpStatusCode.InternalServerError });
    addUpdateDeleteRegService.add.mockRejectedValue(error);

    // Start connected to internet and with one draft to upload
    connected.next(true);
    drafts.next([{ ...draft }]);

    // Start listening
    service.createSubscriptions();

    // Let all timeouts etc complete
    flush();

    // The draft should have been saved with an error object on it
    expect(draftService.save).toHaveBeenCalledWith({
      ...draft,
      error: {
        code: RegistrationDraftErrorCode.ServerError,
        message: expect.any(String),
        timestamp: expect.any(Number),
      },
    });

    // We should have logged the error
    expect(loggerService.error).toHaveBeenCalledTimes(1);

    discardPeriodicTasks();
  }));

  it('Removes network errors when we have a connection', fakeAsync(() => {
    // TODO: vitest-migration: Vitest does not have a direct equivalent for spy.calls.saveArgumentsByValue(). Please migrate this manually by cloning and storing the arguments in a local variable.
    draftService.save.calls.saveArgumentsByValue();

    // We start with not beeing connected, and with drafts that have a network error
    connected.next(false);
    drafts.next([
      { ...draft, uuid: 'a', error: { code: RegistrationDraftErrorCode.NoNetworkOrTimedOut } },
      { ...draft, uuid: 'b', error: { code: RegistrationDraftErrorCode.NoNetworkOrTimedOut } },
      // Some drafts without network error
      { ...draft, uuid: 'c', error: { code: RegistrationDraftErrorCode.ServerError } },
      { ...draft, uuid: 'd', syncStatus: SyncStatus.Draft },
    ]);

    // Start listening
    service.createSubscriptions();

    tick(50);

    // Expect no drafts to have been updated yet
    expect(draftService.save).toHaveBeenCalledTimes(0);

    // Then we get a connection - now drafts should be updated, network errors removed
    // so they can be retried
    connected.next(true);

    flush();

    // We expect that draftService.save have been called two times with each draft with network error, a and b
    expect(draftService.save).toHaveBeenCalledTimes(2);
    expect(vi.mocked(draftService.save).mock.calls).toEqual([[{ ...draft, uuid: 'a' }], [{ ...draft, uuid: 'b' }]]);

    discardPeriodicTasks();
  }));

  it('Remove network errors handles that drafts$ is updated', fakeAsync(() => {
    // Simulate save taking some time
    draftService.save.mockImplementation(() => {
      return new Promise((resolve) => {
        setTimeout(() => {
          resolve();
        }, 51);
      });
    });
    // TODO: vitest-migration: Vitest does not have a direct equivalent for spy.calls.saveArgumentsByValue(). Please migrate this manually by cloning and storing the arguments in a local variable.
    draftService.save.calls.saveArgumentsByValue();

    // We start with beeing connected, and with drafts that have network errors
    connected.next(true);
    drafts.next([
      { ...draft, uuid: 'a', error: { code: RegistrationDraftErrorCode.NoNetworkOrTimedOut } },
      { ...draft, uuid: 'b', error: { code: RegistrationDraftErrorCode.NoNetworkOrTimedOut } },
      // Some drafts without network error
      { ...draft, uuid: 'c', error: { code: RegistrationDraftErrorCode.ServerError } },
      { ...draft, uuid: 'd', syncStatus: SyncStatus.Draft },
    ]);

    // Start listening
    service.createSubscriptions();

    // Wait 50 ms
    tick(50);

    // service should have started saving the updated drafts without network errors
    expect(draftService.save).toHaveBeenCalledTimes(2);

    // Update drafts
    drafts.next([
      // The first draft has its error removed
      { ...draft, uuid: 'a' },
      { ...draft, uuid: 'b', error: { code: RegistrationDraftErrorCode.NoNetworkOrTimedOut } },
      // Some drafts without network error
      { ...draft, uuid: 'c', error: { code: RegistrationDraftErrorCode.ServerError } },
      { ...draft, uuid: 'd', syncStatus: SyncStatus.Draft },
    ]);

    tick(2);

    // Then one of the drafts has a danger sign added to it
    drafts.next([
      // The first draft has its error removed
      { ...draft, uuid: 'a' },
      { ...draft, uuid: 'b', error: { code: RegistrationDraftErrorCode.NoNetworkOrTimedOut } },
      // Some drafts without network error
      { ...draft, uuid: 'c', error: { code: RegistrationDraftErrorCode.ServerError } },
      // One of the drafts are updated with a danger sign
      {
        ...draft,
        uuid: 'd',
        syncStatus: SyncStatus.Draft,
        registration: {
          ...draft.registration,
          DangerObs: [{ DangerSignTID: 1 }],
        },
      },
    ]);

    flush();

    // We expect that draftService.save have been called two times with each draft with network error, a and b
    expect(draftService.save).toHaveBeenCalledTimes(2);
    expect(vi.mocked(draftService.save).mock.calls).toEqual([[{ ...draft, uuid: 'a' }], [{ ...draft, uuid: 'b' }]]);

    discardPeriodicTasks();
  }));

  it(
    'Uploads drafts once and deletes the draft after upload, ' + 'even if drafts$ changes while doing an upload',
    fakeAsync(() => {
      // Make addUpdateDeleteRegService.add return a registration after 500 ms
      const registration = {
        RegId: 123456,
        GeoHazardTID: 10,
        DtObsTime: 'Test',
      } as RegistrationViewModel;
      addUpdateDeleteRegService.add.mockImplementation(() => {
        return new Promise((resolve) => {
          setTimeout(() => resolve(registration), 500);
        });
      });

      // Make sure we are connected to internet
      connected.next(true);

      // Start listening
      service.createSubscriptions();

      // Send the first draft
      drafts.next([draft]);

      // Wait 100 ms
      tick(100);

      // After 100 ms, we expect addUpdateDeleteRegService.add to have been called,
      // but as the request has not been finished yet, the draft should not have been deleted
      expect(addUpdateDeleteRegService.add).toHaveBeenCalledTimes(1);

      // After 100 ms, we expect addUpdateDeleteRegService.add to have been called,
      // but as the request has not been finished yet, the draft should not have been deleted
      expect(addUpdateDeleteRegService.add).toHaveBeenCalledWith(draft);
      expect(draftService.delete).toHaveBeenCalledTimes(0);

      // Drafts is updated, we are editing another draft while the draft is being submitted
      drafts.next([draft, { ...draft, uuid: 'def', syncStatus: SyncStatus.Draft }]);

      flush();

      // Even though drafts$ updates, we should only upload the draft a single time
      expect(addUpdateDeleteRegService.add).toHaveBeenCalledTimes(1);

      // Even though drafts$ updates, we should only upload the draft a single time
      expect(addUpdateDeleteRegService.add).toHaveBeenCalledWith(draft);

      // Check that we try to delete the uploaded draft after a successful upload
      expect(draftService.delete).toHaveBeenCalledTimes(1);
      expect(draftService.delete).toHaveBeenCalledWith(draft.uuid);

      discardPeriodicTasks();
    })
  );

  it('Does not save draft with error when upload succeeds but draft delete fails', fakeAsync(() => {
    // Regression test for RO-3167: Previously the catch block wrapped both the upload AND the delete,
    // so a failed delete (e.g. Filesystem.rmdir error) would re-save the draft with an error
    // even though the observation was already submitted to the server.
    vi.spyOn(loggerService, 'error');

    const registration = { RegId: 123456, GeoHazardTID: 10, DtObsTime: 'Test' } as RegistrationViewModel;
    addUpdateDeleteRegService.add.mockResolvedValue(registration);

    // Simulate a filesystem error when trying to delete the local draft
    draftService.delete.mockRejectedValue(new Error('Filesystem.rmdir failed'));

    connected.next(true);
    drafts.next([draft]);

    service.createSubscriptions();
    flush();

    // The observation is on the server, so the draft must NOT be saved with an error code
    expect(draftService.save).not.toHaveBeenCalled();

    // The error should be logged so we can diagnose it
    expect(loggerService.error).toHaveBeenCalledTimes(1);

    discardPeriodicTasks();
  }));

  it('saves the draft with SyncStatus.Sync', async () => {
    draftService.save.mockResolvedValue();

    await service.markDraftAsReadyToSubmit(draft);

    expect(draftService.save).toHaveBeenCalledWith(expect.objectContaining({ syncStatus: SyncStatus.Sync }));
  });

  it('removes existing error from draft so it can be retried', async () => {
    draftService.save.mockResolvedValue();

    const draftWithError: RegistrationDraft = {
      ...draft,
      syncStatus: SyncStatus.Sync,
      error: { code: RegistrationDraftErrorCode.NoNetworkOrTimedOut, timestamp: 12345 },
    };

    await service.markDraftAsReadyToSubmit(draftWithError);

    const savedDraft = vi.mocked(draftService.save).mock.calls[0].args[0];
    expect(savedDraft.error).toBeUndefined();
    expect(savedDraft.syncStatus).toBe(SyncStatus.Sync);
  });

  it('resolves only after the save is complete', async () => {
    // Regression test for RO-3167: previously save() was called without await, so the method
    // returned before the save completed, creating a race condition.
    let saveResolved = false;
    draftService.save.mockImplementation(
      () =>
        new Promise<void>((resolve) =>
          setTimeout(() => {
            saveResolved = true;
            resolve();
          }, 50)
        )
    );

    await service.markDraftAsReadyToSubmit(draft);

    expect(saveResolved).toBe(true);
  });
});
