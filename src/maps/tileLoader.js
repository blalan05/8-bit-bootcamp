/**
 * TileLoader - Loads every tile of the active map.
 * Maps are small (6x5 tiles) and the camera can pan anywhere, so the whole map stays loaded.
 * Load order: bottom-left to top-right (increasing Z, then X).
 */

import { parseMaps } from './mapParser.js';
import { MapTile, describeMapObject } from './mapTile.js';
import { buildGroundLighting, clearGroundLighting, createMapSkirt, disposeMapSkirt } from './mapLighting.js';
import { getManifestDefault } from '../art/assetLoader.js';

export class TileLoader {
  /**
   * @param {Object} mapsConfig - Raw maps.json content (or parsed result)
   * @param {import('three').Object3D} parent - Scene or container to add tiles to
   */
  constructor(mapsConfig, parent) {
    this.parent = parent;

    const parsed = mapsConfig.maps ? parseMaps(mapsConfig) : null;
    this.parsedMaps = parsed?.maps ?? (mapsConfig.parsedMaps ?? new Map());
    this.tileSize = parsed?.tileSize ?? mapsConfig.tileSize ?? 10;

    /** @type {Map<string, MapTile>} Loaded tiles keyed by "tileX,tileZ" */
    this.loadedTiles = new Map();
    /** @type {string} Current map name */
    this.currentMapName = null;
    this.skirt = null;
  }

  /**
   * Set the active map, replacing any tiles from the previous one.
   * @param {string} mapName
   */
  setMap(mapName) {
    if (mapName !== this.currentMapName) this.clear();
    this.currentMapName = mapName;

    const parsedMap = this.getParsedMap();
    if (!parsedMap) return;
    if (!this.skirt) {
      buildGroundLighting(parsedMap, {
        groundId: getManifestDefault('ground'),
        describe: obj => describeMapObject(obj, parsedMap.tileSize)
      });
      this.skirt = createMapSkirt(parsedMap);
      this.parent.add(this.skirt);
    }
    for (let tileZ = 0; tileZ < parsedMap.tilesZ; tileZ++) {
      for (let tileX = 0; tileX < parsedMap.tilesX; tileX++) {
        this.loadTile(tileX, tileZ, parsedMap);
      }
    }
  }

  /**
   * Get parsed map config.
   * @param {string} [mapName]
   * @returns {import('./mapParser.js').ParsedMap | null}
   */
  getParsedMap(mapName = this.currentMapName) {
    return this.parsedMaps.get(mapName) ?? null;
  }

  /**
   * Load a tile if not already loaded.
   * @param {number} tileX
   * @param {number} tileZ
   * @param {import('./mapParser.js').ParsedMap} parsedMap
   */
  loadTile(tileX, tileZ, parsedMap) {
    const key = `${tileX},${tileZ}`;
    if (this.loadedTiles.has(key)) return;

    const objects = parsedMap.tiles[key] ?? [];
    const tile = new MapTile(parsedMap, tileX, tileZ, objects);
    this.loadedTiles.set(key, tile);
    this.parent.add(tile);
  }

  /** Remove and dispose every loaded tile. */
  clear() {
    for (const tile of this.loadedTiles.values()) {
      this.parent.remove(tile);
      tile.dispose();
    }
    this.loadedTiles.clear();
    if (this.skirt) {
      this.parent.remove(this.skirt);
      disposeMapSkirt(this.skirt);
      this.skirt = null;
    }
    clearGroundLighting();
  }
}
