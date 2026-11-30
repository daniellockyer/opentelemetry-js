/*
 * Copyright The OpenTelemetry Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SpanContext, TraceState } from '@opentelemetry/api';

const HEX_BYTES: string[] = [];
for (let i = 0; i < 256; i++) {
  HEX_BYTES.push((i < 16 ? '0' : '') + i.toString(16));
}

function wordToHex(w: number): string {
  return (
    HEX_BYTES[w >>> 24] +
    HEX_BYTES[(w >>> 16) & 0xff] +
    HEX_BYTES[(w >>> 8) & 0xff] +
    HEX_BYTES[w & 0xff]
  );
}

// Random words are taken from a pool refilled in one call, which is much
// cheaper per word than `Math.random()`.
const POOL = new Uint32Array(2048);
let poolIndex = POOL.length;
function randomWord(): number {
  if (poolIndex === POOL.length) {
    globalThis.crypto.getRandomValues(POOL);
    poolIndex = 0;
  }
  return POOL[poolIndex++];
}

/**
 * A span context whose random IDs are kept as 32-bit words and only turned
 * into hex strings when read. Always valid: an all-zero ID is never produced.
 */
export class LazySpanContext implements SpanContext {
  traceFlags = 0;
  traceState?: TraceState = undefined;
  isRemote?: boolean = undefined;

  // trace ID words, unused once _traceId is set from a parent's string
  private _t0 = 0;
  private _t1 = 0;
  private _t2 = 0;
  private _t3 = 0;
  private _s0: number;
  private _s1: number;
  private _traceId: string | undefined = undefined;
  private _spanId: string | undefined = undefined;

  private constructor() {
    this._s0 = randomWord();
    this._s1 = randomWord();
    if ((this._s0 | this._s1) === 0) this._s1 = 1;
  }

  /** A new root span context with a new trace ID. */
  static root(): LazySpanContext {
    const c = new LazySpanContext();
    c._t0 = randomWord();
    c._t1 = randomWord();
    c._t2 = randomWord();
    c._t3 = randomWord();
    if ((c._t0 | c._t1 | c._t2 | c._t3) === 0) c._t3 = 1;
    return c;
  }

  /** A child of a lazy parent, sharing its trace ID without hex encoding. */
  static child(parent: LazySpanContext): LazySpanContext {
    const c = new LazySpanContext();
    c._t0 = parent._t0;
    c._t1 = parent._t1;
    c._t2 = parent._t2;
    c._t3 = parent._t3;
    c._traceId = parent._traceId;
    return c;
  }

  /** A child of a parent with a hex trace ID (for example a remote parent). */
  static withTraceId(traceId: string): LazySpanContext {
    const c = new LazySpanContext();
    c._traceId = traceId;
    return c;
  }

  /** The trace ID if it is already a string, without encoding it. */
  peekTraceId(): string | undefined {
    return this._traceId;
  }

  get traceId(): string {
    if (this._traceId === undefined) {
      this._traceId =
        wordToHex(this._t0) +
        wordToHex(this._t1) +
        wordToHex(this._t2) +
        wordToHex(this._t3);
    }
    return this._traceId;
  }

  set traceId(value: string) {
    this._traceId = value;
  }

  get spanId(): string {
    if (this._spanId === undefined) {
      this._spanId = wordToHex(this._s0) + wordToHex(this._s1);
    }
    return this._spanId;
  }

  set spanId(value: string) {
    this._spanId = value;
  }

  toJSON(): SpanContext {
    const json: SpanContext = {
      traceId: this.traceId,
      spanId: this.spanId,
      traceFlags: this.traceFlags,
    };
    if (this.traceState !== undefined) json.traceState = this.traceState;
    if (this.isRemote !== undefined) json.isRemote = this.isRemote;
    return json;
  }
}
