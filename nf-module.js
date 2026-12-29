import { config } from '@nfjs/core';
import { getLogger, addGlobalLoggerInterceptor } from '@nfjs/logger';
import { OtelManager } from './src/manager.js';
import { setOtelInternal } from './src/runtime.js';

/**
 * @typedef {import('./src/models/config.js').OtelConfig} OtelConfig
 * @typedef {import('./src/models/config.js').OtelLogEvent} OtelLogEvent
 * @typedef {import('./src/models/config.js').OtelLogEventPatch} OtelLogEventPatch
 * @typedef {import('./src/models/config.js').OtelLogger} OtelLogger
 * @typedef {import('./src/models/config.js').OtelLoggerInterceptor} OtelLoggerInterceptor
 * @typedef {import('./src/models/config.js').OtelModuleMeta} OtelModuleMeta
 */

/**
 * Указывает NFJS загрузить логгер до модуля трассировки.
 *
 * `init()` получает логгер модуля и регистрирует глобальный интерцептор журналирования.
 *
 * @type {OtelModuleMeta}
 */
const meta = {
  require: {
    after: ['@nfjs/logger']
  }
};

/**
 * Запускает общий менеджер трассировки и связывает журнал NFJS с активными span.
 *
 * После регистрации провайдера становятся доступны функции пакета. Интерцептор
 * добавляет `trace_id`, `span_id` и `trace_flags` к журналируемому событию, если есть активный span.
 *
 * @returns {Promise<void>} Завершается после готовности tracing API.
 */
async function init() {
  /** @type {OtelConfig} */
  const moduleConfig = config?.['@nfjs/otel'] || {};
  /** @type {OtelLogger} */
  const logger = getLogger('otel');

  const instance = new OtelManager({
    config: moduleConfig,
    logger
  });
  await instance.init();
  setOtelInternal(instance);

  /** @type {OtelLoggerInterceptor} */
  const traceContextInterceptor = {
    name: 'otel-trace-context',
    /**
     * Добавляет metadata активного span-а, сохраняя исходные поля события.
     *
     * @param {OtelLogEvent} logEvent Исходное журнальное событие.
     * @returns {OtelLogEventPatch} Частичное обновление события.
     */
    beforeWrite(logEvent) {
      return {
        meta: {
          ...logEvent.meta,
          ...instance.getActiveTraceMeta()
        }
      };
    }
  };
  addGlobalLoggerInterceptor(traceContextInterceptor);
}

export {
  meta,
  init
};
