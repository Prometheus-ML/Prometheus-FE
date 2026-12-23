import { DurableObject } from 'cloudflare:workers';
import { directory } from './directory.mjs';
export { default } from './directory.mjs';

export class PrometheusStore extends DurableObject {
  directory() {
    return directory(this.ctx.storage.sql);
  }
}
