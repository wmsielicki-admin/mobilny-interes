import * as migration_20261212_192405_initial from './20261212_192405_initial';
import * as migration_20261212_200613_add_automotive_industry from './20261212_200613_add_automotive_industry';

export const migrations = [
  {
    up: migration_20261212_192405_initial.up,
    down: migration_20261212_192405_initial.down,
    name: '20261212_192405_initial',
  },
  {
    up: migration_20261212_200613_add_automotive_industry.up,
    down: migration_20261212_200613_add_automotive_industry.down,
    name: '20261212_200613_add_automotive_industry'
  },
];
