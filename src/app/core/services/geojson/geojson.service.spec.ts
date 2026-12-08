import { TestBed } from '@angular/core/testing';
import { FeatureCollection } from 'geojson';
import { LoggingService } from 'src/app/modules/shared/services/logging/logging.service';
import { provideFakeDatabase } from 'src/testing/fake-database';
import { provideTestLogger } from 'src/testing/test-logging';
import { DatabaseService } from '../database/database.service';
import { GeoJSONItem } from './geojson-item.model';
import { GeoJSONService } from './geojson.service';

const geojson: FeatureCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [10.0, 60.0] },
      properties: { name: 'Test Point' },
    },
  ],
};

const item: GeoJSONItem = {
  id: 'test-id-1',
  name: 'Test GeoJSON',
  date: Date.UTC(2026, 0, 1),
};

describe('GeoJSONService', () => {
  let service: GeoJSONService;
  let database: DatabaseService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideFakeDatabase(), provideTestLogger()] });
    database = TestBed.inject(DatabaseService);
    service = TestBed.inject(GeoJSONService);
  });

  async function init() {
    vi.useFakeTimers();
    // Effekten som lagrer metadata kjører først uten å lagre, fordi tjenesten ikke er initialisert ennå
    TestBed.tick();
    await service.init();
    // init() markerer tjenesten som initialisert i en setTimeout
    await vi.advanceTimersByTimeAsync(0);
  }

  describe('init', () => {
    it('loads metadata from the database', async () => {
      await database.set('geojson-metadata', [item]);

      await init();

      expect(service.metadata()).toEqual([item]);
    });

    it('starts with empty metadata if none is stored', async () => {
      await init();

      expect(service.metadata()).toEqual([]);
    });
  });

  describe('save', () => {
    beforeEach(async () => {
      await init();
    });

    it('stores the geojson and adds the item to metadata', async () => {
      await service.save(item, geojson);

      await expect(database.get(`geojson:${item.id}`)).resolves.toEqual(geojson);
      expect(service.metadata()).toEqual([item]);
    });

    it('stores the updated metadata', async () => {
      await service.save(item, geojson);
      TestBed.tick();

      await expect(database.get('geojson-metadata')).resolves.toEqual([item]);
    });

    it('emits the changed metadata item', async () => {
      const emitted: GeoJSONItem[] = [];
      service.changedMetadataItem$.subscribe((metadata) => emitted.push(metadata));

      await service.save(item, geojson);

      expect(emitted).toEqual([item]);
    });

    it('logs and rethrows when the database write fails', async () => {
      const error = new Error('Save failed');
      vi.spyOn(database, 'set').mockRejectedValue(error);
      const errorSpy = vi.spyOn(TestBed.inject(LoggingService), 'error');

      await expect(service.save(item, geojson)).rejects.toBe(error);
      expect(errorSpy).toHaveBeenCalledWith(error, 'GeoJSON', 'Could not save', expect.anything());
    });
  });

  describe('get', () => {
    it('returns the stored geojson by id', async () => {
      await database.set(`geojson:${item.id}`, geojson);

      await expect(service.get(item.id)).resolves.toEqual(geojson);
    });
  });

  describe('remove', () => {
    beforeEach(async () => {
      await init();
      await service.save(item, geojson);
    });

    it('removes the geojson and the item from metadata', async () => {
      await service.remove(item.id);

      await expect(database.get(`geojson:${item.id}`)).resolves.toBeNull();
      expect(service.metadata()).toEqual([]);
    });

    it('emits the removed id', async () => {
      const emitted: string[] = [];
      service.removedMetadataItemId$.subscribe((id) => emitted.push(id));

      await service.remove(item.id);

      expect(emitted).toEqual([item.id]);
    });

    it('stores the updated metadata', async () => {
      await service.remove(item.id);
      TestBed.tick();

      await expect(database.get('geojson-metadata')).resolves.toEqual([]);
    });
  });

  describe('updateMetadata', () => {
    it('replaces an item with the same id and emits it', async () => {
      await init();
      await service.save(item, geojson);
      const emitted: GeoJSONItem[] = [];
      service.changedMetadataItem$.subscribe((metadata) => emitted.push(metadata));
      const renamed = { ...item, name: 'Nytt navn' };

      service.updateMetadata(renamed);

      expect(service.metadata()).toEqual([renamed]);
      expect(emitted).toEqual([renamed]);
    });
  });
});
