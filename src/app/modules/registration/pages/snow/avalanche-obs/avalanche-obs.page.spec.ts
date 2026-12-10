import { AppMode, GeoHazard } from 'src/app/modules/common-core/models';
import { of } from 'rxjs';
import { UserSettingService } from 'src/app/core/services/user-setting/user-setting.service';
import { AvalancheObsPage } from './avalanche-obs.page';
import 'leaflet.markercluster';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ModalController } from '@ionic/angular';
import { provideTranslateService } from '@ngx-translate/core';
import { provideMock } from 'src/testing/provide-mock';
import { BasePageService } from '../../base-page-service';
import { SyncStatus } from 'src/app/modules/common-registration/registration.models';

describe('AvalancheObsPage', () => {
  let component: AvalancheObsPage;
  const getIncident = () => {
    if (component.draft?.registration.Incident != null) {
      return component.draft.registration.Incident;
    }
    throw new Error('No incident available');
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTranslateService(),
        provideMock(BasePageService),
        provideMock(ModalController),
        provideMock(UserSettingService, { appMode$: of(AppMode.Prod) }),
      ],
    });
    const fixture = TestBed.createComponent(AvalancheObsPage);
    component = fixture.componentInstance;

    component.draft = {
      registration: {
        DtObsTime: new Date(2020, 0, 1).toISOString(),
        GeoHazardTID: GeoHazard.Snow,
        Incident: {},
        AvalancheObs: {
          DtAvalancheTime: new Date(2020, 0, 1).toISOString(),
        },
      },
      uuid: 'test',
      syncStatus: SyncStatus.Draft,
      simpleMode: false,
    };
  });
  it('empty incident is valid', () => {
    expect(component.isValid()).toBe(true);
  });

  it('Number of casualties is given without number involved, is valid', () => {
    getIncident().CasualtiesNum = 7;
    expect(component.isValid()).toBe(true);
  });

  it('Number of dead is given without number casualties or involved, is valid', () => {
    getIncident().DeadNum = 7;
    expect(component.isValid()).toBe(true);
  });

  it('Number of casualties higher than number involved, is not valid', () => {
    getIncident().InvolvedNum = 5;
    getIncident().CasualtiesNum = 7;
    expect(component.isValid()).toBe(false);
  });

  it('Number of dead higher than number of casualties, is not valid', () => {
    getIncident().InvolvedNum = 6;
    getIncident().CasualtiesNum = 4;
    getIncident().DeadNum = 5;
    expect(component.isValid()).toBe(false);
  });

  it('Number of dead higher than number of involved without casualties, is not valid', () => {
    getIncident().InvolvedNum = 6;
    getIncident().DeadNum = 7;
    expect(component.isValid()).toBe(false);
  });

  it('Number of harmed is higher than number of involved, is not valid', () => {
    getIncident().InvolvedNum = 6;
    getIncident().CasualtiesNum = 3;
    getIncident().HarmedNum = 7;
    expect(component.isValid()).toBe(false);
  });

  it('Number of harmed and dead is higher than number of casualties, is not valid', () => {
    getIncident().InvolvedNum = 6;
    getIncident().CasualtiesNum = 4;
    getIncident().DeadNum = 3;
    getIncident().HarmedNum = 3;
    expect(component.isValid()).toBe(false);
  });

  it('Number of harmed and dead is higher than number of involved without casualties specified, is not valid', () => {
    getIncident().InvolvedNum = 6;
    getIncident().DeadNum = 4;
    getIncident().HarmedNum = 3;
    expect(component.isValid()).toBe(false);
  });

  it('Number of harmed and dead is higher than number of casualties without involved specified, is not valid', () => {
    getIncident().CasualtiesNum = 4;
    getIncident().DeadNum = 3;
    getIncident().HarmedNum = 3;
    expect(component.isValid()).toBe(false);
  });

  it('Number of harmed and dead without casualties and involved, is valid', () => {
    getIncident().DeadNum = 3;
    getIncident().HarmedNum = 3;
    expect(component.isValid()).toBe(true);
  });

  it('Form is valid', () => {
    getIncident().InvolvedNum = 6;
    getIncident().CasualtiesNum = 5;
    getIncident().DeadNum = 3;
    getIncident().HarmedNum = 2;
    expect(component.isValid()).toBe(true);
  });
});
