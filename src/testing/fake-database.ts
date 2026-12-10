import { Provider } from '@angular/core';
import { Observable, of } from 'rxjs';
import { DatabaseService } from 'src/app/core/services/database/database.service';

/**
 * Nøkkel-verdi-database i minnet med samme API som DatabaseService.
 * Lagrer kopier, slik at endringer på et objekt etter set() ikke havner i databasen.
 */
export class FakeDatabaseService implements Pick<DatabaseService, keyof DatabaseService> {
  readonly store = new Map<string, unknown>();
  readonly ready$: Observable<void> = of(undefined);

  async set(key: string, value: unknown): Promise<void> {
    this.store.set(key, structuredClone(value));
  }

  async get<T>(key: string): Promise<T> {
    // Ionic Storage gir null for nøkler som mangler
    return this.store.has(key) ? structuredClone(this.store.get(key) as T) : null;
  }

  async remove(key: string): Promise<void> {
    this.store.delete(key);
  }

  async clear(): Promise<void> {
    this.store.clear();
  }

  async length(): Promise<number> {
    return this.store.size;
  }

  async keys(): Promise<string[]> {
    return [...this.store.keys()];
  }
}

export function provideFakeDatabase(): Provider {
  return { provide: DatabaseService, useClass: FakeDatabaseService };
}
