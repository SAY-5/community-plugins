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
import { cloneDeep, set } from 'lodash';
import { Entity, stringifyEntityRef } from '@backstage/catalog-model';
import {
  CatalogProcessor,
  CatalogProcessorCache,
} from '@backstage/plugin-catalog-node';
import {
  AuthService,
  DiscoveryService,
  LoggerService,
} from '@backstage/backend-plugin-api';
import { Config } from '@backstage/config';
import {
  evaluateFilterPredicate,
  FilterPredicate,
} from '@backstage/filter-predicates';
import { durationToMilliseconds, HumanDuration } from '@backstage/types';
import fetch from 'node-fetch';

/** Raw stored patch data: patchName → { fieldName → value } */
type PatchDataMap = Record<string, Record<string, unknown>>;

interface CachedPatchData {
  data: PatchDataMap;
  cachedAt: number;
}

interface PatchConfig {
  name: string;
  filter?: FilterPredicate;
  /** Reverse mapping: fieldName → entity dot-path */
  mapping: Record<string, string>;
}

export interface EntityPatchProcessorOptions {
  logger: LoggerService;
  discovery: DiscoveryService;
  auth: AuthService;
  config: Config;
  /**
   * How long to cache patch data per entity before re-fetching from the API.
   * Defaults to 30 minutes. Set to `{ seconds: 0 }` to disable caching.
   */
  cacheTTL?: HumanDuration;
}

/**
 * A CatalogProcessor that applies saved entity-patch form data back onto
 * entities during catalog ingestion.
 *
 * For each entity, the processor:
 * 1. Reads patch configs from `entityPatch.patches` that match the entity via FilterPredicate
 * 2. Fetches raw saved patch data from the entity-patch API (with caching)
 * 3. Applies stored field values onto the entity via `lodash.set` using the mapping
 *
 * @public
 */
export class EntityPatchProcessor implements CatalogProcessor {
  private readonly logger: LoggerService;
  private readonly discovery: DiscoveryService;
  private readonly auth: AuthService;
  private readonly config: Config;
  private readonly cacheTTLMs: number;
  private readonly patchConfigs: PatchConfig[];

  constructor(options: EntityPatchProcessorOptions) {
    this.logger = options.logger;
    this.discovery = options.discovery;
    this.auth = options.auth;
    this.config = options.config;
    this.cacheTTLMs = durationToMilliseconds(
      options.cacheTTL ?? { minutes: 30 },
    );
    this.patchConfigs = this.readPatchConfigs();
  }

  static fromConfig(
    config: Config,
    options: Omit<EntityPatchProcessorOptions, 'config'>,
  ): EntityPatchProcessor {
    const processorConfig = config.getOptionalConfig('entityPatch.processor');
    return new EntityPatchProcessor({
      ...options,
      config,
      cacheTTL:
        options.cacheTTL ??
        processorConfig?.getOptional<HumanDuration>('cacheTTL'),
    });
  }

  getProcessorName(): string {
    return 'EntityPatchProcessor';
  }

  /**
   * Reads patch configs from `entityPatch.patches`. Only patches with a
   * `mapping` block are eligible for application.
   */
  private readPatchConfigs(): PatchConfig[] {
    const patches =
      this.config.getOptionalConfigArray('entityPatch.patches') ?? [];
    return patches
      .filter(p => p.has('mapping'))
      .map(p => ({
        name: p.getString('name'),
        filter: p.has('filter')
          ? (p.get('filter') as FilterPredicate)
          : undefined,
        mapping: p.getOptional<Record<string, string>>('mapping') ?? {},
      }));
  }

  /**
   * Fetches raw stored patch data for an entity from the entity-patch API.
   * Returns `null` on 404 (no data saved yet) or network errors.
   */
  private async fetchPatchData(entity: Entity): Promise<PatchDataMap | null> {
    const { kind, metadata } = entity;
    const namespace = metadata.namespace ?? 'default';
    const { name } = metadata;
    const entityRef = stringifyEntityRef(entity);

    try {
      const { token } = await this.auth.getPluginRequestToken({
        onBehalfOf: await this.auth.getOwnServiceCredentials(),
        targetPluginId: 'entity-patch',
      });

      const baseUrl = await this.discovery.getBaseUrl('entity-patch');
      const url = `${baseUrl}/values/${encodeURIComponent(namespace)}/${encodeURIComponent(kind)}/${encodeURIComponent(name)}`;

      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.status === 404) {
        this.logger.debug('No patch data found for entity', { entityRef });
        return null;
      }

      if (!response.ok) {
        this.logger.warn(
          `Failed to fetch patch data for ${entityRef}: HTTP ${response.status}`,
        );
        return null;
      }

      return (await response.json()) as PatchDataMap;
    } catch (err) {
      this.logger.debug(
        `Could not reach entity-patch API for ${entityRef}: ${err}`,
      );
      return null;
    }
  }

  /**
   * Returns patch data from cache if fresh, otherwise fetches and caches.
   */
  private async getCachedPatchData(
    entity: Entity,
    cache: CatalogProcessorCache,
  ): Promise<PatchDataMap | null> {
    const cacheKey = stringifyEntityRef(entity);
    const cached = (await cache.get(cacheKey)) as CachedPatchData | null;

    if (cached && Date.now() - cached.cachedAt < this.cacheTTLMs) {
      this.logger.debug('Using cached patch data', { entityRef: cacheKey });
      return cached.data;
    }

    const fresh = await this.fetchPatchData(entity);
    if (fresh !== null) {
      await cache.set(cacheKey, {
        data: fresh,
        cachedAt: Date.now(),
      } as any);
    }
    return fresh;
  }

  async preProcessEntity(
    entity: Entity,
    _location: any,
    _emit: any,
    _originLocation: any,
    cache: CatalogProcessorCache,
  ): Promise<Entity> {
    const matchingPatches = this.patchConfigs.filter(
      p => !p.filter || evaluateFilterPredicate(p.filter, entity),
    );

    if (matchingPatches.length === 0) {
      return entity;
    }

    const patchData = await this.getCachedPatchData(entity, cache);
    if (!patchData) {
      return entity;
    }

    const result = cloneDeep(entity);

    for (const { name: patchName, mapping } of matchingPatches) {
      const savedValues = patchData[patchName];
      if (!savedValues) continue;

      for (const [fieldName, value] of Object.entries(savedValues)) {
        const entityPath = mapping[fieldName];
        if (!entityPath) continue;
        set(result, entityPath, value);
      }
    }

    this.logger.debug('Applied patch data to entity', {
      entityRef: stringifyEntityRef(entity),
    });

    return result;
  }
}
