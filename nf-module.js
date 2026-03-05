import { config } from '@nfjs/core';
import { getLogger, addGlobalLoggerInterceptor } from '@nfjs/logger';
import { OtelManager } from './src/manager.js';
import { setOtelInternal } from './src/runtime.js';

const meta = {
  require: {
    after: ['@nfjs/logger']
  }
};

async function init() {
  const moduleConfig = config?.['@nfjs/otel'] || {};
  const logger = getLogger('otel');

  const instance = new OtelManager({
    config: moduleConfig,
    logger
  });
  await instance.init();
  setOtelInternal(instance);

  addGlobalLoggerInterceptor({
    name: 'otel-trace-context',
    beforeWrite(logEvent) {
      return {
        meta: {
          ...logEvent.meta,
          ...instance.getActiveTraceMeta()
        }
      };
    }
  });
}

export {
  meta,
  init
};
