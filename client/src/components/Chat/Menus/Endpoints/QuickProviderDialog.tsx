import { useState } from 'react';
import { Plus } from 'lucide-react';
import { request } from 'librechat-data-provider';
import {
  Input,
  Switch,
  Button,
  Spinner,
  OGDialog,
  OGDialogTitle,
  OGDialogHeader,
  OGDialogContent,
} from '@librechat/client';
import { useLocalize } from '~/hooks';

interface QuickProviderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type Protocol = 'openai' | 'anthropic';

interface Draft {
  name: string;
  protocol: Protocol;
  baseURL: string;
  apiKey: string;
  models: string;
  fetchModels: boolean;
  nativeSearch: boolean;
}

const emptyDraft: Draft = {
  name: '',
  protocol: 'openai',
  baseURL: '',
  apiKey: '',
  models: '',
  fetchModels: false,
  nativeSearch: false,
};

function splitModels(value: string): string[] {
  return value
    .split(/[\n,]/)
    .map((model) => model.trim())
    .filter(Boolean);
}

/**
 * Admin shortcut for adding an OpenAI- or Anthropic-compatible provider without
 * editing librechat.yaml. Writes an `endpoints.custom` entry into the
 * deployment-wide `__base__` config profile through the admin config API; the
 * server encrypts the key and invalidates its config caches on write.
 */
export default function QuickProviderDialog({ open, onOpenChange }: QuickProviderDialogProps) {
  const localize = useLocalize();
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const models = splitModels(draft.models);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (
      !draft.name.trim() ||
      !draft.baseURL.trim() ||
      !draft.apiKey.trim() ||
      models.length === 0
    ) {
      setError(localize('com_ui_quick_provider_required'));
      return;
    }

    const entry: Record<string, unknown> = {
      name: draft.name.trim(),
      apiKey: draft.apiKey.trim(),
      baseURL: draft.baseURL.trim(),
      models: { default: models, fetch: draft.fetchModels },
      titleConvo: true,
      titleModel: models[0],
      modelDisplayLabel: draft.name.trim(),
    };

    if (draft.protocol === 'anthropic') {
      entry.provider = 'anthropic';
      if (draft.nativeSearch) {
        entry.addParams = { web_search: true };
      }
    }

    setBusy(true);
    try {
      const result = await request.post('/api/admin/config/role/__base__/changes', {
        ops: [{ op: 'upsertEntry', fieldPath: 'endpoints.custom', entry }],
      });
      if (Array.isArray(result?.skipped) && result.skipped.length > 0) {
        const reasons = result.skipped
          .map((item: { reason?: string }) => item.reason)
          .filter(Boolean)
          .join(', ');
        throw new Error(reasons || 'config change skipped');
      }
      setDraft(emptyDraft);
      onOpenChange(false);
      /** The endpoint list and model catalog are cached per session. */
      window.location.reload();
    } catch (err) {
      const message =
        (err as { response?: { data?: { error?: string; message?: string } } })?.response?.data
          ?.error ??
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        (err as Error)?.message ??
        'error';
      setError(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <OGDialog open={open} onOpenChange={onOpenChange}>
      <OGDialogContent className="w-11/12 max-w-lg">
        <OGDialogHeader>
          <OGDialogTitle className="flex items-center gap-2 text-lg">
            <Plus className="size-5" aria-hidden="true" />
            {localize('com_ui_quick_provider_title')}
          </OGDialogTitle>
        </OGDialogHeader>
        <form className="flex flex-col gap-3 pt-2" onSubmit={submit}>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-text-secondary">{localize('com_ui_quick_provider_name')}</span>
            <Input
              value={draft.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="My Provider"
              autoFocus
            />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="text-text-secondary">
              {localize('com_ui_quick_provider_protocol')}
            </span>
            <select
              value={draft.protocol}
              onChange={(e) => set('protocol', e.target.value as Protocol)}
              className="border-border-light bg-presentation text-text-primary h-theme-field rounded-theme-control border px-3 text-sm"
            >
              <option value="openai">{localize('com_ui_quick_provider_openai')}</option>
              <option value="anthropic">{localize('com_ui_quick_provider_anthropic')}</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="text-text-secondary">
              {localize('com_ui_quick_provider_base_url')}
            </span>
            <Input
              value={draft.baseURL}
              onChange={(e) => set('baseURL', e.target.value)}
              placeholder="https://api.example.com/v1"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="text-text-secondary">{localize('com_ui_quick_provider_api_key')}</span>
            <Input
              type="password"
              value={draft.apiKey}
              onChange={(e) => set('apiKey', e.target.value)}
              placeholder="sk-..."
              autoComplete="new-password"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="text-text-secondary">{localize('com_ui_quick_provider_models')}</span>
            <textarea
              value={draft.models}
              onChange={(e) => set('models', e.target.value)}
              placeholder={'model-a\nmodel-b'}
              rows={3}
              className="border-border-light bg-presentation text-text-primary rounded-theme-control resize-y border px-3 py-2 text-sm"
            />
            <span className="text-text-secondary text-xs">
              {localize('com_ui_quick_provider_models_hint')}
            </span>
          </label>

          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-text-secondary">{localize('com_ui_quick_provider_fetch')}</span>
            <Switch
              aria-label={localize('com_ui_quick_provider_fetch')}
              checked={draft.fetchModels}
              onCheckedChange={(checked) => set('fetchModels', checked)}
            />
          </div>

          {draft.protocol === 'anthropic' && (
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="text-text-secondary">
                {localize('com_ui_quick_provider_native_search')}
              </span>
              <Switch
                aria-label={localize('com_ui_quick_provider_native_search')}
                checked={draft.nativeSearch}
                onCheckedChange={(checked) => set('nativeSearch', checked)}
              />
            </div>
          )}

          {error != null && (
            <p role="alert" className="text-status-error text-sm">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={busy}
            >
              {localize('com_ui_cancel')}
            </Button>
            <Button type="submit" variant="submit" disabled={busy}>
              {busy ? <Spinner className="size-4" /> : localize('com_ui_save')}
            </Button>
          </div>
        </form>
      </OGDialogContent>
    </OGDialog>
  );
}
