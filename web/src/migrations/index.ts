import * as migration_20261212_201801_initial from './20261212_201801_initial';
import * as migration_20261212_215810_s3_storage from './20261212_215810_s3_storage';

export const migrations = [
  {
    up: migration_20261212_201801_initial.up,
    down: migration_20261212_201801_initial.down,
    name: '20261212_201801_initial',
  },
  {
    up: migration_20261212_215810_s3_storage.up,
    down: migration_20261212_215810_s3_storage.down,
    name: '20261212_215810_s3_storage'
  },
];
