import { createStreetEvents, DEFAULT_ANCHORS, eventPose, eventCues, STREET_BUDGET } from './events.js';
import { createStreetView } from './view.js';
import { streetText } from './content.js';
export { STREET_VERSION, STREET_BUDGET, DEFAULT_ANCHORS } from './events.js';
export { VONGS, NIGHT1_STRINGS, CONTENT_VERSION, subtitlePages } from './content.js';

export function createVietnamStreetLife({ scene, seed, isHost = false, anchors = DEFAULT_ANCHORS, heightAt, audio, onEvent, onCaption = () => {}, quality = 'low', reducedMotion = false, language = () => 'vi', includeStreetFurniture = false, previewActors = false }) {
  const director = createStreetEvents({ seed, isHost, anchors, onEvent });
  const view = createStreetView({ scene, anchors, heightAt, quality, reducedMotion, includeStreetFurniture, previewActors });
  let seenEvent = null, lastAge = null, cueIndex = -1, audioHandles = [], disposed = false, captionOwned = false, captionLanguage = language(), restoredEvent = false;
  const clearPresentation = () => {
    audioHandles.forEach(h => h?.stop()); audioHandles = [];
    if (captionOwned) onCaption(null);
    captionOwned = false;
  };
  const api = {
    spawn(context) { clearPresentation(); seenEvent = null; lastAge = null; cueIndex = -1; restoredEvent = false; return director.spawn(context); },
    update(context) {
      if (disposed) return;
      director.update(context);
      const event = director.active, { now, listener, showActive, chaseActive, captionsBusy } = context;
      const quiet = showActive || chaseActive || captionsBusy || !['prologue', 'seek', 'dawn'].includes(context.stage);
      view.update(quiet ? null : event, now, listener);
      if (!event || quiet) { clearPresentation(); lastAge = null; cueIndex = -1; return; }
      const pose = eventPose(event, now), near = listener && Math.hypot(pose.x - listener.x, pose.z - listener.z) <= STREET_BUDGET.audibleRadius;
      const newEvent = seenEvent !== event.id;
      if (newEvent) { clearPresentation(); seenEvent = event.id; lastAge = pose.age; cueIndex = -1; }
      if (!near) { audioHandles.forEach(h => h?.stop()); audioHandles = []; }
      audioHandles.forEach(h => h?.setPosition(pose.x, (heightAt?.(pose.x, pose.z) || 0) + 1.3, pose.z));
      const cues = eventCues(event), i = near ? cues.findIndex(c => pose.age >= c.at && pose.age < c.at + c.duration) : -1;
      const lang = language();
      const cueChanged = i !== cueIndex;
      if (cueChanged || lang !== captionLanguage) {
        if (i >= 0) {
          const cue = cues[i];
          onCaption({ key: cue.key, text: streetText(cue.key, lang), position: [pose.x, pose.z], until: event.at + cue.at + cue.duration, eventId: event.id }); captionOwned = true;
          // Late join / entering hearing range shows the current caption but never replays old audio.
          const crossedCue = lastAge !== null && lastAge < cue.at && pose.age >= cue.at;
          const freshStart = newEvent && !restoredEvent && cue.at === 0 && pose.age < .3;
          if (cueChanged && cue.sound && pose.age - cue.at < .3 && (crossedCue || freshStart) && audio) {
            audioHandles = audioHandles.filter(h => !h?.ended);
            if (audioHandles.length < STREET_BUDGET.maxAudioVoices) audioHandles.push(audio.streetCue(cue.sound, { pos: [pose.x, (heightAt?.(pose.x, pose.z) || 0) + 1.3, pose.z] }));
          }
        } else if (captionOwned) { onCaption(null); captionOwned = false; }
        cueIndex = i; captionLanguage = lang;
      }
      lastAge = pose.age; restoredEvent = false;
    },
    snapshot: () => director.snapshot(),
    restore(s) {
      const previous = director.active?.id, ok = director.restore(s);
      // Frequent game snapshots must not truncate a currently sounding call.
      if (ok && previous !== director.active?.id) { clearPresentation(); seenEvent = null; restoredEvent = true; }
      return ok;
    },
    applyEvent(e) {
      const accepted = director.applyEvent(e);
      // A newly delivered authoritative start gets a short WAN grace window;
      // snapshot repair remains silent even inside that same window.
      if (accepted && e.kind === 'start') restoredEvent = false;
      return accepted;
    },
    dispose() { if (disposed) return; disposed = true; clearPresentation(); director.dispose(); view.dispose(); },
    get root() { return view.root; },
  };
  return api;
}
