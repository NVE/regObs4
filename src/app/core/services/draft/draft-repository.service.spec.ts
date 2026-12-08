import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, firstValueFrom, of } from 'rxjs';
import { AppMode, GeoHazard } from 'src/app/modules/common-core/models';
import {
  AttachmentUploadEditModel,
  RegistrationTid,
  SyncStatus,
} from 'src/app/modules/common-registration/registration.models';
import { NewAttachmentService } from 'src/app/modules/common-registration/registration.services';
import {
  GeneralObservationEditModel,
  RegistrationEditModel,
  RegistrationViewModel,
} from 'src/app/modules/common-regobs-api';
import { provideFakeDatabase } from 'src/testing/fake-database';
import { injectMock, provideMock } from 'src/testing/provide-mock';
import { provideTestLogger } from 'src/testing/test-logging';
import { DatabaseService } from '../database/database.service';
import { UserSetting } from '../../models/user-settings.model';
import { UserSettingService } from '../user-setting/user-setting.service';
import { RegistrationDraft } from './draft-model';
import { DraftRepositoryService } from './draft-repository.service';

// Lar databasekall og omlasting av drafts$ bli ferdige
const settle = () => new Promise<void>((resolve) => setTimeout(resolve));

describe('DraftRepositoryService', () => {
  let database: DatabaseService;
  let appMode$: BehaviorSubject<AppMode>;
  let userSetting$: BehaviorSubject<Partial<UserSetting>>;
  let service: DraftRepositoryService;

  beforeEach(() => {
    appMode$ = new BehaviorSubject(AppMode.Test);
    userSetting$ = new BehaviorSubject<Partial<UserSetting>>({ preferCompleteSnowObservations: false });

    TestBed.configureTestingModule({
      providers: [
        provideTestLogger(),
        provideFakeDatabase(),
        provideMock(NewAttachmentService, {
          removeAttachments: vi.fn(async () => undefined),
          getAttachments: vi.fn(() => of([])),
        }),
        provideMock(UserSettingService, {
          appMode$,
          userSetting$: userSetting$ as BehaviorSubject<UserSetting>,
        }),
      ],
    });
    database = TestBed.inject(DatabaseService);
    service = TestBed.inject(DraftRepositoryService);
  });

  // create() gir en InitDraft uten DtObsTime, men save() godtar den
  async function createDraft(geoHazard: GeoHazard) {
    return (await service.create(geoHazard)) as RegistrationDraft;
  }

  it('create() returns an empty draft', async () => {
    const draft = await service.create(GeoHazard.Ice);

    expect(draft.uuid.length).toBeGreaterThan(0);
    expect(draft.syncStatus).toBe(SyncStatus.Draft);
    expect(draft.simpleMode).toBe(false);
    expect(draft.registration).toEqual({ GeoHazardTID: GeoHazard.Ice });
    expect(draft.lastSavedTime).toBeUndefined();
  });

  it('create() uses simple mode for snow drafts unless the user prefers complete snow observations', async () => {
    await expect(service.create(GeoHazard.Snow)).resolves.toMatchObject({ simpleMode: true });
    await expect(service.create(GeoHazard.Ice)).resolves.toMatchObject({ simpleMode: false });
    await expect(service.create(GeoHazard.Soil)).resolves.toMatchObject({ simpleMode: false });
    await expect(service.create(GeoHazard.Water)).resolves.toMatchObject({ simpleMode: false });

    userSetting$.next({ preferCompleteSnowObservations: true });

    await expect(service.create(GeoHazard.Snow)).resolves.toMatchObject({ simpleMode: false });
  });

  it('load() reads drafts stored before simpleMode was added', async () => {
    const uuid = 'DRAFT_WITHOUT_SIMPLE_MODE';
    await database.set(`drafts.TEST.${uuid}`, {
      UUID: uuid,
      syncStatus: SyncStatus.Draft,
      lastSavedTime: 0,
      registration: {
        GeoHazardTID: GeoHazard.Snow,
        DtObsTime: null,
        ObsLocation: { Latitude: 0, Longitude: 0 },
        Attachments: [],
      },
    });

    const loadedDraft = await service.load(uuid);

    expect(loadedDraft.simpleMode).toBeUndefined();
  });

  it('save() stores a draft', async () => {
    const draft = await createDraft(GeoHazard.Snow);
    const registration: RegistrationEditModel = {
      ...draft.registration,
      DtObsTime: '2022-02-13 08:00',
      SnowSurfaceObservation: { Comment: 'comment', SnowDepth: 3.5 },
    };

    await service.save({ ...draft, registration });

    const savedDraft = await database.get<RegistrationDraft>(`drafts.TEST.${draft.uuid}`);
    expect(savedDraft).toEqual({
      uuid: draft.uuid,
      syncStatus: SyncStatus.Draft,
      simpleMode: true,
      registration: {
        GeoHazardTID: GeoHazard.Snow,
        DtObsTime: '2022-02-13 08:00',
        SnowSurfaceObservation: { Comment: 'comment', SnowDepth: 3.5 },
      },
      lastSavedTime: expect.any(Number),
    });
    expect(savedDraft.lastSavedTime).toBeLessThanOrEqual(Date.now());
  });

  it('save() stores new drafts under separate keys', async () => {
    const draft = await createDraft(GeoHazard.Snow);
    await service.save(draft);
    const draft2 = await createDraft(GeoHazard.Snow);
    await service.save(draft2);

    await expect(database.keys()).resolves.toEqual([`drafts.TEST.${draft.uuid}`, `drafts.TEST.${draft2.uuid}`]);
  });

  it('load() returns the changed draft after save(), and leaves other drafts alone', async () => {
    const irrelevantDraft1 = await createDraft(GeoHazard.Snow);
    await service.save(irrelevantDraft1);
    const draft = await createDraft(GeoHazard.Ice);
    draft.registration.GeneralObservation = { Comment: 'v.1' };
    await service.save(draft);
    const irrelevantDraft2 = await createDraft(GeoHazard.Soil);
    await service.save(irrelevantDraft2);

    const savedDraft = await service.load(draft.uuid);

    expect(savedDraft.registration.GeneralObservation).toEqual({ Comment: 'v.1' });
    await expect(service.load(irrelevantDraft1.uuid)).resolves.toEqual({
      ...irrelevantDraft1,
      lastSavedTime: expect.any(Number),
    });
    await expect(service.load(irrelevantDraft2.uuid)).resolves.toEqual({
      ...irrelevantDraft2,
      lastSavedTime: expect.any(Number),
    });
  });

  it('drafts$ has the latest version after each save()', async () => {
    const draft = await createDraft(GeoHazard.Ice);
    draft.registration.GeneralObservation = { Comment: 'v.1' };
    await service.save(draft);

    const drafts = await firstValueFrom(service.drafts$);
    expect(drafts.length).toBe(1);
    expect(drafts[0].uuid).toEqual(draft.uuid);
    expect(drafts[0].registration.GeneralObservation).toEqual({ Comment: 'v.1' });

    drafts[0].registration.GeneralObservation = { Comment: 'v.2' };
    await service.save(drafts[0]);
    await settle();

    const drafts2 = await firstValueFrom(service.drafts$);
    expect(drafts2.length).toBe(1);
    expect(drafts2[0].uuid).toEqual(draft.uuid);
    expect(drafts2[0].registration.GeneralObservation).toEqual({ Comment: 'v.2' });
  });

  it('drafts$ emits once for the start state and once per save()', async () => {
    const draft = await createDraft(GeoHazard.Ice);
    draft.registration.GeneralObservation = { Comment: 'v.1' };
    const emitted: RegistrationDraft[][] = [];
    const threeEmitted = new Promise<void>((resolve) => {
      service.drafts$.subscribe((drafts) => {
        emitted.push(drafts);
        if (emitted.length === 3) resolve();
      });
    });

    await service.save(draft);
    draft.registration.GeneralObservation = { Comment: 'v.2' };
    await service.save(draft);
    await threeEmitted;

    expect(emitted[0]).toEqual([]);
    expect(emitted[1].map((d) => d.registration.GeneralObservation)).toEqual([{ Comment: 'v.1' }]);
    expect(emitted[2].map((d) => d.registration.GeneralObservation)).toEqual([{ Comment: 'v.2' }]);
  });

  it('delete() removes the draft and its attachments', async () => {
    const draft = await createDraft(GeoHazard.Ice);
    await service.save(draft);

    await service.delete(draft.uuid);
    await settle();

    await expect(firstValueFrom(service.drafts$)).resolves.toEqual([]);
    await expect(database.keys()).resolves.toEqual([]);
    await expect(service.load(draft.uuid)).resolves.toBeNull();
    expect(injectMock(NewAttachmentService).removeAttachments).toHaveBeenCalledExactlyOnceWith(draft.uuid);
  });

  it('delete() removes the draft from the database even if attachment cleanup fails', async () => {
    // Regresjonstest: tidligere stoppet en feil i removeAttachments() slettingen fra databasen,
    // så kladden ble liggende med syncStatus Sync og ble sendt inn på nytt ved neste oppstart.
    const draft = await createDraft(GeoHazard.Ice);
    await service.save(draft);
    injectMock(NewAttachmentService).removeAttachments.mockRejectedValue(new Error('Filesystem.rmdir failed'));

    await expect(service.delete(draft.uuid)).resolves.toBeUndefined();
    await settle();

    await expect(database.keys()).resolves.toEqual([]);
    await expect(firstValueFrom(service.drafts$)).resolves.toEqual([]);
  });

  it('keeps drafts from different app modes apart', async () => {
    const draft1inTest = await createDraft(GeoHazard.Ice);
    await service.save(draft1inTest);
    const draft2inTest = await createDraft(GeoHazard.Ice);
    await service.save(draft2inTest);

    appMode$.next(AppMode.Demo);
    await settle();

    await expect(firstValueFrom(service.drafts$)).resolves.toEqual([]);
    const draft1inDemo = await createDraft(GeoHazard.Ice);
    await service.save(draft1inDemo);
    await expect(service.load(draft1inTest.uuid)).resolves.toBeNull();
    // Alle kladder ligger i databasen, uansett app-modus
    await expect(database.keys()).resolves.toEqual([
      `drafts.TEST.${draft1inTest.uuid}`,
      `drafts.TEST.${draft2inTest.uuid}`,
      `drafts.DEMO.${draft1inDemo.uuid}`,
    ]);

    appMode$.next(AppMode.Test);
    await settle();

    await expect(firstValueFrom(service.drafts$)).resolves.toHaveLength(2);
    await expect(service.load(draft1inTest.uuid)).resolves.toEqual({
      ...draft1inTest,
      lastSavedTime: expect.any(Number),
    });
    await expect(service.load(draft2inTest.uuid)).resolves.toEqual({
      ...draft2inTest,
      lastSavedTime: expect.any(Number),
    });
    await expect(service.load(draft1inDemo.uuid)).resolves.toBeNull();
  });

  it('getDraft$() emits only once the draft exists, and completes when it is deleted', async () => {
    let draft: RegistrationDraft = { ...(await createDraft(GeoHazard.Ice)), uuid: 'test' };
    const emitted: RegistrationDraft[] = [];
    let completed = false;
    const sub = service.getDraft$('test').subscribe({
      next: (d) => emitted.push(d),
      complete: () => (completed = true),
    });
    await settle();

    await service.save(draft);
    await settle();
    const firstVersion = { ...draft, lastSavedTime: expect.any(Number) };
    draft = { ...draft, regId: 123 };
    await service.save(draft);
    await settle();
    const secondVersion = { ...draft, lastSavedTime: expect.any(Number) };

    expect(emitted).toEqual([firstVersion, secondVersion]);

    await service.delete('test');
    await settle();

    expect(emitted).toHaveLength(2);
    expect(completed).toBe(true);
    expect(sub.closed).toBe(true);
  });

  it('saveAsDraft() stores a copy of a sent registration under its ExternalReferenceId', async () => {
    const viewModel = {
      RegId: 42,
      ExternalReferenceId: 'externalReferenceId',
      DtObsTime: 'obsTime',
      GeoHazardTID: GeoHazard.Ice,
      GeneralObservation: { Comment: 'comment', GeoHazardTID: GeoHazard.Ice },
    } as RegistrationViewModel;

    await service.saveAsDraft(viewModel);

    await expect(database.keys()).resolves.toEqual(['drafts.TEST.externalReferenceId']);
    const draft = await service.load('externalReferenceId');
    expect(draft.regId).toEqual(42);
    expect(draft.registration.GeneralObservation).toEqual({ Comment: 'comment', GeoHazardTID: GeoHazard.Ice });
  });

  it('copyDraftAndSave() stores a copy with a new uuid and no regId', async () => {
    const draft: RegistrationDraft = {
      uuid: 'original-uuid',
      regId: 123456,
      simpleMode: false,
      syncStatus: SyncStatus.Draft,
      registration: {
        DtObsTime: 'obsTime',
        GeoHazardTID: GeoHazard.Ice,
        GeneralObservation: { Comment: 'comment', GeoHazardTID: GeoHazard.Ice },
      },
    };

    const newUuid = await service.copyDraftAndSave(draft);

    await expect(database.keys()).resolves.toEqual([`drafts.TEST.${newUuid}`]);
    const newDraft = await service.load(newUuid);
    expect(newDraft.regId).toBeUndefined();
    expect(newDraft.registration.GeneralObservation).toEqual({ Comment: 'comment', GeoHazardTID: GeoHazard.Ice });
    // Kopien deler ikke objekter med originalen
    (newDraft.registration.GeneralObservation as GeneralObservationEditModel).Comment = 'Test';
    expect((draft.registration.GeneralObservation as GeneralObservationEditModel).Comment).toBe('comment');
  });

  it('hasAttachments() finds both new and already uploaded attachments', async () => {
    const attachments: AttachmentUploadEditModel[] = [
      { id: '1', type: 'Attachment', AttachmentId: 1, RegistrationTID: RegistrationTid.SnowSurfaceObservation },
    ];
    const initDraft = await createDraft(GeoHazard.Snow);
    const draft: RegistrationDraft = {
      ...initDraft,
      registration: {
        ...initDraft.registration,
        DtObsTime: '2022-02-13 08:00',
        SnowSurfaceObservation: { Comment: 'comment', SnowDepth: 3.5 },
      },
    };
    const getAttachments = injectMock(NewAttachmentService).getAttachments;

    await expect(service.hasAttachments(draft, RegistrationTid.SnowSurfaceObservation)).resolves.toBe(false);

    getAttachments.mockReturnValue(of(attachments));
    await expect(service.hasAttachments(draft, RegistrationTid.SnowSurfaceObservation)).resolves.toBe(true);

    getAttachments.mockReturnValue(of([]));
    await expect(service.hasAttachments(draft, RegistrationTid.SnowSurfaceObservation)).resolves.toBe(false);

    draft.registration.Attachments = [{ RegistrationTID: RegistrationTid.SnowSurfaceObservation }];
    await expect(service.hasAttachments(draft, RegistrationTid.SnowSurfaceObservation)).resolves.toBe(true);
  });
});
