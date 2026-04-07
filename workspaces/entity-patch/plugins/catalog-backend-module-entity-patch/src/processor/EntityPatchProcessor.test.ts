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
import { EntityPatchProcessor } from './EntityPatchProcessor';
import { mockServices } from '@backstage/backend-test-utils';
import { JsonObject } from '@backstage/types';
import { Entity } from '@backstage/catalog-model';

jest.mock('node-fetch');
const nodeFetch = require('node-fetch');

const mockComponentEntity: Entity = {
  apiVersion: 'backstage.io/v1alpha1',
  kind: 'Component',
  metadata: {
    name: 'payments-api',
    namespace: 'default',
    description: 'old description',
  },
  spec: { type: 'service', lifecycle: 'experimental' },
};

const componentConfig = {
  entityPatch: {
    patches: [
      {
        name: 'component-metadata',
        filter: { kind: 'component' },
        mapping: {
          description: 'metadata.description',
          lifecycle: 'spec.lifecycle',
        },
        sections: [{ title: 'Info', properties: {} }],
      },
    ],
  },
};

const mockCache = {
  get: jest.fn().mockResolvedValue(undefined),
  set: jest.fn().mockResolvedValue(undefined),
};

function makeProcessor(
  configData: JsonObject = componentConfig as unknown as JsonObject,
) {
  return EntityPatchProcessor.fromConfig(
    mockServices.rootConfig({ data: configData }),
    {
      logger: mockServices.logger.mock(),
      discovery: mockServices.discovery(),
      auth: mockServices.auth(),
    },
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockCache.get.mockResolvedValue(undefined);
});

describe('EntityPatchProcessor', () => {
  describe('getProcessorName', () => {
    it('returns correct name', () => {
      expect(makeProcessor().getProcessorName()).toBe('EntityPatchProcessor');
    });
  });

  describe('preProcessEntity', () => {
    it('returns entity unchanged when no patches match the entity kind', async () => {
      const groupOnlyConfig: JsonObject = {
        entityPatch: {
          patches: [
            {
              name: 'group-only',
              filter: { kind: 'group' },
              mapping: { description: 'metadata.description' },
              sections: [],
            },
          ],
        } as unknown as JsonObject,
      };
      const processor = makeProcessor(groupOnlyConfig);

      const result = await processor.preProcessEntity(
        mockComponentEntity,
        {} as any,
        () => {},
        {} as any,
        mockCache as any,
      );

      expect(result).toEqual(mockComponentEntity);
      expect(nodeFetch).not.toHaveBeenCalled();
    });

    it('applies saved patch data to entity using the mapping', async () => {
      nodeFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          'component-metadata': {
            description: 'new description from patch',
            lifecycle: 'production',
          },
        }),
      });

      const processor = makeProcessor();
      const result = await processor.preProcessEntity(
        mockComponentEntity,
        {} as any,
        () => {},
        {} as any,
        mockCache as any,
      );

      expect(result.metadata.description).toBe('new description from patch');
      expect((result.spec as any).lifecycle).toBe('production');
      // original entity is not mutated
      expect(mockComponentEntity.metadata.description).toBe('old description');
    });

    it('uses cache on second call and does not hit the API again', async () => {
      const cachedData = {
        data: {
          'component-metadata': { description: 'cached description' },
        },
        cachedAt: Date.now(),
      };
      mockCache.get.mockResolvedValue(cachedData);

      const processor = makeProcessor();
      const result = await processor.preProcessEntity(
        mockComponentEntity,
        {} as any,
        () => {},
        {} as any,
        mockCache as any,
      );

      expect(result.metadata.description).toBe('cached description');
      expect(nodeFetch).not.toHaveBeenCalled();
    });

    it('re-fetches when cache entry is expired', async () => {
      const staleData = {
        data: {
          'component-metadata': { description: 'stale' },
        },
        cachedAt: Date.now() - 60 * 60 * 1000, // 1 hour ago — beyond 30 min TTL
      };
      mockCache.get.mockResolvedValue(staleData);

      nodeFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          'component-metadata': { description: 'refreshed' },
        }),
      });

      const processor = makeProcessor();
      const result = await processor.preProcessEntity(
        mockComponentEntity,
        {} as any,
        () => {},
        {} as any,
        mockCache as any,
      );

      expect(result.metadata.description).toBe('refreshed');
      expect(nodeFetch).toHaveBeenCalledTimes(1);
      expect(mockCache.set).toHaveBeenCalledTimes(1);
    });

    it('returns entity unchanged on API 404 (no patch data saved)', async () => {
      nodeFetch.mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => ({}),
      });

      const processor = makeProcessor();
      const result = await processor.preProcessEntity(
        mockComponentEntity,
        {} as any,
        () => {},
        {} as any,
        mockCache as any,
      );

      expect(result).toEqual(mockComponentEntity);
    });

    it('returns entity unchanged on network error', async () => {
      nodeFetch.mockRejectedValue(new Error('ECONNREFUSED'));

      const processor = makeProcessor();
      const result = await processor.preProcessEntity(
        mockComponentEntity,
        {} as any,
        () => {},
        {} as any,
        mockCache as any,
      );

      expect(result).toEqual(mockComponentEntity);
    });

    it('skips fields where fieldName has no mapping entry', async () => {
      nodeFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          'component-metadata': {
            description: 'patched',
            unmappedField: 'should be ignored',
          },
        }),
      });

      const processor = makeProcessor();
      const result = await processor.preProcessEntity(
        mockComponentEntity,
        {} as any,
        () => {},
        {} as any,
        mockCache as any,
      );

      expect(result.metadata.description).toBe('patched');
      expect((result.metadata as any).unmappedField).toBeUndefined();
    });
  });
});
