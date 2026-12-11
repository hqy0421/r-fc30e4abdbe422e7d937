import { node, setText, text } from "../core/dom.js";
import { takeGeometry } from "../measure/geometry.js";
import { coverageMarker } from "../measure/inspection.js";
import { findSheet } from "../model/catalog.js";
import { createStationLocator, updateLocator } from "./locators.js";
import { createPlate, updatePlate } from "./plates.js";

function stage(name, caption) {
  const label = text("span", caption, "stage-caption");
  const size = text("span", "", "stage-size");
  const host = node("div", { class: "stage-host", "data-lane": name });
  const projection = node("div", { class: "stage-projection" });
  const marker = node("div", { class: "coverage-marker", hidden: true, "aria-hidden": true }, [
    text("span", "", "coverage-marker-label")
  ]);
  host.append(projection);
  projection.append(marker);
  const element = node("section", { class: "stage", "data-stage": name }, [
    node("div", { class: "stage-bar" }, [label, size]),
    host
  ]);
  return { element, host, projection, marker, size, plate: null, sheet: null, name };
}

function project(station, settings, selection, selectedNote) {
  const sheet = findSheet(settings.sheet);
  if (station.sheet !== sheet.id) {
    station.sheet = sheet.id;
    station.plate = createPlate(sheet, station.name);
    station.projection.replaceChildren(station.plate.frame, station.marker);
  }
  station.projection.style.width = `${settings.width}px`;
  station.projection.style.setProperty("--zoom", settings.zoom / 100);
  updatePlate(station.plate, sheet, settings, selection, selectedNote);
  setText(station.size, `${settings.width} px · ${settings.zoom}%`);
  return station.plate.frame;
}

export class Bench {
  constructor() {
    this.main = stage("main", "测绘样张");
    this.comparison = stage("comparison", "并排校核副本");
    this.locator = createStationLocator();
    this.element = node("div", { class: "bench" }, [
      this.locator.element,
      this.main.element,
      this.comparison.element
    ]);
  }

  sync(workspace) {
    const { settings, selection, selectedNote } = workspace;
    const main = project(this.main, settings, selection, selectedNote);
    updateLocator(this.locator, workspace);
    this.comparison.element.hidden = !settings.parallel;
    this.element.classList.toggle("bench-paired", settings.parallel);
    if (settings.parallel) project(this.comparison, settings, selection, selectedNote);
    return main;
  }

  markCoverage(geometry) {
    const ranges = new Map();
    const main = coverageMarker(geometry);
    if (main) ranges.set("main", main);
    if (this.comparison.plate && !this.comparison.element.hidden) {
      const copy = coverageMarker(takeGeometry(this.comparison.plate.frame, this.comparison.host));
      if (copy) ranges.set("comparison", copy);
    }
    for (const lane of [this.main, this.comparison]) {
      const { marker } = lane;
      const label = marker.firstElementChild;
      const range = ranges.get(lane.name) ?? null;
      marker.hidden = !range;
      for (const [name, property] of [["x", "left"], ["y", "top"], ["width", "width"], ["height", "height"]]) {
        marker.style.setProperty(`--marker-${property}`, range ? `${range[name]}px` : "0px");
      }
      if (range) {
        marker.dataset.percentage = range.percentage;
        marker.dataset.width = range.width;
        marker.dataset.height = range.height;
      } else {
        delete marker.dataset.percentage;
        delete marker.dataset.width;
        delete marker.dataset.height;
      }
      label.textContent = range ? `遮住侧图 ${range.percentage}%` : "";
    }
  }

  locateNote() {
    const detail = this.main.plate?.note.element;
    detail?.focus({ preventScroll: true });
  }

  get stageHost() {
    return this.main.host;
  }
}
