import { TestBed } from '@angular/core/testing';
import { AlertController } from '@ionic/angular';
import { provideTranslateService } from '@ngx-translate/core';
import moment from 'moment';
import { provideMock } from 'src/testing/provide-mock';
import { UserSettingService } from '../user-setting/user-setting.service';
import { PopupInfoService } from './popup-info.service';

describe('PopupInfoService', () => {
  let service: PopupInfoService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideMock(UserSettingService), provideMock(AlertController), provideTranslateService()],
    });
    service = TestBed.inject(PopupInfoService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('checkLastTimestamp should return true when null', () => {
    const result = service.checkLastTimestamp(0, null, true);
    expect(result).toBe(true);
  });

  it('checkLastTimestamp should return true when undefined', () => {
    const result = service.checkLastTimestamp(0, undefined, true);
    expect(result).toBe(true);
  });

  it('checkLastTimestamp should return true when limit is 0', () => {
    const result = service.checkLastTimestamp(0, moment().unix(), true);
    expect(result).toBe(true);
  });

  it('checkLastTimestamp should return false when limit is 1000ms', () => {
    const result = service.checkLastTimestamp(1000, moment().unix(), true);
    expect(result).toBe(false);
  });
});
