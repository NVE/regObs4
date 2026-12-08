import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { DatabaseService } from 'src/app/core/services/database/database.service';
import { provideFakeDatabase } from './fake-database';

describe('FakeDatabaseService', () => {
  let database: DatabaseService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideFakeDatabase()] });
    database = TestBed.inject(DatabaseService);
  });

  it('is ready at once', async () => {
    await expect(firstValueFrom(database.ready$)).resolves.toBeUndefined();
  });

  it('returns a stored value, and null for a missing key like Ionic Storage', async () => {
    await database.set('a', { name: 'Tromsø' });

    await expect(database.get('a')).resolves.toEqual({ name: 'Tromsø' });
    await expect(database.get('missing')).resolves.toBeNull();
  });

  it('stores a copy, so later changes to the object are not saved', async () => {
    const value = { name: 'Tromsø' };
    await database.set('a', value);
    value.name = 'Bodø';

    await expect(database.get('a')).resolves.toEqual({ name: 'Tromsø' });
  });

  it('lists, counts, removes and clears keys', async () => {
    await database.set('a', 1);
    await database.set('b', 2);
    await expect(database.keys()).resolves.toEqual(['a', 'b']);
    await expect(database.length()).resolves.toBe(2);

    await database.remove('a');
    await expect(database.keys()).resolves.toEqual(['b']);

    await database.clear();
    await expect(database.length()).resolves.toBe(0);
  });
});
