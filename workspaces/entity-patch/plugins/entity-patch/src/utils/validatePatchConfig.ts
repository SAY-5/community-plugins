/*
 * Copyright 2026 The Backstage Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import { PatchDefinition } from '../components/DefaultPatchesLayout/types';

/**
 * Validates the entityPatch config block at startup.
 * Throws a descriptive Error if the configuration is invalid so that
 * misconfigured patches surface as boot-time errors rather than silent
 * runtime failures.
 */
export function validatePatchConfig(patches: unknown[]): void {
  const ids = new Set<string>();

  patches.forEach((patch, index) => {
    const p = patch as Partial<PatchDefinition>;
    const loc = `entityPatch.patches[${index}]`;

    if (!p.name || typeof p.name !== 'string') {
      throw new Error(
        `entity-patch config error: ${loc} is missing a required non-empty 'name' field.`,
      );
    }

    if (ids.has(p.name)) {
      throw new Error(
        `entity-patch config error: duplicate patch name '${p.name}' found at ${loc}. Each patch must have a unique name.`,
      );
    }
    ids.add(p.name);

    if (!Array.isArray(p.sections) || p.sections.length === 0) {
      throw new Error(
        `entity-patch config error: patch '${p.name}' at ${loc} must have at least one section.`,
      );
    }

    p.sections.forEach((section, sIdx) => {
      const sLoc = `${loc}.sections[${sIdx}]`;
      if (!section || typeof section !== 'object') {
        throw new Error(
          `entity-patch config error: ${sLoc} in patch '${p.name}' is not a valid section object.`,
        );
      }
      if (section.properties !== undefined && typeof section.properties !== 'object') {
        throw new Error(
          `entity-patch config error: ${sLoc}.properties in patch '${p.name}' must be an object.`,
        );
      }
    });
  });
}
