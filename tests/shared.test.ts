import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_MODELS,
  ProviderFactory,
  Storage,
  StorageManager,
  getOptionsHTML,
  getOptionsStyles,
} from '../packages/shared/src/index';
import {
  DEFAULT_SETTINGS,
  REQUIRES_API_KEY,
  REQUIRES_MODEL_SELECTION,
} from '../packages/shared/src/providers/models';
import type {
  AISettings,
  ProviderConfig,
} from '../packages/shared/src/providers/types';

function createChromeStorageStub() {
  const syncStore: Record<string, unknown> = {};
  const localStore: Record<string, unknown> = {};

  return {
    syncStore,
    localStore,
    chrome: {
      storage: {
        sync: {
          get: vi.fn(
            (keys: string[], cb: (data: Record<string, unknown>) => void) => {
              const out: Record<string, unknown> = {};
              for (const key of keys) {
                if (key in syncStore) out[key] = syncStore[key];
              }
              cb(out);
            },
          ),
          set: vi.fn((items: Record<string, unknown>, cb?: () => void) => {
            Object.assign(syncStore, items);
            cb?.();
          }),
        },
        local: {
          get: vi.fn(async (key: string) => {
            return key in localStore ? { [key]: localStore[key] } : {};
          }),
          set: vi.fn(async (items: Record<string, unknown>) => {
            Object.assign(localStore, items);
          }),
        },
      },
    },
  };
}

describe('@hyperlink-experiments/shared', () => {
  let stub: ReturnType<typeof createChromeStorageStub>;

  beforeEach(() => {
    stub = createChromeStorageStub();
    vi.stubGlobal('chrome', stub.chrome);
  });

  it('defines default models and provider requirements consistently', () => {
    expect(DEFAULT_MODELS.openai.length).toBeGreaterThan(0);
    expect(DEFAULT_MODELS.anthropic.length).toBeGreaterThan(0);
    expect(DEFAULT_MODELS.google.length).toBeGreaterThan(0);
    expect(DEFAULT_MODELS.chrome).toEqual(['chrome-built-in']);
    expect(REQUIRES_API_KEY.chrome).toBe(false);
    expect(REQUIRES_MODEL_SELECTION.chrome).toBe(false);
    expect(REQUIRES_API_KEY.openai).toBe(true);
    expect(DEFAULT_SETTINGS).toEqual({ activeProviderId: null, providers: {} });
  });

  it('StorageManager reads defaults, persists settings, and resolves active provider', async () => {
    const manager = new StorageManager('aiSettings');

    expect(await manager.getSettings()).toEqual(DEFAULT_SETTINGS);
    expect(await manager.getActiveProvider()).toBeNull();

    const provider: ProviderConfig = {
      id: 'openai-1',
      name: 'My OpenAI',
      type: 'openai',
      apiKey: 'sk-test',
      model: 'gpt-5',
      enabled: true,
    };
    const settings: AISettings = {
      activeProviderId: 'openai-1',
      providers: { 'openai-1': provider },
    };

    await manager.saveSettings(settings);

    expect(await manager.getSettings()).toEqual(settings);
    expect(await manager.getActiveProvider()).toEqual(provider);
  });

  it('StorageManager returns null when activeProviderId points to a missing provider', async () => {
    const manager = new StorageManager('aiSettings');
    await manager.saveSettings({ activeProviderId: 'missing', providers: {} });
    expect(await manager.getActiveProvider()).toBeNull();
  });

  it('Storage reads and writes arbitrary values in chrome.storage.local', async () => {
    const storage = new Storage();
    expect(await storage.get('backlinks')).toBeUndefined();

    const sample = {
      'https://example.com': [
        { url: 'https://a.test', title: 'A', text: 'link', timestamps: [1] },
      ],
    };
    await storage.set('backlinks', sample);

    expect(await storage.get('backlinks')).toEqual(sample);
  });

  it('ProviderFactory validates required configuration fields and rejects unknown types', () => {
    expect(() =>
      ProviderFactory.create({
        id: '1',
        name: 'OAI',
        type: 'openai',
        model: 'gpt-5',
        enabled: true,
      }),
    ).toThrow(/API key/i);

    expect(() =>
      ProviderFactory.create({
        id: '2',
        name: 'OAI',
        type: 'openai',
        apiKey: 'sk-test',
        enabled: true,
      }),
    ).toThrow(/model/i);

    expect(() =>
      ProviderFactory.create({
        id: '3',
        name: 'Custom',
        type: 'custom',
        model: 'llama',
        enabled: true,
      }),
    ).toThrow(/base URL/i);

    expect(() =>
      ProviderFactory.create({
        id: '4',
        name: 'Bad',
        type: 'unknown' as ProviderConfig['type'],
        enabled: true,
      }),
    ).toThrow(/Unknown provider type/);

    const openai = ProviderFactory.create({
      id: '5',
      name: 'Valid OpenAI',
      type: 'openai',
      apiKey: 'sk-test',
      model: 'gpt-5',
      enabled: true,
    });
    expect(typeof openai.generateText).toBe('function');

    const custom = ProviderFactory.create({
      id: '6',
      name: 'Ollama',
      type: 'custom',
      baseUrl: 'http://localhost:11434/v1',
      model: 'llama3',
      enabled: true,
    });
    expect(typeof custom.generateText).toBe('function');
  });

  it('renders options HTML and styles with required form controls', () => {
    const html = getOptionsHTML('Hyperlink Test');
    expect(html).toContain('Welcome to Hyperlink Test!');
    expect(html).toContain('id="providerList"');
    expect(html).toContain('id="addProviderBtn"');
    expect(html).toContain('id="providerType"');
    expect(html).toContain('id="saveBtn"');

    const styles = getOptionsStyles();
    expect(styles).toContain('.sidebar');
    expect(styles).toContain('.config-panel');
  });
});
