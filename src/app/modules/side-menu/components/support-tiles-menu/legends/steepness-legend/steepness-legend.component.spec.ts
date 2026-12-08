import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalController } from '@ionic/angular';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { SupportTile } from 'src/app/core/models/support-tile.model';
import { UserSettingService } from 'src/app/core/services/user-setting/user-setting.service';
import { provideMock } from 'src/testing/provide-mock';
import { SteepnessLegendComponent } from './steepness-legend.component';

const steepnessTile = (outletsEnabled: boolean) =>
  ({ name: 'steepness', subTile: { name: 'steepness-outlet', enabled: outletsEnabled } }) as SupportTile;

describe('SteepnessLegendComponent', () => {
  let fixture: ComponentFixture<SteepnessLegendComponent>;

  async function render(supportTiles: SupportTile[]) {
    TestBed.configureTestingModule({
      imports: [SteepnessLegendComponent],
      providers: [
        provideTranslateService(),
        // setObservableTimeout fullfører før den forsinkede verdien sendes, så kilden kan ikke fullføre (som of() gjør)
        provideMock(UserSettingService, { supportTilesWithSubTiles$: new BehaviorSubject(supportTiles) }),
        provideMock(ModalController),
      ],
    });
    fixture = TestBed.createComponent(SteepnessLegendComponent);
    await fixture.whenStable();
    // Komponenten sender support tiles videre i en setTimeout (setObservableTimeout)
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  it('shows the outlet legend and hides 27-30 degrees when outlets are enabled', async () => {
    await render([steepnessTile(true)]);

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('SUPPORT_MAP.STEEPNESS_OUTLET_LEGEND_TEXT_1');
    expect(text).not.toContain('SUPPORT_MAP.STEEPNESS_OFFLINE_DISCLAMER');
    expect(text).not.toContain('27-30');
  });

  it('shows the offline disclaimer and 27-30 degrees when outlets are disabled', async () => {
    await render([steepnessTile(false)]);

    const text = fixture.nativeElement.textContent;
    expect(text).not.toContain('SUPPORT_MAP.STEEPNESS_OUTLET_LEGEND_TEXT_1');
    expect(text).toContain('SUPPORT_MAP.STEEPNESS_OFFLINE_DISCLAMER');
    expect(text).toContain('27-30');
  });
});
