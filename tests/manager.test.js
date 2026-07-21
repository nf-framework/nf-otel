import assert from 'node:assert/strict';
import test from 'node:test';
import { SpanStatusCode } from '@opentelemetry/api';
import { OtelManager } from '../src/manager.js';

function createManager() {
  return new OtelManager({
    config: {},
    logger: { log() {} }
  });
}

function createSpan() {
  return {
    ended: 0,
    exceptions: [],
    statuses: [],
    end() {
      this.ended += 1;
    },
    recordException(error) {
      this.exceptions.push(error);
    },
    setStatus(status) {
      this.statuses.push(status);
    }
  };
}

function createTracer(span) {
  return {
    startActiveSpan(name, options, parentContext, handler) {
      assert.equal(name, 'test.operation');
      assert.deepEqual(options.attributes, { component: 'test' });
      assert.ok(parentContext);
      return handler(span);
    }
  };
}

test('withSpan возвращает результат callback-а и завершает span один раз', async () => {
  const manager = createManager();
  const span = createSpan();

  const result = await manager.withSpan('test.operation', {
    tracer: createTracer(span),
    attributes: { component: 'test' }
  }, async (activeSpan) => {
    assert.equal(activeSpan, span);
    return { ok: true };
  });

  assert.deepEqual(result, { ok: true });
  assert.equal(span.ended, 1);
  assert.deepEqual(span.exceptions, []);
  assert.deepEqual(span.statuses, []);
});

test('withSpan записывает исключение, завершает span и повторно выбрасывает ошибку', async () => {
  const manager = createManager();
  const span = createSpan();
  const expectedError = new Error('operation failed');

  await assert.rejects(
    manager.withSpan('test.operation', {
      tracer: createTracer(span),
      attributes: { component: 'test' }
    }, async () => {
      throw expectedError;
    }),
    expectedError
  );

  assert.equal(span.ended, 1);
  assert.deepEqual(span.exceptions, [expectedError]);
  assert.deepEqual(span.statuses, [{
    code: SpanStatusCode.ERROR,
    message: 'operation failed'
  }]);
});
