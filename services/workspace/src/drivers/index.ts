import { config } from '../config.js';
import { DockerDriver, dockerAvailable } from './docker.js';
import { LocalDriver } from './local.js';
import type { Driver } from './types.js';

let driver: Driver | undefined;

export async function getDriver(): Promise<Driver> {
  if (driver) return driver;
  if (config.driver === 'docker') driver = new DockerDriver();
  else if (config.driver === 'local') driver = new LocalDriver();
  else driver = (await dockerAvailable()) ? new DockerDriver() : new LocalDriver();
  if (driver.name === 'local') {
    console.warn('[workspace] Using the LOCAL driver: commands run on the host without isolation. Development only.');
  }
  return driver;
}

export type { Driver } from './types.js';
