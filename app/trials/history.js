import { round } from "../core/numbers.js";
import { coveredRange, edgeContact } from "../measure/inspection.js";

const readLimit = 18;
const runLimit = 12;
const positionLimit = 12;

function takeExtent(reading) {
  const { geometry, delivery } = reading;
  const frame = geometry.regions.get("frame").visual;
  const annotations = geometry.regions.get("annotations").visual;
  return {
    cause: reading.cause,
    frame: round(frame.width),
    annotation: round(annotations.height),
    entries: delivery.size,
    changes: reading.changes.map(change => change.name),
    at: Date.now()
  };
}

function takePosition(reading) {
  const { geometry } = reading;
  const frame = geometry.regions.get("frame");
  const drawing = geometry.regions.get("drawing");
  const side = geometry.regions.get("side");
  if (!frame || !drawing) return null;
  const scale = frame.offset.width ? frame.visual.width / frame.offset.width : 1;
  const covered = side ? coveredRange(drawing.visual, side.visual) : null;
  return {
    x: round(drawing.local.x / scale),
    y: round(drawing.local.y / scale),
    width: round(drawing.visual.width / scale),
    height: round(drawing.visual.height / scale),
    frameWidth: round(frame.offset.width ?? frame.visual.width),
    frameHeight: round(frame.offset.height ?? frame.visual.height),
    coverage: covered
      ? {
          width: round(covered.width / scale),
          height: round(covered.height / scale),
          percentage: covered.percentage
        }
      : null,
    contact: edgeContact(drawing.visual, side?.visual),
    at: Date.now()
  };
}

export class TrialHistory {
  constructor() {
    this.readings = [];
    this.runs = [];
    this.positions = [];
    this.lastPosition = null;
    this.readSequence = 0;
    this.positionSequence = 0;
  }

  appendReading(reading, label = null) {
    const sample = takeExtent(reading);
    const position = takePosition(reading);
    const previous = this.lastPosition;
    const last = this.readings[0];
    const moved = position && previous &&
      (position.x !== previous.x || position.y !== previous.y);
    const resized = sample.changes.length > 0;
    if (!label && !moved && !resized && last?.frame === sample.frame &&
        last?.annotation === sample.annotation) {
      this.lastPosition = position ?? previous;
      return;
    }
    if (!last || resized) {
      this.readings.unshift({ ...sample, id: ++this.readSequence });
      this.readings.length = Math.min(this.readings.length, readLimit);
    }

    if (position && (moved || label)) {
      const from = previous ?? position;
      this.positions.unshift({
        id: ++this.positionSequence,
        label: label ?? "版面重排",
        from: { x: from.x, y: from.y },
        to: { x: position.x, y: position.y },
        width: position.width,
        height: position.height,
        frameWidth: position.frameWidth,
        frameHeight: position.frameHeight,
        coverage: position.coverage,
        contact: position.contact,
        at: position.at
      });
      this.positions.length = Math.min(this.positions.length, positionLimit);
    }
    this.lastPosition = position ?? previous;
  }

  store(result) {
    this.runs.unshift(result);
    this.runs.length = Math.min(this.runs.length, runLimit);
  }

  clear() {
    this.readings.length = 0;
    this.runs.length = 0;
    this.positions.length = 0;
    this.lastPosition = null;
  }
}
