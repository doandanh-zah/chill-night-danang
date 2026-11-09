import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Voice } from '../src/voice.js';

function fixture() {
  const streams = [];
  const track = () => ({ kind: 'audio', enabled: true, readyState: 'live', stop() { this.readyState = 'ended'; }, addEventListener() {} });
  const makeStream = () => { const t = track(), s = { getTracks: () => [t], getAudioTracks: () => [t] }; streams.push(s); return s; };
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const secure = Object.getOwnPropertyDescriptor(globalThis, 'isSecureContext');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: {
    getUserMedia: async () => makeStream(), addEventListener() {}, removeEventListener() {},
  } } });
  Object.defineProperty(globalThis, 'isSecureContext', { configurable: true, value: true });
  const ctx = { createMediaStreamSource: () => ({ connect() {}, disconnect() {} }),
    createAnalyser: () => ({ fftSize: 512, disconnect() {} }) };
  const voice = new Voice({ ctx }, new EventEmitter(), 'test-me');
  return { voice, ctx, streams, makeStream, close() {
    voice.close(); if (original) Object.defineProperty(globalThis, 'navigator', original); else delete globalThis.navigator;
    if (secure) Object.defineProperty(globalThis, 'isSecureContext', secure); else delete globalThis.isSecureContext;
  } };
}

test('failed Web Audio setup preserves the working input and stops new capture', async () => {
  const f = fixture();
  try {
    assert(await f.voice.enableMic()); const old = f.voice.stream;
    f.ctx.createAnalyser = () => { throw new Error('fixture closed audio context'); };
    assert.equal(await f.voice.setInputDevice('new-device'), false);
    assert.equal(f.voice.stream, old);
    assert.equal(old.getAudioTracks()[0].readyState, 'live');
    assert.equal(f.streams[1].getAudioTracks()[0].readyState, 'ended');
    assert.equal(f.voice.pendingStreams.size, 0);
  } finally { f.close(); }
});

test('close stops pending capture while sender replacement has not settled', async () => {
  const f = fixture();
  try {
    assert(await f.voice.enableMic()); let complete;
    f.voice.remotes.set('other', { call: { peerConnection: { getSenders: () => [{ track: { kind: 'audio' }, replaceTrack: () => new Promise((r) => { complete = r; }) }] }, close() {} } });
    const pending = f.voice.setInputDevice('new-device');
    await new Promise((r) => setImmediate(r)); assert.equal(typeof complete, 'function');
    f.voice.close();
    assert(f.streams.every((s) => s.getAudioTracks()[0].readyState === 'ended'));
    complete(); assert.equal(await pending, false);
    assert.equal(f.voice.pendingStreams.size, 0); assert.equal(f.voice.remotes.size, 0);
  } finally { f.close(); }
});

test('foreground guard stays silent in background and preserves explicit mute on resume', async () => {
  const f = fixture();
  try {
    assert.equal(f.voice.foreground, true); assert(await f.voice.enableMic());
    const track = f.voice.stream.getAudioTracks()[0];
    f.voice.setForeground(false); assert.equal(track.enabled, false); assert.equal(f.voice.sample(), 0);
    f.voice.setMuted(false); assert.equal(track.enabled, false);
    f.voice.setForeground(true); assert.equal(track.enabled, true);
    f.voice.setMuted(true); f.voice.setForeground(false); f.voice.setForeground(true); assert.equal(track.enabled, false);
    f.voice.setMuted(false); assert.equal(track.enabled, true);
  } finally { f.close(); }
});

test('background does not request capture and invalidates a permission result even after resume', async () => {
  const f = fixture();
  try {
    f.voice.setForeground(false); assert.equal(await f.voice.enableMic(), false); assert.equal(f.streams.length, 0);
    f.voice.setForeground(true); let complete;
    navigator.mediaDevices.getUserMedia = () => new Promise((r) => { complete = r; });
    const pending = f.voice.enableMic(); f.voice.setForeground(false); f.voice.setForeground(true);
    const late = f.makeStream(); complete(late);
    assert.equal(await pending, false); assert.equal(late.getAudioTracks()[0].readyState, 'ended');
    assert.equal(f.voice.stream, null); assert.equal(f.voice.pendingStreams.size, 0);
  } finally { f.close(); }
});

test('mute and background also silence pending sender replacement captures', async () => {
  const f = fixture();
  try {
    assert(await f.voice.enableMic()); const old = f.voice.stream; let complete;
    f.voice.remotes.set('other', { call: { peerConnection: { getSenders: () => [{ track: { kind: 'audio' }, replaceTrack: () => new Promise((r) => { complete = r; }) }] }, close() {} } });
    const pending = f.voice.setInputDevice('new-device'); await new Promise((r) => setImmediate(r));
    const replacement = f.streams[1].getAudioTracks()[0]; assert.equal(replacement.enabled, true);
    f.voice.setMuted(true); assert.equal(replacement.enabled, false);
    f.voice.setForeground(false); assert.equal(replacement.readyState, 'ended'); assert.equal(old.getAudioTracks()[0].enabled, false);
    assert.equal(f.voice.sample(), 0); f.voice.setForeground(true); complete();
    assert.equal(await pending, false); assert.equal(f.voice.stream, old); assert.equal(old.getAudioTracks()[0].enabled, false);
    f.voice.setMuted(false); assert.equal(old.getAudioTracks()[0].enabled, true);
  } finally { f.close(); }
});
